import { createEntry, getProject, listEntries } from "@/lib/db";
import { fail, jsonError, ok, readBody, str } from "@/lib/http";
import { ENTRY_CATEGORIES } from "@/lib/types";

type Params = { params: Promise<{ id: string }> };

export async function GET(_req: Request, { params }: Params) {
  try {
    const { id } = await params;
    return ok(listEntries(id));
  } catch (error) {
    return jsonError(error, "读取世界观失败。");
  }
}

export async function POST(req: Request, { params }: Params) {
  try {
    const { id } = await params;
    if (!getProject(id)) return fail("作品不存在。", 404);

    const body = await readBody<{
      items?: Array<Record<string, unknown>>;
      category?: unknown;
      name?: unknown;
      content?: unknown;
      tags?: unknown;
    }>(req);

    const items = Array.isArray(body.items)
      ? body.items
      : [
          {
            category: body.category,
            name: body.name,
            content: body.content,
            tags: body.tags,
          },
        ];

    if (!items.length) return fail("没有可创建的条目。");
    if (items.length > 50) return fail("一次最多创建 50 条世界观条目。");

    const created = [];
    for (const item of items) {
      const name = str(item.name).trim();
      if (!name) continue;
      const category = str(item.category, "世界观");
      created.push(
        createEntry({
          projectId: id,
          name,
          category: (
            ENTRY_CATEGORIES as readonly string[]
          ).includes(category)
            ? category
            : "其他",
          content: str(item.content),
          tags: str(item.tags),
        })
      );
    }
    if (!created.length) return fail("请填写条目名称。");
    return ok({ created }, { status: 201 });
  } catch (error) {
    return jsonError(error, "创建条目失败。");
  }
}
