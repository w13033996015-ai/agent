import {
  createVersion,
  getChapter,
  listVersions,
} from "@/lib/db";
import { fail, jsonError, ok, readBody, str } from "@/lib/http";

type Params = { params: Promise<{ id: string }> };

export async function GET(_req: Request, { params }: Params) {
  try {
    const { id } = await params;
    if (!getChapter(id)) return fail("章节不存在。", 404);
    return ok(listVersions(id));
  } catch (error) {
    return jsonError(error, "读取历史版本失败。");
  }
}

export async function POST(req: Request, { params }: Params) {
  try {
    const { id } = await params;
    if (!getChapter(id)) return fail("章节不存在。", 404);
    const body = await readBody(req);
    const versionId = createVersion(id, str(body.note, "手动保存"));
    return ok({ id: versionId }, { status: 201 });
  } catch (error) {
    return jsonError(error, "保存历史版本失败。");
  }
}
