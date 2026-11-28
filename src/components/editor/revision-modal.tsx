"use client";

import { Badge, Button, Modal, Spinner } from "@/components/ui";
import { useToast } from "@/components/ui/toast";
import { streamAI } from "@/lib/client-ai";
import {
  ChapterStatus,
  REVISION_CATEGORIES,
  Revision,
  RevisionMessage,
  RevisionTarget,
} from "@/lib/types";
import { cn } from "@/lib/utils";
import {
  ArrowLeft,
  CheckCircle2,
  ChevronDown,
  LocateFixed,
  MessageSquarePlus,
  RotateCcw,
  Send,
  Sparkles,
  Square,
  Trash2,
} from "lucide-react";
import { useEffect, useRef, useState } from "react";

type Selection = { text: string; start: number; end: number };
type Suggestion = { label: string; reason: string; text: string };
type SuggestionData = { diagnosis: string; suggestions: Suggestion[] };

const QUICK_QUESTIONS = [
  "请针对这处给一个具体的修改建议",
  "这段和前后文有没有矛盾？",
  "保留信息，但换一种更自然的写法",
];

export function RevisionModal({
  open,
  onClose,
  projectId,
  chapterId,
  chapterTitle,
  chapterStatus,
  chapterSummary,
  target,
  currentContent,
  hasKey,
  model,
  getSelection,
  onLocate,
  onApplySuggestion,
  onCountChange,
}: {
  open: boolean;
  onClose: () => void;
  projectId: string;
  chapterId: string;
  chapterTitle: string;
  chapterStatus: ChapterStatus;
  chapterSummary: string;
  target: RevisionTarget;
  currentContent: string;
  hasKey: boolean;
  model: string;
  getSelection?: () => Selection | null;
  onLocate?: (start: number, end: number, quote: string) => void;
  onApplySuggestion?: (
    revision: Revision,
    replacement: string
  ) => Promise<boolean>;
  onCountChange?: (openCount: number, total: number) => void;
}) {
  const [items, setItems] = useState<Revision[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [selected, setSelected] = useState<Revision | null>(null);
  const [messages, setMessages] = useState<RevisionMessage[]>([]);
  const [messagesLoading, setMessagesLoading] = useState(false);
  const [creating, setCreating] = useState(false);
  const [quote, setQuote] = useState("");
  const [startOffset, setStartOffset] = useState<number | null>(null);
  const [endOffset, setEndOffset] = useState<number | null>(null);
  const [note, setNote] = useState("");
  const [category, setCategory] = useState<string>("其他");
  const [saving, setSaving] = useState(false);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [resolvingId, setResolvingId] = useState<string | null>(null);
  const [chatInput, setChatInput] = useState("");
  const [streaming, setStreaming] = useState(false);
  const [chatError, setChatError] = useState("");
  const [suggesting, setSuggesting] = useState(false);
  const [suggestionError, setSuggestionError] = useState("");
  const [suggestionData, setSuggestionData] =
    useState<SuggestionData | null>(null);
  const [suggestionsOpen, setSuggestionsOpen] = useState(true);
  const [applyingIndex, setApplyingIndex] = useState<number | null>(null);
  const [applied, setApplied] = useState(false);
  const abortRef = useRef<AbortController | null>(null);
  const scrollRef = useRef<HTMLDivElement | null>(null);
  const stickRef = useRef(true);
  const { toast } = useToast();

  const isOutline = target === "outline";
  const createLocked = chapterStatus === "done";

  function emitCounts(list: Revision[]) {
    onCountChange?.(
      list.filter((item) => item.status === "open").length,
      list.length
    );
  }

  async function loadItems() {
    setLoading(true);
    setError("");
    try {
      const res = await fetch(
        `/api/chapters/${chapterId}/revisions?target=${target}`
      );
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "读取修订批注失败");
      const list = data as Revision[];
      setItems(list);
      emitCounts(list);
    } catch (err) {
      setError(err instanceof Error ? err.message : "读取修订批注失败");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    if (!open) return;
    setSelected(null);
    setMessages([]);
    setError("");
    setChatError("");
    setChatInput("");
    setSuggestionData(null);
    setSuggestionError("");
    setSuggesting(false);
    setApplied(false);
    setConfirmDeleteId(null);
    void loadItems();

    if (createLocked) {
      setCreating(false);
      setQuote("");
      setStartOffset(null);
      setEndOffset(null);
    } else if (isOutline) {
      setCreating(false);
      setQuote(chapterSummary.slice(0, 2000));
      setStartOffset(null);
      setEndOffset(null);
    } else {
      const selection = getSelection?.() || null;
      setCreating(false);
      setQuote(selection?.text || "");
      setStartOffset(selection?.start ?? null);
      setEndOffset(selection?.end ?? null);
    }
    setNote("");
    setCategory("其他");
    // getSelection reads the current textarea selection; it does not need to retrigger
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, chapterId, target]);

  useEffect(() => {
    if (!open) return;
    return () => {
      abortRef.current?.abort();
    };
  }, [open]);

  useEffect(() => {
    const el = scrollRef.current;
    if (el && stickRef.current) el.scrollTop = el.scrollHeight;
  }, [messages, streaming]);

  function refreshSelection() {
    if (isOutline) {
      setQuote(chapterSummary.slice(0, 2000));
      setCreating(true);
      return;
    }
    const selection = getSelection?.();
    if (!selection) {
      setError("没有读到选中的文字。请先关闭窗口，在正文中选中一段，再打开修订。");
      return;
    }
    setQuote(selection.text);
    setStartOffset(selection.start);
    setEndOffset(selection.end);
    setCreating(true);
    setError("");
  }

  async function create() {
    if (!note.trim()) {
      setError("请写一句：这里需要改什么。");
      return;
    }
    if (!isOutline && !quote.trim()) {
      setError("请先在正文中选中要修改的文字。");
      return;
    }
    setSaving(true);
    setError("");
    try {
      const res = await fetch(`/api/chapters/${chapterId}/revisions`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          target,
          quote,
          note,
          category,
          startOffset,
          endOffset,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "创建批注失败");
      const created = data as Revision;
      const nextItems = [created, ...items];
      setItems(nextItems);
      emitCounts(nextItems);
      setCreating(false);
      setNote("");
      setQuote("");
      setStartOffset(null);
      setEndOffset(null);
      toast("修订批注已创建。");
      await openDetail(created);
    } catch (err) {
      setError(err instanceof Error ? err.message : "创建批注失败");
    } finally {
      setSaving(false);
    }
  }

  async function openDetail(revision: Revision) {
    abortRef.current?.abort();
    setStreaming(false);
    setSelected(revision);
    setMessages([]);
    setMessagesLoading(true);
    setChatError("");
    setSuggestionData(null);
    setSuggestionError("");
    setApplied(false);
    setChatInput("");
    try {
      const res = await fetch(`/api/revisions/${revision.id}`);
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "读取讨论失败");
      setSelected(data.revision as Revision);
      setMessages((data.messages || []) as RevisionMessage[]);
      stickRef.current = true;
    } catch (err) {
      setChatError(err instanceof Error ? err.message : "读取讨论失败");
    } finally {
      setMessagesLoading(false);
    }
  }

  async function sendChat() {
    if (!selected || !chatInput.trim() || streaming) return;
    if (!hasKey) {
      setChatError("请先在「设置」中配置模型。");
      return;
    }

    const text = chatInput.trim();
    setChatInput("");
    setChatError("");
    setStreaming(true);
    stickRef.current = true;

    const controller = new AbortController();
    abortRef.current = controller;

    try {
      const userRes = await fetch(
        `/api/revisions/${selected.id}/messages`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ role: "user", content: text }),
        }
      );
      const userMessage = await userRes.json();
      if (!userRes.ok) throw new Error(userMessage.error || "发送失败");

      const tempAssistant: RevisionMessage = {
        id: `temp-${Date.now()}`,
        revision_id: selected.id,
        role: "assistant",
        content: "",
        created_at: new Date().toISOString(),
      };
      setMessages((prev) => [
        ...prev,
        userMessage as RevisionMessage,
        tempAssistant,
      ]);
      updateMessageCount(selected.id, 1);

      const result = await streamAI(
        {
          task: "revision_chat",
          projectId,
          chapterId,
          revisionId: selected.id,
          content: currentContent,
        },
        {
          signal: controller.signal,
          onChunk: (_chunk, full) => {
            setMessages((prev) => {
              const next = [...prev];
              const last = next[next.length - 1];
              if (last?.role === "assistant") {
                next[next.length - 1] = { ...last, content: full };
              }
              return next;
            });
          },
        }
      );

      if (result.trim()) {
        const assistantRes = await fetch(
          `/api/revisions/${selected.id}/messages`,
          {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ role: "assistant", content: result }),
          }
        );
        if (assistantRes.ok) {
          const saved = (await assistantRes.json()) as RevisionMessage;
          setMessages((prev) => {
            const next = [...prev];
            const last = next[next.length - 1];
            if (last?.role === "assistant") next[next.length - 1] = saved;
            return next;
          });
          updateMessageCount(selected.id, 1);
        } else {
          const data = await assistantRes.json().catch(() => null);
          setChatError(data?.error || "AI 回复已生成，但保存失败。");
        }
      }
    } catch (err) {
      if (!controller.signal.aborted) {
        setChatError(err instanceof Error ? err.message : "讨论失败，请重试。");
        setMessages((prev) => {
          const next = [...prev];
          const last = next[next.length - 1];
          if (last?.role === "assistant" && !last.content) next.pop();
          return next;
        });
      }
    } finally {
      setStreaming(false);
    }
  }

  function updateMessageCount(revisionId: string, delta: number) {
    setSelected((prev) =>
      prev && prev.id === revisionId
        ? { ...prev, message_count: (prev.message_count || 0) + delta }
        : prev
    );
    setItems((prev) =>
      prev.map((item) =>
        item.id === revisionId
          ? { ...item, message_count: (item.message_count || 0) + delta }
          : item
      )
    );
  }

  function stopChat() {
    abortRef.current?.abort();
    setStreaming(false);
  }

  async function generateSuggestions() {
    if (!selected || selected.status !== "open") return;
    if (!hasKey) {
      setSuggestionError("请先在「设置」中配置模型。");
      return;
    }
    setSuggesting(true);
    setSuggestionError("");
    setApplied(false);
    try {
      const res = await fetch(`/api/revisions/${selected.id}/suggest`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ content: currentContent }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "生成修改建议失败");
      const suggestions = Array.isArray(data.suggestions)
        ? (data.suggestions as Suggestion[])
        : [];
      if (!suggestions.length) {
        throw new Error("模型没有给出可用的替换文本，请重试。");
      }
      setSuggestionData({
        diagnosis: String(data.diagnosis || ""),
        suggestions,
      });
      setSuggestionsOpen(true);
    } catch (err) {
      setSuggestionError(
        err instanceof Error ? err.message : "生成修改建议失败"
      );
    } finally {
      setSuggesting(false);
    }
  }

  async function applySuggestion(index: number) {
    const suggestion = suggestionData?.suggestions[index];
    if (!selected || !suggestion || !onApplySuggestion) return;
    if (chapterStatus === "done") {
      setSuggestionError("本章已完稿，不能应用修改。请先将状态改回草稿。");
      return;
    }
    setApplyingIndex(index);
    setSuggestionError("");
    let contentApplied = false;
    try {
      const appliedOk = await onApplySuggestion(selected, suggestion.text);
      if (!appliedOk) {
        throw new Error(
          "无法自动替换：原文可能已经被修改，请重新定位后再试，或手动修改。"
        );
      }
      contentApplied = true;
      const res = await fetch(`/api/revisions/${selected.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status: "resolved" }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(
          data.error || "修改已应用，但批注状态更新失败，可手动标记解决。"
        );
      }
      const resolvedAt = new Date().toISOString();
      const nextItems = items.map((item) =>
        item.id === selected.id
          ? { ...item, status: "resolved" as const, resolved_at: resolvedAt }
          : item
      );
      setItems(nextItems);
      emitCounts(nextItems);
      setSelected({
        ...selected,
        status: "resolved",
        resolved_at: resolvedAt,
      });
      setSuggestionData(null);
      setApplied(true);
      toast("已应用修改并标记解决。");
    } catch (err) {
      if (contentApplied) {
        setApplied(true);
        setSuggestionData(null);
      }
      setSuggestionError(
        err instanceof Error ? err.message : "应用修改失败，请重试。"
      );
    } finally {
      setApplyingIndex(null);
    }
  }

  async function toggleStatus(revision: Revision) {
    setResolvingId(revision.id);
    setError("");
    try {
      const nextStatus = revision.status === "open" ? "resolved" : "open";
      const res = await fetch(`/api/revisions/${revision.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status: nextStatus }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "更新失败");
      const nextItems = items.map((item) =>
        item.id === revision.id
          ? {
              ...item,
              status: nextStatus as Revision["status"],
              resolved_at:
                nextStatus === "resolved" ? new Date().toISOString() : null,
            }
          : item
      );
      setItems(nextItems);
      emitCounts(nextItems);
      setSelected((prev) =>
        prev && prev.id === revision.id
          ? {
              ...prev,
              status: nextStatus as Revision["status"],
              resolved_at:
                nextStatus === "resolved" ? new Date().toISOString() : null,
            }
          : prev
      );
      toast(nextStatus === "resolved" ? "批注已解决。" : "批注已重新打开。");
    } catch (err) {
      setError(err instanceof Error ? err.message : "更新批注失败");
    } finally {
      setResolvingId(null);
    }
  }

  async function remove(revision: Revision) {
    setDeletingId(revision.id);
    setError("");
    try {
      const res = await fetch(`/api/revisions/${revision.id}`, {
        method: "DELETE",
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "删除失败");
      const nextItems = items.filter((item) => item.id !== revision.id);
      setItems(nextItems);
      emitCounts(nextItems);
      setConfirmDeleteId(null);
      if (selected?.id === revision.id) {
        setSelected(null);
        setMessages([]);
      }
      toast("批注已删除。");
    } catch (err) {
      setError(err instanceof Error ? err.message : "删除批注失败");
    } finally {
      setDeletingId(null);
    }
  }

  function locate(revision: Revision) {
    if (isOutline || !onLocate) return;
    onLocate(
      revision.start_offset ?? 0,
      revision.end_offset ?? revision.quote.length,
      revision.quote
    );
    onClose();
  }

  return (
    <Modal
      open={open}
      onClose={() => {
        abortRef.current?.abort();
        onClose();
      }}
      title={selected ? "修订讨论" : "修订批注"}
      description={
        selected
          ? `${chapterTitle} · ${isOutline ? "大纲批注" : "正文批注"}`
          : isOutline
            ? "标出章节大纲里需要重想或重写的地方，再和 AI 逐条讨论。"
            : "选中正文中的文字后打开这里，标出需要修改的地方，再和 AI 逐条讨论。"
      }
      size="lg"
      footer={
        <Button variant="ghost" size="sm" onClick={onClose}>
          关闭
        </Button>
      }
    >
      {error ? (
        <p className="mb-3 rounded-lg bg-cinnabar-wash px-3 py-2 text-xs text-cinnabar-dark">
          {error}
        </p>
      ) : null}

      {selected ? (
        <div className="flex h-[58dvh] min-h-[380px] flex-col">
          <div className="mb-3 flex shrink-0 flex-wrap items-start gap-2">
            <button
              onClick={() => {
                abortRef.current?.abort();
                setStreaming(false);
                setSelected(null);
                setMessages([]);
                setSuggestionData(null);
                setSuggestionError("");
                setApplied(false);
              }}
              className="inline-flex h-7 cursor-pointer items-center gap-1 rounded-md px-1.5 text-[10px] text-ink-mute transition hover:bg-paper-deep hover:text-ink"
            >
              <ArrowLeft className="h-3 w-3" />
              返回列表
            </button>
            <div className="ml-auto flex flex-wrap items-center gap-1.5">
              {selected.status === "open" && onApplySuggestion ? (
                <Button
                  variant="seal"
                  size="sm"
                  onClick={() => void generateSuggestions()}
                  loading={suggesting}
                  disabled={!hasKey}
                >
                  {!suggesting && <Sparkles className="h-3.5 w-3.5" />}
                  {suggestionData ? "重新生成建议" : "AI 修改建议"}
                </Button>
              ) : null}
              {selected.status === "open" && !isOutline && onLocate ? (
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => locate(selected)}
                >
                  <LocateFixed className="h-3.5 w-3.5" />
                  定位正文
                </Button>
              ) : null}
              <Button
                variant="outline"
                size="sm"
                onClick={() => toggleStatus(selected)}
                loading={resolvingId === selected.id}
              >
                {selected.status === "open" ? (
                  <CheckCircle2 className="h-3.5 w-3.5" />
                ) : (
                  <RotateCcw className="h-3.5 w-3.5" />
                )}
                {selected.status === "open" ? "标记解决" : "重新打开"}
              </Button>
            </div>
          </div>

          <div className="shrink-0 rounded-xl border border-line bg-card px-3.5 py-3">
            <div className="flex flex-wrap items-center gap-1.5">
              <Badge tone="gold">{selected.category}</Badge>
              <Badge tone={selected.status === "open" ? "red" : "jade"}>
                {selected.status === "open" ? "待修改" : "已解决"}
              </Badge>
              {selected.quote ? (
                <span className="text-[9px] text-ink-mute">
                  选中 {selected.quote.length} 字
                </span>
              ) : null}
            </div>
            {selected.quote ? (
              <p className="mt-2.5 line-clamp-3 border-l-2 border-cinnabar/30 pl-2.5 text-[10px] leading-5 text-ink-soft">
                {selected.quote}
              </p>
            ) : null}
            <p className="mt-2 text-[11px] leading-5 text-ink">
              {selected.note}
            </p>
          </div>

          {suggestionError ? (
            <p className="mt-2 shrink-0 rounded-lg bg-cinnabar-wash px-3 py-2 text-[10px] leading-5 text-cinnabar-dark">
              {suggestionError}
            </p>
          ) : null}

          {applied ? (
            <div className="mt-2 shrink-0 rounded-lg border border-jade/25 bg-jade-wash px-3 py-2 text-[10px] leading-5 text-jade">
              修改已应用并标记解决。
              {isOutline ? "本章大纲已更新，可关闭窗口查看。" : "正文已更新，可关闭窗口查看。"}
            </div>
          ) : null}

          {suggestionData ? (
            <div className="mt-2.5 shrink-0 overflow-hidden rounded-xl border border-gold/30 bg-gold-wash/35">
              <button
                onClick={() => setSuggestionsOpen((value) => !value)}
                className="flex w-full cursor-pointer items-center justify-between px-3 py-2 text-left"
              >
                <span className="flex items-center gap-1.5 text-[11px] font-medium text-[#6f5728]">
                  <Sparkles className="h-3.5 w-3.5" />
                  AI 修改建议
                  <span className="text-[9px] font-normal text-ink-mute">
                    {suggestionData.suggestions.length} 个版本
                  </span>
                </span>
                <ChevronDown
                  className={cn(
                    "h-3.5 w-3.5 text-ink-mute transition",
                    suggestionsOpen && "rotate-180"
                  )}
                />
              </button>
              {suggestionsOpen ? (
                <div className="max-h-[27dvh] space-y-2 overflow-y-auto border-t border-gold/20 px-3 py-2.5">
                  {suggestionData.diagnosis ? (
                    <p className="text-[10px] leading-5 text-ink-soft">
                      {suggestionData.diagnosis}
                    </p>
                  ) : null}
                  {suggestionData.suggestions.map((suggestion, index) => (
                    <div
                      key={`${suggestion.label}-${index}`}
                      className="rounded-lg border border-line bg-card px-2.5 py-2"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="text-[10px] font-medium text-ink">
                          {suggestion.label}
                        </span>
                        <Button
                          size="sm"
                          variant="seal"
                          onClick={() => applySuggestion(index)}
                          loading={applyingIndex === index}
                          disabled={
                            chapterStatus === "done" ||
                            applyingIndex !== null
                          }
                        >
                          {applyingIndex !== index && (
                            <CheckCircle2 className="h-3 w-3" />
                          )}
                          应用并解决
                        </Button>
                      </div>
                      {suggestion.reason ? (
                        <p className="mt-1 text-[9px] leading-4 text-ink-mute">
                          {suggestion.reason}
                        </p>
                      ) : null}
                      <p className="mt-1.5 max-h-28 overflow-y-auto border-l-2 border-gold/25 pl-2 text-[10px] leading-5 whitespace-pre-wrap text-ink-soft">
                        {suggestion.text}
                      </p>
                    </div>
                  ))}
                  <p className="text-[9px] leading-4 text-ink-mute">
                    应用前会自动保存当前正文快照。
                    {isOutline
                      ? "应用后会替换本章大纲。"
                      : "应用后只会替换选中的正文段落。"}
                  </p>
                </div>
              ) : null}
            </div>
          ) : null}

          <div
            ref={scrollRef}
            onScroll={(event) => {
              const el = event.currentTarget;
              stickRef.current =
                el.scrollHeight - el.scrollTop - el.clientHeight < 60;
            }}
            className="mt-3 min-h-0 flex-1 space-y-2.5 overflow-y-auto rounded-xl border border-line-soft bg-card/35 px-3 py-3"
          >
            {messagesLoading ? (
              <div className="flex items-center justify-center py-8">
                <Spinner className="h-4 w-4 text-cinnabar" />
              </div>
            ) : null}

            {!messagesLoading && !messages.length && selected.status === "open" ? (
              <div className="py-2">
                <p className="text-[10px] leading-5 text-ink-mute">
                  这条批注还没有讨论。可以让 AI 先给出具体修改建议：
                </p>
                <div className="mt-2 flex flex-wrap gap-1.5">
                  {QUICK_QUESTIONS.map((question) => (
                    <button
                      key={question}
                      onClick={() => setChatInput(question)}
                      className="cursor-pointer rounded-lg border border-line bg-card px-2.5 py-1.5 text-left text-[10px] leading-4 text-ink-soft transition hover:border-[#cbbda6] hover:text-ink"
                    >
                      {question}
                    </button>
                  ))}
                </div>
              </div>
            ) : null}

            {messages.map((message, index) => (
              <div
                key={message.id}
                className={cn(
                  "animate-fade-in",
                  message.role === "user" ? "text-right" : "text-left"
                )}
              >
                <div
                  className={cn(
                    "inline-block max-w-[92%] rounded-xl px-3 py-2 text-left text-[10px] leading-5 whitespace-pre-wrap",
                    message.role === "user"
                      ? "bg-ink text-paper"
                      : "border border-line bg-card text-ink"
                  )}
                >
                  {message.content}
                  {streaming &&
                  message.role === "assistant" &&
                  index === messages.length - 1 ? (
                    <span className="stream-caret" />
                  ) : null}
                </div>
              </div>
            ))}
            {chatError ? (
              <p className="rounded-lg bg-cinnabar-wash px-2.5 py-2 text-[10px] leading-5 text-cinnabar-dark">
                {chatError}
              </p>
            ) : null}
          </div>

          <div className="mt-2.5 shrink-0 border-t border-line-soft pt-2.5">
            {selected.status === "resolved" ? (
              <p className="text-[10px] text-ink-mute">
                这条批注已经解决。需要继续讨论可以重新打开。
              </p>
            ) : (
              <div className="relative">
                <textarea
                  value={chatInput}
                  onChange={(event) => setChatInput(event.target.value)}
                  onKeyDown={(event) => {
                    if (event.key === "Enter" && !event.shiftKey) {
                      event.preventDefault();
                      void sendChat();
                    }
                  }}
                  rows={2}
                  placeholder={
                    hasKey ? "围绕这处修改继续问…" : "请先配置模型"
                  }
                  disabled={streaming || !hasKey}
                  className="field resize-none pr-9 !text-[11px] leading-5"
                />
                {streaming ? (
                  <button
                    onClick={stopChat}
                    aria-label="停止回复"
                    className="absolute top-2 right-2 inline-flex h-6 w-6 cursor-pointer items-center justify-center rounded bg-cinnabar-wash text-cinnabar"
                  >
                    <Square className="h-2.5 w-2.5 fill-current" />
                  </button>
                ) : (
                  <button
                    onClick={() => void sendChat()}
                    disabled={!chatInput.trim() || !hasKey}
                    aria-label="发送"
                    className="absolute top-2 right-2 inline-flex h-6 w-6 cursor-pointer items-center justify-center rounded text-ink-mute transition hover:bg-cinnabar-wash hover:text-cinnabar disabled:opacity-30"
                  >
                    <Send className="h-3 w-3" />
                  </button>
                )}
              </div>
            )}
            <div className="mt-1 flex items-center justify-between gap-2 text-[9px] text-ink-mute">
              <span>
                {streaming
                  ? "AI 正在回复…"
                  : `Enter 发送 · ${hasKey ? model : "未配置模型"}`}
              </span>
              {selected.status === "open" && !isOutline && onLocate ? (
                <button
                  onClick={() => locate(selected)}
                  className="cursor-pointer underline underline-offset-2 hover:text-cinnabar"
                >
                  去正文定位
                </button>
              ) : null}
            </div>
          </div>
        </div>
      ) : (
        <>
          {createLocked ? (
            <div className="mb-3 rounded-lg border border-gold/30 bg-gold-wash/55 px-3 py-2 text-[10px] leading-5 text-[#6f5728]">
              本章已完稿，不能再新增修订批注。如果还需要改，请先把章节状态改回「草稿」。
            </div>
          ) : creating ? (
            <div className="mb-4 rounded-xl border border-cinnabar/20 bg-cinnabar-wash/25 p-3.5">
              <div className="flex items-center justify-between gap-2">
                <p className="flex items-center gap-1.5 text-[11px] font-medium text-ink">
                  <MessageSquarePlus className="h-3.5 w-3.5 text-cinnabar" />
                  {isOutline ? "新的大纲批注" : "标记选中文字"}
                </p>
                <button
                  onClick={() => setCreating(false)}
                  className="text-[10px] text-ink-mute hover:text-ink"
                >
                  收起
                </button>
              </div>

              {!isOutline ? (
                quote ? (
                  <p className="mt-2 line-clamp-3 border-l-2 border-cinnabar/30 bg-card/60 px-2.5 py-2 text-[10px] leading-5 text-ink-soft">
                    {quote}
                  </p>
                ) : (
                  <div className="mt-2 rounded-lg border border-dashed border-line px-3 py-3 text-[10px] leading-5 text-ink-mute">
                    还没有读到选中文字。请先关闭窗口，在正文中选中一段，再打开修订；也可以点下面的「读取当前选中」。
                    <button
                      onClick={refreshSelection}
                      className="ml-1 cursor-pointer font-medium text-cinnabar underline underline-offset-2"
                    >
                      读取当前选中
                    </button>
                  </div>
                )
              ) : (
                <p className="mt-2 line-clamp-3 border-l-2 border-gold/30 bg-card/60 px-2.5 py-2 text-[10px] leading-5 text-ink-soft">
                  {chapterSummary || "本章还没有大纲，可以直接描述你想怎么调整。"}
                </p>
              )}

              <div className="mt-2.5">
                <label className="label">需要改什么？</label>
                <textarea
                  value={note}
                  onChange={(event) => setNote(event.target.value)}
                  rows={3}
                  placeholder={
                    isOutline
                      ? "例如：这一章节奏太快，需要把主角的犹豫写出来；结尾的钩子也换掉。"
                      : "例如：这段对白太解释性了，改成动作和停顿；保留信息但别那么直白。"
                  }
                  className="field resize-none !text-[11px] leading-5"
                />
              </div>

              <div className="mt-2.5 flex flex-wrap items-end gap-2">
                <div className="min-w-[140px] flex-1">
                  <label className="label">类型</label>
                  <select
                    value={category}
                    onChange={(event) => setCategory(event.target.value)}
                    className="field h-8 !py-0 !text-[11px]"
                  >
                    {REVISION_CATEGORIES.map((item) => (
                      <option key={item} value={item}>
                        {item}
                      </option>
                    ))}
                  </select>
                </div>
                <Button
                  variant="seal"
                  size="sm"
                  onClick={create}
                  loading={saving}
                  disabled={!isOutline && !quote}
                >
                  <MessageSquarePlus className="h-3.5 w-3.5" />
                  保存批注
                </Button>
              </div>
            </div>
          ) : (
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-line bg-card/50 px-3 py-2.5">
              <p className="text-[10px] leading-5 text-ink-mute">
                {isOutline
                  ? "标出大纲中需要重新考虑的地方。"
                  : quote
                    ? `已读取当前选中 ${quote.length} 字，可以开始标记。`
                    : "先在正文中选中一段文字，再点「新建批注」。"}
              </p>
              <Button variant="outline" size="sm" onClick={refreshSelection}>
                <MessageSquarePlus className="h-3.5 w-3.5" />
                {isOutline ? "新增大纲批注" : "新建批注"}
              </Button>
            </div>
          )}

          {loading ? (
            <div className="flex items-center justify-center py-12">
              <Spinner className="h-5 w-5 text-cinnabar" />
            </div>
          ) : items.length ? (
            <ul className="space-y-2">
              {items.map((item) => (
                <li
                  key={item.id}
                  className={cn(
                    "rounded-xl border px-3.5 py-3 transition",
                    item.status === "resolved"
                      ? "border-line-soft bg-card/35 opacity-70"
                      : "border-line bg-card"
                  )}
                >
                  <div className="flex flex-wrap items-center gap-1.5">
                    <Badge tone="gold">{item.category}</Badge>
                    <Badge tone={item.status === "open" ? "red" : "jade"}>
                      {item.status === "open" ? "待修改" : "已解决"}
                    </Badge>
                    {item.message_count ? (
                      <span className="text-[9px] text-ink-mute">
                        {item.message_count} 条讨论
                      </span>
                    ) : null}
                    <span className="ml-auto text-[9px] text-ink-mute">
                      {isOutline ? "大纲" : item.quote ? "正文选中" : "整章"}
                    </span>
                  </div>
                  <p className="mt-2 line-clamp-2 text-[11px] leading-5 text-ink">
                    {item.note}
                  </p>
                  {item.quote ? (
                    <p className="mt-1 line-clamp-2 border-l border-line pl-2 text-[9px] leading-4 text-ink-mute">
                      {item.quote}
                    </p>
                  ) : null}

                  <div className="mt-2 flex flex-wrap items-center gap-1">
                    <button
                      onClick={() => openDetail(item)}
                      className="inline-flex h-7 cursor-pointer items-center gap-1 rounded-md px-2 text-[10px] text-cinnabar-dark transition hover:bg-cinnabar-wash"
                    >
                      讨论
                      {item.message_count ? ` · ${item.message_count}` : ""}
                    </button>
                    {!isOutline && onLocate && item.quote ? (
                      <button
                        onClick={() => locate(item)}
                        className="inline-flex h-7 cursor-pointer items-center gap-1 rounded-md px-2 text-[10px] text-ink-soft transition hover:bg-paper-deep"
                      >
                        <LocateFixed className="h-3 w-3" />
                        定位
                      </button>
                    ) : null}
                    <button
                      onClick={() => toggleStatus(item)}
                      className="inline-flex h-7 cursor-pointer items-center gap-1 rounded-md px-2 text-[10px] text-ink-soft transition hover:bg-paper-deep"
                    >
                      {item.status === "open" ? (
                        <>
                          <CheckCircle2 className="h-3 w-3" />
                          解决
                        </>
                      ) : (
                        <>
                          <RotateCcw className="h-3 w-3" />
                          重开
                        </>
                      )}
                    </button>
                    <button
                      onClick={() => setConfirmDeleteId(item.id)}
                      title="删除批注"
                      className="ml-auto inline-flex h-7 w-7 cursor-pointer items-center justify-center rounded-md text-ink-mute opacity-60 transition hover:bg-cinnabar-wash hover:text-cinnabar hover:opacity-100"
                    >
                      <Trash2 className="h-3 w-3" />
                    </button>
                  </div>

                  {confirmDeleteId === item.id ? (
                    <div className="mt-2 rounded-lg bg-cinnabar-wash/60 px-2.5 py-2">
                      <p className="text-[9px] leading-4 text-cinnabar-dark">
                        删除这条批注和它的讨论记录？正文不会被修改。
                      </p>
                      <div className="mt-1.5 flex justify-end gap-2">
                        <button
                          onClick={() => setConfirmDeleteId(null)}
                          className="cursor-pointer rounded px-2 py-1 text-[9px] text-ink-mute hover:bg-card"
                        >
                          取消
                        </button>
                        <button
                          onClick={() => remove(item)}
                          disabled={deletingId === item.id}
                          className="inline-flex cursor-pointer items-center gap-1 rounded bg-cinnabar px-2 py-1 text-[9px] text-white disabled:opacity-50"
                        >
                          {deletingId === item.id ? "删除中…" : "确认删除"}
                        </button>
                      </div>
                    </div>
                  ) : null}
                </li>
              ))}
            </ul>
          ) : (
            <div className="rounded-xl border border-dashed border-line py-12 text-center">
              <MessageSquarePlus className="mx-auto h-5 w-5 text-ink-mute" />
              <p className="serif mt-3 text-sm text-ink-soft">还没有修订批注</p>
              <p className="mt-1 text-[10px] text-ink-mute">
                选中需要修改的文字，标记后就能逐条和 AI 讨论。
              </p>
            </div>
          )}
        </>
      )}
    </Modal>
  );
}
