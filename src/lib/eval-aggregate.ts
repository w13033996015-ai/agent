import {
  EvalExperimentDetail,
  EvalVariantAggregate,
  EvalVariantDetail,
  PromptVersionSummary,
} from "./types";

function round(value: number, digits = 3): number {
  const base = 10 ** digits;
  return Math.round(value * base) / base;
}

function mean(values: number[]): number {
  if (!values.length) return 0;
  return values.reduce((sum, value) => sum + value, 0) / values.length;
}

function meanOptional(values: Array<number | undefined>): number {
  return mean(values.filter((value): value is number => typeof value === "number"));
}

export function aggregateVariants(
  experiments: EvalExperimentDetail[]
): EvalVariantAggregate[] {
  const groups = new Map<string, EvalVariantDetail[]>();

  for (const experiment of experiments) {
    for (const variant of experiment.variants) {
      const key = variant.label.trim() || variant.id;
      const list = groups.get(key) || [];
      list.push(variant);
      groups.set(key, list);
    }
  }

  const result: EvalVariantAggregate[] = [];
  for (const [label, variants] of groups) {
    const completed = variants.filter((variant) => variant.metrics);
    const metrics = completed.map((variant) => variant.metrics!);
    const reference = completed[0] || variants[0];
    const ratings = variants
      .map((variant) => variant.ratings.overall)
      .filter((value): value is number => typeof value === "number");

    result.push({
      label,
      model: reference?.model || "",
      review_model: reference?.review_model || "",
      review_thinking: Boolean(reference?.review_thinking),
      chapters: variants.length,
      completed: metrics.length,
      wordCount: metrics.reduce((sum, item) => sum + item.wordCount, 0),
      issues: metrics.reduce((sum, item) => sum + item.issues, 0),
      blocking: metrics.reduce((sum, item) => sum + item.blocking, 0),
      warning: metrics.reduce((sum, item) => sum + item.warning, 0),
      info: metrics.reduce((sum, item) => sum + item.info, 0),
      avgRepeatedSentence: round(
        mean(metrics.map((item) => item.repeatedSentenceRatio))
      ),
      avgRepeated4Gram: round(
        mean(metrics.map((item) => item.repeated4GramRatio))
      ),
      avgThreadCoverage: round(
        meanOptional(metrics.map((item) => item.threadCoverage))
      ),
      promptTokens: metrics.reduce((sum, item) => sum + item.promptTokens, 0),
      completionTokens: metrics.reduce(
        (sum, item) => sum + item.completionTokens,
        0
      ),
      cost: metrics.reduce((sum, item) => sum + item.cost, 0),
      avgDurationMs: Math.round(
        mean(metrics.map((item) => item.durationMs))
      ),
      avgRating: ratings.length ? round(mean(ratings), 2) : null,
      ratingsCount: ratings.length,
    });
  }

  return result.sort((a, b) => b.completed - a.completed);
}

export function summarizePromptVersions(
  experiments: EvalExperimentDetail[]
): PromptVersionSummary[] {
  const groups = new Map<string, EvalExperimentDetail[]>();
  for (const experiment of experiments) {
    const key = experiment.prompt_version.trim() || "未标注";
    const list = groups.get(key) || [];
    list.push(experiment);
    groups.set(key, list);
  }

  const result: PromptVersionSummary[] = [];
  for (const [promptVersion, list] of groups) {
    const variants = list.flatMap((experiment) => experiment.variants);
    const completed = variants.filter((variant) => variant.metrics);
    const metrics = completed.map((variant) => variant.metrics!);
    const wordCount = metrics.reduce((sum, item) => sum + item.wordCount, 0);
    const issues = metrics.reduce((sum, item) => sum + item.issues, 0);
    const ratings = variants
      .map((variant) => variant.ratings.overall)
      .filter((value): value is number => typeof value === "number");

    result.push({
      prompt_version: promptVersion,
      experiments: list.length,
      variants: variants.length,
      completed: metrics.length,
      avgIssuesPer1000: wordCount
        ? round((issues / wordCount) * 1000, 2)
        : 0,
      avgRepeatedSentence: round(
        mean(metrics.map((item) => item.repeatedSentenceRatio))
      ),
      avgRepeated4Gram: round(
        mean(metrics.map((item) => item.repeated4GramRatio))
      ),
      avgThreadCoverage: round(
        meanOptional(metrics.map((item) => item.threadCoverage))
      ),
      totalCost: metrics.reduce((sum, item) => sum + item.cost, 0),
      avgDurationMs: Math.round(
        mean(metrics.map((item) => item.durationMs))
      ),
      avgRating: ratings.length ? round(mean(ratings), 2) : null,
      ratingsCount: ratings.length,
    });
  }

  return result.sort((a, b) => b.experiments - a.experiments);
}
