import { agentStepSeeds } from "@/lib/agent-pipeline";
import { ensureAgentWorker } from "@/lib/agent-runner";
import {
  createAgentRun,
  createEvalBatch,
  createEvalExperiment,
  createVersion,
  deleteAgentRun,
  deleteEvalBatch,
  getAIConfig,
  getChapter,
  getEvalBatchDetail,
  getProject,
  listAgentRuns,
  updateAgentRun,
  updateEvalVariant,
} from "@/lib/db";
import { fail, jsonError, ok, readBody, str } from "@/lib/http";

type Params = { params: Promise<{ id: string }> };

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(req: Request, { params }: Params) {
  try {
    const { id } = await params;
    const project = getProject(id);
    if (!project) return fail("作品不存在。", 404);

    const config = getAIConfig();
    if (!config.apiKey) {
      return fail("尚未配置模型，请先前往「设置」填写 API Key。", 400);
    }

    const body = await readBody(req);
    const rawChapterIds = Array.isArray(body.chapterIds)
      ? body.chapterIds
      : [];
    const chapterIds = [...new Set(rawChapterIds.map((value) => str(value)))]
      .filter(Boolean)
      .slice(0, 8);
    if (!chapterIds.length) {
      return fail("请至少选择一个章节。");
    }

    const chapters = chapterIds.map((chapterId) => getChapter(chapterId));
    for (const chapter of chapters) {
      if (!chapter || chapter.project_id !== project.id) {
        return fail("评测集中包含不属于本书的章节。");
      }
      if (chapter.status === "done") {
        return fail(`《${chapter.title}》已完稿，请先改回草稿再评测。`);
      }
    }

    const active = listAgentRuns(project.id, 50).find(
      (run) =>
        chapterIds.includes(run.chapter_id || "") &&
        ["queued", "running", "paused"].includes(run.status)
    );
    if (active) {
      return fail("评测集中有章节正在执行自动写作或评测任务，请先处理。");
    }

    const rawVariants = Array.isArray(body.variants) ? body.variants : [];
    const variantConfigs = rawVariants.slice(0, 4).map((raw, index) => {
      const item = raw as Record<string, unknown>;
      return {
        label: str(item.label).trim().slice(0, 60) || `方案 ${index + 1}`,
        model: str(item.model).trim() || config.model,
        reviewModel:
          str(item.reviewModel).trim() ||
          config.reviewModel ||
          config.model,
        reviewThinking: item.reviewThinking === true,
      };
    });
    if (!variantConfigs.length) {
      return fail("请至少添加一个评测方案。");
    }

    const name =
      str(body.name).trim().slice(0, 100) ||
      `评测集 ${new Date().toLocaleDateString("zh-CN")}`;
    const promptVersion = str(body.promptVersion).trim().slice(0, 80);
    const notes = str(body.notes).trim().slice(0, 2000);

    const batch = createEvalBatch({
      projectId: project.id,
      name,
      promptVersion,
      notes,
      chapterIds,
      variantConfigs,
    });

    const runIds: string[] = [];
    const created: string[] = [];
    try {
      for (const chapter of chapters) {
        if (!chapter) continue;
        if (chapter.content.trim()) {
          createVersion(chapter.id, "评测集开始前快照");
        }
        const experiment = createEvalExperiment({
          projectId: project.id,
          batchId: batch.id,
          chapterId: chapter.id,
          name: `${name} · ${chapter.title}`,
          promptVersion,
          notes,
          baselineContent: chapter.content,
          baselineStatus: chapter.status,
          baselineCanonAt: chapter.canon_at || null,
          variants: variantConfigs,
        });
        created.push(experiment.id);

        for (const variant of experiment.variants) {
          const run = createAgentRun({
            projectId: project.id,
            chapterId: chapter.id,
            mode: "eval",
            options: {
              overwrite: true,
              annotate: false,
              evalVariantId: variant.id,
              model: variant.model,
              reviewModel: variant.review_model,
              reviewThinking: variant.review_thinking,
              writingThinking: variant.review_thinking,
            },
            steps: agentStepSeeds("eval", false),
          });
          updateEvalVariant(variant.id, { agent_run_id: run.id });
          runIds.push(run.id);
        }
      }
      ensureAgentWorker();
    } catch (error) {
      for (const runId of runIds) {
        try {
          updateAgentRun(runId, { status: "cancelled" });
          deleteAgentRun(runId);
        } catch {
          // ignore cleanup failure
        }
      }
      try {
        deleteEvalBatch(batch.id);
      } catch {
        // ignore cleanup failure
      }
      throw error;
    }

    return ok(getEvalBatchDetail(batch.id), { status: 201 });
  } catch (error) {
    return jsonError(error, "创建多章评测集失败。");
  }
}
