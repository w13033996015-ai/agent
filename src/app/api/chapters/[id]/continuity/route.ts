import { chatOnceDetailed, extractJson } from "@/lib/ai";
import { normalizeContinuityResult } from "@/lib/continuity";
import {
  getChapter,
  getProject,
  getReviewConfig,
  recordAiUsage,
} from "@/lib/db";
import { fail, jsonError, ok, readBody, str } from "@/lib/http";
import { buildContinuityReviewMessages } from "@/lib/prompts";

type Params = { params: Promise<{ id: string }> };

export const runtime = "nodejs";

export async function POST(req: Request, { params }: Params) {
  try {
    const { id } = await params;
    const chapter = getChapter(id);
    if (!chapter) return fail("章节不存在。", 404);
    if (!getProject(chapter.project_id)) return fail("作品不存在。", 404);

    const config = getReviewConfig();
    if (!config.apiKey) {
      return fail("尚未配置模型，请先前往「设置」填写 API Key。", 400);
    }

    const body = await readBody(req);
    const content = str(body.content) || chapter.content;
    if (!content.trim()) return fail("本章还没有正文，无法审稿。");

    const { messages } = buildContinuityReviewMessages({
      projectId: chapter.project_id,
      chapterId: chapter.id,
      content,
    });
    const result = await chatOnceDetailed(config, messages, {
      json: true,
      temperature: 0.3,
      maxTokens: 16384,
      sessionId: chapter.project_id,
      disableThinking: !config.reviewThinking,
    });
    const parsed = extractJson<Record<string, unknown>>(result.text);
    recordAiUsage({
      projectId: chapter.project_id,
      chapterId: chapter.id,
      kind: "continuity",
      model: config.model,
      promptTokens: result.usage.promptTokens,
      completionTokens: result.usage.completionTokens,
      cost: result.usage.cost,
      durationMs: result.durationMs,
    });

    return ok(normalizeContinuityResult(parsed, content));
  } catch (error) {
    return jsonError(error, "连续性审稿失败。");
  }
}
