import { createCharacter, getProject, listCharacters } from "@/lib/db";
import { fail, jsonError, ok, readBody, str } from "@/lib/http";

type Params = { params: Promise<{ id: string }> };

export async function GET(_req: Request, { params }: Params) {
  try {
    const { id } = await params;
    return ok(listCharacters(id));
  } catch (error) {
    return jsonError(error, "读取角色失败。");
  }
}

export async function POST(req: Request, { params }: Params) {
  try {
    const { id } = await params;
    if (!getProject(id)) return fail("作品不存在。", 404);

    const body = await readBody<{
      items?: Array<Record<string, unknown>>;
    } & Record<string, unknown>>(req);

    const items = Array.isArray(body.items) ? body.items : [body];
    if (!items.length) return fail("没有可创建的角色。");
    if (items.length > 30) return fail("一次最多创建 30 个角色。");

    const created = [];
    for (const item of items) {
      const name = str(item.name).trim();
      if (!name) continue;
      created.push(
        createCharacter(id, {
          name,
          role: str(item.role),
          gender: str(item.gender),
          age: str(item.age),
          personality: str(item.personality),
          appearance: str(item.appearance),
          background: str(item.background),
          relationships: str(item.relationships),
          arc: str(item.arc),
        })
      );
    }
    if (!created.length) return fail("请填写角色姓名。");
    return ok({ created }, { status: 201 });
  } catch (error) {
    return jsonError(error, "创建角色失败。");
  }
}
