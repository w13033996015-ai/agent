import { getDeletedProject, restoreProject } from "@/lib/db";
import { fail, jsonError, ok } from "@/lib/http";

type Params = { params: Promise<{ id: string }> };

export async function POST(_req: Request, { params }: Params) {
  try {
    const { id } = await params;
    if (!getDeletedProject(id)) return fail("回收站中没有这个作品。", 404);
    restoreProject(id);
    return ok({ success: true });
  } catch (error) {
    return jsonError(error, "恢复作品失败。");
  }
}
