"use client";

import { Button, Modal } from "@/components/ui";
import { ChangeProposalModal } from "@/components/workspace/change-proposal-modal";
import { AIMessage, streamAI } from "@/lib/client-ai";
import { ProjectChangeProposal } from "@/lib/types";
import { cn } from "@/lib/utils";
import {
  BookOpen,
  Eraser,
  MessagesSquare,
  Send,
  Sparkles,
  Square,
  Wand2,
} from "lucide-react";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";

const SUGGESTIONS = [
  "帮我梳理整部小说的核心冲突、主题和结局方向",
  "现在的卷结构和节奏有什么问题？",
  "主角的人物弧光还缺哪一块？",
  "根据当前大纲，哪些伏笔需要安排回收？",
  "给我三个不同方向的结局，并比较利弊",
];

export function StoryConsultant({
  open,
  onClose,
  projectId,
  projectTitle,
  hasKey,
  model,
  onChanged,
}: {
  open: boolean;
  onClose: () => void;
  projectId: string;
  projectTitle: string;
  hasKey: boolean;
  model: string;
  onChanged?: () => void;
}) {
  const [messages, setMessages] = useState<AIMessage[]>([]);
  const [input, setInput] = useState("");
  const [streaming, setStreaming] = useState(false);
  const [error, setError] = useState("");
  const [extracting, setExtracting] = useState(false);
  const [proposal, setProposal] = useState<ProjectChangeProposal | null>(null);
  const [proposalOpen, setProposalOpen] = useState(false);
  const abortRef = useRef<AbortController | null>(null);
  const scrollRef = useRef<HTMLDivElement | null>(null);
  const stickRef = useRef(true);

  useEffect(() => {
    return () => {
      abortRef.current?.abort();
    };
  }, []);

  useEffect(() => {
    const el = scrollRef.current;
    if (el && stickRef.current) {
      el.scrollTop = el.scrollHeight;
    }
  }, [messages, streaming]);

  async function send() {
    const text = input.trim();
    if (!text || streaming) return;
    if (!hasKey) {
      setError("请先在「设置」中配置模型，才能开始讨论。");
      return;
    }

    const userMessage: AIMessage = { role: "user", content: text };
    const history = [...messages, userMessage];
    setMessages([...history, { role: "assistant", content: "" }]);
    setInput("");
    setError("");
    setStreaming(true);
    stickRef.current = true;

    const controller = new AbortController();
    abortRef.current = controller;

    try {
      await streamAI(
        {
          task: "book_chat",
          projectId,
          history,
          instruction: "",
        },
        {
          signal: controller.signal,
          onChunk: (_chunk, full) => {
            setMessages((prev) => {
              const next = [...prev];
              if (next.length && next[next.length - 1].role === "assistant") {
                next[next.length - 1] = { role: "assistant", content: full };
              }
              return next;
            });
          },
        }
      );
    } catch (err) {
      if (!controller.signal.aborted) {
        setError(err instanceof Error ? err.message : "讨论失败，请重试。");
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

  function stop() {
    abortRef.current?.abort();
    setStreaming(false);
  }

  function clear() {
    setMessages([]);
    setError("");
    stickRef.current = true;
  }

  async function extractChanges() {
    if (!messages.length || streaming) return;
    if (!hasKey) {
      setError("请先在「设置」中配置模型，才能整理项目变更。");
      return;
    }
    setExtracting(true);
    setError("");
    try {
      const res = await fetch(`/api/projects/${projectId}/changes/extract`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          history: messages.map((message) => ({
            role: message.role,
            content: message.content,
          })),
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "整理变更失败");
      setProposal(data.proposal as ProjectChangeProposal);
      setProposalOpen(true);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : "整理变更失败");
    } finally {
      setExtracting(false);
    }
  }

  const bookTitle = projectTitle
    .replace(/^《\s*/, "")
    .replace(/\s*》$/, "");

  return (
    <>
      <Modal
      open={open}
      onClose={onClose}
      title="故事顾问"
      description={`讨论《${bookTitle}》整部作品的构思、卷结构、人物弧光与结局。它会读取全书大纲，包括尚未写作的章节。`}
      size="lg"
      footer={
        <div className="flex w-full items-end gap-2">
          <div className="relative min-w-0 flex-1">
            <textarea
              value={input}
              onChange={(e) => setInput(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter" && !e.shiftKey) {
                  e.preventDefault();
                  void send();
                }
              }}
              rows={2}
              placeholder={
                hasKey
                  ? "聊聊整本书的想法、结构、人物或结局…"
                  : "请先配置模型后再讨论"
              }
              disabled={streaming || !hasKey}
              autoFocus
              className="field resize-none pr-9 !text-xs leading-5"
            />
            {streaming ? (
              <button
                onClick={stop}
                aria-label="停止回复"
                className="absolute top-2 right-2 inline-flex h-6 w-6 cursor-pointer items-center justify-center rounded bg-cinnabar-wash text-cinnabar"
              >
                <Square className="h-2.5 w-2.5 fill-current" />
              </button>
            ) : (
              <button
                onClick={() => void send()}
                disabled={!input.trim() || !hasKey}
                aria-label="发送"
                className="absolute top-2 right-2 inline-flex h-6 w-6 cursor-pointer items-center justify-center rounded text-ink-mute transition hover:bg-cinnabar-wash hover:text-cinnabar disabled:opacity-30"
              >
                <Send className="h-3 w-3" />
              </button>
            )}
          </div>
          <Button
            variant="seal"
            size="md"
            onClick={() => void send()}
            disabled={streaming || !input.trim() || !hasKey}
            className="mb-0.5"
          >
            <MessagesSquare className="h-3.5 w-3.5" />
            讨论
          </Button>
        </div>
      }
    >
      <div className="flex h-[52dvh] min-h-[320px] flex-col">
        <div className="mb-2 flex shrink-0 flex-wrap items-center justify-between gap-2">
          <span className="inline-flex items-center gap-1.5 rounded-md bg-paper-deep/70 px-2 py-1 text-[10px] text-ink-soft">
            <BookOpen className="h-3 w-3 text-gold" />
            全书视角 · {hasKey ? model : "未配置模型"}
          </span>
          {messages.length ? (
            <div className="flex items-center gap-1.5">
              <button
                onClick={() => void extractChanges()}
                disabled={extracting || streaming}
                className="inline-flex cursor-pointer items-center gap-1 rounded-md bg-cinnabar-wash px-2 py-1 text-[9px] font-medium text-cinnabar-dark transition hover:bg-[#f0ddd5] disabled:opacity-50"
              >
                <Wand2 className="h-2.5 w-2.5" />
                {extracting ? "整理中…" : "整理为项目变更"}
              </button>
              <button
                onClick={clear}
                className="inline-flex cursor-pointer items-center gap-1 rounded px-1.5 py-1 text-[9px] text-ink-mute hover:bg-paper-deep hover:text-ink"
              >
                <Eraser className="h-2.5 w-2.5" />
                清空对话
              </button>
            </div>
          ) : null}
        </div>

        {!hasKey ? (
          <div className="mb-3 flex flex-wrap items-center gap-2 rounded-lg border border-gold/30 bg-gold-wash/60 px-3 py-2 text-[11px] leading-5 text-[#6f5728]">
            <Sparkles className="h-3.5 w-3.5" />
            还没有配置模型。
            <Link
              href="/settings"
              className="font-medium underline underline-offset-4"
            >
              去设置
            </Link>
          </div>
        ) : null}

        <div
          ref={scrollRef}
          onScroll={(event) => {
            const el = event.currentTarget;
            stickRef.current =
              el.scrollHeight - el.scrollTop - el.clientHeight < 80;
          }}
          className="min-h-0 flex-1 space-y-3 overflow-y-auto rounded-xl border border-line-soft bg-card/40 px-3.5 py-3"
        >
          {!messages.length ? (
            <div className="py-2">
              <p className="serif text-sm leading-6 text-ink-soft">
                想聊聊整本书的什么？
              </p>
              <p className="mt-1 text-[10px] leading-5 text-ink-mute">
                AI 已经读过作品资料、人物档案、分卷结构和全书章节大纲。
              </p>
              <div className="mt-3 grid gap-1.5 sm:grid-cols-2">
                {SUGGESTIONS.map((question) => (
                  <button
                    key={question}
                    onClick={() => setInput(question)}
                    className="cursor-pointer rounded-lg border border-line bg-card px-2.5 py-2 text-left text-[10px] leading-4 text-ink-soft transition hover:border-[#cbbda6] hover:text-ink"
                  >
                    {question}
                  </button>
                ))}
              </div>
            </div>
          ) : null}

          {messages.map((message, index) => (
            <div
              key={index}
              className={cn(
                "animate-fade-in",
                message.role === "user" ? "text-right" : "text-left"
              )}
            >
              <div
                className={cn(
                  "inline-block max-w-[92%] rounded-xl px-3 py-2.5 text-left text-[11px] leading-6 whitespace-pre-wrap",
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

          {error ? (
            <p className="rounded-lg bg-cinnabar-wash px-2.5 py-2 text-[10px] leading-5 text-cinnabar-dark">
              {error}
            </p>
          ) : null}
        </div>

        <p className="mt-2 shrink-0 text-[9px] text-ink-mute">
          Enter 发送 · Shift + Enter 换行 · 对话内容仅在当前页面保留
        </p>
      </div>
    </Modal>
    <ChangeProposalModal
      open={proposalOpen}
      onClose={() => setProposalOpen(false)}
      projectId={projectId}
      proposal={proposal}
      onApplied={() => {
        setProposalOpen(false);
        onChanged?.();
      }}
    />
    </>
  );
}
