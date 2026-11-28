import {
  createRevision,
  getChapter,
  getProject,
  listRevisions,
} from "@/lib/db";
import { fail, jsonError, ok, readBody, str } from "@/lib/http";
import { REVISION_CATEGORIES, RevisionTarget } from "@/lib/types";

type Params = { params: Promise<{ id: string }> };

export async function GET(req: Request, { params }: Params) {
  try {
    const { id } = await params;
    const url = new URL(req.url);
    const targetParam = url.searchParams.get("target");
    const target =
      targetParam === "content" || targetParam === "outline"
        ? (targetParam as RevisionTarget)
        : undefined;
    const chapter = getChapter(id);
    if (!chapter || !getProject(chapter.project_id)) {
      return fail("章节不存在。", 404);
    }
    return ok(listRevisions(id, target));
  } catch (error) {
    return jsonError(error, "读取修订批注失败。");
  }
}

export async function POST(req: Request, { params }: Params) {
  try {
    const { id } = await params;
    const chapter = getChapter(id);
    if (!chapter) return fail("章节不存在。", 404);
    if (!getProject(chapter.project_id)) return fail("作品不存在。", 404);
    if (chapter.status === "done") {
      return fail("本章已完稿，不能新增修订批注。请先将状态改回草稿。", 403);
    }

    const body = await readBody(req);
    const target = str(body.target, "content");
    if (target !== "content" && target !== "outline") {
      return fail("批注目标无效。");
    }
    const quote = str(body.quote).trim().slice(0, 8000);
    const note = str(body.note).trim().slice(0, 2000);
    if (!note) return fail("请填写需要修改什么。");
    if (target === "content" && !quote) {
      return fail("请先在正文中选中要修改的文字。");
    }
    const categoryRaw = str(body.category, "其他");
    const category = (REVISION_CATEGORIES as readonly string[]).includes(
      categoryRaw
    )
      ? categoryRaw
      : "其他";

    const startRaw = Number(body.startOffset);
    const endRaw = Number(body.endOffset);
    const revision = createRevision({
      projectId: chapter.project_id,
      chapterId: id,
      target,
      quote,
      note,
      category,
      startOffset: Number.isFinite(startRaw) && startRaw >= 0 ? startRaw : null,
      endOffset: Number.isFinite(endRaw) && endRaw >= 0 ? endRaw : null,
    });
    return ok(revision, { status: 201 });
  } catch (error) {
    return jsonError(error, "创建修订批注失败。");
  }
}
