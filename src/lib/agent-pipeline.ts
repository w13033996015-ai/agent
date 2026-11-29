import { AgentRunMode, AgentStepKey, REVISION_CATEGORIES } from "./types";

export type AgentStepSeed = {
  stepKey: AgentStepKey;
  title: string;
  role: string;
};

export function agentStepSeeds(
  mode: AgentRunMode,
  annotate: boolean
): AgentStepSeed[] {
  if (mode === "eval") {
    return [
      { stepKey: "restore", title: "恢复评测基线", role: "评测" },
      { stepKey: "plan", title: "策划本章节拍", role: "自动写作" },
      { stepKey: "write", title: "起草本章正文", role: "写作" },
      { stepKey: "review", title: "连续性审稿", role: "审稿" },
      { stepKey: "collect", title: "收集评测指标", role: "评测" },
    ];
  }
  const reviewSteps: AgentStepSeed[] = [
    { stepKey: "review", title: "连续性审稿", role: "审稿" },
  ];
  if (annotate) {
    reviewSteps.push({
      stepKey: "annotate",
      title: "整理修订批注",
      role: "修订",
    });
  }
  if (mode === "review") return reviewSteps;
  return [
    { stepKey: "plan", title: "策划本章节拍", role: "自动写作" },
    { stepKey: "write", title: "起草本章正文", role: "写作" },
    ...reviewSteps,
  ];
}

export function normalizeRevisionCategory(category: string): string {
  const value = (category || "").trim();
  if (value === "设定") return "设定冲突";
  if (value === "时间线") return "情节";
  if ((REVISION_CATEGORIES as readonly string[]).includes(value)) {
    return value;
  }
  return "其他";
}

export function stripChapterHeading(text: string): string {
  let cleaned = text.trim();
  cleaned = cleaned
    .replace(/^```(?:markdown|md|text|txt)?\s*/i, "")
    .replace(/```\s*$/i, "")
    .trim();
  const lines = cleaned.split(/\r?\n/);
  const firstIndex = lines.findIndex((line) => line.trim());
  if (firstIndex >= 0) {
    const first = lines[firstIndex].trim();
    if (
      first.length <= 40 &&
      /^(第[一二三四五六七八九十百千零两\d]+[章节回卷]|Chapter\s+\d+)/i.test(
        first
      )
    ) {
      lines.splice(firstIndex, 1);
      cleaned = lines.join("\n").trim();
    }
  }
  return cleaned;
}

export function stepStatusLabel(status: string): string {
  switch (status) {
    case "queued":
      return "排队中";
    case "running":
      return "进行中";
    case "paused":
      return "已暂停";
    case "completed":
      return "已完成";
    case "failed":
      return "失败";
    case "cancelled":
      return "已取消";
    case "pending":
      return "待执行";
    case "skipped":
      return "已跳过";
    default:
      return status;
  }
}
