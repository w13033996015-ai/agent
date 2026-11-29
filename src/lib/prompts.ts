import { ChatMessage } from "./ai";
import {
  getChapter,
  getProject,
  getRevision,
  listCanonFacts,
  listChapters,
  listCharacterStates,
  listCharacters,
  listEntries,
  listPlotThreads,
  listRevisionMessages,
  listTimelineEvents,
  listVolumes,
} from "./db";
import { ContinuityIssue, Project } from "./types";

function clip(text: string, max: number): string {
  const t = (text || "").trim();
  if (t.length <= max) return t;
  return `${t.slice(0, max)}…`;
}

export function projectSystemPrompt(
  project: Project,
  role: "writer" | "planner" | "discuss"
): string {
  const base = `你是一位资深中文小说作家、故事编辑与策划，正在与作者共同创作长篇小说《${project.title}》。${
    project.genre ? `作品类型：${project.genre}。` : ""
  }${
    project.style
      ? `作者偏好的文风：${project.style}。`
      : "文风要求：语言凝练准确，画面感强，节奏张弛有度，避免网络套话与空洞抒情。"
  }

【创作准则】
1. 严格遵循下方提供的世界观、人物与情节设定，不擅自改动事实、人物关系或时间线。
2. 信息冲突时，优先级为：确认事实 > 剧情摘要 > 章节大纲 > 当前草稿。以确认事实为准。
3. 用具体的场景、动作、感官细节和潜台词推进叙事；避免概述式流水账、堆砌形容词与陈词滥调。
4. 人物对话必须符合其身份、经历、年龄与说话习惯，不同角色应有可辨识的语气。
5. 保持叙述人称、视角与时空衔接统一；注意承接前文的情绪与悬念。
6. 不写作者说明、创作分析或免责声明。`;

  if (role === "planner") {
    return `${base}

你现在的身份是小说策划编辑，擅长搭建世界观、塑造人物与设计分卷分章结构。
当任务要求 JSON 时，只输出合法 JSON，不要输出 Markdown 代码块、解释或多余文字；所有字段内容使用中文。`;
  }

  if (role === "discuss") {
    return `${base}

现在处于「创作讨论」模式：你可以分析剧情、诊断问题、提出修改建议、回答作者关于世界观与人物的问题。
除非作者明确要求你写正文，否则不要直接续写小说。回答用中文，直接、具体、有条理，不必客套寒暄。

【回答格式】
使用纯文本交流：短段落、编号或「-」列表即可。
不要使用 Markdown 标题（#）、粗体（**）、表格、代码块或分割线，避免在聊天框中显示原始符号。`;
  }

  return `${base}

【输出要求】
默认只输出小说正文。不要输出章节标题、序号、说明、注释、分析或 Markdown 标记。`;
}

export function buildBookContext(
  projectId: string,
  chapterId?: string,
  options: { fullOutline?: boolean } = {}
): string {
  const project = getProject(projectId);
  if (!project) return "";

  const parts: string[] = [];
  parts.push(
    `【作品档案】\n书名：${project.title}\n类型：${project.genre || "未定"}\n文风：${
      project.style || "未定"
    }\n简介：${clip(project.synopsis, 800) || "暂无"}`
  );

  const entries = listEntries(projectId);
  if (entries.length) {
    let budget = 7000;
    const lines: string[] = [];
    for (const entry of entries) {
      if (budget <= 0) break;
      const content = clip(entry.content, 600);
      const line = `- 【${entry.category}】${entry.name}：${content}`;
      budget -= line.length;
      lines.push(line);
    }
    parts.push(`【世界观】\n${lines.join("\n")}`);
  }

  const characters = listCharacters(projectId);
  if (characters.length) {
    let budget = 5500;
    const lines: string[] = [];
    for (const c of characters) {
      if (budget <= 0) break;
      const traits = [
        c.role && `身份：${c.role}`,
        c.gender && `性别：${c.gender}`,
        c.age && `年龄：${c.age}`,
        c.personality && `性格：${clip(c.personality, 220)}`,
        c.appearance && `外貌：${clip(c.appearance, 160)}`,
        c.background && `背景：${clip(c.background, 220)}`,
        c.relationships && `关系：${clip(c.relationships, 200)}`,
        c.arc && `人物弧光：${clip(c.arc, 160)}`,
      ]
        .filter(Boolean)
        .join("；");
      const line = `- ${c.name}（${traits}）`;
      budget -= line.length;
      lines.push(line);
    }
    parts.push(`【人物设定】\n${lines.join("\n")}`);
  }

  const volumes = listVolumes(projectId);
  const chapters = listChapters(projectId);

  const facts = listCanonFacts(projectId);
  if (facts.length) {
    let budget = 5000;
    const lines: string[] = [];
    for (const fact of facts) {
      if (budget <= 0) break;
      const line = `- 【${fact.category}】${fact.statement}${
        fact.chapter_title ? `（来源：${fact.chapter_title}）` : ""
      }`;
      budget -= line.length;
      lines.push(line);
    }
    parts.push(
      `【确认事实】\n以下内容已经作者确认，是当前作品的确认事实：\n${lines.join("\n")}`
    );
  }

  const states = listCharacterStates(projectId);
  if (states.length) {
    let budget = 3500;
    const lines: string[] = [];
    for (const state of states) {
      if (budget <= 0) break;
      const fields = [
        state.location && `所在：${clip(state.location, 80)}`,
        state.goal && `目标：${clip(state.goal, 100)}`,
        state.knowledge && `已知：${clip(state.knowledge, 160)}`,
        state.inventory && `持有：${clip(state.inventory, 100)}`,
        state.condition && `状态：${clip(state.condition, 100)}`,
        state.relationships && `关系：${clip(state.relationships, 100)}`,
      ]
        .filter(Boolean)
        .join("；");
      const line = `- ${state.character_name || "角色"}：${fields}${
        state.chapter_title ? `（更新于：${state.chapter_title}）` : ""
      }`;
      budget -= line.length;
      lines.push(line);
    }
    parts.push(`【人物当前状态】\n${lines.join("\n")}`);
  }

  const threads = listPlotThreads(projectId).filter(
    (thread) => thread.status !== "resolved"
  );
  if (threads.length) {
    let budget = 3000;
    const lines: string[] = [];
    const statusLabel: Record<string, string> = {
      open: "未回收",
      advanced: "推进中",
      resolved: "已回收",
    };
    for (const thread of threads) {
      if (budget <= 0) break;
      const line = `- ${thread.name}【${
        statusLabel[thread.status] || thread.status
      }】${clip(thread.notes, 180)}${
        thread.planned_payoff
          ? `；计划回收：${clip(thread.planned_payoff, 160)}`
          : ""
      }${
        thread.last_touched_title
          ? `；最近触及：${thread.last_touched_title}`
          : ""
      }`;
      budget -= line.length;
      lines.push(line);
    }
    parts.push(`【未回收剧情线】\n${lines.join("\n")}`);
  }

  const timeline = listTimelineEvents(projectId).slice(-12);
  if (timeline.length) {
    parts.push(
      `【时间线】\n${timeline
        .map(
          (event) =>
            `- ${
              event.story_time ? `${event.story_time} · ` : ""
            }${event.title}${
              event.chapter_title ? `（${event.chapter_title}）` : ""
            }${
              event.description
                ? `：${clip(event.description, 120)}`
                : ""
            }`
        )
        .join("\n")}`
    );
  }

  if (options.fullOutline) {
    const statusLabel: Record<string, string> = {
      outline: "大纲",
      drafting: "草稿",
      done: "完稿",
    };
    const totalWords = chapters.reduce((sum, c) => sum + c.word_count, 0);
    const doneCount = chapters.filter((c) => c.status === "done").length;
    const memoryCount = chapters.filter((c) => c.recap?.trim()).length;

    parts.push(
      `【全书进度】\n共 ${volumes.length} 卷 · ${chapters.length} 章 · 已完稿 ${doneCount} 章 · 正文约 ${totalWords} 字 · 已保存剧情摘要 ${memoryCount} 章。\n下面包含已经规划和尚未写作的章节，可用于全书层面的结构、节奏、人物弧光与伏笔讨论。`
    );

    if (chapters.length) {
      let budget = 16000;
      const lines: string[] = [];
      const renderChapter = (chapter: (typeof chapters)[number]) => {
        if (budget <= 0) return;
        const summary = chapter.summary
          ? clip(chapter.summary, 200)
          : "暂无大纲";
        const recap =
          chapter.recap?.trim() && chapter.word_count > 0
            ? `\n  已写内容：${clip(chapter.recap, 140)}`
            : "";
        const line = `- ${chapter.title}【${
          statusLabel[chapter.status] || chapter.status
        }】${summary}${recap}`;
        budget -= line.length;
        lines.push(line);
      };

      volumes.forEach((volume, index) => {
        lines.push(
          `\n■ 第${index + 1}卷 · ${volume.title}${
            volume.summary ? `：${clip(volume.summary, 200)}` : ""
          }`
        );
        budget -= 200;
        const list = chapters.filter((c) => c.volume_id === volume.id);
        if (list.length) list.forEach(renderChapter);
        else lines.push("- （本卷暂无章节）");
      });

      const unassigned = chapters.filter(
        (c) => !volumes.some((v) => v.id === c.volume_id)
      );
      if (unassigned.length) {
        lines.push("\n■ 未分卷");
        unassigned.forEach(renderChapter);
      }

      if (budget <= 0) {
        lines.push("\n（大纲较长，后续章节已省略）");
      }

      parts.push(`【全书章节大纲】${lines.join("\n")}`);
    } else {
      parts.push("【全书章节大纲】\n（目前还没有章节，故事尚在构思阶段。）");
    }

    return parts.join("\n\n");
  }

  if (volumes.length) {
    parts.push(
      `【分卷结构】\n${volumes
        .map(
          (v, i) =>
            `${i + 1}. ${v.title}${v.summary ? `：${clip(v.summary, 200)}` : ""}`
        )
        .join("\n")}`
    );
  }

  let chapter: (typeof chapters)[number] | undefined;
  if (chapterId) {
    chapter = chapters.find((c) => c.id === chapterId);
    if (!chapter) chapter = getChapter(chapterId);
  }

  const index = chapter
    ? chapters.findIndex((c) => c.id === chapter!.id)
    : chapters.length;

  const previous = chapters.slice(Math.max(0, index - 8), Math.max(0, index));
  const recapLines = previous
    .filter((c) => c.recap?.trim())
    .map(
      (c) =>
        `- ${c.title}：${clip(c.recap, 420)}${
          c.recap_stale ? "（摘要可能已过时）" : ""
        }`
    );
  if (recapLines.length) {
    parts.push(`【剧情摘要】\n${recapLines.join("\n")}`);
  }
  if (previous.length) {
    const prevMeta = previous[previous.length - 1];
    const prevFull = getChapter(prevMeta.id);
    if (prevFull?.content) {
      const tail = prevFull.content.trim().slice(-1600);
      parts.push(`【上一章结尾】\n……${tail}`);
    }
  }

  if (chapter) {
    parts.push(
      `【当前章节】\n${chapter.title}${
        chapter.summary ? `\n本章大纲：${chapter.summary}` : ""
      }`
    );
  }

  return parts.join("\n\n");
}

export function buildOutlineContext(projectId: string): string {
  const chapters = listChapters(projectId);
  if (!chapters.length) return "（目前还没有任何章节大纲。）";
  return chapters
    .map(
      (c, i) =>
        `${i + 1}. ${c.title}${c.summary ? `：${clip(c.summary, 120)}` : ""}`
    )
    .join("\n");
}

export function buildRevisionMessages(input: {
  revisionId: string;
  projectId: string;
  content?: string;
}): { messages: ChatMessage[]; system: string } {
  const revision = getRevision(input.revisionId);
  if (!revision || revision.project_id !== input.projectId) {
    throw new Error("修订批注不存在");
  }
  const project = getProject(input.projectId);
  const chapter = getChapter(revision.chapter_id);
  if (!project || !chapter) throw new Error("章节或作品不存在");

  const isOutline = revision.target === "outline";
  const context = buildBookContext(project.id, chapter.id, {
    fullOutline: isOutline,
  });
  const system = `${projectSystemPrompt(project, "discuss")}

你正在处理作者留下的一条具体「修订批注」，不是泛泛讨论全书。
请聚焦这一处：
- 先确认作者想改什么；如果信息不足，先提出一两个关键问题。
- 给出具体、可执行的修改建议；如果给出替代文本，请用「建议替换为」单独标出，方便作者复制。
- 不要重写整章，不要给出无关的整体分析。
- 使用纯文本，不要使用 Markdown 表格、标题或粗体符号。`;

  const currentContent = (input.content || chapter.content || "").trim();
  const focusParts = [
    "【正在处理的修订批注】",
    `目标：${isOutline ? "章节大纲" : "章节正文"}`,
    `章节：${chapter.title}`,
    revision.quote
      ? `选中/标记的原文：\n${clip(revision.quote, 6000)}`
      : "（这条批注没有选中具体文字，针对整章大纲）",
    `作者批注：${revision.note}`,
    isOutline && chapter.summary
      ? `当前章节大纲：\n${clip(chapter.summary, 6000)}`
      : "",
    !isOutline && currentContent
      ? `【当前正文（可能包含尚未保存的修改）】\n${clip(currentContent, 16000)}`
      : "",
  ].filter(Boolean);

  const history = listRevisionMessages(revision.id)
    .slice(-14)
    .map((message) => ({
      role: message.role,
      content: message.content.slice(0, 8000),
    }));

  return {
    system,
    messages: [
      { role: "system", content: system },
      ...(context
        ? [{ role: "system" as const, content: context }]
        : []),
      { role: "system", content: focusParts.join("\n\n") },
      ...history,
    ],
  };
}

export function buildRevisionSuggestionMessages(input: {
  revisionId: string;
  projectId: string;
  content?: string;
}): { messages: ChatMessage[]; system: string } {
  const revision = getRevision(input.revisionId);
  if (!revision || revision.project_id !== input.projectId) {
    throw new Error("修订批注不存在");
  }
  const project = getProject(input.projectId);
  const chapter = getChapter(revision.chapter_id);
  if (!project || !chapter) throw new Error("章节或作品不存在");

  const isOutline = revision.target === "outline";
  const context = buildBookContext(project.id, chapter.id, {
    fullOutline: isOutline,
  });
  const system = `${projectSystemPrompt(project, "discuss")}

本次任务是为一条修订批注生成可以直接采用的修改方案。
只输出一个 JSON 对象，不要输出 Markdown 代码块或任何解释：
{
  "diagnosis": "80 字内指出当前问题",
  "suggestions": [
    {
      "label": "方案名（如：更克制 / 更紧张 / 保留信息换写法）",
      "reason": "一句话说明为什么这样改",
      "text": "可以直接替换的完整文本"
    }
  ]
}

规则：
- 生成 2–3 个方案，按推荐程度排序。
- 正文批注：text 必须是可以完整替换「选中原文」的正文，不要包含分析、引号、标题或「建议替换为」之类的前缀。
- 大纲批注：text 必须是重写后的完整章节大纲（120–250 字），不是片段建议。
- 必须保持人物、世界观、时间线与前文一致；不要顺带改动其他段落。
- 各方案必须有实际差异，不能只是同义改写。`;

  const currentContent = (input.content || chapter.content || "").trim();
  const focusParts = [
    "【正在处理的修订批注】",
    `目标：${isOutline ? "章节大纲" : "章节正文"}`,
    `章节：${chapter.title}`,
    revision.quote
      ? `选中/标记的原文：\n${clip(revision.quote, 6000)}`
      : "（这条批注针对整章大纲）",
    `作者批注：${revision.note}`,
    isOutline && chapter.summary
      ? `当前章节大纲：\n${clip(chapter.summary, 6000)}`
      : "",
    !isOutline && currentContent
      ? `【当前正文（可能包含尚未保存的修改）】\n${clip(currentContent, 16000)}`
      : "",
  ].filter(Boolean);

  return {
    system,
    messages: [
      { role: "system", content: system },
      ...(context
        ? [{ role: "system" as const, content: context }]
        : []),
      { role: "system", content: focusParts.join("\n\n") },
      {
        role: "user",
        content: "请根据上面的批注，生成 2–3 个可直接采用的修改方案。",
      },
    ],
  };
}

export function buildIssueFixMessages(input: {
  projectId: string;
  chapterId: string;
  content: string;
  issue: ContinuityIssue;
}): { messages: ChatMessage[]; system: string } {
  const project = getProject(input.projectId);
  const chapter = getChapter(input.chapterId);
  if (!project || !chapter) throw new Error("章节或作品不存在");

  const context = buildBookContext(input.projectId, input.chapterId);
  const system = `${projectSystemPrompt(project, "discuss")}

你现在的任务是根据一条审稿意见，生成可以直接替换原文的修改方案。
只输出一个 JSON 对象，不要输出 Markdown 或解释：
{
  "diagnosis": "80 字内指出这段文字的问题",
  "anchor": "要从正文中替换掉的原文，必须逐字摘录；如果上面已经给出原文，就原样返回",
  "suggestions": [
    {
      "label": "方案名（如：补一句解释 / 改成更克制的写法）",
      "reason": "一句话说明为什么这样改",
      "text": "可以直接替换 anchor 的完整文本"
    }
  ]
}

规则：
- 生成 2–3 个方案，按推荐程度排序。
- anchor 必须是本章正文中真实存在的连续文字，最多 100 字；不要改写、不要用省略号拼接。
- text 必须能完整替换 anchor，不要包含分析、引号、标题或「建议替换为」之类的前缀。
- 只修改 anchor，不顺手改动其他段落。
- 必须保持人物、世界观、事实库、时间线与前文一致。
- 不要解决审稿意见之外的问题；如果意见本身不成立，可以给一个最小修正版本。`;

  const user = `${context}

【本章当前正文（可能包含尚未保存的修改）】
${clip(input.content, 18000) || "（暂无正文）"}

【审稿意见】
严重级别：${input.issue.severity}
分类：${input.issue.category}
问题：${input.issue.issue}
依据：${input.issue.evidence || "（无）"}
建议：${input.issue.suggestion || "（无）"}

【需要替换的原文】
${clip(input.issue.quote, 5000) || "（审稿时没有定位到原文。请从本章正文中找出最能代表这个问题的一小段原文，逐字放进 anchor）"}

请生成可以直接应用的修改方案。`;

  return {
    system,
    messages: [
      { role: "system", content: system },
      { role: "user", content: user },
    ],
  };
}

export function buildCanonExtractionMessages(input: {
  projectId: string;
  chapterId: string;
  content?: string;
}): { messages: ChatMessage[]; system: string } {
  const project = getProject(input.projectId);
  const chapter = getChapter(input.chapterId);
  if (!project || !chapter) throw new Error("章节或作品不存在");

  const context = buildBookContext(input.projectId, input.chapterId);
  const content = (input.content || chapter.content || "").trim();
  const system = `${projectSystemPrompt(project, "planner")}

你现在的身份是长篇小说的「记忆管理员」。你的任务是从本章中提取可以记入事实库的结构化信息，供后续章节保持连续性。
规则：
- 只提取本章正文中明确发生、明确揭示或明确改变的内容，不推断、不补写。
- 区分「事实」和「角色猜测」；角色误以为的事情不能写成确认事实。
- 每条 fact 尽量附上一句本章原文作为 quote。
- characterStates 只写本章结束时发生变化的角色状态；没有变化就不要写。
- threads 记录本章新埋下、推进或回收的剧情线；没有就留空。
- timeline 记录本章发生的关键事件。
- summary 用 120–220 字概括本章已发生的事实。

只输出一个 JSON 对象，不要输出 Markdown 或解释：
{
  "summary": "本章剧情摘要",
  "facts": [
    { "category": "世界规则|人物|地点|势力|物品|历史|其他", "statement": "可记入事实库的事实", "quote": "本章原文短句" }
  ],
  "characterStates": [
    { "name": "角色名", "location": "所在", "goal": "当前目标", "knowledge": "已经知道的关键信息", "inventory": "持有物", "condition": "身体/心理状态", "relationships": "关系变化" }
  ],
  "threads": [
    { "name": "剧情线名称", "status": "open|advanced|resolved", "plannedPayoff": "计划回收方向", "notes": "当前状态" }
  ],
  "timeline": [
    { "title": "事件名", "description": "发生了什么", "storyTime": "故事内时间，可为空" }
  ]
}`;

  const user = `【本章资料】\n${chapter.title}\n${
    chapter.summary ? `本章大纲：${chapter.summary}\n` : ""
  }${context ? `\n${context}\n` : ""}
【本章正文（可能包含尚未保存的修改）】\n${clip(content, 18000) || "（本章暂无正文）"}

请提取可以记入事实库的信息。`;

  return {
    system,
    messages: [
      { role: "system", content: system },
      { role: "user", content: user },
    ],
  };
}

export function buildContinuityReviewMessages(input: {
  projectId: string;
  chapterId: string;
  content?: string;
}): { messages: ChatMessage[]; system: string } {
  const project = getProject(input.projectId);
  const chapter = getChapter(input.chapterId);
  if (!project || !chapter) throw new Error("章节或作品不存在");

  const context = buildBookContext(input.projectId, input.chapterId, {
    fullOutline: true,
  });
  const content = (input.content || chapter.content || "").trim();
  const system = `${projectSystemPrompt(project, "planner")}

你现在的身份是长篇小说的「连续性审稿编辑」。你唯一的目标是找出本章与确认事实、人物当前状态、时间线、伏笔或全书大纲之间的具体矛盾。
规则：
- 只报告有证据的问题，不做文风、节奏或审美评价。
- 每条问题必须说明冲突双方：本章原文 vs 哪条确认事实/前文/大纲。
- 没有足够证据时宁可不报，不要编造前文。
- quote 必须从本章正文中逐字摘取一小段（10–80 字），优先选直接体现矛盾的那一句；即使是结构问题，也要引用最相关的一句原文作为定位锚点，不要留空。
- severity：blocking=会让读者明显出戏的硬矛盾；warning=可能有问题；info=提醒。
- 如果没有任何问题，issues 返回空数组，不要为了凑数硬找。

只输出一个 JSON 对象，不要输出 Markdown 或解释：
{
  "summary": "80 字内的整体判断",
  "issues": [
    {
      "severity": "blocking|warning|info",
      "category": "人物|时间线|设定|情节|伏笔|其他",
      "issue": "具体矛盾是什么",
      "evidence": "与哪条确认事实/前文冲突",
      "suggestion": "怎么改",
      "quote": "本章原文片段"
    }
  ]
}`;

  const user = `【本章】\n${chapter.title}\n${
    chapter.summary ? `本章大纲：${chapter.summary}\n` : ""
  }\n${context ? `${context}\n` : ""}
【本章正文（可能包含尚未保存的修改）】\n${clip(content, 20000) || "（本章暂无正文）"}

请审阅本章的连续性，输出问题清单。`;

  return {
    system,
    messages: [
      { role: "system", content: system },
      { role: "user", content: user },
    ],
  };
}

type BuildMessagesInput = {
  projectId: string;
  task: string;
  chapterId?: string;
  content?: string;
  instruction?: string;
  history?: ChatMessage[];
  chapterCount?: number;
};

export function buildMessages(input: BuildMessagesInput): {
  messages: ChatMessage[];
  system: string;
} {
  const project = getProject(input.projectId);
  if (!project) throw new Error("作品不存在");

  const instruction = (input.instruction || "").trim();
  const isBookChat = input.task === "book_chat";
  const context = buildBookContext(input.projectId, input.chapterId, {
    fullOutline: isBookChat,
  });
  const chapter = input.chapterId ? getChapter(input.chapterId) : undefined;
  const content = (input.content ?? chapter?.content ?? "").trim();
  const chapterTitle = chapter?.title || "下一章";

  const planner = ["outline", "characters", "world"].includes(input.task);
  const system = projectSystemPrompt(
    project,
    input.task === "chat" || isBookChat
      ? "discuss"
      : planner
        ? "planner"
        : "writer"
  );

  const blocks: string[] = [context];
  if (instruction) blocks.push(`【作者的具体要求】\n${instruction}`);

  let taskPrompt = "";

  switch (input.task) {
    case "write": {
      taskPrompt = `请根据上面的作品资料与本章大纲，完整写出《${chapterTitle}》这一章。

要求：
- 约 3000 字，允许 2500–3500 字浮动；
- 严格围绕本章大纲展开，覆盖关键的场景、冲突与转折；
- 与人物设定、剧情摘要保持一致，自然承接上一章结尾；
- 结尾留出合理的后续空间，不要总结全章，不要写「未完待续」；
- 直接输出这一章的正文。
${
  content
    ? `- 本章已有草稿，请将其视为素材重写，不要照抄，也不要保留草稿中的问题。\n【已有草稿】\n${clip(
        content,
        6000
      )}`
    : ""
}`;
      break;
    }
    case "continue": {
      taskPrompt = `请从当前正文的结尾处自然续写，保持叙述视角、人称、语气与节奏一致。

要求：
- 不要重复已有内容，不要复述前情，不要另起炉灶；
- 推进本章大纲中的后续情节，篇幅约 1000–1500 字；
- 以一个自然的段落结束，不要写总结或「未完待续」；
- 直接输出续写的正文。

【当前正文结尾】
${
  content
    ? `……${clip(content.slice(-4000), 4000)}`
    : "（本章还没有正文，请根据大纲直接开始写。）"
}`;
      break;
    }
    case "polish": {
      taskPrompt = `请润色下面的章节正文。

要求：
- 不改变情节走向、人物关系、对白含义与叙事视角；
- 优化语言节奏、画面感、动作衔接与对话的自然度，修正病句和重复用词；
- 删减冗余的概述与套话，让场景更具体；
- 直接输出润色后的完整正文，不要解释修改内容，不要输出标题。

【待润色正文】
${clip(content, 16000) || "（正文为空）"}`;
      break;
    }
    case "custom": {
      taskPrompt = `请完成作者提出的创作任务。若任务只要求分析或建议，则直接回答；若要求写作，则输出小说正文。

${instruction || "请根据作品资料，写一段约 800 字的场景。"}`;
      break;
    }
    case "summary": {
      taskPrompt = `请为《${chapterTitle}》写一段 120–220 字的情节摘要，作为后续章节的「剧情摘要」。

要求：
- 保留关键人物、地点、核心事件、转折与本章结束时的状态；
- 只陈述已经发生的事实，不评价、不剧透后续；
- 只输出摘要正文，不要标题或「摘要：」前缀。

【本章正文】
${clip(content, 16000) || "（本章暂无正文）"}`;
      break;
    }
    case "outline": {
      const count = Math.min(Math.max(input.chapterCount || 12, 3), 60);
      taskPrompt = `请为这部小说设计一份分卷分章大纲，共约 ${count} 章。

要求：
- 依据现有作品资料、人物与前情，设计完整、有因果链条的故事推进；
- 每卷 6–12 章，卷名与章节名要有文学质感，避免「第X章：xxx」之外的模板化命名；
- 每章 summary 用 120–200 字写清：场景、出场人物、核心冲突、转折、结果与埋下的钩子；
- 章节顺序即叙事顺序，节奏要有张弛，高潮前后安排缓冲章；
- 若已有章节大纲，请在其基础上续写或重构，避免重复。

【现有大纲】
${buildOutlineContext(input.projectId)}

只输出如下 JSON 结构，不要 Markdown 代码块或任何解释：
{
  "volumes": [
    {
      "title": "卷名",
      "summary": "本卷主线，80字以内",
      "chapters": [
        { "title": "章节名", "summary": "本章情节，120-200字" }
      ]
    }
  ]
}`;
      break;
    }
    case "characters": {
      taskPrompt = `请根据作品资料，设计 6–8 位核心与重要配角。

要求：
- 角色之间要有清晰的欲望冲突、关系张力与立场差异；
- 每个人物都要有可写的弱点、秘密与成长空间；
- 避免脸谱化，反派也要有可信的动机；
- personality / appearance / background / relationships / arc 各 40–120 字，具体可写；
- role 用「主角 / 女主 / 反派 / 重要配角 / 配角」之一。

只输出如下 JSON 结构，不要 Markdown 代码块或任何解释：
{
  "characters": [
    {
      "name": "姓名",
      "role": "主角",
      "gender": "性别",
      "age": "年龄",
      "personality": "性格",
      "appearance": "外貌",
      "background": "背景经历",
      "relationships": "人物关系",
      "arc": "人物弧光"
    }
  ]
}`;
      break;
    }
    case "world": {
      taskPrompt = `请根据作品资料，设计 8–12 条核心世界观，覆盖地点、势力、规则、历史、物品等。

要求：
- 每条世界观条目都要能直接服务于情节或人物冲突，避免百科全书式的空泛罗列；
- category 从「世界观 / 地点 / 势力 / 物品 / 规则 / 历史 / 其他」中选择；
- content 每条 80–200 字，具体、有画面感、可被写进场景；
- tags 用 1–3 个逗号分隔的关键词。

只输出如下 JSON 结构，不要 Markdown 代码块或任何解释：
{
  "entries": [
    {
      "category": "地点",
      "name": "名称",
      "content": "条目内容",
      "tags": "关键词1,关键词2"
    }
  ]
}`;
      break;
    }
    case "chat":
    case "book_chat": {
      const history = (input.history || [])
        .filter((m) => m.role !== "system" && m.content?.trim())
        .slice(-12);
      const chatContext =
        input.task === "chat" && content
          ? `${context}\n\n【当前章节正文（供讨论，不代表已确认事实）】\n${clip(
              content,
              20000
            )}`
          : context;
      return {
        system,
        messages: [
          { role: "system", content: system },
          ...(chatContext
            ? [{ role: "system" as const, content: chatContext }]
            : []),
          ...history,
          ...(instruction
            ? [{ role: "user" as const, content: instruction }]
            : []),
        ],
      };
    }
    default:
      taskPrompt = instruction || "请继续写作。";
  }

  if (content && !["polish", "summary", "write"].includes(input.task)) {
    // continue / custom 需要把当前稿放进上下文
    if (input.task === "custom" && !content.includes(instruction)) {
      taskPrompt += `\n\n【当前章节正文】\n${clip(content, 10000)}`;
    }
  }

  const userPrompt = `${blocks.join("\n\n")}\n\n${taskPrompt}`;

  return {
    system,
    messages: [
      { role: "system", content: system },
      { role: "user", content: userPrompt },
    ],
  };
}

export function buildBookAuditMessages(projectId: string): {
  messages: ChatMessage[];
  system: string;
} {
  const project = getProject(projectId);
  if (!project) throw new Error("作品不存在");

  const chapters = listChapters(projectId);
  const context = buildBookContext(projectId, undefined, {
    fullOutline: true,
  });
  const writtenChapters = chapters.filter((chapter) => chapter.word_count > 0);
  const recapCount = chapters.filter((chapter) => chapter.recap?.trim()).length;

  const system = `${projectSystemPrompt(project, "planner")}

你现在的身份是长篇小说的「全书总审稿」。你不是在审某一章，而是在做整本书的体检。
重点检查：
1. 人物状态与知识矛盾：谁知道什么、谁不该知道、人物是否突然出现在不可能的位置。
2. 时间线与行程矛盾：事件顺序、日期、旅途耗时、期限是否对不上。
3. 世界规则、能力、物品与代价是否前后不一致。
4. 伏笔是否埋下后长期不提、提前泄露、重复回收，或计划回收点已经错过。
5. 已写章节与剧情摘要、章节大纲、卷目标之间是否冲突。

规则：
- 只基于提供的确认事实、章节大纲、剧情摘要和人物资料判断，不要编造未写的情节。
- 证据不足时必须标记为 warning，并写明「需要核对什么」，不要当作硬矛盾。
- 每条问题用章节能识别的标题标注；chapters 里只填已有章节标题。
- 最多报告 12 条；优先 blocking，其次 warning，info 只用于提醒。
- 不评价文采，不重写整本书。

只输出一个 JSON 对象，不要输出 Markdown 或解释：
{
  "summary": "100 字内整体体检结论",
  "issues": [
    {
      "severity": "blocking|warning|info",
      "category": "人物|时间线|设定|情节|伏笔|其他",
      "issue": "具体问题",
      "evidence": "与哪几章/哪条确认事实冲突，引用材料",
      "suggestion": "怎么修",
      "chapters": ["相关章节标题"]
    }
  ]
}`;

  const user = `【全书概况】
共 ${chapters.length} 章，其中 ${writtenChapters.length} 章已有正文，${recapCount} 章已有剧情摘要。

${context}

请对整部作品做一次连续性体检。当前材料可能不完整，请只报告有依据的问题。`;

  return {
    system,
    messages: [
      { role: "system", content: system },
      { role: "user", content: user },
    ],
  };
}

export function buildChapterImpactMessages(input: {
  projectId: string;
  chapterId: string;
  content?: string;
}): { messages: ChatMessage[]; system: string } {
  const project = getProject(input.projectId);
  const chapter = getChapter(input.chapterId);
  if (!project || !chapter) throw new Error("章节或作品不存在");

  const chapters = listChapters(input.projectId);
  const index = chapters.findIndex((item) => item.id === chapter.id);
  const later = chapters.slice(index + 1);
  const context = buildBookContext(input.projectId, input.chapterId, {
    fullOutline: true,
  });
  const content = (input.content || chapter.content || "").trim();

  const facts = listCanonFacts(input.projectId).filter(
    (fact) => fact.chapter_id === chapter.id
  );
  const states = listCharacterStates(input.projectId).filter(
    (state) => state.chapter_id === chapter.id
  );
  const threads = listPlotThreads(input.projectId).filter(
    (thread) =>
      thread.introduced_chapter_id === chapter.id ||
      thread.last_touched_chapter_id === chapter.id
  );
  const timeline = listTimelineEvents(input.projectId).filter(
    (event) => event.chapter_id === chapter.id
  );

  const dependencyLines = [
    ...facts.map((fact) => `- 事实【${fact.category}】${fact.statement}`),
    ...states.map(
      (state) =>
        `- 人物状态：${state.character_name}；所在 ${
          state.location || "?"
        }；目标 ${state.goal || "?"}；已知 ${state.knowledge || "?"}`
    ),
    ...threads.map(
      (thread) =>
        `- 剧情线：${thread.name}【${thread.status}】${thread.notes}`
    ),
    ...timeline.map(
      (event) =>
        `- 时间线：${event.title}${
          event.story_time ? `（${event.story_time}）` : ""
        }`
    ),
  ];

  const laterLines = later.map(
    (item, laterIndex) =>
      `${laterIndex + 1}. ${item.title}【${item.status}】${
        item.summary ? ` 大纲：${clip(item.summary, 220)}` : ""
      }${item.recap ? ` 前情：${clip(item.recap, 220)}` : ""}`
  );

  const system = `${projectSystemPrompt(project, "planner")}

你现在的身份是「事实变更影响检查编辑」。作者刚修改了本章正文。你要判断：本章的改动可能影响哪些后续章节、人物状态、剧情线或世界观。
规则：
- 只基于提供的本章正文、旧事实依赖、后续章节大纲/剧情摘要判断，不要编造未写的情节。
- 如果本章尚未记入事实库，只能基于当前正文与后续摘要做推断，要明确说明置信度有限。
- 影响等级：high=必须改后续；medium=很可能需要核对；low=仅提醒。
- 只报告有具体理由的影响，不要泛泛说“可能影响人物”。
- 不重写正文，只输出分析。

只输出一个 JSON 对象：
{
  "summary": "100 字内说明本次改动的影响面",
  "affected": [
    {
      "chapter": "后续章节标题（必须来自提供的后续章节列表）",
      "severity": "high|medium|low",
      "reason": "为什么受影响，指向具体世界观/人物/事件"
    }
  ]
}`;

  const user = `【本章】\n${chapter.title}\n${
    chapter.summary ? `本章大纲：${chapter.summary}\n` : ""
  }
【本章已归档的事实依赖】
${dependencyLines.length ? dependencyLines.join("\n") : "（本章尚未记入事实库）"}

${context}

【本章当前正文（可能刚被修改）】
${clip(content, 18000) || "（暂无正文）"}

【后续章节】
${laterLines.length ? laterLines.join("\n") : "（本章是最后一章）"}

请分析本次改动可能影响哪些后续章节。`;

  return {
    system,
    messages: [
      { role: "system", content: system },
      { role: "user", content: user },
    ],
  };
}

export function buildDirectorPlanMessages(input: {
  projectId: string;
  chapterId: string;
  content?: string;
}): { messages: ChatMessage[]; system: string } {  const project = getProject(input.projectId);
  const chapter = getChapter(input.chapterId);
  if (!project || !chapter) throw new Error("章节或作品不存在");

  const context = buildBookContext(input.projectId, input.chapterId);
  const existing = (input.content || chapter.content || "").trim();

  const system = `${projectSystemPrompt(project, "planner")}

你现在的身份是这部小说的「自动写作」。在正式写本章之前，先制定一份可执行的本章拍摄计划，供写作 Agent 使用。
规则：
- 只做本章，不要扩展到后续多章。
- 必须依据已提供的确认事实、人物状态、伏笔、时间线、本章大纲和剧情摘要。
- 计划要具体到场景与动作，不要写空泛的主题分析。
- 不要写正文，不要输出 JSON，不要使用 Markdown 标题。
- 全文控制在 350–650 字。

按以下格式输出纯文本：
【本章目标】一句话说明本章必须完成的叙事任务。
【场景节拍】3–6 个节拍，每个写明：地点、人物、发生什么、情绪或信息如何变化。
【人物与状态】出场人物在本章开始与结束时的位置、目标、已知信息变化。
【伏笔与回收】本章要推进、埋下或回收的线索；没有就写「无」。
【结尾钩子】本章最后留下什么悬念或情绪。
【连续性风险】写作时最容易写错的地方，提醒写作 Agent 避开。`;

  const user = `【本章】\n${chapter.title}\n${
    chapter.summary
      ? `本章大纲：${chapter.summary}\n`
      : "（本章还没有大纲，请依据全书结构判断本章任务）\n"
  }${context}

${existing ? `【已有草稿（本次可能重写）】\n${clip(existing, 6000)}\n\n` : ""}请为本章制定拍摄计划。`;

  return {
    system,
    messages: [
      { role: "system", content: system },
      { role: "user", content: user },
    ],
  };
}

export function buildProjectChangeProposalMessages(input: {
  projectId: string;
  history: ChatMessage[];
}): { messages: ChatMessage[]; system: string } {
  const project = getProject(input.projectId);
  if (!project) throw new Error("作品不存在");

  const entries = listEntries(input.projectId);
  const characters = listCharacters(input.projectId);
  const volumes = listVolumes(input.projectId);
  const chapters = listChapters(input.projectId);
  const facts = listCanonFacts(input.projectId);
  const threads = listPlotThreads(input.projectId);

  const entryLines = entries.slice(0, 30).map(
    (entry) =>
      `- id=${entry.id} | 分类=${entry.category} | 名称=${entry.name} | 内容=${clip(
        entry.content,
        260
      )}`
  );
  const characterLines = characters.slice(0, 20).map(
    (character) =>
      `- id=${character.id} | 姓名=${character.name} | 身份=${
        character.role
      } | 性格=${clip(character.personality, 160)} | 背景=${clip(
        character.background,
        180
      )} | 关系=${clip(character.relationships, 160)} | 弧光=${clip(
        character.arc,
        140
      )}`
  );
  const volumeLines = volumes.map(
    (volume, index) =>
      `- id=${volume.id} | 第${index + 1}卷 | ${volume.title} | ${clip(
        volume.summary,
        180
      )}`
  );
  const chapterLines = chapters.slice(0, 80).map((chapter, index) => {
    const volume = volumes.find((item) => item.id === chapter.volume_id);
    return `- id=${chapter.id} | ${index + 1}. ${chapter.title} | 卷=${
      volume?.title || "未分卷"
    } | 状态=${chapter.status} | 大纲=${clip(chapter.summary, 200)}`;
  });
  const factLines = facts.slice(0, 40).map(
    (fact) => `- 【${fact.category}】${clip(fact.statement, 180)}`
  );
  const threadLines = threads.slice(0, 30).map(
    (thread) =>
      `- ${thread.name}【${thread.status}】${clip(thread.notes, 160)}`
  );

  const context = [
    `【作品】${project.title}${project.genre ? ` · ${project.genre}` : ""}`,
    entryLines.length
      ? `【现有世界观】\n${entryLines.join("\n")}`
      : "【现有世界观】\n（空）",
    characterLines.length
      ? `【现有人物】\n${characterLines.join("\n")}`
      : "【现有人物】\n（空）",
    volumeLines.length
      ? `【现有分卷】\n${volumeLines.join("\n")}`
      : "【现有分卷】\n（空）",
    chapterLines.length
      ? `【现有章节】\n${chapterLines.join("\n")}`
      : "【现有章节】\n（空）",
    factLines.length
      ? `【现有确认事实】\n${factLines.join("\n")}`
      : "【现有确认事实】\n（空）",
    threadLines.length
      ? `【现有剧情线】\n${threadLines.join("\n")}`
      : "【现有剧情线】\n（空）",
  ].join("\n\n");

  const history = input.history
    .filter(
      (message) =>
        (message.role === "user" || message.role === "assistant") &&
        message.content?.trim()
    )
    .slice(-16)
    .map((message) => ({
      role: message.role as "user" | "assistant",
      content: clip(message.content, 4000),
    }));

  const system = `你是一位小说项目变更整理编辑，正在把作者与故事顾问的讨论整理成结构化变更提案。
规则：
- 只提取作者明确同意、明确要求，或双方已经达成一致的结论。
- 不要提取被否决的方案、假设性讨论、备选方向，除非作者明确说“采用这个”。
- 优先更新现有条目（update），避免重复创建；update 必须带现有列表中的 id。
- create 不要带 id。update 只填写需要修改的字段；不确定的字段留空字符串。
- 世界观 content、章节 summary、卷 summary 用简洁中文，避免空话。
- 不要编造讨论中没有出现的内容。
- 如果没有确定变更，数组留空。
- 只输出一个 JSON 对象，不要输出 Markdown 或解释。

JSON 结构：
{
  "summary": "80 字内说明这次整理出了什么",
  "entries": [
    { "action": "create|update", "id": "update 时必填", "category": "世界观|地点|势力|物品|规则|历史|其他", "name": "", "content": "", "tags": "", "reason": "讨论中对应的结论" }
  ],
  "characters": [
    { "action": "create|update", "id": "update 时必填", "name": "", "role": "", "gender": "", "age": "", "personality": "", "appearance": "", "background": "", "relationships": "", "arc": "", "reason": "" }
  ],
  "volumes": [
    { "action": "create|update", "id": "update 时必填", "title": "", "summary": "", "reason": "" }
  ],
  "chapters": [
    { "action": "create|update", "id": "update 时必填", "volume_id": "可空", "volumeTitle": "", "title": "", "summary": "", "reason": "" }
  ],
  "facts": [
    { "action": "create", "category": "世界规则|人物|地点|势力|物品|历史|其他", "statement": "", "quote": "", "reason": "" }
  ],
  "threads": [
    { "action": "create", "name": "", "status": "open|advanced|resolved", "plannedPayoff": "", "notes": "", "reason": "" }
  ]
}`;

  const user = `${context}

【讨论记录】
${
  history
    .map(
      (message) =>
        `${message.role === "user" ? "作者" : "顾问"}：${message.content}`
    )
    .join("\n\n") || "（暂无讨论）"
}

请只整理作者已经确认、可以直接落入项目的变更。`;

  return {
    system,
    messages: [
      { role: "system", content: system },
      { role: "user", content: user },
    ],
  };
}
