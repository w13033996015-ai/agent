import {
  countWords,
  createVersionWithContent,
  getChapter,
  getProject,
  updateChapter,
} from "@/lib/db";
import { fail, jsonError, ok, readBody, str } from "@/lib/http";

type Params = { params: Promise<{ id: string }> };

export const runtime = "nodejs";

export async function POST(req: Request, { params }: Params) {
  try {
    const { id } = await params;
    const chapter = getChapter(id);
    if (!chapter) return fail("章节不存在。", 404);
    if (!getProject(chapter.project_id)) return fail("作品不存在。", 404);
    if (chapter.status === "done") {
      return fail("本章已完稿，不能直接修改。请先把状态改回草稿。", 403);
    }

    const body = await readBody(req);
    const content = str(body.content);
    const quote = str(body.quote).trim();
    const replacement = str(body.replacement).trim();
    if (!content.trim()) return fail("缺少本章正文。");
    if (!quote) return fail("缺少要替换的原文。");
    if (!replacement) return fail("修改文本为空。");

    const index = content.indexOf(quote);
    if (index < 0) {
      return fail("原文已经变化，找不到要修改的片段，请重新审稿。");
    }

    const next =
      content.slice(0, index) + replacement + content.slice(index + quote.length);

    createVersionWithContent(id, content, "应用审稿修改前快照");
    updateChapter(id, {
      content: next,
      status: chapter.status === "outline" ? "drafting" : chapter.status,
    });

    return ok({
      success: true,
      content: next,
      wordCount: countWords(next),
    });
  } catch (error) {
    return jsonError(error, "应用审稿修改失败。");
  }
}
