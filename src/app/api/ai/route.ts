import {
  chatOnce,
  ChatMessage,
  extractJson,
  safeText,
  streamChat,
} from "@/lib/ai";
import { getAIConfig, getChapter, getProject, getRevision } from "@/lib/db";
import { fail, jsonError, ok, readBody, str } from "@/lib/http";
import {
  buildMessages,
  buildRevisionMessages,
} from "@/lib/prompts";
import { ENTRY_CATEGORIES } from "@/lib/types";

const TASKS = [
  "write",
  "continue",
  "polish",
  "summary",
  "chat",
  "book_chat",
  "revision_chat",
  "custom",
  "outline",
  "characters",
  "world",
] as const;

type Task = (typeof TASKS)[number];

type OutlineVolume = {
  title: string;
  summary: string;
  chapters: Array<{ title: string; summary: string }>;
};

function normalizeOutline(raw: unknown): OutlineVolume[] {
  const data = raw as {
    volumes?: unknown;
    volume?: unknown;
    chapters?: unknown;
  };
  const list = Array.isArray(data?.volumes)
    ? data.volumes
    : Array.isArray(data?.volume)
      ? data.volume
      : [];

  const volumes: OutlineVolume[] = [];
  for (const item of list.slice(0, 12)) {
    const vol = item as Record<string, unknown>;
    const chaptersRaw = Array.isArray(vol?.chapters) ? vol.chapters : [];
    const chapters = chaptersRaw
      .slice(0, 40)
      .map((c) => {
        const chap = c as Record<string, unknown>;
        return {
          title: safeText(chap.title, 120),
          summary: safeText(chap.summary, 1200),
        };
      })
      .filter((c) => c.title);
    if (!chapters.length) continue;
    volumes.push({
      title: safeText(vol.title, 80) || `第${volumes.length + 1}卷`,
      summary: safeText(vol.summary, 500),
      chapters,
    });
  }

  // 兼容模型直接返回章节数组的情况
  if (!volumes.length && Array.isArray(data?.chapters)) {
    const chapters = (data.chapters as Array<Record<string, unknown>>)
      .slice(0, 60)
      .map((c) => ({
        title: safeText(c.title, 120),
        summary: safeText(c.summary, 1200),
      }))
      .filter((c) => c.title);
    if (chapters.length) {
      volumes.push({
        title: "第一卷",
        summary: "",
        chapters,
      });
    }
  }

  return volumes;
}

export async function POST(req: Request) {
  try {
    const body = await readBody<{
      task?: string;
      projectId?: string;
      chapterId?: string;
      revisionId?: string;
      content?: string;
      instruction?: string;
      chapterCount?: number;
      history?: ChatMessage[];
    }>(req);

    const task = str(body.task) as Task;
    if (!TASKS.includes(task)) return fail("未知的 AI 任务类型。");

    const projectId = str(body.projectId);
    if (!projectId || !getProject(projectId)) {
      return fail("作品不存在。", 404);
    }

    const chapterId = str(body.chapterId) || undefined;
    if (chapterId) {
      const chapter = getChapter(chapterId);
      if (!chapter || chapter.project_id !== projectId) {
        return fail("章节不存在。", 404);
      }
    }

    const config = getAIConfig();
    if (!config.apiKey) {
      return fail("尚未配置模型，请先前往「设置」填写 API Key。", 400);
    }

    if (task === "revision_chat") {
      const revisionId = str(body.revisionId);
      if (!revisionId) return fail("缺少修订批注。", 400);
      const revision = getRevision(revisionId);
      if (!revision || revision.project_id !== projectId) {
        return fail("修订批注不存在。", 404);
      }
      const { messages: revisionMessages } = buildRevisionMessages({
        revisionId,
        projectId,
        content: body.content,
      });
      const stream = await streamChat(config, revisionMessages, {
        sessionId: projectId,
      });
      return new Response(stream, {
        headers: {
          "Content-Type": "text/plain; charset=utf-8",
          "Cache-Control": "no-cache, no-transform",
          "X-Accel-Buffering": "no",
        },
      });
    }

    const history = Array.isArray(body.history)
      ? body.history
          .filter(
            (m) =>
              m &&
              (m.role === "user" || m.role === "assistant") &&
              typeof m.content === "string" &&
              m.content.trim()
          )
          .slice(-12)
          .map((m) => ({
            role: m.role,
            content: m.content.slice(0, 8000),
          }))
      : undefined;

    const { messages } = buildMessages({
      projectId,
      task,
      chapterId,
      content: body.content,
      instruction: body.instruction,
      chapterCount: body.chapterCount,
      history,
    });

    if (task === "outline" || task === "characters" || task === "world") {
      const text = await chatOnce(config, messages, {
        json: true,
        temperature: task === "outline" ? 0.7 : 0.8,
        maxTokens: task === "outline" ? 8192 : config.maxTokens,
        sessionId: projectId,
      });
      const parsed = extractJson<unknown>(text);

      if (task === "outline") {
        const volumes = normalizeOutline(parsed);
        if (!volumes.length) {
          return fail("模型没有生成有效的大纲，请重试或补充创作要求。", 502);
        }
        return ok({ data: { volumes } });
      }

      if (task === "characters") {
        const raw = parsed as { characters?: unknown };
        const list = Array.isArray(raw?.characters) ? raw.characters : [];
        const characters = list
          .slice(0, 16)
          .map((item) => {
            const c = item as Record<string, unknown>;
            return {
              name: safeText(c.name, 60),
              role: safeText(c.role, 40),
              gender: safeText(c.gender, 20),
              age: safeText(c.age, 40),
              personality: safeText(c.personality, 500),
              appearance: safeText(c.appearance, 500),
              background: safeText(c.background, 800),
              relationships: safeText(c.relationships, 800),
              arc: safeText(c.arc, 500),
            };
          })
          .filter((c) => c.name);
        if (!characters.length) {
          return fail("模型没有生成有效的角色，请重试。", 502);
        }
        return ok({ data: { characters } });
      }

      const raw = parsed as { entries?: unknown };
      const list = Array.isArray(raw?.entries) ? raw.entries : [];
      const entries = list
        .slice(0, 20)
        .map((item) => {
          const e = item as Record<string, unknown>;
          const category = safeText(e.category, 20);
          return {
            category: (ENTRY_CATEGORIES as readonly string[]).includes(category)
              ? category
              : "其他",
            name: safeText(e.name, 80),
            content: safeText(e.content, 1200),
            tags: safeText(e.tags, 120),
          };
        })
        .filter((e) => e.name);
      if (!entries.length) {
        return fail("模型没有生成有效的设定，请重试。", 502);
      }
      return ok({ data: { entries } });
    }

    const stream = await streamChat(config, messages, {
      sessionId: projectId,
    });

    return new Response(stream, {
      headers: {
        "Content-Type": "text/plain; charset=utf-8",
        "Cache-Control": "no-cache, no-transform",
        "X-Accel-Buffering": "no",
      },
    });
  } catch (error) {
    return jsonError(error, "AI 生成失败，请稍后重试。");
  }
}
