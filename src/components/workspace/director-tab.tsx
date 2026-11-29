"use client";

import { Badge, Button, EmptyState, Spinner } from "@/components/ui";
import { useToast } from "@/components/ui/toast";
import {
  AgentRunDetail,
  AgentStep,
  AgentStepStatus,
  ChapterMeta,
  ContinuityResult,
} from "@/lib/types";
import {
  cn,
  formatDate,
  formatDateTime,
  formatWords,
} from "@/lib/utils";
import {
  ArrowUpRight,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  CircleSlash,
  Clapperboard,
  Clock3,
  FileText,
  ListChecks,
  Pause,
  Play,
  RotateCcw,
  ShieldCheck,
  Sparkles,
  Trash2,
  XCircle,
} from "lucide-react";
import Link from "next/link";
import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";

const RUN_STATUS: Record<
  string,
  { label: string; tone: "neutral" | "red" | "gold" | "jade" | "ink" }
> = {
  queued: { label: "排队中", tone: "neutral" },
  running: { label: "执行中", tone: "gold" },
  paused: { label: "已暂停", tone: "gold" },
  completed: { label: "已完成", tone: "jade" },
  failed: { label: "失败", tone: "red" },
  cancelled: { label: "已取消", tone: "neutral" },
};

const STEP_STATUS: Record<AgentStepStatus, string> = {
  pending: "待执行",
  running: "进行中",
  completed: "完成",
  failed: "失败",
  skipped: "跳过",
};

function statusIcon(status: AgentStepStatus) {
  if (status === "running") {
    return <Spinner className="h-3.5 w-3.5 text-cinnabar" />;
  }
  if (status === "completed") {
    return <CheckCircle2 className="h-3.5 w-3.5 text-jade" />;
  }
  if (status === "failed") {
    return <XCircle className="h-3.5 w-3.5 text-cinnabar" />;
  }
  if (status === "skipped") {
    return <CircleSlash className="h-3.5 w-3.5 text-ink-mute" />;
  }
  return <Clock3 className="h-3.5 w-3.5 text-ink-mute" />;
}

function durationLabel(ms: number): string {
  if (!ms) return "";
  if (ms < 1000) return `${ms}ms`;
  const seconds = Math.round(ms / 1000);
  if (seconds < 60) return `${seconds}s`;
  const minutes = Math.floor(seconds / 60);
  const rest = seconds % 60;
  return `${minutes}m${rest ? ` ${rest}s` : ""}`;
}

function costLabel(cost: number): string {
  if (!cost) return "";
  return cost < 0.01 ? `≈$${cost.toFixed(4)}` : `≈$${cost.toFixed(2)}`;
}

function reviewOf(step: AgentStep): ContinuityResult | null {
  const result = step.data.result as ContinuityResult | undefined;
  if (!result || !Array.isArray(result.issues)) return null;
  return result;
}

export function DirectorTab({
  projectId,
  chapters,
  hasKey,
  model,
  reviewModel,
  initialChapterId,
  onChanged,
}: {
  projectId: string;
  chapters: ChapterMeta[];
  hasKey: boolean;
  model: string;
  reviewModel: string;
  initialChapterId?: string;
  onChanged?: () => void;
}) {
  const defaultChapterId = useMemo(() => {
    if (
      initialChapterId &&
      chapters.some((chapter) => chapter.id === initialChapterId)
    ) {
      return initialChapterId;
    }
    return (
      chapters.find((chapter) => chapter.word_count === 0)?.id ||
      chapters[0]?.id ||
      ""
    );
  }, [chapters, initialChapterId]);
  const [chapterId, setChapterId] = useState(defaultChapterId);
  const [mode, setMode] = useState<"full" | "review">("full");
  const [overwrite, setOverwrite] = useState(false);
  const [annotate, setAnnotate] = useState(true);
  const [runs, setRuns] = useState<AgentRunDetail[]>([]);
  const [usage, setUsage] = useState<{
    calls: number;
    promptTokens: number;
    completionTokens: number;
    cost: number;
  } | null>(null);
  const [loading, setLoading] = useState(true);
  const [starting, setStarting] = useState(false);
  const [busyRun, setBusyRun] = useState("");
  const [error, setError] = useState("");
  const { toast } = useToast();
  const wasActive = useRef(false);

  const load = useCallback(
    async (quiet = false) => {
      if (!quiet) setLoading(true);
      try {
        const res = await fetch(`/api/projects/${projectId}/runs`);
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || "读取自动写作任务失败");
        setRuns(data.runs || []);
        setUsage(data.usage || null);
        if (!quiet) setError("");
      } catch (err) {
        if (!quiet) {
          setError(err instanceof Error ? err.message : "读取自动写作任务失败");
        }
      } finally {
        if (!quiet) setLoading(false);
      }
    },
    [projectId]
  );

  useEffect(() => {
    void load();
  }, [load]);

  const visibleRuns = runs.filter((run) => run.mode !== "eval");
  const active = visibleRuns.some(
    (run) => run.status === "queued" || run.status === "running"
  );

  useEffect(() => {
    if (!active) return;
    const timer = setInterval(() => {
      void load(true);
    }, 2500);
    return () => clearInterval(timer);
  }, [active, load]);

  useEffect(() => {
    if (wasActive.current && !active) {
      onChanged?.();
      const latest = visibleRuns[0];
      if (latest?.status === "completed") {
        toast(
          latest.mode === "full"
            ? "自动写作任务完成，正文与修订批注已就绪。"
            : "审稿完成，问题已整理成修订批注。"
        );
      } else if (latest?.status === "failed") {
        toast("自动写作任务失败，请查看步骤错误。", "error");
      }
    }
    wasActive.current = active;
  }, [active, visibleRuns, onChanged, toast]);

  const selectedChapter = chapters.find((chapter) => chapter.id === chapterId);
  const selectedHasContent = Boolean(selectedChapter?.word_count);
  const blockedByDone =
    mode === "full" && selectedChapter?.status === "done";
  const blockedByContent =
    mode === "full" && selectedHasContent && !overwrite;
  const canStart =
    hasKey &&
    Boolean(selectedChapter) &&
    !blockedByDone &&
    !blockedByContent &&
    (mode === "review" ? selectedHasContent : true);

  async function start() {
    if (!selectedChapter) return;
    setStarting(true);
    setError("");
    try {
      const res = await fetch(`/api/projects/${projectId}/runs`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          chapterId: selectedChapter.id,
          mode,
          overwrite,
          annotate,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "启动失败");
      toast("自动写作任务已启动，可离开本页，任务会继续执行。");
      await load(true);
      onChanged?.();
    } catch (err) {
      setError(err instanceof Error ? err.message : "启动失败");
    } finally {
      setStarting(false);
    }
  }

  async function act(
    runId: string,
    action: "pause" | "resume" | "cancel" | "retry",
    stepKey?: string
  ) {
    if (
      action === "retry" &&
      !window.confirm(
        "将重置这一步及其之后的步骤并重新执行。自动写作之前生成的修订批注会被重新生成，正文可能被再次重写。继续？"
      )
    ) {
      return;
    }
    setBusyRun(runId);
    try {
      const res = await fetch(`/api/runs/${runId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action, stepKey }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "操作失败");
      await load(true);
      if (action === "retry") onChanged?.();
    } catch (err) {
      toast(err instanceof Error ? err.message : "操作失败", "error");
    } finally {
      setBusyRun("");
    }
  }

  async function remove(runId: string) {
    if (!window.confirm("删除这条任务记录？已生成的正文和修订批注不会被删除。")) {
      return;
    }
    setBusyRun(runId);
    try {
      const res = await fetch(`/api/runs/${runId}`, { method: "DELETE" });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "删除失败");
      await load(true);
    } catch (err) {
      toast(err instanceof Error ? err.message : "删除失败", "error");
    } finally {
      setBusyRun("");
    }
  }

  return (
    <div className="grid gap-5 md:grid-cols-[340px_1fr]">
      <aside className="space-y-4">
        <section className="card p-4 sm:p-5">
          <div className="flex items-center gap-2">
            <span className="inline-flex h-7 w-7 items-center justify-center rounded-lg bg-cinnabar-wash text-cinnabar-dark">
              <Clapperboard className="h-3.5 w-3.5" />
            </span>
            <div>
              <h2 className="serif text-sm font-semibold text-ink">
                启动自动写作
              </h2>
              <p className="text-[9px] text-ink-mute">
                策划 → 写作 → 审稿 → 修订批注
              </p>
            </div>
          </div>

          <div className="mt-4 space-y-3">
            <div>
              <label className="label" htmlFor="director-chapter">
                章节
              </label>
              <select
                id="director-chapter"
                value={chapterId}
                onChange={(event) => setChapterId(event.target.value)}
                className="field !text-xs"
              >
                {chapters.map((chapter) => (
                  <option key={chapter.id} value={chapter.id}>
                    {chapter.title} ·{" "}
                    {chapter.word_count
                      ? formatWords(chapter.word_count) + " 字"
                      : "未写"}
                  </option>
                ))}
              </select>
              {selectedChapter?.summary ? (
                <p className="mt-1.5 line-clamp-3 text-[10px] leading-5 text-ink-mute">
                  {selectedChapter.summary}
                </p>
              ) : null}
            </div>

            <div>
              <span className="label">模式</span>
              <div className="mt-1.5 grid grid-cols-2 gap-1 rounded-lg bg-paper-deep/60 p-0.5">
                {[
                  { id: "full" as const, label: "完整流程" },
                  { id: "review" as const, label: "只审稿" },
                ].map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setMode(item.id)}
                    className={cn(
                      "h-8 cursor-pointer rounded-md text-[11px] transition",
                      mode === item.id
                        ? "bg-card text-ink shadow-sm"
                        : "text-ink-mute hover:text-ink"
                    )}
                  >
                    {item.label}
                  </button>
                ))}
              </div>
            </div>

            {mode === "full" ? (
              <label className="flex cursor-pointer items-start gap-2 rounded-lg border border-line-soft bg-card/40 px-2.5 py-2">
                <input
                  type="checkbox"
                  checked={overwrite}
                  onChange={(event) => setOverwrite(event.target.checked)}
                  className="mt-0.5 h-3.5 w-3.5 accent-cinnabar"
                />
                <span>
                  <span className="block text-[10px] font-medium text-ink">
                    覆盖现有草稿
                  </span>
                  <span className="block text-[9px] leading-4 text-ink-mute">
                    重写前会自动保存历史快照；不勾选时只能写空章节。
                  </span>
                </span>
              </label>
            ) : null}

            <label className="flex cursor-pointer items-start gap-2 rounded-lg border border-line-soft bg-card/40 px-2.5 py-2">
              <input
                type="checkbox"
                checked={annotate}
                onChange={(event) => setAnnotate(event.target.checked)}
                className="mt-0.5 h-3.5 w-3.5 accent-cinnabar"
              />
              <span>
                <span className="block text-[10px] font-medium text-ink">
                  审稿问题转为修订批注
                </span>
                <span className="block text-[9px] leading-4 text-ink-mute">
                  只生成批注，不自动改正文，也不自动记入事实库。
                </span>
              </span>
            </label>

            {blockedByDone ? (
              <p className="rounded-lg bg-cinnabar-wash px-2.5 py-2 text-[10px] leading-5 text-cinnabar-dark">
                本章已完稿。请先把状态改回草稿，或切换到「只审稿」。
              </p>
            ) : blockedByContent ? (
              <p className="rounded-lg bg-gold-wash/60 px-2.5 py-2 text-[10px] leading-5 text-[#6f5728]">
                本章已有正文。要重写请勾选「覆盖现有草稿」。
              </p>
            ) : mode === "review" && !selectedHasContent ? (
              <p className="rounded-lg bg-gold-wash/60 px-2.5 py-2 text-[10px] leading-5 text-[#6f5728]">
                本章还没有正文，无法只审稿。可以切换到「完整流程」先起草。
              </p>
            ) : (
              <p className="rounded-lg bg-paper-deep/45 px-2.5 py-2 text-[10px] leading-5 text-ink-mute">
                请先在章节编辑器里保存并关闭本章，避免编辑器的自动保存覆盖自动写作结果。
              </p>
            )}

            <div className="flex items-center justify-between gap-2 border-t border-line-soft pt-3 text-[9px] text-ink-mute">
              <span>写作 · {model || "未配置"}</span>
              <span>审稿 · {reviewModel || model || "未配置"}</span>
            </div>

            <Button
              variant="seal"
              size="sm"
              className="w-full"
              onClick={start}
              loading={starting}
              disabled={!canStart}
            >
              {!starting && <Sparkles className="h-3.5 w-3.5" />}
              开始自动写作 {selectedChapter ? `《${selectedChapter.title}》` : ""}
            </Button>
            {!hasKey ? (
              <p className="text-center text-[10px] text-ink-mute">
                需要先
                <Link
                  href="/settings"
                  className="mx-1 font-medium text-cinnabar underline underline-offset-4"
                >
                  配置模型
                </Link>
                才能启动。
              </p>
            ) : null}
          </div>
        </section>

        <div className="rounded-xl border border-line-soft bg-card/35 p-4 text-[10px] leading-5 text-ink-mute">
          <p className="flex items-center gap-1.5 font-medium text-ink-soft">
            <ShieldCheck className="h-3.5 w-3.5 text-jade" />
            作者确认门仍然有效
          </p>
          <p className="mt-1.5">
            自动写作只负责把正文和问题准备好。修订批注需要你逐条处理，记入事实库也需要你在「审稿 →
            记入事实库」中确认。
          </p>
        </div>
      </aside>

      <section className="min-w-0">
        {error ? (
          <p className="mb-3 rounded-lg bg-cinnabar-wash px-3 py-2 text-[11px] text-cinnabar-dark">
            {error}
          </p>
        ) : null}

        {usage && usage.calls > 0 ? (
          <div className="mb-3 flex flex-wrap items-center gap-x-4 gap-y-1 rounded-xl border border-line-soft bg-card/35 px-3.5 py-2 text-[9px] text-ink-mute">
            <span className="font-medium text-ink-soft">本书 AI 用量</span>
            <span>{usage.calls} 次调用</span>
            <span>
              {(usage.promptTokens + usage.completionTokens).toLocaleString(
                "zh-CN"
              )}{" "}
              tokens
            </span>
            {usage.cost > 0 ? <span>{costLabel(usage.cost)}</span> : null}
          </div>
        ) : null}

        {loading && !visibleRuns.length ? (
          <div className="flex items-center justify-center rounded-2xl border border-dashed border-line py-16">
            <Spinner className="h-5 w-5 text-cinnabar" />
          </div>
        ) : visibleRuns.length ? (
          <div className="space-y-3">
            {visibleRuns.map((run) => (
              <RunCard
                key={run.id}
                run={run}
                projectId={projectId}
                busy={busyRun === run.id}
                onAction={act}
                onDelete={remove}
              />
            ))}
          </div>
        ) : (
          <EmptyState
            icon={<Clapperboard className="h-5 w-5" />}
            title="自动写作还没有开工"
            description="选择一个章节并启动。任务在后台执行，可以切换到别的页签，甚至关闭页面后再回来查看进度。"
          />
        )}
      </section>
    </div>
  );
}

function RunCard({
  run,
  projectId,
  busy,
  onAction,
  onDelete,
}: {
  run: AgentRunDetail;
  projectId: string;
  busy: boolean;
  onAction: (
    runId: string,
    action: "pause" | "resume" | "cancel" | "retry",
    stepKey?: string
  ) => void;
  onDelete: (runId: string) => void;
}) {
  const [showSteps, setShowSteps] = useState(
    run.status === "running" || run.status === "failed"
  );
  const status = RUN_STATUS[run.status] || {
    label: run.status,
    tone: "neutral" as const,
  };
  const completed = run.steps.filter(
    (step) => step.status === "completed" || step.status === "skipped"
  ).length;
  const total = run.steps.length || 1;
  const tokens = run.steps.reduce(
    (sum, step) => sum + step.prompt_tokens + step.completion_tokens,
    0
  );
  const cost = run.steps.reduce((sum, step) => sum + (step.cost || 0), 0);
  const activeStep = run.steps.find((step) => step.status === "running");

  return (
    <div className="overflow-hidden rounded-2xl border border-line bg-card/45">
      <div className="flex flex-wrap items-start gap-x-3 gap-y-2 px-4 py-3.5">
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-1.5">
            <Badge tone={status.tone}>{status.label}</Badge>
            <span className="text-[9px] text-ink-mute">
              {run.mode === "full" ? "完整流程" : "只审稿"} ·{" "}
              {formatDate(run.created_at)}
            </span>
          </div>
          <p className="serif mt-1.5 truncate text-sm font-semibold text-ink">
            {run.chapter_title || "章节已删除"}
          </p>
          <p className="mt-0.5 text-[9px] text-ink-mute">
            {run.status === "running" && activeStep
              ? `正在执行：${activeStep.title}`
              : run.status === "queued"
                ? "等待后台调度"
                : `完成 ${completed}/${run.steps.length} 步${
                    tokens ? ` · ${tokens.toLocaleString("zh-CN")} tokens` : ""
                  }${cost ? ` · ${costLabel(cost)}` : ""}`}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          {run.chapter_id ? (
            <Link
              href={`/project/${projectId}/chapter/${run.chapter_id}`}
              className="inline-flex h-8 items-center gap-1 rounded-lg border border-line px-2.5 text-[10px] text-ink-soft transition hover:bg-card hover:text-ink"
            >
              打开章节
              <ArrowUpRight className="h-3 w-3" />
            </Link>
          ) : null}
          {run.status === "running" || run.status === "queued" ? (
            <Button
              size="sm"
              variant="outline"
              onClick={() => onAction(run.id, "pause")}
              disabled={busy}
            >
              <Pause className="h-3.5 w-3.5" />
              暂停
            </Button>
          ) : null}
          {run.status === "paused" ? (
            <Button
              size="sm"
              variant="outline"
              onClick={() => onAction(run.id, "resume")}
              disabled={busy}
            >
              <Play className="h-3.5 w-3.5" />
              继续
            </Button>
          ) : null}
          {["queued", "running", "paused"].includes(run.status) ? (
            <Button
              size="sm"
              variant="ghost"
              onClick={() => onAction(run.id, "cancel")}
              disabled={busy}
            >
              <XCircle className="h-3.5 w-3.5" />
              取消
            </Button>
          ) : null}
          {run.status === "failed" || run.status === "cancelled" ? (
            <Button
              size="sm"
              variant="outline"
              onClick={() => onAction(run.id, "retry")}
              disabled={busy}
            >
              <RotateCcw className="h-3.5 w-3.5" />
              重试
            </Button>
          ) : null}
          {!["queued", "running"].includes(run.status) ? (
            <Button
              size="sm"
              variant="ghost"
              onClick={() => onDelete(run.id)}
              disabled={busy}
              aria-label="删除任务记录"
            >
              <Trash2 className="h-3.5 w-3.5" />
            </Button>
          ) : null}
          <button
            onClick={() => setShowSteps((value) => !value)}
            className="inline-flex h-8 cursor-pointer items-center gap-0.5 rounded-lg px-1.5 text-[10px] text-ink-mute hover:text-ink"
          >
            {showSteps ? (
              <ChevronDown className="h-3.5 w-3.5" />
            ) : (
              <ChevronRight className="h-3.5 w-3.5" />
            )}
            步骤
          </button>
        </div>
      </div>

      <div className="h-0.5 bg-paper-deep/70">
        <div
          className={cn(
            "h-full transition-all",
            run.status === "failed"
              ? "bg-cinnabar"
              : run.status === "completed"
                ? "bg-jade"
                : "bg-gold"
          )}
          style={{ width: `${Math.round((completed / total) * 100)}%` }}
        />
      </div>

      {run.error ? (
        <p
          className={cn(
            "mx-4 mt-3 rounded-lg px-2.5 py-2 text-[10px] leading-5",
            run.status === "paused"
              ? "bg-gold-wash/60 text-[#6f5728]"
              : "bg-cinnabar-wash text-cinnabar-dark"
          )}
        >
          {run.error}
        </p>
      ) : null}

      {showSteps ? (
        <div className="space-y-2 px-4 py-3.5">
          {run.steps.map((step, index) => (
            <StepRow
              key={step.id}
              step={step}
              index={index}
              run={run}
              busy={busy}
              onRetry={(stepKey) => onAction(run.id, "retry", stepKey)}
            />
          ))}
          {run.finished_at ? (
            <p className="pt-1 text-right text-[9px] text-ink-mute">
              结束于 {formatDateTime(run.finished_at)}
            </p>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}

function StepRow({
  step,
  index,
  run,
  busy,
  onRetry,
}: {
  step: AgentStep;
  index: number;
  run: AgentRunDetail;
  busy: boolean;
  onRetry: (stepKey: string) => void;
}) {
  const [expanded, setExpanded] = useState(false);
  const review = reviewOf(step);
  const output = step.output || "";
  const tokens = step.prompt_tokens + step.completion_tokens;
  const canRetry =
    !["queued", "running"].includes(run.status) &&
    step.status !== "pending" &&
    step.status !== "running";

  return (
    <div
      className={cn(
        "rounded-xl border px-3 py-2.5 transition",
        step.status === "running"
          ? "border-cinnabar/30 bg-cinnabar-wash/20"
          : step.status === "failed"
            ? "border-cinnabar/25 bg-cinnabar-wash/15"
            : "border-line-soft bg-card/40"
      )}
    >
      <div className="flex flex-wrap items-center gap-2">
        <span className="inline-flex h-5 w-5 items-center justify-center rounded-md bg-paper-deep/70 text-[9px] font-medium text-ink-mute">
          {index + 1}
        </span>
        {statusIcon(step.status)}
        <span className="text-[11px] font-medium text-ink">{step.title}</span>
        <span className="text-[9px] text-ink-mute">
          {STEP_STATUS[step.status]}
        </span>
        {step.role ? (
          <Badge tone="neutral" className="!h-4 !px-1.5 !text-[9px]">
            {step.role}
          </Badge>
        ) : null}
        <span className="ml-auto flex items-center gap-2 text-[9px] text-ink-mute">
          {step.model ? <span>{step.model}</span> : null}
          {tokens ? <span>{tokens.toLocaleString("zh-CN")} tk</span> : null}
          {step.cost ? <span>{costLabel(step.cost)}</span> : null}
          {step.duration_ms ? <span>{durationLabel(step.duration_ms)}</span> : null}
          {canRetry ? (
            <button
              onClick={() => onRetry(step.step_key)}
              disabled={busy}
              className="inline-flex cursor-pointer items-center gap-0.5 rounded px-1 py-0.5 text-ink-mute transition hover:bg-ink/5 hover:text-cinnabar disabled:opacity-40"
              title="从这一步重跑，并重置后续步骤"
            >
              <RotateCcw className="h-3 w-3" />
              重跑
            </button>
          ) : null}
        </span>
      </div>

      {step.error ? (
        <p className="mt-2 rounded-lg bg-cinnabar-wash px-2.5 py-1.5 text-[10px] leading-5 text-cinnabar-dark">
          {step.error}
        </p>
      ) : null}

      {review ? (
        <div className="mt-2">
          <p className="text-[10px] leading-5 text-ink-soft">
            {review.summary || "审稿完成。"}
          </p>
          {review.issues.length ? (
            <ul className="mt-1.5 space-y-1">
              {review.issues.slice(0, expanded ? 15 : 3).map((issue, idx) => (
                <li
                  key={idx}
                  className="rounded-lg border border-line-soft bg-card px-2 py-1.5"
                >
                  <div className="flex items-start gap-1.5">
                    <Badge
                      tone={
                        issue.severity === "blocking"
                          ? "red"
                          : issue.severity === "warning"
                            ? "gold"
                            : "neutral"
                      }
                      className="!h-4 !px-1.5 !text-[9px]"
                    >
                      {issue.severity === "blocking"
                        ? "高"
                        : issue.severity === "warning"
                          ? "中"
                          : "提示"}
                    </Badge>
                    <span className="min-w-0 flex-1 text-[10px] leading-5 text-ink">
                      {issue.issue}
                    </span>
                  </div>
                  {issue.evidence ? (
                    <p className="mt-0.5 text-[9px] leading-4 text-ink-mute">
                      依据：{issue.evidence}
                    </p>
                  ) : null}
                </li>
              ))}
            </ul>
          ) : (
            <p className="mt-1 text-[10px] text-jade">
              没有发现明显的连续性问题。
            </p>
          )}
          {review.issues.length > 3 ? (
            <button
              onClick={() => setExpanded((value) => !value)}
              className="mt-1 cursor-pointer text-[9px] text-ink-mute hover:text-cinnabar"
            >
              {expanded ? "收起问题" : `展开全部 ${review.issues.length} 条`}
            </button>
          ) : null}
        </div>
      ) : output ? (
        <div className="mt-2">
          <p
            className={cn(
              "whitespace-pre-wrap text-[10px] leading-5 text-ink-soft",
              !expanded && "line-clamp-4"
            )}
          >
            {output}
          </p>
          {output.length > 220 ? (
            <button
              onClick={() => setExpanded((value) => !value)}
              className="mt-1 cursor-pointer text-[9px] text-ink-mute hover:text-cinnabar"
            >
              {expanded ? "收起" : "展开全文"}
            </button>
          ) : null}
        </div>
      ) : null}

      {step.step_key === "write" ? (
        <div className="mt-1.5 flex items-center gap-2 text-[9px] text-ink-mute">
          <FileText className="h-3 w-3" />
          已写入章节正文
          {typeof step.data.wordCount === "number" ? (
            <span>· {formatWords(step.data.wordCount)} 字</span>
          ) : null}
          {step.data.overwritten ? <span>· 覆盖前已保存快照</span> : null}
        </div>
      ) : null}

      {step.step_key === "annotate" && step.status === "completed" ? (
        <div className="mt-1.5 flex items-center gap-1.5 text-[9px] text-ink-mute">
          <ListChecks className="h-3 w-3" />
          {typeof step.data.created === "number"
            ? `生成 ${step.data.created} 条修订批注`
            : "批注整理完成"}
          {typeof step.data.skippedInfo === "number" && step.data.skippedInfo > 0
            ? ` · 跳过 ${step.data.skippedInfo} 条提示`
            : ""}
        </div>
      ) : null}
    </div>
  );
}
