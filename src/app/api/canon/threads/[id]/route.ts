import { deletePlotThread, updatePlotThread } from "@/lib/db";
import { fail, jsonError, ok, readBody, str } from "@/lib/http";

type Params = { params: Promise<{ id: string }> };

export async function PATCH(req: Request, { params }: Params) {
  try {
    const { id } = await params;
    const body = await readBody(req);
    const patch: Record<string, string> = {};
    if (body.name !== undefined) {
      const name = str(body.name).trim();
      if (!name) return fail("剧情线名称不能为空。");
      patch.name = name.slice(0, 200);
    }
    if (body.status !== undefined) {
      const status = str(body.status);
      if (!["open", "advanced", "resolved"].includes(status)) {
        return fail("剧情线状态无效。");
      }
      patch.status = status;
    }
    if (body.plannedPayoff !== undefined) {
      patch.planned_payoff = str(body.plannedPayoff).slice(0, 2000);
    }
    if (body.notes !== undefined) {
      patch.notes = str(body.notes).slice(0, 3000);
    }
    updatePlotThread(id, patch);
    return ok({ success: true });
  } catch (error) {
    return jsonError(error, "更新剧情线失败。");
  }
}

export async function DELETE(_req: Request, { params }: Params) {
  try {
    const { id } = await params;
    deletePlotThread(id);
    return ok({ success: true });
  } catch (error) {
    return jsonError(error, "删除剧情线失败。");
  }
}
