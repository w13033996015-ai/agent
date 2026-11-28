import {
  deleteEvalBatch,
  getEvalBatchDetail,
} from "@/lib/db";
import { fail, jsonError, ok } from "@/lib/http";

type Params = { params: Promise<{ id: string }> };

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(_req: Request, { params }: Params) {
  try {
    const { id } = await params;
    const batch = getEvalBatchDetail(id);
    if (!batch) return fail("评测集不存在。", 404);
    return ok(batch);
  } catch (error) {
    return jsonError(error, "读取评测集失败。");
  }
}

export async function DELETE(_req: Request, { params }: Params) {
  try {
    const { id } = await params;
    if (!getEvalBatchDetail(id)) {
      return fail("评测集不存在。", 404);
    }
    deleteEvalBatch(id);
    return ok({ deleted: true });
  } catch (error) {
    return jsonError(error, "删除评测集失败。");
  }
}
