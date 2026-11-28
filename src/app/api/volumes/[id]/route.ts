import { deleteVolume, updateVolume } from "@/lib/db";
import { jsonError, ok, readBody, str } from "@/lib/http";

type Params = { params: Promise<{ id: string }> };

export async function PATCH(req: Request, { params }: Params) {
  try {
    const { id } = await params;
    const body = await readBody(req);
    const patch: Record<string, string> = {};
    if (body.title !== undefined) {
      const title = str(body.title).trim();
      if (!title) return ok({ error: "卷名不能为空。" }, { status: 400 });
      patch.title = title;
    }
    if (body.summary !== undefined) patch.summary = str(body.summary);
    updateVolume(id, patch);
    return ok({ success: true });
  } catch (error) {
    return jsonError(error, "更新分卷失败。");
  }
}

export async function DELETE(_req: Request, { params }: Params) {
  try {
    const { id } = await params;
    deleteVolume(id);
    return ok({ success: true });
  } catch (error) {
    return jsonError(error, "删除分卷失败。");
  }
}
