import { createCanonFact, getProject } from "@/lib/db";
import { fail, jsonError, ok, readBody, str } from "@/lib/http";
import { CANON_FACT_CATEGORIES } from "@/lib/types";

type Params = { params: Promise<{ id: string }> };

export async function POST(req: Request, { params }: Params) {
  try {
    const { id } = await params;
    if (!getProject(id)) return fail("作品不存在。", 404);
    const body = await readBody(req);
    const statement = str(body.statement).trim();
    if (!statement) return fail("请填写事实内容。");
    const categoryRaw = str(body.category, "其他");
    const category = (CANON_FACT_CATEGORIES as readonly string[]).includes(
      categoryRaw
    )
      ? categoryRaw
      : "其他";
    const fact = createCanonFact({
      projectId: id,
      chapterId: str(body.chapterId) || null,
      category,
      statement: statement.slice(0, 3000),
      quote: str(body.quote).slice(0, 2000),
    });
    return ok(fact, { status: 201 });
  } catch (error) {
    return jsonError(error, "创建设定事实失败。");
  }
}
