import {
  createVersion,
  getChapter,
  getEvalExperiment,
  getEvalVariant,
  getProject,
  updateChapter,
} from "@/lib/db";
import { fail, jsonError, ok } from "@/lib/http";

type Params = { params: Promise<{ id: string }> };

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(_req: Request, { params }: Params) {
  try {
    const { id } = await params;
    const variant = getEvalVariant(id);
    if (!variant) return fail("评测方案不存在。", 404);
    if (!variant.generated_content.trim()) {
      return fail("这个方案还没有生成正文。");
    }
    const experiment = getEvalExperiment(variant.experiment_id);
    if (!experiment || !experiment.chapter_id) {
      return fail("评测章节不存在。", 404);
    }
    if (!getProject(experiment.project_id)) {
      return fail("作品不存在。", 404);
    }
    const chapter = getChapter(experiment.chapter_id);
    if (!chapter) return fail("章节不存在。", 404);
    if (chapter.status === "done") {
      return fail("本章已完稿，请先将状态改回草稿再应用评测结果。");
    }

    createVersion(chapter.id, "应用评测结果前快照");
    updateChapter(chapter.id, {
      content: variant.generated_content,
      status: "drafting",
    });
    return ok({ success: true, chapterId: chapter.id });
  } catch (error) {
    return jsonError(error, "应用评测结果失败。");
  }
}
