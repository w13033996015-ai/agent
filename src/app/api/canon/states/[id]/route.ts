import { updateCharacterState } from "@/lib/db";
import { jsonError, ok, readBody, str } from "@/lib/http";

type Params = { params: Promise<{ id: string }> };

export async function PATCH(req: Request, { params }: Params) {
  try {
    const { id } = await params;
    const body = await readBody(req);
    const patch: Record<string, string> = {};
    for (const key of [
      "location",
      "goal",
      "knowledge",
      "inventory",
      "condition",
      "relationships",
    ]) {
      if (body[key] !== undefined) {
        patch[key] = str(body[key]).slice(0, 2000);
      }
    }
    updateCharacterState(id, patch);
    return ok({ success: true });
  } catch (error) {
    return jsonError(error, "更新人物状态失败。");
  }
}
