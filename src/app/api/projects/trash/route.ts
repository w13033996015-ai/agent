import { listDeletedProjects } from "@/lib/db";
import { jsonError, ok } from "@/lib/http";

export async function GET() {
  try {
    return ok(listDeletedProjects());
  } catch (error) {
    return jsonError(error, "读取回收站失败。");
  }
}
