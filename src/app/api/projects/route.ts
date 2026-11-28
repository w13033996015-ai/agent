import { createProject, listProjects } from "@/lib/db";
import { fail, jsonError, ok, readBody, str } from "@/lib/http";

export async function GET() {
  try {
    return ok(listProjects());
  } catch (error) {
    return jsonError(error, "读取作品列表失败。");
  }
}

export async function POST(req: Request) {
  try {
    const body = await readBody(req);
    const title = str(body.title).trim();
    if (!title) return fail("请填写作品名称。");
    if (title.length > 80) return fail("作品名称过长。");

    const project = createProject({
      title,
      author: str(body.author),
      genre: str(body.genre),
      style: str(body.style),
      synopsis: str(body.synopsis),
    });
    return ok(project, { status: 201 });
  } catch (error) {
    return jsonError(error, "创建作品失败。");
  }
}
