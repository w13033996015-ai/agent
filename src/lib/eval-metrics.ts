import { ContinuityResult, EvalMetrics } from "./types";

function cleanContent(content: string): string {
  return content.replace(/[\s\p{P}\p{S}]/gu, "");
}

function ratio(part: number, total: number): number {
  if (total <= 0) return 0;
  return Math.round((part / total) * 1000) / 1000;
}

export function computeEvalMetrics(input: {
  content: string;
  review?: ContinuityResult | null;
  durationMs?: number;
  promptTokens?: number;
  completionTokens?: number;
  cost?: number;
  model?: string;
  reviewModel?: string;
  threads?: string[];
}): EvalMetrics {
  const content = input.content || "";
  const wordCount = content.replace(/\s/g, "").length;

  const sentences = content
    .split(/[。！？!?…\n]+/)
    .map((sentence) => sentence.trim())
    .filter((sentence) => sentence.length >= 8);
  const uniqueSentences = new Set(sentences);
  const repeatedSentences = sentences.length - uniqueSentences.size;

  const cleaned = cleanContent(content);
  const gramSize = 4;
  const totalGrams = Math.max(0, cleaned.length - gramSize + 1);
  const gramCounts = new Map<string, number>();
  for (let index = 0; index < totalGrams; index += 1) {
    const gram = cleaned.slice(index, index + gramSize);
    gramCounts.set(gram, (gramCounts.get(gram) || 0) + 1);
  }
  let repeatedGrams = 0;
  for (const count of gramCounts.values()) {
    if (count > 1) repeatedGrams += count - 1;
  }

  const issues = input.review?.issues || [];
  const blocking = issues.filter((issue) => issue.severity === "blocking").length;
  const warning = issues.filter((issue) => issue.severity === "warning").length;
  const info = issues.filter((issue) => issue.severity === "info").length;

  const threads = (input.threads || [])
    .map((thread) => thread.trim())
    .filter((thread) => thread.length >= 2);
  const threadHits = threads.filter((thread) => content.includes(thread)).length;

  return {
    wordCount,
    issues: issues.length,
    blocking,
    warning,
    info,
    repeatedSentenceRatio: ratio(repeatedSentences, sentences.length),
    repeated4GramRatio: ratio(repeatedGrams, totalGrams),
    distinct4GramRatio: ratio(gramCounts.size, totalGrams),
    promptTokens: Math.max(0, Math.round(input.promptTokens || 0)),
    completionTokens: Math.max(0, Math.round(input.completionTokens || 0)),
    cost: Math.max(0, input.cost || 0),
    durationMs: Math.max(0, Math.round(input.durationMs || 0)),
    model: input.model || "",
    reviewModel: input.reviewModel || "",
    openThreads: threads.length,
    threadHits,
    threadCoverage: ratio(threadHits, threads.length),
  };
}
