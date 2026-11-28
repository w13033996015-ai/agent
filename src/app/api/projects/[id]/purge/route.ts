import { getDeletedProject, purgeProject } from "@/lib/db";
import { fail, jsonError, ok } from "@/lib/http";

type Params = { params: Promise<{ id: string }> };

export async function DELETE(_req: Request, { params }: Params) {
  try {
    const { id } = await params;
    if (!getDeletedProject(id)) return fail("回收站中没有这个作品。", 404);
    purgeProject(id);
    return ok({ success: true });
  } catch (error) {
    return jsonError(error, "永久删除失败。");
  }
}
