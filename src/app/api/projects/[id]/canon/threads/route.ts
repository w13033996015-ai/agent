import { createPlotThread, getProject } from "@/lib/db";
import { fail, jsonError, ok, readBody, str } from "@/lib/http";

type Params = { params: Promise<{ id: string }> };

export async function POST(req: Request, { params }: Params) {
  try {
    const { id } = await params;
    if (!getProject(id)) return fail("作品不存在。", 404);
    const body = await readBody(req);
    const name = str(body.name).trim();
    if (!name) return fail("请填写剧情线名称。");
    const status = ["open", "advanced", "resolved"].includes(str(body.status))
      ? str(body.status)
      : "open";
    const thread = createPlotThread({
      projectId: id,
      name: name.slice(0, 200),
      status,
      plannedPayoff: str(body.plannedPayoff).slice(0, 2000),
      notes: str(body.notes).slice(0, 3000),
    });
    return ok(thread, { status: 201 });
  } catch (error) {
    return jsonError(error, "创建剧情线失败。");
  }
}
