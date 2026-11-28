"use client";

import { Badge, Button, EmptyState, Modal, Spinner } from "@/components/ui";
import { useToast } from "@/components/ui/toast";
import {
  ChapterMeta,
  EvalExperimentDetail,
  EvalRatings,
  EvalVariantDetail,
  UsageBreakdownRow,
  UsageSummary,
} from "@/lib/types";
import {
  cn,
  formatDate,
  formatWords,
} from "@/lib/utils";
import {
  BarChart3,
  Eye,
  FileText,
  FlaskConical,
  RotateCcw,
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

type VariantDraft = {
  label: string;
  model: string;
  reviewModel: string;
  reviewThinking: boolean;
};

type UsageData = {
  rows: UsageBreakdownRow[];
  summary: UsageSummary;
};

const KIND_LABEL: Record<string, string> = {
  director_plan: "导演策划",
  director_write: "导演写作",
  director_review: "导演审稿",
  continuity: "章节审稿",
  book_audit: "全书体检",
  canon_extract: "正史提取",
  impact: "影响分析",
  revision_suggest: "修订建议",
};

const RUN_LABEL: Record<string, string> = {
  queued: "排队中",
  running: "执行中",
  paused: "已暂停",
  completed: "已完成",
  failed: "失败",
  cancelled: "已取消",
};

function runTone(status: string | null) {
  if (status === "completed") return "jade" as const;
  if (status === "failed") return "red" as const;
  if (status === "running" || status === "paused") return "gold" as const;
  return "neutral" as const;
}

function money(value: number): string {
  if (!value) return "—";
  return value < 0.01 ? `≈$${value.toFixed(4)}` : `≈$${value.toFixed(2)}`;
}

function tokens(value: number): string {
  return value ? value.toLocaleString("zh-CN") : "0";
}

function duration(ms: number): string {
  if (!ms) return "—";
  if (ms < 1000) return `${ms}ms`;
  const seconds = Math.round(ms / 1000);
  if (seconds < 60) return `${seconds}s`;
  return `${Math.floor(seconds / 60)}m ${seconds % 60}s`;
}

function percent(value: number): string {
  return `${(value * 100).toFixed(1)}%`;
}

export function EvalTab({
  projectId,
  chapters,
  hasKey,
  model,
  reviewModel,
  reviewThinking,
  modelOptions,
  onChanged,
}: {
  projectId: string;
  chapters: ChapterMeta[];
  hasKey: boolean;
  model: string;
  reviewModel: string;
  reviewThinking: boolean;
  modelOptions: string[];
  onChanged?: () => void;
}) {
  const defaultChapterId = useMemo(() => {
    return (
      chapters.find(
        (chapter) => chapter.status !== "done" && chapter.word_count > 0
      )?.id ||
      chapters.find((chapter) => chapter.status !== "done")?.id ||
      chapters[0]?.id ||
      ""
    );
  }, [chapters]);
  const [chapterId, setChapterId] = useState(defaultChapterId);
  const [name, setName] = useState("");
  const [promptVersion, setPromptVersion] = useState("v2.2");
  const [notes, setNotes] = useState("");
  const [variants, setVariants] = useState<VariantDraft[]>([
    {
      label: "方案 A",
      model,
      reviewModel,
      reviewThinking,
    },
  ]);
  const [experiments, setExperiments] = useState<EvalExperimentDetail[]>([]);
  const [usage, setUsage] = useState<UsageData | null>(null);
  const [loading, setLoading] = useState(true);
  const [starting, setStarting] = useState(false);
  const [busy, setBusy] = useState("");
  const [error, setError] = useState("");
  const [selected, setSelected] = useState<{
    experimentId: string;
    variantId: string;
  } | null>(null);
  const { toast } = useToast();
  const wasActive = useRef(false);

  const load = useCallback(
    async (quiet = false) => {
      if (!quiet) setLoading(true);
      try {
        const res = await fetch(`/api/projects/${projectId}/eval`);
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || "读取评测数据失败");
        setExperiments(data.experiments || []);
        setUsage(data.usage || null);
        if (!quiet) setError("");
      } catch (err) {
        if (!quiet) {
          setError(err instanceof Error ? err.message : "读取评测数据失败");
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

  const active = experiments.some((experiment) =>
    experiment.variants.some(
      (variant) =>
        variant.run_status === "queued" || variant.run_status === "running"
    )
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
      const failed = experiments.some((experiment) =>
        experiment.variants.some(
          (variant) => variant.run_status === "failed"
        )
      );
      toast(
        failed
          ? "评测已结束，有方案失败，请查看错误或重跑。"
          : "评测实验已结束，可以比较各方案指标了。",
        failed ? "error" : "success"
      );
      onChanged?.();
    }
    wasActive.current = active;
  }, [active, experiments, toast, onChanged]);

  const selectedExperiment = selected
    ? experiments.find((experiment) => experiment.id === selected.experimentId)
    : undefined;
  const selectedVariant = selectedExperiment?.variants.find(
    (variant) => variant.id === selected?.variantId
  );

  const selectedChapter = chapters.find((chapter) => chapter.id === chapterId);
  const canStart =
    hasKey &&
    Boolean(selectedChapter) &&
    selectedChapter?.status !== "done" &&
    variants.length > 0;

  function updateVariant(index: number, patch: Partial<VariantDraft>) {
    setVariants((prev) =>
      prev.map((variant, current) =>
        current === index ? { ...variant, ...patch } : variant
      )
    );
  }

  function addVariant() {
    setVariants((prev) => {
      if (prev.length >= 4) return prev;
      return [
        ...prev,
        {
          label: `方案 ${String.fromCharCode(65 + prev.length)}`,
          model,
          reviewModel,
          reviewThinking,
        },
      ];
    });
  }

  async function start() {
    if (!selectedChapter) return;
    setStarting(true);
    setError("");
    try {
      const res = await fetch(`/api/projects/${projectId}/eval`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          chapterId: selectedChapter.id,
          name,
          promptVersion,
          notes,
          variants,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "创建评测失败");
      toast("评测实验已启动，后台会依次生成并审稿。");
      setName("");
      setNotes("");
      await load(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : "创建评测失败");
    } finally {
      setStarting(false);
    }
  }

  async function act(url: string, success: string, body?: unknown) {
    setBusy(url);
    try {
      const res = await fetch(url, {
        method: "POST",
        headers: body ? { "Content-Type": "application/json" } : undefined,
        body: body ? JSON.stringify(body) : undefined,
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "操作失败");
      toast(success);
      await load(true);
      onChanged?.();
      return true;
    } catch (err) {
      toast(err instanceof Error ? err.message : "操作失败", "error");
      return false;
    } finally {
      setBusy("");
    }
  }

  async function cancelRun(runId: string) {
    setBusy(runId);
    try {
      const res = await fetch(`/api/runs/${runId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "cancel" }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "取消失败");
      toast("已请求取消，当前步骤结束后停止。");
      await load(true);
    } catch (err) {
      toast(err instanceof Error ? err.message : "取消失败", "error");
    } finally {
      setBusy("");
    }
  }

  async function resumeRun(runId: string) {
    setBusy(runId);
    try {
      const res = await fetch(`/api/runs/${runId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "resume" }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "继续失败");
      toast("任务已继续。");
      await load(true);
    } catch (err) {
      toast(err instanceof Error ? err.message : "继续失败", "error");
    } finally {
      setBusy("");
    }
  }

  async function deleteExperiment(experimentId: string) {
    if (
      !window.confirm(
        "删除这个评测实验？实验记录会消失，但已经应用到章节的正文不会受影响。"
      )
    ) {
      return;
    }
    setBusy(experimentId);
    try {
      const res = await fetch(`/api/eval/experiments/${experimentId}`, {
        method: "DELETE",
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "删除失败");
      if (selected?.experimentId === experimentId) setSelected(null);
      await load(true);
      toast("评测实验已删除。");
    } catch (err) {
      toast(err instanceof Error ? err.message : "删除失败", "error");
    } finally {
      setBusy("");
    }
  }

  async function rerun(variant: EvalVariantDetail) {
    if (
      !window.confirm(
        "重新跑这个方案？会清空它已有的正文、指标和人工评分，并从评测基线重新生成。"
      )
    ) {
      return;
    }
    await act(
      `/api/eval/variants/${variant.id}/rerun`,
      "方案已重新排队。"
    );
  }

  async function apply(variant: EvalVariantDetail) {
    if (
      !window.confirm(
        "把这个方案生成的正文应用到章节？应用前会自动保存历史快照。"
      )
    ) {
      return;
    }
    const success = await act(
      `/api/eval/variants/${variant.id}/apply`,
      "已应用到章节，并保存了快照。"
    );
    if (success) setSelected(null);
  }

  async function saveRatings(
    variant: EvalVariantDetail,
    ratings: EvalRatings,
    variantNotes: string
  ) {
    setBusy(variant.id);
    try {
      const res = await fetch(`/api/eval/variants/${variant.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ratings, notes: variantNotes }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "保存评分失败");
      toast("评分已保存。");
      await load(true);
    } catch (err) {
      toast(err instanceof Error ? err.message : "保存评分失败", "error");
    } finally {
      setBusy("");
    }
  }

  return (
    <div className="grid gap-5 md:grid-cols-[360px_1fr]">
      <aside className="space-y-4">
        <section className="card p-4 sm:p-5">
          <div className="flex items-center gap-2">
            <span className="inline-flex h-7 w-7 items-center justify-center rounded-lg bg-cinnabar-wash text-cinnabar-dark">
              <FlaskConical className="h-3.5 w-3.5" />
            </span>
            <div>
              <h2 className="serif text-sm font-semibold text-ink">
                新建评测实验
              </h2>
              <p className="text-[9px] text-ink-mute">
                同一章、同一基线，比较不同模型与配置
              </p>
            </div>
          </div>

          <div className="mt-4 space-y-3">
            <div>
              <label className="label" htmlFor="eval-chapter">
                章节
              </label>
              <select
                id="eval-chapter"
                value={chapterId}
                onChange={(event) => setChapterId(event.target.value)}
                className="field !text-xs"
              >
                {chapters.map((chapter) => (
                  <option key={chapter.id} value={chapter.id}>
                    {chapter.title} ·{" "}
                    {chapter.status === "done"
                      ? "已完稿"
                      : chapter.word_count
                        ? `${formatWords(chapter.word_count)} 字`
                        : "未写"}
                  </option>
                ))}
              </select>
              {selectedChapter?.status === "done" ? (
                <p className="mt-1.5 rounded-lg bg-cinnabar-wash px-2.5 py-2 text-[10px] leading-5 text-cinnabar-dark">
                  完稿章节不能直接评测。请先在编辑器里把状态改回草稿。
                </p>
              ) : (
                <p className="mt-1.5 text-[9px] leading-4 text-ink-mute">
                  实验以当前正文为基线。结束后会自动恢复，不会留下测试稿。
                  开始前请先保存并关闭章节编辑器，避免自动保存覆盖评测过程。
                </p>
              )}
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <label className="label" htmlFor="eval-name">
                  实验名 · 可选
                </label>
                <input
                  id="eval-name"
                  value={name}
                  onChange={(event) => setName(event.target.value)}
                  placeholder="例：Flash vs GLM"
                  className="field !text-xs"
                />
              </div>
              <div>
                <label className="label" htmlFor="eval-prompt">
                  提示词版本
                </label>
                <input
                  id="eval-prompt"
                  value={promptVersion}
                  onChange={(event) => setPromptVersion(event.target.value)}
                  placeholder="v2.2"
                  className="field font-mono !text-xs"
                />
              </div>
            </div>

            <div>
              <div className="mb-1.5 flex items-center justify-between">
                <span className="label !mb-0">评测方案 · 最多 4 个</span>
                <button
                  type="button"
                  onClick={addVariant}
                  disabled={variants.length >= 4}
                  className="cursor-pointer text-[9px] font-medium text-cinnabar hover:underline disabled:cursor-not-allowed disabled:opacity-40"
                >
                  + 添加方案
                </button>
              </div>
              <div className="space-y-2">
                {variants.map((variant, index) => (
                  <div
                    key={index}
                    className="rounded-xl border border-line-soft bg-card/40 p-2.5"
                  >
                    <div className="flex items-center gap-2">
                      <input
                        value={variant.label}
                        onChange={(event) =>
                          updateVariant(index, { label: event.target.value })
                        }
                        placeholder={`方案 ${index + 1}`}
                        className="field h-7 !px-2 !text-[10px]"
                      />
                      {variants.length > 1 ? (
                        <button
                          type="button"
                          onClick={() =>
                            setVariants((prev) =>
                              prev.filter((_, current) => current !== index)
                            )
                          }
                          className="inline-flex h-7 w-7 shrink-0 cursor-pointer items-center justify-center rounded-md text-ink-mute hover:bg-cinnabar-wash hover:text-cinnabar"
                          aria-label="删除方案"
                        >
                          <Trash2 className="h-3 w-3" />
                        </button>
                      ) : null}
                    </div>
                    <div className="mt-2 grid gap-2 sm:grid-cols-2">
                      <div>
                        <label className="mb-1 block text-[9px] text-ink-mute">
                          写作模型
                        </label>
                        <input
                          value={variant.model}
                          onChange={(event) =>
                            updateVariant(index, { model: event.target.value })
                          }
                          list="eval-model-options"
                          className="field h-7 font-mono !px-2 !text-[10px]"
                        />
                      </div>
                      <div>
                        <label className="mb-1 block text-[9px] text-ink-mute">
                          审稿模型
                        </label>
                        <input
                          value={variant.reviewModel}
                          onChange={(event) =>
                            updateVariant(index, {
                              reviewModel: event.target.value,
                            })
                          }
                          list="eval-model-options"
                          className="field h-7 font-mono !px-2 !text-[10px]"
                        />
                      </div>
                    </div>
                    <label className="mt-2 flex cursor-pointer items-start gap-2 text-[9px] text-ink-soft">
                      <input
                        type="checkbox"
                        checked={variant.reviewThinking}
                        onChange={(event) =>
                          updateVariant(index, {
                            reviewThinking: event.target.checked,
                          })
                        }
                        className="mt-0.5 h-3 w-3 accent-cinnabar"
                      />
                      <span>
                        允许写作与审稿深度思考
                        <span className="block text-[8px] leading-4 text-ink-mute">
                          默认关闭更稳定；开启后可能提升质量，但更容易耗尽输出预算。
                        </span>
                      </span>
                    </label>
                  </div>
                ))}
              </div>
              <datalist id="eval-model-options">
                {modelOptions.map((option) => (
                  <option key={option} value={option} />
                ))}
              </datalist>
            </div>

            <div>
              <label className="label" htmlFor="eval-notes">
                实验备注 · 可选
              </label>
              <textarea
                id="eval-notes"
                value={notes}
                onChange={(event) => setNotes(event.target.value)}
                rows={2}
                placeholder="这一轮想验证什么？"
                className="field resize-none !text-[10px] leading-5"
              />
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
              开始评测 {variants.length} 个方案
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
                。
              </p>
            ) : null}
          </div>
        </section>

        <UsagePanel usage={usage} />
      </aside>

      <section className="min-w-0">
        {error ? (
          <p className="mb-3 rounded-lg bg-cinnabar-wash px-3 py-2 text-[11px] text-cinnabar-dark">
            {error}
          </p>
        ) : null}

        {loading && !experiments.length ? (
          <div className="flex items-center justify-center rounded-2xl border border-dashed border-line py-16">
            <Spinner className="h-5 w-5 text-cinnabar" />
          </div>
        ) : experiments.length ? (
          <div className="space-y-4">
            {experiments.map((experiment) => (
              <ExperimentCard
                key={experiment.id}
                experiment={experiment}
                busy={busy}
                onOpen={(variant) =>
                  setSelected({
                    experimentId: experiment.id,
                    variantId: variant.id,
                  })
                }
                onDelete={() => deleteExperiment(experiment.id)}
                onRerun={rerun}
                onApply={apply}
                onCancel={cancelRun}
                onResume={resumeRun}
              />
            ))}
          </div>
        ) : (
          <EmptyState
            icon={<FlaskConical className="h-5 w-5" />}
            title="还没有评测实验"
            description="选一个代表章节，添加两个不同模型或配置，后台会按同一基线分别生成并审稿。完成后可以比较矛盾数、重复率、token、费用和人工评分。"
          />
        )}
      </section>

      <VariantDetailModal
        open={Boolean(selectedVariant)}
        onClose={() => setSelected(null)}
        projectId={projectId}
        experiment={selectedExperiment}
        variant={selectedVariant}
        busy={busy === (selectedVariant?.id || "")}
        onSaveRatings={saveRatings}
        onApply={apply}
        onRerun={rerun}
        onCancel={cancelRun}
        onResume={resumeRun}
      />
    </div>
  );
}

function ExperimentCard({
  experiment,
  busy,
  onOpen,
  onDelete,
  onRerun,
  onApply,
  onCancel,
  onResume,
}: {
  experiment: EvalExperimentDetail;
  busy: string;
  onOpen: (variant: EvalVariantDetail) => void;
  onDelete: () => void;
  onRerun: (variant: EvalVariantDetail) => void;
  onApply: (variant: EvalVariantDetail) => void;
  onCancel: (runId: string) => void;
  onResume: (runId: string) => void;
}) {
  const completed = experiment.variants.filter(
    (variant) => variant.run_status === "completed"
  ).length;
  const failed = experiment.variants.some(
    (variant) => variant.run_status === "failed"
  );
  const running = experiment.variants.some(
    (variant) =>
      variant.run_status === "queued" || variant.run_status === "running"
  );
  const paused = experiment.variants.some(
    (variant) => variant.run_status === "paused"
  );
  const allCancelled =
    experiment.variants.length > 0 &&
    experiment.variants.every(
      (variant) => variant.run_status === "cancelled"
    );
  const summaryLabel = running
    ? "进行中"
    : paused
      ? "已暂停"
      : failed
        ? "有方案失败"
        : allCancelled
          ? "已取消"
          : `${completed}/${experiment.variants.length} 已完成`;
  const summaryTone = failed
    ? ("red" as const)
    : running || paused
      ? ("gold" as const)
      : allCancelled
        ? ("neutral" as const)
        : ("jade" as const);

  return (
    <div className="overflow-hidden rounded-2xl border border-line bg-card/45">
      <div className="flex flex-wrap items-start gap-x-3 gap-y-2 border-b border-line-soft px-4 py-3.5">
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-1.5">
            <Badge tone={summaryTone}>{summaryLabel}</Badge>
            {experiment.prompt_version ? (
              <Badge tone="neutral">{experiment.prompt_version}</Badge>
            ) : null}
            <span className="text-[9px] text-ink-mute">
              {formatDate(experiment.created_at)}
            </span>
          </div>
          <p className="serif mt-1.5 truncate text-sm font-semibold text-ink">
            {experiment.name}
          </p>
          <p className="mt-0.5 truncate text-[9px] text-ink-mute">
            {experiment.chapter_title || "章节已删除"} · 基线{" "}
            {formatWords(experiment.baseline_words)} 字 ·{" "}
            {experiment.variants.length} 个方案
          </p>
          {experiment.notes ? (
            <p className="mt-1 line-clamp-2 text-[10px] leading-5 text-ink-soft">
              {experiment.notes}
            </p>
          ) : null}
        </div>
        <Button
          size="sm"
          variant="ghost"
          onClick={onDelete}
          disabled={busy === experiment.id}
          aria-label="删除评测实验"
        >
          <Trash2 className="h-3.5 w-3.5" />
        </Button>
      </div>

      <div className="grid gap-2 p-4 md:grid-cols-2">
        {experiment.variants.map((variant) => {
          const metrics = variant.metrics;
          const status = variant.run_status;
          const isRunning = status === "running" || status === "queued";
          const isPaused = status === "paused";
          const progress =
            variant.steps_total > 0
              ? Math.round((variant.steps_done / variant.steps_total) * 100)
              : 0;
          return (
            <div
              key={variant.id}
              className={cn(
                "rounded-xl border p-3 transition",
                status === "failed"
                  ? "border-cinnabar/25 bg-cinnabar-wash/10"
                  : "border-line-soft bg-card/50"
              )}
            >
              <div className="flex flex-wrap items-center gap-1.5">
                <p className="min-w-0 flex-1 truncate text-[11px] font-semibold text-ink">
                  {variant.label}
                </p>
                <Badge tone={runTone(status)}>
                  {status ? RUN_LABEL[status] || status : "未开始"}
                </Badge>
                {variant.review_thinking ? (
                  <Badge tone="gold">思考</Badge>
                ) : null}
                {variant.ratings.overall ? (
                  <Badge tone="jade">{variant.ratings.overall}/5</Badge>
                ) : null}
              </div>

              <p className="mt-1 truncate font-mono text-[9px] text-ink-mute">
                {variant.model || "—"} / {variant.review_model || "—"}
              </p>

              {metrics ? (
                <div className="mt-2 grid grid-cols-3 gap-1.5 text-[9px]">
                  <Metric label="字数" value={formatWords(metrics.wordCount)} />
                  <Metric
                    label="问题"
                    value={`${metrics.issues}（${metrics.blocking}高）`}
                    tone={metrics.blocking ? "red" : undefined}
                  />
                  <Metric
                    label="重复句"
                    value={percent(metrics.repeatedSentenceRatio)}
                  />
                  <Metric label="Tokens" value={tokens(
                    metrics.promptTokens + metrics.completionTokens
                  )} />
                  <Metric label="费用" value={money(metrics.cost)} />
                  <Metric label="耗时" value={duration(metrics.durationMs)} />
                </div>
              ) : (
                <p className="mt-2 text-[9px] leading-4 text-ink-mute">
                  {isRunning
                    ? variant.run_current_step
                      ? `正在执行：${variant.run_current_step}`
                      : "等待后台调度"
                    : status === "failed"
                      ? variant.run_error || "执行失败"
                      : "等待生成"}
                </p>
              )}

              {isRunning && variant.steps_total ? (
                <div className="mt-2 h-0.5 overflow-hidden rounded-full bg-paper-deep">
                  <div
                    className="h-full bg-gold transition-all"
                    style={{ width: `${progress}%` }}
                  />
                </div>
              ) : null}

              {variant.run_error && status !== "failed" ? (
                <p className="mt-1.5 text-[9px] leading-4 text-cinnabar-dark">
                  {variant.run_error}
                </p>
              ) : null}

              <div className="mt-2 flex flex-wrap items-center gap-1">
                <Button
                  size="sm"
                  variant="outline"
                  className="!h-7 !px-2 !text-[9px]"
                  onClick={() => onOpen(variant)}
                >
                  <Eye className="h-3 w-3" />
                  查看
                </Button>
                {isRunning && variant.agent_run_id ? (
                  <Button
                    size="sm"
                    variant="ghost"
                    className="!h-7 !px-2 !text-[9px]"
                    onClick={() => onCancel(variant.agent_run_id!)}
                    disabled={busy === variant.agent_run_id}
                  >
                    <XCircle className="h-3 w-3" />
                    取消
                  </Button>
                ) : null}
                {isPaused && variant.agent_run_id ? (
                  <Button
                    size="sm"
                    variant="outline"
                    className="!h-7 !px-2 !text-[9px]"
                    onClick={() => onResume(variant.agent_run_id!)}
                    disabled={busy === variant.agent_run_id}
                  >
                    <RotateCcw className="h-3 w-3" />
                    继续
                  </Button>
                ) : null}
                {!isRunning ? (
                  <Button
                    size="sm"
                    variant="ghost"
                    className="!h-7 !px-2 !text-[9px]"
                    onClick={() => onRerun(variant)}
                    disabled={busy === variant.id}
                  >
                    <RotateCcw className="h-3 w-3" />
                    重跑
                  </Button>
                ) : null}
                {variant.generated_content && !isRunning ? (
                  <Button
                    size="sm"
                    variant="ghost"
                    className="!h-7 !px-2 !text-[9px]"
                    onClick={() => onApply(variant)}
                    disabled={busy === variant.id}
                  >
                    <FileText className="h-3 w-3" />
                    应用到章节
                  </Button>
                ) : null}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

function Metric({
  label,
  value,
  tone,
}: {
  label: string;
  value: string;
  tone?: "red";
}) {
  return (
    <div className="rounded-md bg-paper-deep/45 px-1.5 py-1">
      <p className="text-[8px] text-ink-mute">{label}</p>
      <p
        className={cn(
          "truncate font-medium text-ink-soft",
          tone === "red" && "text-cinnabar-dark"
        )}
      >
        {value}
      </p>
    </div>
  );
}

function UsagePanel({ usage }: { usage: UsageData | null }) {
  const summary = usage?.summary;
  if (!summary || !summary.calls) {
    return (
      <div className="rounded-xl border border-line-soft bg-card/35 p-4 text-[10px] leading-5 text-ink-mute">
        <p className="flex items-center gap-1.5 font-medium text-ink-soft">
          <BarChart3 className="h-3.5 w-3.5" />
          AI 用量
        </p>
        <p className="mt-1.5">还没有调用记录。</p>
      </div>
    );
  }

  return (
    <div className="rounded-xl border border-line-soft bg-card/35 p-4">
      <p className="flex items-center gap-1.5 text-[10px] font-medium text-ink-soft">
        <BarChart3 className="h-3.5 w-3.5" />
        本书 AI 用量
      </p>
      <div className="mt-2 grid grid-cols-2 gap-1.5 text-[9px]">
        <Metric label="调用" value={`${summary.calls} 次`} />
        <Metric
          label="Tokens"
          value={tokens(summary.promptTokens + summary.completionTokens)}
        />
        <Metric label="估算费用" value={money(summary.cost)} />
        <Metric
          label="思考 / 输出"
          value={`${tokens(summary.completionTokens)} 输出`}
        />
      </div>

      {summary.byKind.length ? (
        <div className="mt-3">
          <p className="text-[9px] font-medium text-ink-mute">按任务</p>
          <div className="mt-1 space-y-1">
            {summary.byKind.slice(0, 5).map((row) => (
              <div
                key={row.kind}
                className="flex items-center gap-2 text-[9px] text-ink-soft"
              >
                <span className="min-w-0 flex-1 truncate">
                  {KIND_LABEL[row.kind] || row.kind}
                </span>
                <span className="text-ink-mute">{row.calls} 次</span>
                <span className="w-14 text-right text-ink-mute">
                  {money(row.cost)}
                </span>
              </div>
            ))}
          </div>
        </div>
      ) : null}

      {summary.byModel.length ? (
        <div className="mt-3 border-t border-line-soft pt-2">
          <p className="text-[9px] font-medium text-ink-mute">按模型</p>
          <div className="mt-1 space-y-1">
            {summary.byModel.slice(0, 4).map((row) => (
              <div
                key={row.model}
                className="flex items-center gap-2 text-[9px] text-ink-soft"
              >
                <span className="min-w-0 flex-1 truncate font-mono">
                  {row.model}
                </span>
                <span className="text-ink-mute">
                  {tokens(row.tokens)} tk
                </span>
              </div>
            ))}
          </div>
        </div>
      ) : null}
    </div>
  );
}

function VariantDetailModal({
  open,
  onClose,
  projectId,
  experiment,
  variant,
  busy,
  onSaveRatings,
  onApply,
  onRerun,
  onCancel,
  onResume,
}: {
  open: boolean;
  onClose: () => void;
  projectId: string;
  experiment?: EvalExperimentDetail;
  variant?: EvalVariantDetail;
  busy: boolean;
  onSaveRatings: (
    variant: EvalVariantDetail,
    ratings: EvalRatings,
    notes: string
  ) => Promise<void>;
  onApply: (variant: EvalVariantDetail) => void;
  onRerun: (variant: EvalVariantDetail) => void;
  onCancel: (runId: string) => void;
  onResume: (runId: string) => void;
}) {
  const [ratings, setRatings] = useState<EvalRatings>({});
  const [notes, setNotes] = useState("");
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    setRatings(variant?.ratings || {});
    setNotes(variant?.notes || "");
  }, [variant?.id]);

  if (!open || !variant) return null;
  const metrics = variant.metrics;
  const status = variant.run_status;

  async function save() {
    setSaving(true);
    try {
      await onSaveRatings(variant!, ratings, notes);
    } finally {
      setSaving(false);
    }
  }

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={`${variant.label} · 评测结果`}
      description={`${experiment?.chapter_title || experiment?.name || ""}${
        experiment?.prompt_version ? ` · ${experiment.prompt_version}` : ""
      }`}
      size="xl"
      footer={
        <>
          <Button variant="ghost" size="sm" onClick={onClose}>
            关闭
          </Button>
          {variant.agent_run_id &&
          (status === "running" || status === "queued") ? (
            <Button
              size="sm"
              variant="outline"
              onClick={() => onCancel(variant.agent_run_id!)}
              disabled={busy}
            >
              取消
            </Button>
          ) : null}
          {variant.agent_run_id && status === "paused" ? (
            <Button
              size="sm"
              variant="outline"
              onClick={() => onResume(variant.agent_run_id!)}
              disabled={busy}
            >
              继续
            </Button>
          ) : null}
          {status !== "running" && status !== "queued" ? (
            <Button
              size="sm"
              variant="outline"
              onClick={() => onRerun(variant)}
              disabled={busy}
            >
              <RotateCcw className="h-3.5 w-3.5" />
              重跑
            </Button>
          ) : null}
          {variant.generated_content &&
          status !== "running" &&
          status !== "queued" ? (
            <Button
              size="sm"
              variant="secondary"
              onClick={() => onApply(variant)}
              disabled={busy}
            >
              <FileText className="h-3.5 w-3.5" />
              应用到章节
            </Button>
          ) : null}
          <Button
            size="sm"
            variant="seal"
            onClick={save}
            loading={saving}
            disabled={!metrics}
          >
            保存评分
          </Button>
        </>
      }
    >
      <div className="mb-3 flex flex-wrap items-center gap-1.5">
        <Badge tone={runTone(status)}>
          {status ? RUN_LABEL[status] || status : "未开始"}
        </Badge>
        <span className="font-mono text-[9px] text-ink-mute">
          {variant.model} / {variant.review_model}
        </span>
        {variant.review_thinking ? <Badge tone="gold">思考</Badge> : null}
      </div>

      {metrics ? (
        <div className="mb-4 grid grid-cols-2 gap-2 sm:grid-cols-4">
          <Metric label="正文" value={`${formatWords(metrics.wordCount)} 字`} />
          <Metric
            label="审稿问题"
            value={`${metrics.issues} 条`}
            tone={metrics.blocking ? "red" : undefined}
          />
          <Metric
            label="高 / 中 / 提示"
            value={`${metrics.blocking} / ${metrics.warning} / ${metrics.info}`}
          />
          <Metric
            label="重复 4-gram"
            value={percent(metrics.repeated4GramRatio)}
          />
          <Metric
            label="重复句"
            value={percent(metrics.repeatedSentenceRatio)}
          />
          <Metric
            label="Tokens"
            value={tokens(metrics.promptTokens + metrics.completionTokens)}
          />
          <Metric label="估算费用" value={money(metrics.cost)} />
          <Metric label="耗时" value={duration(metrics.durationMs)} />
        </div>
      ) : (
        <div className="mb-4 rounded-xl border border-dashed border-line px-3 py-8 text-center text-[10px] text-ink-mute">
          {status === "failed"
            ? variant.run_error || "这个方案执行失败。"
            : status === "running" || status === "queued"
              ? "正在生成，完成后会显示指标。"
              : "还没有生成结果。"}
        </div>
      )}

      {variant.review?.issues.length ? (
        <div className="mb-4">
          <p className="mb-1.5 text-[10px] font-medium text-ink">审稿问题</p>
          <ul className="space-y-1.5">
            {variant.review.issues.map((issue, index) => (
              <li
                key={index}
                className="rounded-lg border border-line-soft bg-card px-2.5 py-2"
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
        </div>
      ) : null}

      <div className="grid gap-4 lg:grid-cols-[1fr_260px]">
        <div>
          <p className="mb-1.5 flex items-center gap-1.5 text-[10px] font-medium text-ink">
            <FileText className="h-3.5 w-3.5" />
            生成的正文
          </p>
          <div className="max-h-[380px] overflow-y-auto rounded-xl border border-line bg-card/50 px-3 py-2.5">
            <p className="whitespace-pre-wrap text-[11px] leading-6 text-ink-soft">
              {variant.generated_content || "（还没有生成正文）"}
            </p>
          </div>
          {variant.generated_content ? (
            <p className="mt-1 text-[9px] text-ink-mute">
              评测结束后章节已恢复为实验前基线；需要采用时点「应用到章节」。
            </p>
          ) : null}
        </div>

        <div className="rounded-xl border border-line-soft bg-card/35 p-3">
          <p className="text-[10px] font-medium text-ink">人工评分</p>
          <div className="mt-2 space-y-2">
            {[
              { key: "overall" as const, label: "整体" },
              { key: "continuity" as const, label: "连续性" },
              { key: "prose" as const, label: "文笔" },
              { key: "foreshadow" as const, label: "伏笔" },
            ].map((item) => (
              <div key={item.key} className="flex items-center gap-2">
                <span className="w-14 text-[10px] text-ink-soft">
                  {item.label}
                </span>
                <select
                  value={ratings[item.key] ?? ""}
                  onChange={(event) => {
                    const value = event.target.value;
                    setRatings((prev) => {
                      const next = { ...prev };
                      if (!value) delete next[item.key];
                      else next[item.key] = Number(value);
                      return next;
                    });
                  }}
                  className="field h-7 !px-2 !text-[10px]"
                >
                  <option value="">未评分</option>
                  {[1, 2, 3, 4, 5].map((score) => (
                    <option key={score} value={score}>
                      {score} / 5
                    </option>
                  ))}
                </select>
              </div>
            ))}
          </div>
          <label className="mt-3 block text-[9px] text-ink-mute">
            备注
          </label>
          <textarea
            value={notes}
            onChange={(event) => setNotes(event.target.value)}
            rows={4}
            className="field mt-1 resize-none !text-[10px] leading-5"
            placeholder="这个方案好在哪里，差在哪里？"
          />
          {experiment?.chapter_id ? (
            <Link
              href={`/project/${projectId}/chapter/${experiment.chapter_id}`}
              className="mt-2 inline-flex items-center gap-1 text-[9px] text-ink-mute hover:text-cinnabar"
            >
              打开原章节
            </Link>
          ) : null}
        </div>
      </div>
    </Modal>
  );
}
