import { getCanonBundle, getProject } from "@/lib/db";
import { fail, jsonError, ok } from "@/lib/http";

type Params = { params: Promise<{ id: string }> };

export async function GET(_req: Request, { params }: Params) {
  try {
    const { id } = await params;
    if (!getProject(id)) return fail("作品不存在。", 404);
    return ok(getCanonBundle(id));
  } catch (error) {
    return jsonError(error, "读取设定事实库失败。");
  }
}
