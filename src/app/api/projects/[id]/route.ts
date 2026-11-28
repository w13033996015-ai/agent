import {
  getProject,
  getWorkspace,
  softDeleteProject,
  updateProject,
} from "@/lib/db";
import { fail, jsonError, ok, readBody, str } from "@/lib/http";

type Params = { params: Promise<{ id: string }> };

export async function GET(_req: Request, { params }: Params) {
  try {
    const { id } = await params;
    const workspace = getWorkspace(id);
    if (!workspace) return fail("作品不存在。", 404);
    return ok(workspace);
  } catch (error) {
    return jsonError(error, "读取作品失败。");
  }
}

export async function PATCH(req: Request, { params }: Params) {
  try {
    const { id } = await params;
    if (!getProject(id)) return fail("作品不存在。", 404);
    const body = await readBody(req);
    const patch: Record<string, string> = {};
    for (const key of ["title", "author", "genre", "style", "synopsis"]) {
      if (body[key] !== undefined) patch[key] = str(body[key]);
    }
    if (patch.title !== undefined && !patch.title.trim()) {
      return fail("作品名称不能为空。");
    }
    updateProject(id, patch);
    return ok({ success: true });
  } catch (error) {
    return jsonError(error, "更新作品失败。");
  }
}

export async function DELETE(_req: Request, { params }: Params) {
  try {
    const { id } = await params;
    if (!getProject(id)) return fail("作品不存在。", 404);
    softDeleteProject(id);
    return ok({ success: true, trashed: true });
  } catch (error) {
    return jsonError(error, "删除作品失败。");
  }
}
