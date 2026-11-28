import { deleteEntry, updateEntry } from "@/lib/db";
import { jsonError, ok, readBody, str } from "@/lib/http";
import { ENTRY_CATEGORIES } from "@/lib/types";

type Params = { params: Promise<{ id: string }> };

export async function PATCH(req: Request, { params }: Params) {
  try {
    const { id } = await params;
    const body = await readBody(req);
    const patch: Record<string, string> = {};
    for (const key of ["name", "content", "tags"]) {
      if (body[key] !== undefined) patch[key] = str(body[key]);
    }
    if (body.category !== undefined) {
      const category = str(body.category, "其他");
      patch.category = (ENTRY_CATEGORIES as readonly string[]).includes(
        category
      )
        ? category
        : "其他";
    }
    if (patch.name !== undefined && !patch.name.trim()) {
      patch.name = "未命名设定";
    }
    updateEntry(id, patch);
    return ok({ success: true });
  } catch (error) {
    return jsonError(error, "更新设定失败。");
  }
}

export async function DELETE(_req: Request, { params }: Params) {
  try {
    const { id } = await params;
    deleteEntry(id);
    return ok({ success: true });
  } catch (error) {
    return jsonError(error, "删除设定失败。");
  }
}
