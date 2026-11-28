import {
  deleteEvalExperiment,
  getEvalExperimentDetail,
} from "@/lib/db";
import { fail, jsonError, ok } from "@/lib/http";

type Params = { params: Promise<{ id: string }> };

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(_req: Request, { params }: Params) {
  try {
    const { id } = await params;
    const experiment = getEvalExperimentDetail(id);
    if (!experiment) return fail("评测实验不存在。", 404);
    return ok(experiment);
  } catch (error) {
    return jsonError(error, "读取评测实验失败。");
  }
}

export async function DELETE(_req: Request, { params }: Params) {
  try {
    const { id } = await params;
    if (!getEvalExperimentDetail(id)) {
      return fail("评测实验不存在。", 404);
    }
    deleteEvalExperiment(id);
    return ok({ deleted: true });
  } catch (error) {
    return jsonError(error, "删除评测实验失败。");
  }
}
