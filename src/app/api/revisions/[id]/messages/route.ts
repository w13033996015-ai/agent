import {
  addRevisionMessage,
  getChapter,
  getProject,
  getRevision,
} from "@/lib/db";
import { fail, jsonError, ok, readBody, str } from "@/lib/http";

type Params = { params: Promise<{ id: string }> };

export async function POST(req: Request, { params }: Params) {
  try {
    const { id } = await params;
    const revision = getRevision(id);
    if (!revision || !getProject(revision.project_id)) {
      return fail("批注不存在。", 404);
    }
    if (!getChapter(revision.chapter_id)) {
      return fail("章节不存在。", 404);
    }

    const body = await readBody(req);
    const role = str(body.role);
    if (role !== "user" && role !== "assistant") {
      return fail("消息角色无效。");
    }
    const content = str(body.content).trim().slice(0, 20000);
    if (!content) return fail("消息不能为空。");

    return ok(addRevisionMessage(id, role, content), { status: 201 });
  } catch (error) {
    return jsonError(error, "保存批注讨论失败。");
  }
}
