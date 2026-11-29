import {
  chatOnceDetailed,
  extractJson,
  safeText,
} from "@/lib/ai";
import {
  getAIConfig,
  getChapter,
  getProject,
  recordAiUsage,
} from "@/lib/db";
import { fail, jsonError, ok, readBody, str } from "@/lib/http";
import { recoverQuote } from "@/lib/continuity";
import { buildIssueFixMessages } from "@/lib/prompts";
import { ContinuityIssue } from "@/lib/types";

type Params = { params: Promise<{ id: string }> };

export const runtime = "nodejs";

type Suggestion = {
  label: string;
  reason: string;
  text: string;
};

export async function POST(req: Request, { params }: Params) {
  try {
    const { id } = await params;
    const chapter = getChapter(id);
    if (!chapter) return fail("章节不存在。", 404);
    if (!getProject(chapter.project_id)) return fail("作品不存在。", 404);

    const config = getAIConfig();
    if (!config.apiKey) {
      return fail("尚未配置模型，请先前往「设置」填写 API Key。", 400);
    }

    const body = await readBody(req);
    const content = str(body.content) || chapter.content;
    if (!content.trim()) return fail("本章还没有正文。");

    const rawIssue =
      body.issue && typeof body.issue === "object"
        ? (body.issue as Record<string, unknown>)
        : {};
    const rawQuote = str(rawIssue.quote).trim().slice(0, 5000);
    const quote = rawQuote ? recoverQuote(content, rawQuote) : "";
    if (rawQuote && !quote) {
      return fail("原文已经变化，找不到要修改的片段，请重新审稿。");
    }

    const severityRaw = str(rawIssue.severity, "warning");
    const severity: ContinuityIssue["severity"] =
      severityRaw === "blocking" || severityRaw === "info"
        ? severityRaw
        : "warning";
    const issue: ContinuityIssue = {
      severity,
      category: str(rawIssue.category, "其他").slice(0, 40) || "其他",
      issue: str(rawIssue.issue).slice(0, 2000),
      evidence: str(rawIssue.evidence).slice(0, 2000),
      suggestion: str(rawIssue.suggestion).slice(0, 2000),
      quote,
    };
    if (!issue.issue) return fail("审稿意见为空。");

    const { messages } = buildIssueFixMessages({
      projectId: chapter.project_id,
      chapterId: chapter.id,
      content,
      issue,
    });
    const result = await chatOnceDetailed(config, messages, {
      json: true,
      temperature: 0.6,
      maxTokens: 8192,
      sessionId: chapter.project_id,
    });
    recordAiUsage({
      projectId: chapter.project_id,
      chapterId: chapter.id,
      kind: "issue_fix",
      model: config.model,
      promptTokens: result.usage.promptTokens,
      completionTokens: result.usage.completionTokens,
      cost: result.usage.cost,
      durationMs: result.durationMs,
    });

    const parsed = extractJson<{
      diagnosis?: unknown;
      anchor?: unknown;
      suggestions?: unknown;
    }>(result.text);
    let anchor = quote;
    if (!anchor) {
      const rawAnchor = safeText(parsed.anchor, 5000).trim();
      anchor = rawAnchor ? recoverQuote(content, rawAnchor) : "";
    }
    if (!anchor) {
      return fail(
        "模型没有定位到要修改的原文，建议「加入修订」后手动选中文字再讨论。",
        502
      );
    }
    const rawList = Array.isArray(parsed.suggestions)
      ? parsed.suggestions
      : [];
    const suggestions: Suggestion[] = rawList
      .slice(0, 3)
      .map((item, index) => {
        const raw = item as Record<string, unknown>;
        return {
          label: safeText(raw.label, 80) || `方案 ${index + 1}`,
          reason: safeText(raw.reason, 400),
          text: safeText(raw.text, 12000),
        };
      })
      .filter((item) => item.text.trim());

    if (!suggestions.length) {
      return fail("模型没有给出可用的修改文本，请重试。", 502);
    }

    return ok({
      diagnosis: safeText(parsed.diagnosis, 600),
      anchor,
      suggestions,
    });
  } catch (error) {
    return jsonError(error, "生成审稿修改方案失败。");
  }
}
