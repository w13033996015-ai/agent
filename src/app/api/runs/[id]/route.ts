import { ensureAgentWorker, restoreEvalBaseline } from "@/lib/agent-runner";
import {
  deleteAgentRun,
  getAgentRun,
  getAgentRunDetail,
  resetAgentRunFromStep,
  updateAgentRun,
} from "@/lib/db";
import { fail, jsonError, ok, readBody, str } from "@/lib/http";

type Params = { params: Promise<{ id: string }> };

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(_req: Request, { params }: Params) {
  try {
    const { id } = await params;
    const run = getAgentRunDetail(id);
    if (!run) return fail("自动写作任务不存在。", 404);
    ensureAgentWorker();
    return ok(run);
  } catch (error) {
    return jsonError(error, "读取自动写作任务失败。");
  }
}

export async function PATCH(req: Request, { params }: Params) {
  try {
    const { id } = await params;
    const run = getAgentRun(id);
    if (!run) return fail("自动写作任务不存在。", 404);

    const body = await readBody(req);
    const action = str(body.action).trim();

    if (action === "pause") {
      if (run.status !== "queued" && run.status !== "running") {
        return fail("当前状态不能暂停。");
      }
      updateAgentRun(id, {
        status: "paused",
        error:
          run.status === "running"
            ? "已请求暂停，将在当前步骤结束后停下。"
            : "",
      });
    } else if (action === "resume") {
      if (run.status !== "paused") {
        return fail("只有已暂停的任务可以继续。");
      }
      updateAgentRun(id, {
        status: "queued",
        error: "",
        finished_at: null,
      });
      ensureAgentWorker();
    } else if (action === "cancel") {
      if (!["queued", "running", "paused"].includes(run.status)) {
        return fail("当前状态不能取消。");
      }
      updateAgentRun(id, {
        status: "cancelled",
        error:
          run.status === "running"
            ? "已请求取消，当前步骤结束后停止。"
            : "",
        finished_at: new Date().toISOString(),
      });
      if (run.mode === "eval") {
        try {
          restoreEvalBaseline(id);
        } catch (restoreError) {
          console.error("[agent] eval baseline restore failed", restoreError);
        }
      }
    } else if (action === "retry") {
      if (run.status === "running" || run.status === "queued") {
        return fail("任务正在执行，请先暂停或取消。");
      }
      const stepKey = str(body.stepKey).trim() || undefined;
      resetAgentRunFromStep(id, stepKey);
      ensureAgentWorker();
    } else {
      return fail("未知操作。");
    }

    return ok(getAgentRunDetail(id));
  } catch (error) {
    return jsonError(error, "操作自动写作任务失败。");
  }
}

export async function DELETE(_req: Request, { params }: Params) {
  try {
    const { id } = await params;
    const run = getAgentRun(id);
    if (!run) return fail("自动写作任务不存在。", 404);
    deleteAgentRun(id);
    return ok({ deleted: true });
  } catch (error) {
    return jsonError(error, "删除自动写作任务失败。");
  }
}
