import {
  chatOnceDetailed,
  extractJson,
  safeText,
} from "@/lib/ai";
import {
  getLatestBookAudit,
  getProject,
  getReviewConfig,
  listChapters,
  recordAiUsage,
  saveBookAudit,
} from "@/lib/db";
import { fail, jsonError, ok } from "@/lib/http";
import { buildBookAuditMessages } from "@/lib/prompts";
import { BookAuditIssue } from "@/lib/types";

type Params = { params: Promise<{ id: string }> };

export async function GET(_req: Request, { params }: Params) {
  try {
    const { id } = await params;
    if (!getProject(id)) return fail("作品不存在。", 404);
    return ok(getLatestBookAudit(id));
  } catch (error) {
    return jsonError(error, "读取体检报告失败。");
  }
}

export async function POST(_req: Request, { params }: Params) {
  try {
    const { id } = await params;
    const project = getProject(id);
    if (!project) return fail("作品不存在。", 404);
    const chapters = listChapters(id);
    if (!chapters.length) {
      return fail("还没有章节，无法进行全书体检。", 400);
    }

    const config = getReviewConfig();
    if (!config.apiKey) {
      return fail("尚未配置模型，请先前往「设置」填写 API Key。", 400);
    }

    const { messages } = buildBookAuditMessages(id);
    const result = await chatOnceDetailed(config, messages, {
      json: true,
      temperature: 0.3,
      maxTokens: 16384,
      sessionId: id,
      disableThinking: !config.reviewThinking,
    });
    const parsed = extractJson<{
      summary?: unknown;
      issues?: unknown;
    }>(result.text);
    recordAiUsage({
      projectId: id,
      kind: "book_audit",
      model: config.model,
      promptTokens: result.usage.promptTokens,
      completionTokens: result.usage.completionTokens,
      cost: result.usage.cost,
      durationMs: result.durationMs,
    });

    const knownTitles = new Set(chapters.map((chapter) => chapter.title));
    const severities = ["blocking", "warning", "info"] as const;

    const issues: BookAuditIssue[] = (
      Array.isArray(parsed.issues) ? parsed.issues : []
    )
      .slice(0, 15)
      .map((item) => {
        const issue = item as Record<string, unknown>;
        const severityRaw = safeText(issue.severity, 20);
        const severity = (severities as readonly string[]).includes(
          severityRaw
        )
          ? (severityRaw as BookAuditIssue["severity"])
          : "warning";
        const rawChapters = Array.isArray(issue.chapters)
          ? issue.chapters
          : [];
        const related = rawChapters
          .map((title) => safeText(title, 200))
          .filter((title) => knownTitles.has(title));
        return {
          severity,
          category: safeText(issue.category, 40) || "其他",
          issue: safeText(issue.issue, 2000),
          evidence: safeText(issue.evidence, 2000),
          suggestion: safeText(issue.suggestion, 2000),
          chapters: related,
        };
      })
      .filter((issue) => issue.issue);

    const order: Record<string, number> = {
      blocking: 0,
      warning: 1,
      info: 2,
    };
    issues.sort((a, b) => order[a.severity] - order[b.severity]);

    const payload = {
      summary: safeText(parsed.summary, 1000),
      issues,
    };
    const saved = saveBookAudit(id, payload, config.model);
    return ok({
      ...payload,
      auditId: saved.id,
      createdAt: saved.created_at,
    });
  } catch (error) {
    return jsonError(error, "全书体检失败。");
  }
}
