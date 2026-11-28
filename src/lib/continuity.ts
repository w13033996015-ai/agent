import { safeText } from "./ai";
import { ContinuityIssue, ContinuityResult } from "./types";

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

  return {
    summary: safeText(raw.summary, 800),
    issues,
  };
}
