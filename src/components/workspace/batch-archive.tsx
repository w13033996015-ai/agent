"use client";

import { Badge, Button, Modal, Spinner } from "@/components/ui";
import { useToast } from "@/components/ui/toast";
import {
  CanonProposal,
  ChapterMeta,
  ThreadStatus,
} from "@/lib/types";
import { cn, formatWords } from "@/lib/utils";
import {
  CheckCircle2,
  Database,
  FileText,
  Sparkles,
} from "lucide-react";
import Link from "next/link";
import { useEffect, useMemo, useState } from "react";

type BatchItem = {
  chapter: ChapterMeta;
  content: string;
  proposal: CanonProposal;
  summary: string;
  selected: Set<string>;
};

type Step = "select" | "extracting" | "review" | "committing" | "done";

const THREAD_LABEL: Record<ThreadStatus, string> = {
  open: "未回收",
  advanced: "推进中",
  resolved: "已回收",
};

function proposalKeys(proposal: CanonProposal) {
  const keys: string[] = [];
  proposal.facts.forEach((_, index) => keys.push(`fact-${index}`));
  proposal.characterStates.forEach((_, index) =>
    keys.push(`state-${index}`)
  );
  proposal.threads.forEach((_, index) => keys.push(`thread-${index}`));
  proposal.timeline.forEach((_, index) => keys.push(`event-${index}`));
  return keys;
}

export function BatchArchiveModal({
  open,
  onClose,
  chapters,
  hasKey,
  model,
  onFinished,
}: {
  open: boolean;
  onClose: () => void;
  chapters: ChapterMeta[];
  hasKey: boolean;
  model: string;
  onFinished: () => void;
}) {
  const candidates = useMemo(
    () =>
      chapters.filter(
        (chapter) =>
          chapter.status === "done" &&
          !chapter.canon_at &&
          chapter.word_count > 0
      ),
    [chapters]
  );
  const [step, setStep] = useState<Step>("select");
  const [selectedChapters, setSelectedChapters] = useState<Set<string>>(
    new Set()
  );
  const [items, setItems] = useState<BatchItem[]>([]);
  const [progress, setProgress] = useState("");
  const [errors, setErrors] = useState<string[]>([]);
  const [totals, setTotals] = useState({
    chapters: 0,
    facts: 0,
    characterStates: 0,
    threads: 0,
    timeline: 0,
  });
  const [error, setError] = useState("");
  const { toast } = useToast();

  const busy = step === "extracting" || step === "committing";

  useEffect(() => {
    if (!open) return;
    setStep("select");
    setItems([]);
    setErrors([]);
    setError("");
    setProgress("");
    setSelectedChapters(new Set(candidates.map((chapter) => chapter.id)));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  function toggleChapter(id: string) {
    setSelectedChapters((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  async function extract() {
    if (!hasKey) {
      setError("请先在「设置」中配置模型。");
      return;
    }
    if (!selectedChapters.size) {
      setError("请选择至少一个章节。");
      return;
    }
    setStep("extracting");
    setError("");
    setErrors([]);
    setItems([]);
    const ids = candidates
      .filter((chapter) => selectedChapters.has(chapter.id))
      .map((chapter) => chapter.id);

    const collected: BatchItem[] = [];
    const failed: string[] = [];

    for (let index = 0; index < ids.length; index += 1) {
      const chapter = candidates.find((item) => item.id === ids[index]);
      if (!chapter) continue;
      setProgress(
        `${index + 1}/${ids.length} · 正在提取《${chapter.title}》`
      );
      try {
        const chapterRes = await fetch(`/api/chapters/${chapter.id}`);
        const chapterData = await chapterRes.json();
        if (!chapterRes.ok) {
          throw new Error(chapterData.error || "读取章节失败");
        }
        const content = String(chapterData.content || "");
        if (!content.trim()) {
          throw new Error("本章没有正文");
        }
        const res = await fetch(
          `/api/chapters/${chapter.id}/canon/extract`,
          {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ content }),
          }
        );
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || "提取失败");
        const proposal = data.proposal as CanonProposal;
        collected.push({
          chapter,
          content,
          proposal,
          summary: proposal.summary || "",
          selected: new Set(proposalKeys(proposal)),
        });
      } catch (err) {
        failed.push(
          `${chapter.title}：${
            err instanceof Error ? err.message : "提取失败"
          }`
        );
      }
    }

    setItems(collected);
    setErrors(failed);
    setProgress("");
    setStep(collected.length ? "review" : "select");
  }

  function updateItem(
    chapterId: string,
    updater: (item: BatchItem) => BatchItem
  ) {
    setItems((prev) =>
      prev.map((item) => (item.chapter.id === chapterId ? updater(item) : item))
    );
  }

  function toggleKey(chapterId: string, key: string) {
    updateItem(chapterId, (item) => {
      const selected = new Set(item.selected);
      if (selected.has(key)) selected.delete(key);
      else selected.add(key);
      return { ...item, selected };
    });
  }

  function toggleAllForItem(chapterId: string) {
    updateItem(chapterId, (item) => {
      const keys = proposalKeys(item.proposal);
      return {
        ...item,
        selected:
          item.selected.size === keys.length
            ? new Set()
            : new Set(keys),
      };
    });
  }

  async function commit() {
    setStep("committing");
    setError("");
    setErrors([]);
    const nextTotals = {
      chapters: 0,
      facts: 0,
      characterStates: 0,
      threads: 0,
      timeline: 0,
    };
    const failed: string[] = [];

    for (let index = 0; index < items.length; index += 1) {
      const item = items[index];
      setProgress(
        `${index + 1}/${items.length} · 正在记入《${item.chapter.title}》`
      );
      try {
        const facts = item.proposal.facts.filter((_, factIndex) =>
          item.selected.has(`fact-${factIndex}`)
        );
        const characterStates = item.proposal.characterStates.filter(
          (_, stateIndex) => item.selected.has(`state-${stateIndex}`)
        );
        const threads = item.proposal.threads.filter((_, threadIndex) =>
          item.selected.has(`thread-${threadIndex}`)
        );
        const timeline = item.proposal.timeline.filter((_, eventIndex) =>
          item.selected.has(`event-${eventIndex}`)
        );
        if (
          !facts.length &&
          !characterStates.length &&
          !threads.length &&
          !timeline.length &&
          !item.summary.trim()
        ) {
          continue;
        }
        const res = await fetch(
          `/api/chapters/${item.chapter.id}/canon/commit`,
          {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              summary: item.summary,
              facts,
              characterStates,
              threads,
              timeline,
            }),
          }
        );
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || "写入失败");
        nextTotals.chapters += 1;
        nextTotals.facts += data.counts.facts || 0;
        nextTotals.characterStates += data.counts.characterStates || 0;
        nextTotals.threads += data.counts.threads || 0;
        nextTotals.timeline += data.counts.timeline || 0;
      } catch (err) {
        failed.push(
          `${item.chapter.title}：${
            err instanceof Error ? err.message : "写入失败"
          }`
        );
      }
    }

    setTotals(nextTotals);
    setErrors(failed);
    setProgress("");
    setStep("done");
    onFinished();
    toast(`已记入 ${nextTotals.chapters} 章到设定事实库。`);
  }

  const selectedCount = items.reduce(
    (sum, item) => sum + item.selected.size,
    0
  );
  const totalKeys = items.reduce(
    (sum, item) => sum + proposalKeys(item.proposal).length,
    0
  );

  return (
    <Modal
      open={open}
      onClose={() => {
        if (busy) return;
        onClose();
      }}
      title="批量记入已完稿章节"
      description="逐章提取记忆，统一确认后记入设定。不会自动改动正文。"
      size="xl"
      footer={
        <Button
          variant="ghost"
          size="sm"
          onClick={onClose}
          disabled={busy}
        >
          关闭
        </Button>
      }
    >
      <div className="mb-4 flex flex-wrap items-center gap-2">
        {[
          { id: "select", label: "1 选择章节" },
          { id: "review", label: "2 确认真史" },
          { id: "done", label: "3 完成" },
        ].map((item) => {
          const active =
            step === item.id ||
            (item.id === "select" && step === "extracting") ||
            (item.id === "review" && step === "committing");
          return (
            <span
              key={item.id}
              className={cn(
                "inline-flex h-6 items-center rounded-md px-2 text-[9px]",
                active
                  ? "bg-cinnabar-wash text-cinnabar-dark"
                  : "bg-paper-deep/60 text-ink-mute"
              )}
            >
              {item.label}
            </span>
          );
        })}
        <span className="ml-auto text-[9px] text-ink-mute">
          {hasKey ? model : "未配置模型"}
        </span>
      </div>

      {error ? (
        <p className="mb-3 rounded-lg bg-cinnabar-wash px-3 py-2 text-[11px] text-cinnabar-dark">
          {error}
        </p>
      ) : null}

      {errors.length ? (
        <div className="mb-3 rounded-lg bg-gold-wash/55 px-3 py-2 text-[10px] leading-5 text-[#6f5728]">
          {errors.map((message, index) => (
            <p key={index}>{message}</p>
          ))}
        </div>
      ) : null}

      {step === "select" ? (
        <div>
          {candidates.length ? (
            <>
              <div className="mb-2 flex items-center justify-between">
                <p className="text-[10px] text-ink-mute">
                  已选择 {selectedChapters.size} / {candidates.length} 章
                </p>
                <button
                  onClick={() =>
                    setSelectedChapters(
                      selectedChapters.size === candidates.length
                        ? new Set()
                        : new Set(candidates.map((chapter) => chapter.id))
                    )
                  }
                  className="cursor-pointer text-[10px] font-medium text-cinnabar hover:underline"
                >
                  {selectedChapters.size === candidates.length
                    ? "取消全选"
                    : "全选"}
                </button>
              </div>
              <ul className="space-y-2">
                {candidates.map((chapter) => (
                  <li key={chapter.id}>
                    <button
                      onClick={() => toggleChapter(chapter.id)}
                      className={cn(
                        "flex w-full cursor-pointer items-start gap-2.5 rounded-xl border px-3.5 py-3 text-left transition",
                        selectedChapters.has(chapter.id)
                          ? "border-cinnabar/25 bg-cinnabar-wash/25"
                          : "border-line bg-card opacity-65 hover:opacity-100"
                      )}
                    >
                      <input
                        type="checkbox"
                        checked={selectedChapters.has(chapter.id)}
                        readOnly
                        className="mt-0.5 h-3.5 w-3.5 accent-cinnabar"
                      />
                      <span className="min-w-0 flex-1">
                        <span className="serif block text-sm font-semibold text-ink">
                          {chapter.title}
                        </span>
                        <span className="mt-0.5 block text-[9px] text-ink-mute">
                          {formatWords(chapter.word_count)} 字 · 未记入
                        </span>
                        {chapter.summary ? (
                          <span className="mt-1 line-clamp-2 block text-[10px] leading-5 text-ink-soft">
                            {chapter.summary}
                          </span>
                        ) : null}
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
              <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-line-soft pt-3">
                <p className="text-[9px] leading-4 text-ink-mute">
                  提取会逐章调用模型，可能需要几分钟；中途请保持页面打开。
                </p>
                <Button
                  variant="seal"
                  size="sm"
                  onClick={extract}
                  disabled={!hasKey || !selectedChapters.size}
                >
                  <Sparkles className="h-3.5 w-3.5" />
                  开始提取 {selectedChapters.size} 章
                </Button>
              </div>
            </>
          ) : (
            <div className="rounded-xl border border-dashed border-line py-12 text-center">
              <CheckCircle2 className="mx-auto h-5 w-5 text-jade" />
              <p className="serif mt-3 text-sm text-ink-soft">
                没有待记入的完稿章节
              </p>
              <p className="mt-1 text-[10px] text-ink-mute">
                新完稿的章节会出现在这里；也可以直接打开章节编辑器逐章记入。
              </p>
            </div>
          )}
          {!hasKey ? (
            <p className="mt-3 rounded-lg border border-gold/30 bg-gold-wash/55 px-3 py-2 text-[10px] text-[#6f5728]">
              还没有配置模型。
              <Link
                href="/settings"
                className="ml-1 font-medium underline underline-offset-4"
              >
                去设置
              </Link>
            </p>
          ) : null}
        </div>
      ) : null}

      {step === "extracting" ? (
        <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-line py-14">
          <Spinner className="h-5 w-5 text-cinnabar" />
          <p className="serif mt-3 text-sm text-ink-soft">{progress}</p>
          <p className="mt-1 text-[10px] text-ink-mute">
            每章提取后都会保留在预览里，不会自动写入
          </p>
        </div>
      ) : null}

      {step === "review" ? (
        <div>
          <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
            <p className="text-[10px] text-ink-mute">
              已选择 {selectedCount} / {totalKeys} 项 · {items.length} 章
            </p>
            <button
              onClick={() =>
                setItems((prev) =>
                  prev.map((item) => {
                    const keys = proposalKeys(item.proposal);
                    return {
                      ...item,
                      selected:
                        item.selected.size === keys.length
                          ? new Set()
                          : new Set(keys),
                    };
                  })
                )
              }
              className="cursor-pointer text-[10px] font-medium text-cinnabar hover:underline"
            >
              {selectedCount === totalKeys ? "取消全部" : "全部选中"}
            </button>
          </div>

          <div className="space-y-3">
            {items.map((item) => (
              <div
                key={item.chapter.id}
                className="rounded-xl border border-line bg-card/40 p-3.5"
              >
                <div className="flex flex-wrap items-center gap-2">
                  <FileText className="h-3.5 w-3.5 text-ink-mute" />
                  <p className="serif min-w-0 flex-1 truncate text-sm font-semibold text-ink">
                    {item.chapter.title}
                  </p>
                  <button
                    onClick={() => toggleAllForItem(item.chapter.id)}
                    className="cursor-pointer text-[9px] text-ink-mute hover:text-cinnabar"
                  >
                    {item.selected.size ===
                    proposalKeys(item.proposal).length
                      ? "取消全选"
                      : "全选本章"}
                  </button>
                </div>

                <textarea
                  value={item.summary}
                  onChange={(event) =>
                    updateItem(item.chapter.id, (current) => ({
                      ...current,
                      summary: event.target.value,
                    }))
                  }
                  rows={2}
                  className="field mt-2 resize-none !text-[10px] leading-5"
                  placeholder="本章剧情摘要"
                />

                {item.proposal.facts.length ? (
                  <Section title="设定事实" count={item.proposal.facts.length}>
                    {item.proposal.facts.map((fact, index) => {
                      const key = `fact-${index}`;
                      return (
                        <CheckLine
                          key={key}
                          checked={item.selected.has(key)}
                          onToggle={() => toggleKey(item.chapter.id, key)}
                        >
                          <Badge tone="gold">{fact.category}</Badge>
                          <span className="ml-1.5 text-[10px] leading-5 text-ink">
                            {fact.statement}
                          </span>
                        </CheckLine>
                      );
                    })}
                  </Section>
                ) : null}

                {item.proposal.characterStates.length ? (
                  <Section
                    title="人物状态"
                    count={item.proposal.characterStates.length}
                  >
                    {item.proposal.characterStates.map((state, index) => {
                      const key = `state-${index}`;
                      return (
                        <CheckLine
                          key={key}
                          checked={item.selected.has(key)}
                          onToggle={() => toggleKey(item.chapter.id, key)}
                        >
                          <span className="text-[10px] font-medium text-ink">
                            {state.characterName}
                          </span>
                          <span className="ml-1 text-[9px] text-ink-soft">
                            {state.location || state.goal || "状态有更新"}
                          </span>
                        </CheckLine>
                      );
                    })}
                  </Section>
                ) : null}

                {item.proposal.threads.length ? (
                  <Section title="剧情线" count={item.proposal.threads.length}>
                    {item.proposal.threads.map((thread, index) => {
                      const key = `thread-${index}`;
                      return (
                        <CheckLine
                          key={key}
                          checked={item.selected.has(key)}
                          onToggle={() => toggleKey(item.chapter.id, key)}
                        >
                          <Badge tone="gold">
                            {THREAD_LABEL[thread.status]}
                          </Badge>
                          <span className="ml-1.5 text-[10px] text-ink">
                            {thread.name}
                          </span>
                        </CheckLine>
                      );
                    })}
                  </Section>
                ) : null}

                {item.proposal.timeline.length ? (
                  <Section
                    title="时间线"
                    count={item.proposal.timeline.length}
                  >
                    {item.proposal.timeline.map((event, index) => {
                      const key = `event-${index}`;
                      return (
                        <CheckLine
                          key={key}
                          checked={item.selected.has(key)}
                          onToggle={() => toggleKey(item.chapter.id, key)}
                        >
                          <span className="text-[10px] text-ink">
                            {event.title}
                          </span>
                        </CheckLine>
                      );
                    })}
                  </Section>
                ) : null}
              </div>
            ))}
          </div>

          <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-line-soft pt-3">
            <button
              onClick={() => setStep("select")}
              className="cursor-pointer text-[10px] text-ink-mute hover:text-ink"
            >
              返回重选
            </button>
            <Button
              variant="seal"
              size="sm"
              onClick={commit}
              disabled={!items.length}
            >
              <Database className="h-3.5 w-3.5" />
              确认记入 {items.length} 章
            </Button>
          </div>
        </div>
      ) : null}

      {step === "committing" ? (
        <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-line py-14">
          <Spinner className="h-5 w-5 text-cinnabar" />
          <p className="serif mt-3 text-sm text-ink-soft">{progress}</p>
          <p className="mt-1 text-[10px] text-ink-mute">
            正在记入设定，请保持页面打开
          </p>
        </div>
      ) : null}

      {step === "done" ? (
        <div className="rounded-xl border border-jade/25 bg-jade-wash/50 px-4 py-5">
          <div className="flex items-center gap-2 text-jade">
            <CheckCircle2 className="h-5 w-5" />
            <p className="serif text-base font-semibold">批量记入完成</p>
          </div>
          <p className="mt-2 text-[11px] leading-6 text-ink-soft">
            已记入 {totals.chapters} 章：{totals.facts} 条事实、
            {totals.characterStates} 个人物状态、{totals.threads} 条剧情线、
            {totals.timeline} 个时间线事件。
          </p>
          <div className="mt-4 flex justify-end">
            <Button variant="seal" size="sm" onClick={onClose}>
              完成
            </Button>
          </div>
        </div>
      ) : null}
    </Modal>
  );
}

function Section({
  title,
  count,
  children,
}: {
  title: string;
  count: number;
  children: React.ReactNode;
}) {
  return (
    <div className="mt-2.5 rounded-lg border border-line-soft bg-card/50 p-2.5">
      <p className="mb-1.5 text-[9px] font-medium text-ink-soft">
        {title} · {count}
      </p>
      <div className="space-y-1">{children}</div>
    </div>
  );
}

function CheckLine({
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
        "flex w-full cursor-pointer items-start gap-2 rounded-md px-1.5 py-1 text-left transition",
        checked ? "bg-cinnabar-wash/25" : "opacity-55 hover:opacity-90"
      )}
    >
      <input
        type="checkbox"
        checked={checked}
        readOnly
        className="mt-0.5 h-3 w-3 shrink-0 accent-cinnabar"
      />
      <span className="min-w-0 flex-1">{children}</span>
    </button>
  );
}
