import { deleteCanonFact, updateCanonFact } from "@/lib/db";
import { fail, jsonError, ok, readBody, str } from "@/lib/http";
import { CANON_FACT_CATEGORIES } from "@/lib/types";

type Params = { params: Promise<{ id: string }> };

export async function PATCH(req: Request, { params }: Params) {
  try {
    const { id } = await params;
    const body = await readBody(req);
    const patch: Record<string, string> = {};
    if (body.statement !== undefined) {
      const statement = str(body.statement).trim();
      if (!statement) return fail("事实内容不能为空。");
      patch.statement = statement.slice(0, 3000);
    }
    if (body.quote !== undefined) patch.quote = str(body.quote).slice(0, 2000);
    if (body.category !== undefined) {
      const category = str(body.category, "其他");
      patch.category = (CANON_FACT_CATEGORIES as readonly string[]).includes(
        category
      )
        ? category
        : "其他";
    }
    updateCanonFact(id, patch);
    return ok({ success: true });
  } catch (error) {
    return jsonError(error, "更新正史事实失败。");
  }
}

export async function DELETE(_req: Request, { params }: Params) {
  try {
    const { id } = await params;
    deleteCanonFact(id);
    return ok({ success: true });
  } catch (error) {
    return jsonError(error, "删除正史事实失败。");
  }
}
