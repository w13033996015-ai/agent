import { agentStepSeeds } from "@/lib/agent-pipeline";
import { ensureAgentWorker } from "@/lib/agent-runner";
import {
  createAgentRun,
  getAIConfig,
  getChapter,
  getProject,
  getProjectUsage,
  listAgentRuns,
} from "@/lib/db";
import { fail, jsonError, ok, readBody, str } from "@/lib/http";

type Params = { params: Promise<{ id: string }> };

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(_req: Request, { params }: Params) {
  try {
    const { id } = await params;
    if (!getProject(id)) return fail("作品不存在。", 404);
    ensureAgentWorker();
    return ok({ runs: listAgentRuns(id, 12), usage: getProjectUsage(id) });
  } catch (error) {
    return jsonError(error, "读取自动写作任务失败。");
  }
}

export async function POST(req: Request, { params }: Params) {
  try {
    const { id } = await params;
    const project = getProject(id);
    if (!project) return fail("作品不存在。", 404);

    const body = await readBody(req);
    const chapterId = str(body.chapterId).trim();
    const chapter = chapterId ? getChapter(chapterId) : undefined;
    if (!chapter || chapter.project_id !== project.id) {
      return fail("请选择本书中的章节。");
    }

    const config = getAIConfig();
    if (!config.apiKey) {
      return fail("尚未配置模型，请先前往「设置」填写 API Key。", 400);
    }

    const mode = body.mode === "review" ? "review" : "full";
    const overwrite = Boolean(body.overwrite);
    const annotate = body.annotate !== false;

    if (mode === "full" && chapter.status === "done") {
      return fail(
        "本章已完稿，自动写作模式不能直接重写。请先把章节状态改回草稿，或改用「只审稿」。"
      );
    }
    if (mode === "full" && chapter.content.trim() && !overwrite) {
      return fail("本章已有正文。如需让自动写作重写，请勾选「覆盖现有草稿」。");
    }
    if (mode === "review" && !chapter.content.trim()) {
      return fail("本章还没有正文，无法只审稿。");
    }

    const active = listAgentRuns(project.id, 50).find(
      (run) =>
        run.chapter_id === chapter.id &&
        ["queued", "running", "paused"].includes(run.status)
    );
    if (active) {
      return fail("本章已有一个自动写作任务在排队、执行或暂停，请先处理它。");
    }

    const steps = agentStepSeeds(mode, annotate);
    const run = createAgentRun({
      projectId: project.id,
      chapterId: chapter.id,
      mode,
      options: { overwrite, annotate },
      steps,
    });
    ensureAgentWorker();
    return ok(run, { status: 201 });
  } catch (error) {
    return jsonError(error, "启动自动写作任务失败。");
  }
}
