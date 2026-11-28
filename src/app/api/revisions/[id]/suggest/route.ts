import {
  chatOnceDetailed,
  extractJson,
  safeText,
} from "@/lib/ai";
import {
  getAIConfig,
  getChapter,
  getProject,
  getRevision,
  recordAiUsage,
} from "@/lib/db";
import { fail, jsonError, ok, readBody, str } from "@/lib/http";
import { buildRevisionSuggestionMessages } from "@/lib/prompts";

type Params = { params: Promise<{ id: string }> };

type Suggestion = {
  label: string;
  reason: string;
  text: string;
};

export async function POST(req: Request, { params }: Params) {
  try {
    const { id } = await params;
    const revision = getRevision(id);
    if (!revision) return fail("修订批注不存在。", 404);
    if (!getProject(revision.project_id)) {
      return fail("作品不存在。", 404);
    }
    const chapter = getChapter(revision.chapter_id);
    if (!chapter) return fail("章节不存在。", 404);
    if (chapter.status === "done") {
      return fail("本章已完稿，不能再应用修改。请先将状态改回草稿。", 403);
    }

    const config = getAIConfig();
    if (!config.apiKey) {
      return fail("尚未配置模型，请先前往「设置」填写 API Key。", 400);
    }

    const body = await readBody(req);
    const { messages } = buildRevisionSuggestionMessages({
      revisionId: id,
      projectId: revision.project_id,
      content: str(body.content),
    });

    const result = await chatOnceDetailed(config, messages, {
      json: true,
      temperature: 0.7,
      maxTokens: 8192,
      sessionId: revision.project_id,
    });
    recordAiUsage({
      projectId: revision.project_id,
      chapterId: revision.chapter_id,
      kind: "revision_suggest",
      model: config.model,
      promptTokens: result.usage.promptTokens,
      completionTokens: result.usage.completionTokens,
      cost: result.usage.cost,
      durationMs: result.durationMs,
    });

    const parsed = extractJson<{
      diagnosis?: unknown;
      suggestions?: unknown;
      replacement?: unknown;
    }>(result.text);

    const rawList = Array.isArray(parsed.suggestions)
      ? parsed.suggestions
      : parsed.replacement
        ? [{ label: "推荐修改", reason: "", text: parsed.replacement }]
        : [];

    const suggestions: Suggestion[] = rawList
      .slice(0, 3)
      .map((item, index) => {
        const raw = item as Record<string, unknown>;
        return {
          label: safeText(raw.label, 80) || `方案 ${index + 1}`,
          reason: safeText(raw.reason, 300),
          text: safeText(raw.text, 12000),
        };
      })
      .filter((item) => item.text.trim());

    if (!suggestions.length) {
      return fail("模型没有给出可用的替换文本，请重试。", 502);
    }

    return ok({
      diagnosis: safeText(parsed.diagnosis, 600),
      suggestions,
    });
  } catch (error) {
    return jsonError(error, "生成修改建议失败。");
  }
}
