import { createVolume, getProject, listVolumes } from "@/lib/db";
import { fail, jsonError, ok, readBody, str } from "@/lib/http";

type Params = { params: Promise<{ id: string }> };

export async function GET(_req: Request, { params }: Params) {
  try {
    const { id } = await params;
    return ok(listVolumes(id));
  } catch (error) {
    return jsonError(error, "读取分卷失败。");
  }
}

export async function POST(req: Request, { params }: Params) {
  try {
    const { id } = await params;
    if (!getProject(id)) return fail("作品不存在。", 404);
    const body = await readBody(req);
    const title = str(body.title).trim();
    if (!title) return fail("请填写卷名。");
    const volume = createVolume(id, title, str(body.summary));
    return ok(volume, { status: 201 });
  } catch (error) {
    return jsonError(error, "创建分卷失败。");
  }
}
