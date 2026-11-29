import { agentStepSeeds } from "@/lib/agent-pipeline";
import { ensureAgentWorker } from "@/lib/agent-runner";
import {
  createAgentRun,
  createEvalExperiment,
  createVersion,
  deleteAgentRun,
  deleteEvalExperiment,
  getAIConfig,
  getChapter,
  getEvalExperimentDetail,
  getProject,
  getUsageBreakdown,
  listAgentRuns,
  listAllEvalExperiments,
  listEvalBatches,
  updateAgentRun,
  updateEvalVariant,
} from "@/lib/db";
import { summarizePromptVersions } from "@/lib/eval-aggregate";
import { fail, jsonError, ok, readBody, str } from "@/lib/http";

type Params = { params: Promise<{ id: string }> };

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(_req: Request, { params }: Params) {
  try {
    const { id } = await params;
    if (!getProject(id)) return fail("作品不存在。", 404);
    const all = listAllEvalExperiments(id, 50);
    return ok({
      experiments: all
        .filter((experiment) => !experiment.batch_id)
        .slice(0, 10),
      batches: listEvalBatches(id, 5),
      promptVersions: summarizePromptVersions(all),
      usage: getUsageBreakdown(id),
    });
  } catch (error) {
    return jsonError(error, "读取评测数据失败。");
  }
}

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
    const chapterId = str(body.chapterId).trim();
    const chapter = chapterId ? getChapter(chapterId) : undefined;
    if (!chapter || chapter.project_id !== project.id) {
      return fail("请选择本书中的章节。");
    }
    if (chapter.status === "done") {
      return fail("本章已完稿，不能直接做生成评测。请先把状态改回草稿。");
    }

    const active = listAgentRuns(project.id, 50).find(
      (run) =>
        run.chapter_id === chapter.id &&
        ["queued", "running", "paused"].includes(run.status)
    );
    if (active) {
      return fail("本章还有自动写作或评测任务在排队、执行或暂停，请先处理它。");
    }

    const rawVariants = Array.isArray(body.variants) ? body.variants : [];
    const variants = rawVariants.slice(0, 4).map((raw, index) => {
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
    if (!variants.length) {
      return fail("请至少添加一个评测方案。");
    }

    const name =
      str(body.name).trim().slice(0, 100) ||
      `${chapter.title} · 评测 ${new Date().toLocaleDateString("zh-CN")}`;
    const promptVersion = str(body.promptVersion).trim().slice(0, 80);
    const notes = str(body.notes).trim().slice(0, 2000);

    if (chapter.content.trim()) {
      createVersion(chapter.id, "评测实验开始前快照");
    }

    const experiment = createEvalExperiment({
      projectId: project.id,
      chapterId: chapter.id,
      name,
      promptVersion,
      notes,
      baselineContent: chapter.content,
      baselineStatus: chapter.status,
      baselineCanonAt: chapter.canon_at || null,
      variants,
    });

    const runIds: string[] = [];
    try {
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
        deleteEvalExperiment(experiment.id);
      } catch {
        // ignore cleanup failure
      }
      throw error;
    }

    return ok(getEvalExperimentDetail(experiment.id), { status: 201 });
  } catch (error) {
    return jsonError(error, "创建评测实验失败。");
  }
}
