import { getVersion } from "@/lib/db";
import { fail, jsonError, ok } from "@/lib/http";

type Params = { params: Promise<{ id: string }> };

export async function GET(_req: Request, { params }: Params) {
  try {
    const { id } = await params;
    const version = getVersion(id);
    if (!version) return fail("版本不存在。", 404);
    return ok(version);
  } catch (error) {
    return jsonError(error, "读取版本失败。");
  }
}
