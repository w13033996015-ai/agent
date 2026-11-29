import { getProject } from "@/lib/db";
import { fail, jsonError, ok, readBody } from "@/lib/http";
import {
  applyProjectChanges,
  normalizeProjectChangeProposal,
} from "@/lib/project-changes";

type Params = { params: Promise<{ id: string }> };

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(req: Request, { params }: Params) {
  try {
    const { id } = await params;
    if (!getProject(id)) return fail("作品不存在。", 404);

    const body = await readBody(req);
    const proposal = normalizeProjectChangeProposal(
      id,
      body.proposal ?? body
    );
    const total =
      proposal.entries.length +
      proposal.characters.length +
      proposal.volumes.length +
      proposal.chapters.length +
      proposal.facts.length +
      proposal.threads.length;
    if (!total) {
      return fail("没有可应用的变更。");
    }

    const counts = applyProjectChanges(id, proposal);
    return ok({ success: true, counts });
  } catch (error) {
    return jsonError(error, "应用项目变更失败。");
  }
}
