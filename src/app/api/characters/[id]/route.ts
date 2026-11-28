import { deleteCharacter, updateCharacter } from "@/lib/db";
import { jsonError, ok, readBody, str } from "@/lib/http";

type Params = { params: Promise<{ id: string }> };

const FIELDS = [
  "name",
  "role",
  "gender",
  "age",
  "personality",
  "appearance",
  "background",
  "relationships",
  "arc",
] as const;

export async function PATCH(req: Request, { params }: Params) {
  try {
    const { id } = await params;
    const body = await readBody(req);
    const patch: Record<string, string> = {};
    for (const key of FIELDS) {
      if (body[key] !== undefined) patch[key] = str(body[key]);
    }
    if (patch.name !== undefined && !patch.name.trim()) {
      patch.name = "未命名角色";
    }
    updateCharacter(id, patch);
    return ok({ success: true });
  } catch (error) {
    return jsonError(error, "更新角色失败。");
  }
}

export async function DELETE(_req: Request, { params }: Params) {
  try {
    const { id } = await params;
    deleteCharacter(id);
    return ok({ success: true });
  } catch (error) {
    return jsonError(error, "删除角色失败。");
  }
}
