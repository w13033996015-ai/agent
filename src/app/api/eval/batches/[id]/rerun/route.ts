import { ensureAgentWorker } from "@/lib/agent-runner";
import {
  clearEvalVariantResult,
  getAgentRun,
  getEvalBatchDetail,
  resetAgentRunFromStep,
} from "@/lib/db";
import { fail, jsonError, ok } from "@/lib/http";

type Params = { params: Promise<{ id: string }> };

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(_req: Request, { params }: Params) {
  try {
    const { id } = await params;
    const batch = getEvalBatchDetail(id);
    if (!batch) return fail("评测集不存在。", 404);

    const variants = batch.experiments.flatMap(
      (experiment) => experiment.variants
    );
    if (
      variants.some(
        (variant) =>
          variant.run_status === "queued" ||
          variant.run_status === "running"
      )
    ) {
      return fail("评测集中还有方案正在执行，请等待或先取消。");
    }

    for (const variant of variants) {
      if (!variant.agent_run_id) continue;
      const run = getAgentRun(variant.agent_run_id);
      if (!run) continue;
      clearEvalVariantResult(variant.id);
      resetAgentRunFromStep(run.id, "restore");
    }
    ensureAgentWorker();
    return ok(getEvalBatchDetail(id));
  } catch (error) {
    return jsonError(error, "重跑评测集失败。");
  }
}
