"use client";

import { IssueFixModal } from "@/components/editor/issue-fix-modal";
import { Badge, Button, Modal, Spinner } from "@/components/ui";
import { useToast } from "@/components/ui/toast";
import {
  CanonProposal,
  ChapterStatus,
  ContinuityIssue,
  ContinuityResult,
  ImpactResult,
  REVISION_CATEGORIES,
} from "@/lib/types";
import { cn } from "@/lib/utils";
import {
  ArrowUpRight,
  CheckCircle2,
  Database,
  EyeOff,
  GitBranch,
  MessageSquarePlus,
  Save,
  ShieldCheck,
  Sparkles,
  Users,
  Wand2,
} from "lucide-react";
import Link from "next/link";
import { useMemo, useState } from "react";

const SEVERITY = {
  blocking: { label: "硬矛盾", tone: "red" as const },
  warning: { label: "需确认", tone: "gold" as const },
  info: { label: "提醒", tone: "neutral" as const },
};

const THREAD_LABEL: Record<string, string> = {
  open: "未回收",
  advanced: "推进中",
  resolved: "已回收",
};

export function StoryDoctorModal({
  open,
  onClose,
  projectId,
  chapterId,
  chapterTitle,
  chapterStatus,
  chapterSummary,
  content,
  hasKey,
  model,
  onRecapSaved,
  onRevisionCreated,
  onContentApplied,
}: {
  open: boolean;
  onClose: () => void;
  projectId: string;
  chapterId: string;
  chapterTitle: string;
  chapterStatus: ChapterStatus;
  chapterSummary: string;
  content: string;
  hasKey: boolean;
  model: string;
  onRecapSaved?: (recap: string) => void;
  onRevisionCreated?: () => void;
  onContentApplied?: (next: string) => void;
}) {
  const [tab, setTab] = useState<"review" | "memory" | "impact">("review");
  const [reviewLoading, setReviewLoading] = useState(false);
  const [reviewError, setReviewError] = useState("");
  const [reviewResult, setReviewResult] = useState<ContinuityResult | null>(
    null
  );
  const [converting, setConverting] = useState<number | null>(null);
  const [converted, setConverted] = useState<Set<number>>(new Set());
  const [applied, setApplied] = useState<Set<number>>(new Set());
  const [ignored, setIgnored] = useState<Set<number>>(new Set());
  const [fixIndex, setFixIndex] = useState<number | null>(null);

  const [extractLoading, setExtractLoading] = useState(false);
  const [memoryError, setMemoryError] = useState("");
  const [proposal, setProposal] = useState<CanonProposal | null>(null);
  const [summary, setSummary] = useState("");
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [committing, setCommitting] = useState(false);
  const [committed, setCommitted] = useState(false);
  const [impactLoading, setImpactLoading] = useState(false);
  const [impactError, setImpactError] = useState("");
  const [impactResult, setImpactResult] = useState<ImpactResult | null>(null);
  const { toast } = useToast();

  const allKeys = useMemo(() => {
    if (!proposal) return [] as string[];
    const keys: string[] = [];
    proposal.facts.forEach((_, index) => keys.push(`fact-${index}`));
    proposal.characterStates.forEach((_, index) =>
      keys.push(`state-${index}`)
    );
    proposal.threads.forEach((_, index) => keys.push(`thread-${index}`));
    proposal.timeline.forEach((_, index) => keys.push(`event-${index}`));
    return keys;
  }, [proposal]);

  async function runReview() {
    if (!content.trim()) {
      setReviewError("本章还没有正文，无法审稿。");
      return;
    }
    if (!hasKey) {
      setReviewError("请先在「设置」中配置模型。");
      return;
    }
    setReviewLoading(true);
    setReviewError("");
    setReviewResult(null);
    setConverted(new Set());
    setApplied(new Set());
    setIgnored(new Set());
    setFixIndex(null);
    try {
      const res = await fetch(`/api/chapters/${chapterId}/continuity`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ content }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "连续性审稿失败");
      const result = data as ContinuityResult;
      setReviewResult(result);
      if (!result.issues.length) toast("没有发现明显的连续性问题。");
    } catch (err) {
      setReviewError(err instanceof Error ? err.message : "连续性审稿失败");
    } finally {
      setReviewLoading(false);
    }
  }

  async function convertIssue(issue: ContinuityIssue, index: number) {
    if (chapterStatus === "done") {
      setReviewError("本章已完稿，不能新增批注。请先将状态改回草稿。");
      return;
    }
    if (!issue.quote.trim()) {
      setReviewError("这条问题没有可作为批注定位的原文，请手动处理。");
      return;
    }
    const start = content.indexOf(issue.quote);
    if (start < 0) {
      setReviewError("问题引用的原文在当前正文中找不到，可能已被修改。");
      return;
    }
    setConverting(index);
    setReviewError("");
    try {
      const category = (REVISION_CATEGORIES as readonly string[]).includes(
        issue.category
      )
        ? issue.category
        : issue.category === "人物"
          ? "人物"
          : issue.category === "伏笔"
            ? "伏笔"
            : issue.category === "情节"
              ? "情节"
              : "设定冲突";
      const res = await fetch(`/api/chapters/${chapterId}/revisions`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          target: "content",
          quote: issue.quote,
          note: `[连续性] ${issue.issue}${
            issue.suggestion ? `\n建议：${issue.suggestion}` : ""
          }`,
          category,
          startOffset: start,
          endOffset: start + issue.quote.length,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "创建批注失败");
      setConverted((prev) => new Set(prev).add(index));
      onRevisionCreated?.();
      toast("已转为修订批注，可在「修订」里继续处理。");
    } catch (err) {
      setReviewError(err instanceof Error ? err.message : "创建批注失败");
    } finally {
      setConverting(null);
    }
  }

  function toggleIgnored(index: number) {
    setIgnored((prev) => {
      const next = new Set(prev);
      if (next.has(index)) next.delete(index);
      else next.add(index);
      return next;
    });
  }

  function handleFixApplied(next: string) {
    if (fixIndex === null) return;
    setApplied((prev) => new Set(prev).add(fixIndex));
    setFixIndex(null);
    onContentApplied?.(next);
  }

  async function extractCanon() {
    if (!content.trim()) {
      setMemoryError("本章还没有正文，无法提取事实库。");
      return;
    }
    if (!hasKey) {
      setMemoryError("请先在「设置」中配置模型。");
      return;
    }
    setExtractLoading(true);
    setMemoryError("");
    setCommitted(false);
    try {
      const res = await fetch(`/api/chapters/${chapterId}/canon/extract`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ content }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "提取事实库失败");
      const next = data.proposal as CanonProposal;
      setProposal(next);
      setSummary(next.summary || "");
      const keys = new Set<string>();
      next.facts.forEach((_, index) => keys.add(`fact-${index}`));
      next.characterStates.forEach((_, index) => keys.add(`state-${index}`));
      next.threads.forEach((_, index) => keys.add(`thread-${index}`));
      next.timeline.forEach((_, index) => keys.add(`event-${index}`));
      setSelected(keys);
    } catch (err) {
      setMemoryError(err instanceof Error ? err.message : "提取事实库失败");
    } finally {
      setExtractLoading(false);
    }
  }

  function toggle(key: string) {
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });
  }

  async function commitCanon() {
    if (!proposal || !selected.size) return;
    setCommitting(true);
    setMemoryError("");
    try {
      const facts = proposal.facts.filter((_, index) =>
        selected.has(`fact-${index}`)
      );
      const characterStates = proposal.characterStates.filter((_, index) =>
        selected.has(`state-${index}`)
      );
      const threads = proposal.threads.filter((_, index) =>
        selected.has(`thread-${index}`)
      );
      const timeline = proposal.timeline.filter((_, index) =>
        selected.has(`event-${index}`)
      );
      const res = await fetch(`/api/chapters/${chapterId}/canon/commit`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          summary,
          facts,
          characterStates,
          threads,
          timeline,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "记入事实库失败");
      setCommitted(true);
      if (summary.trim()) onRecapSaved?.(summary.trim());
      toast(
        `已记入事实库：${data.counts.facts} 条事实、${data.counts.characterStates} 个状态、${data.counts.threads} 条剧情线、${data.counts.timeline} 个事件。`
      );
    } catch (err) {
      setMemoryError(err instanceof Error ? err.message : "记入事实库失败");
    } finally {
      setCommitting(false);
    }
  }

  async function runImpact() {
    if (!content.trim()) {
      setImpactError("本章还没有正文，无法分析影响。");
      return;
    }
    if (!hasKey) {
      setImpactError("请先在「设置」中配置模型。");
      return;
    }
    setImpactLoading(true);
    setImpactError("");
    setImpactResult(null);
    try {
      const res = await fetch(`/api/chapters/${chapterId}/impact`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ content }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "改动影响检查失败");
      setImpactResult(data as ImpactResult);
    } catch (err) {
      setImpactError(err instanceof Error ? err.message : "改动影响检查失败");
    } finally {
      setImpactLoading(false);
    }
  }

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="审稿与记入事实库"
      description={`${chapterTitle} · 连续性检查、改动影响检查与记入事实库`}
      size="xl"
      footer={
        <Button variant="ghost" size="sm" onClick={onClose}>
          关闭
        </Button>
      }
    >
      <div className="mb-4 flex items-center gap-1 rounded-lg bg-paper-deep/60 p-0.5">
        <button
          onClick={() => setTab("review")}
          className={cn(
            "inline-flex h-8 flex-1 cursor-pointer items-center justify-center gap-1.5 rounded-md text-[11px] transition sm:flex-none sm:px-4",
            tab === "review"
              ? "bg-card text-ink shadow-sm"
              : "text-ink-mute hover:text-ink"
          )}
        >
          <ShieldCheck className="h-3.5 w-3.5" />
          连续性审稿
        </button>
        <button
          onClick={() => setTab("memory")}
          className={cn(
            "inline-flex h-8 flex-1 cursor-pointer items-center justify-center gap-1.5 rounded-md text-[11px] transition sm:flex-none sm:px-4",
            tab === "memory"
              ? "bg-card text-ink shadow-sm"
              : "text-ink-mute hover:text-ink"
          )}
        >
          <Database className="h-3.5 w-3.5" />
          记入事实库
        </button>
        <button
          onClick={() => setTab("impact")}
          className={cn(
            "inline-flex h-8 flex-1 cursor-pointer items-center justify-center gap-1.5 rounded-md text-[11px] transition sm:flex-none sm:px-4",
            tab === "impact"
              ? "bg-card text-ink shadow-sm"
              : "text-ink-mute hover:text-ink"
          )}
        >
          <GitBranch className="h-3.5 w-3.5" />
          改动影响检查
        </button>
        <span className="ml-auto hidden pr-2 text-[9px] text-ink-mute sm:block">
          {hasKey ? model : "未配置模型"}
        </span>
      </div>

      {tab === "review" ? (
        <div>
          <div className="rounded-xl border border-line bg-card/50 p-3.5">
            <div className="flex flex-wrap items-center gap-3 max-sm:flex-col max-sm:items-stretch">
              <div className="min-w-0 flex-1">
                <p className="text-[11px] font-medium text-ink">
                  让审稿编辑对照事实库、人物状态、时间线和全书大纲
                </p>
                <p className="mt-1 text-[10px] leading-5 text-ink-mute">
                  只报有证据的矛盾，不评价文风。能定位到原文的问题可以直接采纳修改，其余加入修订继续讨论。
                </p>
              </div>
              <Button
                variant="seal"
                size="sm"
                onClick={runReview}
                loading={reviewLoading}
                disabled={!hasKey}
                className="max-sm:w-full"
              >
                {!reviewLoading && <ShieldCheck className="h-3.5 w-3.5" />}
                运行审稿
              </Button>
            </div>
          </div>

          {reviewError ? (
            <p className="mt-3 rounded-lg bg-cinnabar-wash px-3 py-2 text-[11px] text-cinnabar-dark">
              {reviewError}
            </p>
          ) : null}

          {reviewLoading ? (
            <div className="mt-4 flex flex-col items-center justify-center rounded-xl border border-dashed border-line py-12">
              <Spinner className="h-5 w-5 text-cinnabar" />
              <p className="serif mt-3 text-sm text-ink-soft">
                正在核对事实库与前文……
              </p>
              <p className="mt-1 text-[10px] text-ink-mute">
                通常会检查 30–90 秒
              </p>
            </div>
          ) : null}

          {reviewResult ? (
            <div className="mt-4">
              <div className="flex flex-wrap items-center gap-2">
                <p className="text-[11px] font-medium text-ink">审稿结论</p>
                <span className="text-[10px] text-ink-mute">
                  {reviewResult.issues.length} 个问题
                </span>
                {chapterStatus === "done" ? (
                  <Badge tone="neutral">已完稿 · 只能查看</Badge>
                ) : null}
              </div>
              <p className="mt-1.5 rounded-lg bg-paper-deep/50 px-3 py-2 text-[10px] leading-5 text-ink-soft">
                {reviewResult.summary || "审稿完成。"}
              </p>

              {reviewResult.issues.length ? (
                <div className="mt-3 space-y-2">
                  {reviewResult.issues.map((issue, index) => (
                    <div
                      key={index}
                      className="rounded-xl border border-line bg-card px-3.5 py-3"
                    >
                      <div className="flex flex-wrap items-center gap-1.5">
                        <Badge tone={SEVERITY[issue.severity].tone}>
                          {SEVERITY[issue.severity].label}
                        </Badge>
                        <Badge tone="neutral">{issue.category}</Badge>
                        {converted.has(index) ? (
                          <Badge tone="jade">已转批注</Badge>
                        ) : null}
                        {applied.has(index) ? (
                          <Badge tone="jade">已修改</Badge>
                        ) : null}
                        {ignored.has(index) ? (
                          <Badge tone="neutral">已忽略</Badge>
                        ) : null}
                      </div>
                      <p className="mt-2 text-[11px] leading-5 text-ink">
                        {issue.issue}
                      </p>
                      {issue.evidence ? (
                        <p className="mt-1 text-[10px] leading-5 text-ink-soft">
                          依据：{issue.evidence}
                        </p>
                      ) : null}
                      {issue.suggestion ? (
                        <p className="mt-1 text-[10px] leading-5 text-gold">
                          建议：{issue.suggestion}
                        </p>
                      ) : null}
                      {issue.quote ? (
                        <p className="mt-1.5 line-clamp-2 border-l border-cinnabar/25 pl-2 text-[9px] leading-4 text-ink-mute">
                          原文：{issue.quote}
                        </p>
                      ) : null}
                      <div className="mt-2 flex flex-wrap justify-end gap-1.5">
                        <Button
                          size="sm"
                          variant="seal"
                          onClick={() => setFixIndex(index)}
                          disabled={
                            chapterStatus === "done" ||
                            (Boolean(issue.quote) &&
                              !content.includes(issue.quote)) ||
                            converted.has(index) ||
                            applied.has(index) ||
                            ignored.has(index) ||
                            converting !== null ||
                            fixIndex !== null
                          }
                          title={
                            issue.quote && !content.includes(issue.quote)
                              ? "这条意见引用的原文已经变化，请重新审稿"
                              : !issue.quote
                                ? "AI 会先从本章正文中定位要修改的原文"
                                : undefined
                          }
                        >
                          <Wand2 className="h-3 w-3" />
                          {applied.has(index) ? "已修改" : "采纳并修改"}
                        </Button>
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() => convertIssue(issue, index)}
                          loading={converting === index}
                          disabled={
                            chapterStatus === "done" ||
                            !issue.quote ||
                            !content.includes(issue.quote) ||
                            converted.has(index) ||
                            applied.has(index) ||
                            ignored.has(index) ||
                            converting !== null
                          }
                          title={
                            !issue.quote
                              ? "没有定位到原文，无法创建正文批注；可先「采纳并修改」或手动选中原文"
                              : !content.includes(issue.quote)
                                ? "这条意见引用的原文已经变化，请重新审稿"
                                : undefined
                          }
                        >
                          <MessageSquarePlus className="h-3 w-3" />
                          {converted.has(index) ? "已转批注" : "加入修订"}
                        </Button>
                        <Button
                          size="sm"
                          variant="ghost"
                          onClick={() => toggleIgnored(index)}
                          disabled={
                            converted.has(index) ||
                            applied.has(index) ||
                            converting !== null
                          }
                        >
                          <EyeOff className="h-3 w-3" />
                          {ignored.has(index) ? "已忽略" : "忽略"}
                        </Button>
                      </div>
                    </div>
                  ))}
                </div>
              ) : (
                <div className="mt-3 flex items-center gap-2 rounded-xl border border-jade/20 bg-jade-wash/60 px-3 py-2.5 text-[11px] text-jade">
                  <CheckCircle2 className="h-4 w-4" />
                  没有发现明显的连续性问题。
                </div>
              )}
            </div>
          ) : !reviewLoading ? (
            <div className="mt-4 rounded-xl border border-dashed border-line py-10 text-center">
              <ShieldCheck className="mx-auto h-5 w-5 text-ink-mute" />
              <p className="serif mt-3 text-sm text-ink-soft">
                还没有运行审稿
              </p>
              <p className="mt-1 text-[10px] text-ink-mute">
                事实库越完整，审稿越准。
              </p>
            </div>
          ) : null}
        </div>
      ) : tab === "memory" ? (
        <div>
          <div className="rounded-xl border border-line bg-card/50 p-3.5">
            <div className="flex flex-wrap items-center gap-3 max-sm:flex-col max-sm:items-stretch">
              <div className="min-w-0 flex-1">
                <p className="text-[11px] font-medium text-ink">
                  从本章提取结构化记忆，确认后记入事实库
                </p>
                <p className="mt-1 text-[10px] leading-5 text-ink-mute">
                  会提取剧情摘要、事实、人物状态、剧情线和时间线。AI 的推测不会直接写入。
                </p>
              </div>
              <Button
                variant="seal"
                size="sm"
                onClick={extractCanon}
                loading={extractLoading}
                disabled={!hasKey}
                className="max-sm:w-full"
              >
                {!extractLoading && <Sparkles className="h-3.5 w-3.5" />}
                从本章提取
              </Button>
            </div>
          </div>

          {memoryError ? (
            <p className="mt-3 rounded-lg bg-cinnabar-wash px-3 py-2 text-[11px] text-cinnabar-dark">
              {memoryError}
            </p>
          ) : null}

          {committed ? (
            <div className="mt-3 flex items-center gap-2 rounded-lg border border-jade/25 bg-jade-wash px-3 py-2 text-[11px] text-jade">
              <CheckCircle2 className="h-4 w-4" />
              已记入事实库。可以继续创作下一章。
            </div>
          ) : null}

          {extractLoading ? (
            <div className="mt-4 flex flex-col items-center justify-center rounded-xl border border-dashed border-line py-12">
              <Spinner className="h-5 w-5 text-cinnabar" />
              <p className="serif mt-3 text-sm text-ink-soft">
                正在整理本章记忆……
              </p>
            </div>
          ) : null}

          {!extractLoading && proposal ? (
            <div className="mt-4 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-[11px] text-ink-mute">
                  已选择 {selected.size} / {allKeys.length} 项
                </p>
                <button
                  onClick={() =>
                    setSelected(
                      selected.size === allKeys.length
                        ? new Set()
                        : new Set(allKeys)
                    )
                  }
                  className="cursor-pointer text-[10px] font-medium text-cinnabar hover:underline"
                >
                  {selected.size === allKeys.length ? "取消全选" : "全选"}
                </button>
              </div>

              <div>
                <label className="label">本章剧情摘要</label>
                <textarea
                  value={summary}
                  onChange={(e) => setSummary(e.target.value)}
                  rows={3}
                  className="field resize-none !text-[11px] leading-5"
                />
              </div>

              {proposal.facts.length ? (
                <MemorySection
                  title="确认事实"
                  icon={<Database className="h-3.5 w-3.5" />}
                  count={proposal.facts.length}
                >
                  {proposal.facts.map((fact, index) => {
                    const key = `fact-${index}`;
                    return (
                      <MemoryItem
                        key={key}
                        checked={selected.has(key)}
                        onToggle={() => toggle(key)}
                      >
                        <div className="flex items-center gap-1.5">
                          <Badge tone="gold">{fact.category}</Badge>
                          <p className="text-[10px] leading-5 text-ink">
                            {fact.statement}
                          </p>
                        </div>
                        {fact.quote ? (
                          <p className="mt-1 text-[9px] text-ink-mute">
                            原文：{fact.quote}
                          </p>
                        ) : null}
                      </MemoryItem>
                    );
                  })}
                </MemorySection>
              ) : null}

              {proposal.characterStates.length ? (
                <MemorySection
                  title="人物状态"
                  icon={<Users className="h-3.5 w-3.5" />}
                  count={proposal.characterStates.length}
                >
                  {proposal.characterStates.map((state, index) => {
                    const key = `state-${index}`;
                    return (
                      <MemoryItem
                        key={key}
                        checked={selected.has(key)}
                        onToggle={() => toggle(key)}
                      >
                        <p className="text-[10px] font-medium text-ink">
                          {state.characterName}
                        </p>
                        <p className="mt-0.5 text-[9px] leading-4 text-ink-soft">
                          {[
                            state.location && `所在：${state.location}`,
                            state.goal && `目标：${state.goal}`,
                            state.knowledge && `已知：${state.knowledge}`,
                            state.inventory && `持有：${state.inventory}`,
                            state.condition && `状态：${state.condition}`,
                            state.relationships && `关系：${state.relationships}`,
                          ]
                            .filter(Boolean)
                            .join("；")}
                        </p>
                      </MemoryItem>
                    );
                  })}
                </MemorySection>
              ) : null}

              {proposal.threads.length ? (
                <MemorySection
                  title="剧情线"
                  icon={<GitBranch className="h-3.5 w-3.5" />}
                  count={proposal.threads.length}
                >
                  {proposal.threads.map((thread, index) => {
                    const key = `thread-${index}`;
                    return (
                      <MemoryItem
                        key={key}
                        checked={selected.has(key)}
                        onToggle={() => toggle(key)}
                      >
                        <div className="flex items-center gap-1.5">
                          <Badge tone="gold">
                            {THREAD_LABEL[thread.status] || thread.status}
                          </Badge>
                          <p className="text-[10px] font-medium text-ink">
                            {thread.name}
                          </p>
                        </div>
                        {thread.notes ? (
                          <p className="mt-1 text-[9px] leading-4 text-ink-soft">
                            {thread.notes}
                          </p>
                        ) : null}
                      </MemoryItem>
                    );
                  })}
                </MemorySection>
              ) : null}

              {proposal.timeline.length ? (
                <MemorySection
                  title="时间线"
                  icon={<Sparkles className="h-3.5 w-3.5" />}
                  count={proposal.timeline.length}
                >
                  {proposal.timeline.map((event, index) => {
                    const key = `event-${index}`;
                    return (
                      <MemoryItem
                        key={key}
                        checked={selected.has(key)}
                        onToggle={() => toggle(key)}
                      >
                        <p className="text-[10px] font-medium text-ink">
                          {event.title}
                          {event.storyTime ? (
                            <span className="ml-1 font-normal text-gold">
                              {event.storyTime}
                            </span>
                          ) : null}
                        </p>
                        {event.description ? (
                          <p className="mt-0.5 text-[9px] text-ink-soft">
                            {event.description}
                          </p>
                        ) : null}
                      </MemoryItem>
                    );
                  })}
                </MemorySection>
              ) : null}

              <div className="flex flex-wrap items-center justify-between gap-2 border-t border-line-soft pt-3">
                <p className="text-[9px] leading-4 text-ink-mute">
                  确认后记入事实库；章节摘要也会同步为已确认版本。
                </p>
                <Button
                  variant="seal"
                  size="sm"
                  onClick={commitCanon}
                  loading={committing}
                  disabled={!selected.size || committed}
                >
                  <Save className="h-3.5 w-3.5" />
                  确认记入事实库
                </Button>
              </div>
            </div>
          ) : !extractLoading ? (
            <div className="mt-4 rounded-xl border border-dashed border-line py-10 text-center">
              <Database className="mx-auto h-5 w-5 text-ink-mute" />
              <p className="serif mt-3 text-sm text-ink-soft">
                还没有提取记忆
              </p>
              <p className="mt-1 max-w-md text-[10px] leading-5 text-ink-mute">
                建议在章节完稿后提取。提取结果是草案，只有你确认后才会进入事实库，AI 不会自己篡改事实库。
              </p>
            </div>
          ) : null}
        </div>
      ) : null}

      {tab === "impact" ? (
        <div>
          <div className="rounded-xl border border-line bg-card/50 p-3.5">
            <div className="flex flex-wrap items-center gap-3 max-sm:flex-col max-sm:items-stretch">
              <div className="min-w-0 flex-1">
                <p className="text-[11px] font-medium text-ink">
                  检查这次改动会影响哪些后续章节
                </p>
                <p className="mt-1 text-[10px] leading-5 text-ink-mute">
                  会对照本章旧的事实依赖、当前正文和后续章节摘要，列出需要复核的章节。
                </p>
              </div>
              <Button
                variant="seal"
                size="sm"
                onClick={runImpact}
                loading={impactLoading}
                disabled={!hasKey}
                className="max-sm:w-full"
              >
                {!impactLoading && <GitBranch className="h-3.5 w-3.5" />}
                分析影响
              </Button>
            </div>
          </div>

          {impactError ? (
            <p className="mt-3 rounded-lg bg-cinnabar-wash px-3 py-2 text-[11px] text-cinnabar-dark">
              {impactError}
            </p>
          ) : null}

          {impactLoading ? (
            <div className="mt-4 flex flex-col items-center justify-center rounded-xl border border-dashed border-line py-12">
              <Spinner className="h-5 w-5 text-cinnabar" />
              <p className="serif mt-3 text-sm text-ink-soft">
                正在追踪本章修改的下游影响……
              </p>
              <p className="mt-1 text-[10px] text-ink-mute">
                通常需要 30–90 秒
              </p>
            </div>
          ) : null}

          {impactResult ? (
            <div className="mt-4 space-y-3">
              <p className="rounded-lg bg-paper-deep/50 px-3 py-2 text-[10px] leading-5 text-ink-soft">
                {impactResult.summary || "改动影响检查完成。"}
              </p>

              <div className="rounded-xl border border-line bg-card/40 p-3">
                <p className="mb-2 flex items-center gap-1.5 text-[10px] font-medium text-ink">
                  <Database className="h-3.5 w-3.5" />
                  本章已记入的事实依赖
                  <span className="text-[9px] font-normal text-ink-mute">
                    {impactResult.dependencies.length}
                  </span>
                </p>
                {impactResult.dependencies.length ? (
                  <ul className="space-y-1.5">
                    {impactResult.dependencies.map((dependency, index) => (
                      <li
                        key={index}
                        className="rounded-lg border border-line-soft bg-card px-2.5 py-1.5"
                      >
                        <div className="flex items-start gap-1.5">
                          <Badge tone="gold">
                            {dependency.type === "fact"
                              ? "事实"
                              : dependency.type === "state"
                                ? "人物状态"
                                : dependency.type === "thread"
                                  ? "剧情线"
                                  : "时间线"}
                          </Badge>
                          <span className="min-w-0 flex-1 text-[10px] leading-5 text-ink">
                            {dependency.label}
                          </span>
                        </div>
                        {dependency.detail ? (
                          <p className="mt-0.5 line-clamp-2 pl-1 text-[9px] leading-4 text-ink-mute">
                            {dependency.detail}
                          </p>
                        ) : null}
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p className="text-[10px] leading-5 text-ink-mute">
                    本章还没有记入事实库，所以只能基于当前正文和后续摘要推断影响，置信度有限。
                  </p>
                )}
              </div>

              <div className="rounded-xl border border-line bg-card/40 p-3">
                <p className="mb-2 flex items-center gap-1.5 text-[10px] font-medium text-ink">
                  <GitBranch className="h-3.5 w-3.5" />
                  可能受影响的后续章节
                  <span className="text-[9px] font-normal text-ink-mute">
                    {impactResult.affected.length}
                  </span>
                </p>
                {impactResult.affected.length ? (
                  <div className="space-y-2">
                    {impactResult.affected.map((item) => (
                      <div
                        key={item.chapter_id}
                        className="rounded-lg border border-line bg-card px-2.5 py-2"
                      >
                        <div className="flex flex-wrap items-center gap-1.5">
                          <Badge
                            tone={
                              item.severity === "high"
                                ? "red"
                                : item.severity === "medium"
                                  ? "gold"
                                  : "neutral"
                            }
                          >
                            {item.severity === "high"
                              ? "高影响"
                              : item.severity === "medium"
                                ? "需核对"
                                : "提醒"}
                          </Badge>
                          <Link
                            href={`/project/${projectId}/chapter/${item.chapter_id}`}
                            className="inline-flex items-center gap-0.5 text-[11px] font-medium text-ink hover:text-cinnabar"
                          >
                            {item.title}
                            <ArrowUpRight className="h-3 w-3" />
                          </Link>
                        </div>
                        <p className="mt-1 text-[10px] leading-5 text-ink-soft">
                          {item.reason}
                        </p>
                      </div>
                    ))}
                  </div>
                ) : (
                  <p className="text-[10px] leading-5 text-jade">
                    没有发现需要特别复核的后续章节。
                  </p>
                )}
              </div>
            </div>
          ) : !impactLoading ? (
            <div className="mt-4 rounded-xl border border-dashed border-line py-10 text-center">
              <GitBranch className="mx-auto h-5 w-5 text-ink-mute" />
              <p className="serif mt-3 text-sm text-ink-soft">
                还没有分析影响
              </p>
              <p className="mt-1 text-[10px] text-ink-mute">
                适合在修改关键世界观、人物关系或章节结尾后运行。
              </p>
            </div>
          ) : null}
        </div>
      ) : null}

      {!hasKey ? (
        <p className="mt-4 rounded-lg border border-gold/30 bg-gold-wash/55 px-3 py-2 text-[10px] text-[#6f5728]">
          还没有配置模型。
          <Link
            href="/settings"
            className="ml-1 font-medium underline underline-offset-4"
          >
            去设置
          </Link>
        </p>
      ) : null}

      {chapterSummary ? (
        <p className="mt-4 text-[9px] leading-4 text-ink-mute">
          本章大纲：{chapterSummary}
        </p>
      ) : null}

      <IssueFixModal
        open={fixIndex !== null}
        onClose={() => setFixIndex(null)}
        chapterId={chapterId}
        issue={fixIndex !== null ? reviewResult?.issues[fixIndex] ?? null : null}
        content={content}
        hasKey={hasKey}
        onApplied={handleFixApplied}
      />
    </Modal>
  );
}

function MemorySection({
  title,
  icon,
  count,
  children,
}: {
  title: string;
  icon: React.ReactNode;
  count: number;
  children: React.ReactNode;
}) {
  return (
    <div className="rounded-xl border border-line bg-card/40 p-3">
      <p className="mb-2 flex items-center gap-1.5 text-[10px] font-medium text-ink">
        {icon}
        {title}
        <span className="text-[9px] font-normal text-ink-mute">{count}</span>
      </p>
      <div className="space-y-1.5">{children}</div>
    </div>
  );
}

function MemoryItem({
  checked,
  onToggle,
  children,
}: {
  checked: boolean;
  onToggle: () => void;
  children: React.ReactNode;
}) {
  return (
    <button
      onClick={onToggle}
      className={cn(
        "flex w-full cursor-pointer items-start gap-2 rounded-lg border px-2.5 py-2 text-left transition",
        checked
          ? "border-cinnabar/25 bg-cinnabar-wash/25"
          : "border-line bg-card opacity-60 hover:opacity-100"
      )}
    >
      <input
        type="checkbox"
        checked={checked}
        readOnly
        className="mt-0.5 h-3.5 w-3.5 shrink-0 accent-cinnabar"
      />
      <span className="min-w-0 flex-1">{children}</span>
    </button>
  );
}
