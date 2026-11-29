import {
  deleteChapter,
  getChapter,
  updateChapter,
} from "@/lib/db";
import { fail, jsonError, ok, readBody, str } from "@/lib/http";
import { ChapterStatus } from "@/lib/types";

type Params = { params: Promise<{ id: string }> };

export async function GET(_req: Request, { params }: Params) {
  try {
    const { id } = await params;
    const chapter = getChapter(id);
    if (!chapter) return fail("章节不存在。", 404);
    return ok(chapter);
  } catch (error) {
    return jsonError(error, "读取章节失败。");
  }
}

export async function PATCH(req: Request, { params }: Params) {
  try {
    const { id } = await params;
    const existing = getChapter(id);
    if (!existing) return fail("章节不存在。", 404);

    const body = await readBody(req);
    const patch: Record<string, unknown> = {};
    for (const key of ["title", "summary", "content", "recap"]) {
      if (body[key] !== undefined) patch[key] = str(body[key]);
    }
    if (body.confirm_recap === true) {
      patch.recap_stale = 0;
    }
    if (patch.title !== undefined && !String(patch.title).trim()) {
      return fail("章节名不能为空。");
    }
    if (body.volume_id !== undefined) {
      patch.volume_id = str(body.volume_id) || null;
    }
    if (body.status !== undefined) {
      const status = str(body.status);
      if (!["outline", "drafting", "done"].includes(status)) {
        return fail("章节状态无效。");
      }
      patch.status = status as ChapterStatus;
    }
    if (body.sort_order !== undefined) {
      const n = Number(body.sort_order);
      if (Number.isFinite(n)) patch.sort_order = n;
    }

    updateChapter(id, patch);
    const updated = getChapter(id);
    return ok({
      success: true,
      recap_stale: updated?.recap_stale ?? 0,
    });
  } catch (error) {
    return jsonError(error, "保存章节失败。");
  }
}

export async function DELETE(_req: Request, { params }: Params) {
  try {
    const { id } = await params;
    deleteChapter(id);
    return ok({ success: true });
  } catch (error) {
    return jsonError(error, "删除章节失败。");
  }
}
