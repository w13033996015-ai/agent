import { createChapter, getProject, listChapters } from "@/lib/db";
import { fail, jsonError, ok, readBody, str } from "@/lib/http";
import { ChapterStatus } from "@/lib/types";

type Params = { params: Promise<{ id: string }> };

export async function GET(_req: Request, { params }: Params) {
  try {
    const { id } = await params;
    return ok(listChapters(id));
  } catch (error) {
    return jsonError(error, "读取章节失败。");
  }
}

export async function POST(req: Request, { params }: Params) {
  try {
    const { id } = await params;
    if (!getProject(id)) return fail("作品不存在。", 404);

    const body = await readBody(req);
    const title = str(body.title).trim();
    if (!title) return fail("请填写章节名。");
    const status = ["outline", "drafting", "done"].includes(str(body.status))
      ? (str(body.status) as ChapterStatus)
      : undefined;

    const chapter = createChapter({
      projectId: id,
      volumeId: str(body.volumeId) || null,
      title,
      summary: str(body.summary),
      content: str(body.content),
      recap: str(body.recap),
      status,
    });
    return ok(chapter, { status: 201 });
  } catch (error) {
    return jsonError(error, "创建章节失败。");
  }
}
