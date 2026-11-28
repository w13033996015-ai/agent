import { ensureAgentWorker } from "@/lib/agent-runner";
import {
  clearEvalVariantResult,
  getAgentRun,
  getEvalExperimentDetail,
  getEvalVariant,
  resetAgentRunFromStep,
} from "@/lib/db";
import { fail, jsonError, ok } from "@/lib/http";

type Params = { params: Promise<{ id: string }> };

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(_req: Request, { params }: Params) {
  try {
    const { id } = await params;
    const variant = getEvalVariant(id);
    if (!variant) return fail("评测方案不存在。", 404);
    if (!variant.agent_run_id) {
      return fail("这个方案没有关联的后台任务，不能重跑。");
    }
    const run = getAgentRun(variant.agent_run_id);
    if (!run) return fail("评测任务不存在。", 404);
    if (run.status === "queued" || run.status === "running") {
      return fail("方案正在执行，请等待或先取消。");
    }

    clearEvalVariantResult(variant.id);
    resetAgentRunFromStep(run.id, "restore");
    ensureAgentWorker();
    return ok(getEvalExperimentDetail(variant.experiment_id));
  } catch (error) {
    return jsonError(error, "重跑评测方案失败。");
  }
}
