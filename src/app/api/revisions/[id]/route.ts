import {
  deleteRevision,
  getChapter,
  getProject,
  getRevision,
  listRevisionMessages,
  updateRevision,
} from "@/lib/db";
import { fail, jsonError, ok, readBody, str } from "@/lib/http";
import { REVISION_CATEGORIES } from "@/lib/types";

type Params = { params: Promise<{ id: string }> };

async function loadRevision(id: string) {
  const revision = getRevision(id);
  if (!revision) return { ok: false as const, error: "批注不存在。" };
  if (!getProject(revision.project_id)) {
    return { ok: false as const, error: "作品不存在。" };
  }
  const chapter = getChapter(revision.chapter_id);
  if (!chapter) return { ok: false as const, error: "章节不存在。" };
  return { ok: true as const, revision, chapter };
}

export async function GET(_req: Request, { params }: Params) {
  try {
    const { id } = await params;
    const loaded = await loadRevision(id);
    if (!loaded.ok) return fail(loaded.error, 404);
    return ok({
      revision: loaded.revision,
      messages: listRevisionMessages(id),
    });
  } catch (error) {
    return jsonError(error, "读取修订批注失败。");
  }
}

export async function PATCH(req: Request, { params }: Params) {
  try {
    const { id } = await params;
    const loaded = await loadRevision(id);
    if (!loaded.ok) return fail(loaded.error, 404);

    const body = await readBody(req);
    const patch: Record<string, string> = {};
    if (body.note !== undefined) {
      const note = str(body.note).trim().slice(0, 2000);
      if (!note) return fail("批注内容不能为空。");
      patch.note = note;
    }
    if (body.category !== undefined) {
      const category = str(body.category, "其他");
      patch.category = (REVISION_CATEGORIES as readonly string[]).includes(
        category
      )
        ? category
        : "其他";
    }
    if (body.status !== undefined) {
      const status = str(body.status);
      if (status !== "open" && status !== "resolved") {
        return fail("批注状态无效。");
      }
      patch.status = status;
    }
    updateRevision(id, patch);
    return ok({ success: true });
  } catch (error) {
    return jsonError(error, "更新修订批注失败。");
  }
}

export async function DELETE(_req: Request, { params }: Params) {
  try {
    const { id } = await params;
    const loaded = await loadRevision(id);
    if (!loaded.ok) return fail(loaded.error, 404);
    deleteRevision(id);
    return ok({ success: true });
  } catch (error) {
    return jsonError(error, "删除修订批注失败。");
  }
}
