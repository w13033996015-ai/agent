import {
  chatOnce,
  extractJson,
  safeText,
} from "@/lib/ai";
import {
  getAIConfig,
  getChapter,
  getProject,
} from "@/lib/db";
import { fail, jsonError, ok, readBody, str } from "@/lib/http";
import { buildContinuityReviewMessages } from "@/lib/prompts";
import { ContinuityIssue } from "@/lib/types";

type Params = { params: Promise<{ id: string }> };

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
    if (!content.trim()) return fail("本章还没有正文，无法审稿。");

    const { messages } = buildContinuityReviewMessages({
      projectId: chapter.project_id,
      chapterId: chapter.id,
      content,
    });
    const text = await chatOnce(config, messages, {
      json: true,
      temperature: 0.3,
      maxTokens: 8192,
      sessionId: chapter.project_id,
    });
    const parsed = extractJson<{
      summary?: unknown;
      issues?: unknown;
    }>(text);

    const severities = ["blocking", "warning", "info"] as const;
    const issues: ContinuityIssue[] = (
      Array.isArray(parsed.issues) ? parsed.issues : []
    )
      .slice(0, 15)
      .map((item) => {
        const issue = item as Record<string, unknown>;
        const severityRaw = safeText(issue.severity, 20);
        const severity = (severities as readonly string[]).includes(
          severityRaw
        )
          ? (severityRaw as ContinuityIssue["severity"])
          : "warning";
        let quote = safeText(issue.quote, 500);
        if (quote && !content.includes(quote)) quote = "";
        return {
          severity,
          category: safeText(issue.category, 40) || "其他",
          issue: safeText(issue.issue, 2000),
          evidence: safeText(issue.evidence, 2000),
          suggestion: safeText(issue.suggestion, 2000),
          quote,
        };
      })
      .filter((issue) => issue.issue);

    return ok({
      summary: safeText(parsed.summary, 800),
      issues,
    });
  } catch (error) {
    return jsonError(error, "连续性审稿失败。");
  }
}
