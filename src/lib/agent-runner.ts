import {
  AIUsage,
  chatOnceDetailed,
  extractJson,
} from "./ai";
import {
  normalizeRevisionCategory,
  stripChapterHeading,
} from "./agent-pipeline";
import { normalizeContinuityResult } from "./continuity";
import { computeEvalMetrics } from "./eval-metrics";
import {
  AgentRun,
  ContinuityResult,
  Revision,
} from "./types";
import {
  claimNextAgentRun,
  createRevision,
  createVersion,
  deleteAgentRunRevisions,
  getAIConfig,
  getAgentRun,
  getChapter,
  getEvalVariantContext,
  getProject,
  getReviewConfig,
  hasQueuedAgentRuns,
  listAgentSteps,
  listPlotThreads,
  recordAiUsage,
  recoverInterruptedAgentRuns,
  restoreChapterSnapshot,
  updateAgentRun,
  updateAgentStep,
  updateChapter,
  updateEvalVariant,
} from "./db";
import {
  buildContinuityReviewMessages,
  buildDirectorPlanMessages,
  buildMessages,
} from "./prompts";

type StepResult = {
  output: string;
  data?: Record<string, unknown>;
  model?: string;
  usage?: AIUsage;
};

type WorkerState = {
  running: boolean;
  recovered: boolean;
};

const globalForAgent = globalThis as unknown as {
  __novalAgentWorker?: WorkerState;
};

function workerState(): WorkerState {
  if (!globalForAgent.__novalAgentWorker) {
    globalForAgent.__novalAgentWorker = { running: false, recovered: false };
  }
  return globalForAgent.__novalAgentWorker;
}

function writingConfigForRun(run: AgentRun) {
  const config = getAIConfig();
  const model = run.options.model?.trim();
  return model ? { ...config, model } : config;
}

function reviewConfigForRun(run: AgentRun) {
  const config = getReviewConfig();
  const model = run.options.reviewModel?.trim() || config.model;
  const thinking =
    typeof run.options.reviewThinking === "boolean"
      ? run.options.reviewThinking
      : config.reviewThinking;
  return { ...config, model, reviewThinking: thinking };
}

export function restoreEvalBaseline(runId: string) {
  const run = getAgentRun(runId);
  if (!run || run.mode !== "eval" || !run.options.evalVariantId) return;
  const context = getEvalVariantContext(run.options.evalVariantId);
  if (!context?.chapter_id) return;
  restoreChapterSnapshot(context.chapter_id, {
    content: context.baseline_content,
    status: context.baseline_status,
    canon_at: context.baseline_canon_at,
  });
}

export function ensureAgentWorker() {
  const state = workerState();
  if (state.running) return;
  state.running = true;

  if (!state.recovered) {
    state.recovered = true;
    try {
      recoverInterruptedAgentRuns();
    } catch (error) {
      console.error("[agent] recovery failed", error);
    }
  }

  void workerLoop()
    .catch((error) => {
      console.error("[agent] worker stopped unexpectedly", error);
    })
    .finally(() => {
      state.running = false;
      if (hasQueuedAgentRuns()) {
        setTimeout(() => ensureAgentWorker(), 120);
      }
    });
}

async function workerLoop() {
  while (true) {
    const run = claimNextAgentRun();
    if (!run) return;
    console.log(`[agent] run ${run.id} started (${run.mode})`);
    await executeRun(run.id);
    console.log(`[agent] run ${run.id} settled`);
  }
}

async function executeRun(runId: string) {
  let run = getAgentRun(runId);
  if (!run || run.status !== "running") {
    if (run?.mode === "eval" && run.status === "cancelled") {
      restoreEvalBaseline(runId);
    }
    return;
  }

  const steps = listAgentSteps(runId);
  for (const step of steps) {
    run = getAgentRun(runId);
    if (!run || run.status !== "running") {
      if (run?.mode === "eval" && run.status === "cancelled") {
        restoreEvalBaseline(runId);
      }
      return;
    }
    if (step.status === "completed" || step.status === "skipped") continue;

    const startedAt = Date.now();
    updateAgentStep(step.id, {
      status: "running",
      started_at: new Date().toISOString(),
      finished_at: null,
      error: "",
    });
    updateAgentRun(runId, { current_step: step.step_key });

    try {
      const result = await executeStep(run, step.step_key);
      updateAgentStep(step.id, {
        status: "completed",
        output: result.output || "",
        data: result.data || {},
        model: result.model || "",
        prompt_tokens: result.usage?.promptTokens || 0,
        completion_tokens: result.usage?.completionTokens || 0,
        cost: result.usage?.cost || 0,
        duration_ms: Date.now() - startedAt,
        finished_at: new Date().toISOString(),
      });
    } catch (error) {
      const message =
        error instanceof Error && error.message
          ? error.message.slice(0, 3000)
          : "执行步骤失败。";
      console.error(`[agent] step ${step.step_key} failed`, error);
      const current = getAgentRun(runId);
      const keepStatus =
        current?.status === "paused" || current?.status === "cancelled"
          ? current.status
          : null;
      updateAgentStep(step.id, {
        status: keepStatus ? "pending" : "failed",
        error: message,
        duration_ms: Date.now() - startedAt,
        finished_at: keepStatus ? null : new Date().toISOString(),
      });
      updateAgentRun(runId, {
        status: keepStatus || "failed",
        error: message,
        finished_at:
          keepStatus === "paused" ? null : new Date().toISOString(),
        current_step: step.step_key,
      });
      if (run.mode === "eval" && keepStatus !== "paused") {
        try {
          restoreEvalBaseline(runId);
        } catch (restoreError) {
          console.error("[agent] eval baseline restore failed", restoreError);
        }
      }
      return;
    }
  }

  const latest = getAgentRun(runId);
  if (latest?.status === "running") {
    updateAgentRun(runId, {
      status: "completed",
      error: "",
      current_step: "",
      finished_at: new Date().toISOString(),
    });
  }
}

function requireChapter(run: AgentRun) {
  if (!getProject(run.project_id)) {
    throw new Error("作品已被移入回收站或删除，任务已停止。");
  }
  if (!run.chapter_id) throw new Error("任务没有关联章节。");
  const chapter = getChapter(run.chapter_id);
  if (!chapter || chapter.project_id !== run.project_id) {
    throw new Error("章节不存在或已被删除。");
  }
  return chapter;
}

async function executeStep(
  run: AgentRun,
  stepKey: string
): Promise<StepResult> {
  switch (stepKey) {
    case "restore":
      return runRestore(run);
    case "plan":
      return runPlan(run);
    case "write":
      return runWrite(run);
    case "review":
      return runReview(run);
    case "collect":
      return runCollect(run);
    case "annotate":
      return runAnnotate(run);
    default:
      throw new Error(`未知的执行步骤：${stepKey}`);
  }
}

async function runRestore(run: AgentRun): Promise<StepResult> {
  const variantId = run.options.evalVariantId;
  if (!variantId) throw new Error("评测任务缺少变体信息。");
  const context = getEvalVariantContext(variantId);
  if (!context?.chapter_id) throw new Error("评测实验或章节不存在。");
  const chapter = getChapter(context.chapter_id);
  if (!chapter || chapter.project_id !== context.project_id) {
    throw new Error("评测章节不存在或已被删除。");
  }
  if (chapter.status === "done") {
    throw new Error("本章已完稿，评测已停止。请先将状态改回草稿。");
  }
  restoreChapterSnapshot(chapter.id, {
    content: context.baseline_content,
    status: context.baseline_status,
    canon_at: context.baseline_canon_at,
  });
  const words = context.baseline_content.replace(/\s/g, "").length;
  return {
    output: words
      ? `已恢复评测基线（${words} 字），开始生成新版本。`
      : "已恢复为空章节基线，开始生成新版本。",
    model: "本地评测",
    data: { baselineWords: words },
  };
}

async function runCollect(run: AgentRun): Promise<StepResult> {
  const variantId = run.options.evalVariantId;
  if (!variantId) throw new Error("评测任务缺少变体信息。");
  const context = getEvalVariantContext(variantId);
  if (!context?.chapter_id) throw new Error("评测实验或章节不存在。");
  const chapter = requireChapter(run);
  const steps = listAgentSteps(run.id);
  const writeStep = steps.find((step) => step.step_key === "write");
  const reviewStep = steps.find((step) => step.step_key === "review");
  const review = reviewStep?.data.result as ContinuityResult | undefined;

  const metrics = computeEvalMetrics({
    content: chapter.content,
    review,
    durationMs: steps.reduce((sum, step) => sum + step.duration_ms, 0),
    promptTokens: steps.reduce((sum, step) => sum + step.prompt_tokens, 0),
    completionTokens: steps.reduce(
      (sum, step) => sum + step.completion_tokens,
      0
    ),
    cost: steps.reduce((sum, step) => sum + step.cost, 0),
    model: writeStep?.model || "",
    reviewModel: reviewStep?.model || "",
    threads: listPlotThreads(run.project_id)
      .filter((thread) => thread.status !== "resolved")
      .map((thread) => thread.name),
  });

  updateEvalVariant(variantId, {
    generated_content: chapter.content,
    metrics,
  });

  restoreChapterSnapshot(chapter.id, {
    content: context.baseline_content,
    status: context.baseline_status,
    canon_at: context.baseline_canon_at,
  });

  return {
    output: `评测完成：${metrics.wordCount} 字，${metrics.issues} 条审稿问题，重复句 ${(
      metrics.repeatedSentenceRatio * 100
    ).toFixed(1)}%。`,
    model: writeStep?.model || "",
    data: { metrics },
  };
}

async function runPlan(run: AgentRun): Promise<StepResult> {
  const chapter = requireChapter(run);
  const config = writingConfigForRun(run);
  const { messages } = buildDirectorPlanMessages({
    projectId: run.project_id,
    chapterId: chapter.id,
    content: chapter.content,
  });
  const result = await chatOnceDetailed(config, messages, {
    temperature: 0.5,
    maxTokens: 8192,
    sessionId: chapter.project_id,
    disableThinking:
      run.mode === "eval" ? !run.options.writingThinking : false,
  });
  recordAiUsage({
    projectId: run.project_id,
    chapterId: chapter.id,
    kind: "director_plan",
    model: config.model,
    promptTokens: result.usage.promptTokens,
    completionTokens: result.usage.completionTokens,
    cost: result.usage.cost,
    durationMs: result.durationMs,
  });
  return {
    output: result.text,
    model: config.model,
    usage: result.usage,
    data: { chapterTitle: chapter.title },
  };
}

async function runWrite(run: AgentRun): Promise<StepResult> {
  const chapter = requireChapter(run);
  if (chapter.status === "done") {
    throw new Error("本章已完稿，自动写作模式不能直接重写。请先把状态改为草稿。");
  }
  const existing = chapter.content.trim();
  if (existing && !run.options.overwrite) {
    throw new Error("本章已有正文。如需重写，请在启动时勾选「覆盖现有草稿」。");
  }

  const plan = listAgentSteps(run.id).find(
    (step) => step.step_key === "plan"
  )?.output;
  const instruction = plan
    ? `【自动写作的本章拍摄计划】\n${plan}\n\n请严格按这份计划写出本章完整正文，同时遵守本章大纲与设定事实库。`
    : "请严格按本章大纲与设定事实库，写出本章完整正文。";

  const config = writingConfigForRun(run);
  const { messages } = buildMessages({
    projectId: run.project_id,
    chapterId: chapter.id,
    task: "write",
    instruction,
  });
  const result = await chatOnceDetailed(config, messages, {
    temperature: config.temperature,
    maxTokens:
      run.mode === "eval"
        ? 16384
        : Math.min(Math.max(config.maxTokens, 8192), 16384),
    sessionId: chapter.project_id,
    disableThinking:
      run.mode === "eval" ? !run.options.writingThinking : false,
  });
  const content = stripChapterHeading(result.text);
  if (content.length < 200) {
    throw new Error("模型返回的正文过短，已停止任务，避免覆盖原稿。");
  }

  if (existing && run.mode !== "eval") {
    createVersion(chapter.id, "自动写作模式自动重写前快照");
  }
  updateChapter(chapter.id, { content, status: "drafting" });

  recordAiUsage({
    projectId: run.project_id,
    chapterId: chapter.id,
    kind: "director_write",
    model: config.model,
    promptTokens: result.usage.promptTokens,
    completionTokens: result.usage.completionTokens,
    cost: result.usage.cost,
    durationMs: result.durationMs,
  });

  return {
    output: content,
    model: config.model,
    usage: result.usage,
    data: {
      wordCount: content.replace(/\s/g, "").length,
      overwritten: Boolean(existing),
    },
  };
}

async function runReview(run: AgentRun): Promise<StepResult> {
  const chapter = requireChapter(run);
  const content = chapter.content.trim();
  if (!content) throw new Error("本章没有正文，无法审稿。");

  const config = reviewConfigForRun(run);
  const { messages } = buildContinuityReviewMessages({
    projectId: run.project_id,
    chapterId: chapter.id,
    content,
  });
  const result = await chatOnceDetailed(config, messages, {
    json: true,
    temperature: 0.3,
    maxTokens: 16384,
    sessionId: chapter.project_id,
    disableThinking: !config.reviewThinking,
  });
  const parsed = extractJson<Record<string, unknown>>(result.text);
  const review = normalizeContinuityResult(parsed, content);

  recordAiUsage({
    projectId: run.project_id,
    chapterId: chapter.id,
    kind: "director_review",
    model: config.model,
    promptTokens: result.usage.promptTokens,
    completionTokens: result.usage.completionTokens,
    cost: result.usage.cost,
    durationMs: result.durationMs,
  });

  return {
    output: review.summary || "审稿完成。",
    model: config.model,
    usage: result.usage,
    data: { result: review },
  };
}

const SEVERITY_LABEL: Record<string, string> = {
  blocking: "高",
  warning: "中",
  info: "提示",
};

async function runAnnotate(run: AgentRun): Promise<StepResult> {
  const chapter = requireChapter(run);
  const reviewStep = listAgentSteps(run.id).find(
    (step) => step.step_key === "review"
  );
  const review = reviewStep?.data.result as ContinuityResult | undefined;
  if (!review || !Array.isArray(review.issues)) {
    throw new Error("找不到上一步的审稿结果，无法生成修订批注。");
  }

  if (chapter.status === "done") {
    return {
      output: "本章已完稿，未自动生成修订批注。需要修改请先把状态改回草稿。",
      model: "本地整理",
      data: { created: 0, skipped: review.issues.length, reason: "done" },
    };
  }

  deleteAgentRunRevisions(run.id);
  const content = chapter.content;
  const created: Revision[] = [];
  const actionable = review.issues.filter(
    (issue) => issue.severity !== "info"
  );
  const skippedInfo = review.issues.length - actionable.length;

  for (const issue of actionable.slice(0, 8)) {
    const quote = issue.quote && content.includes(issue.quote) ? issue.quote : "";
    const offset = quote ? content.indexOf(quote) : -1;
    const noteParts = [
      `【自动写作审稿 · ${SEVERITY_LABEL[issue.severity] || "中"}】${
        issue.issue
      }`,
    ];
    if (issue.evidence) noteParts.push(`依据：${issue.evidence}`);
    if (issue.suggestion) noteParts.push(`建议：${issue.suggestion}`);
    const revision = createRevision({
      projectId: run.project_id,
      chapterId: chapter.id,
      target: "content",
      quote,
      note: noteParts.join("\n").slice(0, 2000),
      category: normalizeRevisionCategory(issue.category),
      startOffset: offset >= 0 ? offset : null,
      endOffset: offset >= 0 ? offset + quote.length : null,
      agentRunId: run.id,
    });
    created.push(revision);
  }

  return {
    output: created.length
      ? `已生成 ${created.length} 条修订批注，等待作者处理。`
      : "没有需要转成批注的问题。",
    model: "本地整理",
    data: {
      created: created.length,
      revisionIds: created.map((revision) => revision.id),
      skippedInfo,
    },
  };
}
