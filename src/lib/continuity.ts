import { safeText } from "./ai";
import { ContinuityIssue, ContinuityResult } from "./types";

const IGNORED_CHAR = /[\s\u3000“”"'‘’「」『』【】…—–\-·]/;

function stripQuoteMarks(value: string): string {
  return value
    .trim()
    .replace(/^[“”"'‘’「」『』【】]+/, "")
    .replace(/[“”"'‘’「」『』【】]+$/, "")
    .trim();
}

function normalizeForMatch(value: string): string {
  return value.replace(/[\s\u3000“”"'‘’「」『』【】…—–\-·]/g, "").toLowerCase();
}

/**
 * 模型有时会把原文抄错一两个字、改掉标点或漏掉空格。
 * 先精确匹配；失败时忽略空白与标点，再做一次定位，并返回正文里的真实片段。
 */
export function recoverQuote(content: string, raw: string): string {
  const quote = stripQuoteMarks(raw);
  if (!quote) return "";
  if (content.includes(quote)) return quote;

  const needle = normalizeForMatch(quote);
  if (needle.length < 6) return "";

  let haystack = "";
  const map: number[] = [];
  for (let index = 0; index < content.length; index += 1) {
    const char = content[index];
    if (IGNORED_CHAR.test(char)) continue;
    haystack += char.toLowerCase();
    map.push(index);
  }

  const found = haystack.indexOf(needle);
  if (found < 0) return "";
  const start = map[found];
  const end = map[found + needle.length - 1] + 1;
  return content.slice(start, end);
}

export function normalizeContinuityResult(
  parsed: unknown,
  content: string
): ContinuityResult {
  const raw = (parsed || {}) as {
    summary?: unknown;
    issues?: unknown;
  };
  const severities = ["blocking", "warning", "info"] as const;

  const issues: ContinuityIssue[] = (
    Array.isArray(raw.issues) ? raw.issues : []
  )
    .slice(0, 15)
    .map((item) => {
      const issue = item as Record<string, unknown>;
      const severityRaw = safeText(issue.severity, 20);
      const severity = (severities as readonly string[]).includes(severityRaw)
        ? (severityRaw as ContinuityIssue["severity"])
        : "warning";
      const quote = recoverQuote(content, safeText(issue.quote, 500));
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

  return {
    summary: safeText(raw.summary, 800),
    issues,
  };
}
