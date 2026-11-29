"use client";

import { Button, ConfirmDialog } from "@/components/ui";
import { useToast } from "@/components/ui/toast";
import { AIMessage, streamAI } from "@/lib/client-ai";
import { cn, countWords, formatWords } from "@/lib/utils";
import type { LucideIcon } from "lucide-react";
import {
  ArrowDownToLine,
  Check,
  Copy,
  CornerDownRight,
  Eraser,
  MessagesSquare,
  PenLine,
  RotateCcw,
  Send,
  Sparkles,
  Square,
  Wand2,
  X,
} from "lucide-react";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";

type ActionId = "write" | "continue" | "polish" | "custom";

const ACTIONS: Array<{
  id: ActionId;
  label: string;
  desc: string;
  icon: LucideIcon;
}> = [
  {
    id: "write",
    label: "按大纲写本章",
    desc: "完整生成约 3000 字",
    icon: PenLine,
  },
  {
    id: "continue",
    label: "从结尾续写",
    desc: "承接正文，约 1000 字",
    icon: CornerDownRight,
  },
  {
    id: "polish",
    label: "润色当前正文",
    desc: "保留情节，提升语言",
    icon: Wand2,
  },
  {
    id: "custom",
    label: "自定义写作",
    desc: "用一句话下达命令",
    icon: Sparkles,
  },
];

const ACTION_LABEL: Record<ActionId, string> = {
  write: "按大纲写本章",
  continue: "续写",
  polish: "润色",
  custom: "自定义写作",
};

export function AIPanel({
  projectId,
  chapterId,
  content,
  hasKey,
  model,
  entryCount,
  characterCount,
  recapCount,
  onApply,
  onClose,
}: {
  projectId: string;
  chapterId: string;
  content: string;
  hasKey: boolean;
  model: string;
  entryCount: number;
  characterCount: number;
  recapCount: number;
  onApply: (text: string, mode: "append" | "replace") => void;
  onClose?: () => void;
}) {
  const [tab, setTab] = useState<"write" | "chat">("write");
  const [action, setAction] = useState<ActionId>("write");
  const [instruction, setInstruction] = useState("");
  const [output, setOutput] = useState("");
  const [streaming, setStreaming] = useState(false);
  const [error, setError] = useState("");
  const [applied, setApplied] = useState(false);
  const [confirmReplace, setConfirmReplace] = useState(false);
  const [messages, setMessages] = useState<AIMessage[]>([]);
  const [chatInput, setChatInput] = useState("");
  const [chatStreaming, setChatStreaming] = useState(false);
  const [chatError, setChatError] = useState("");
  const abortRef = useRef<AbortController | null>(null);
  const chatAbortRef = useRef<AbortController | null>(null);
  const outputRef = useRef<HTMLDivElement | null>(null);
  const chatScrollRef = useRef<HTMLDivElement | null>(null);
  const outputStickRef = useRef(true);
  const chatStickRef = useRef(true);
  const { toast } = useToast();

  useEffect(() => {
    return () => {
      abortRef.current?.abort();
      chatAbortRef.current?.abort();
    };
  }, []);

  useEffect(() => {
    const el = outputRef.current;
    if (el && outputStickRef.current) {
      el.scrollTop = el.scrollHeight;
    }
  }, [output]);

  useEffect(() => {
    const el = chatScrollRef.current;
    if (el && chatStickRef.current) {
      el.scrollTop = el.scrollHeight;
    }
  }, [messages, chatStreaming]);

  async function generate() {
    if (!hasKey) {
      setError("请先在「设置」中配置模型。");
      return;
    }
    const controller = new AbortController();
    abortRef.current = controller;
    setStreaming(true);
    setOutput("");
    setError("");
    setApplied(false);
    outputStickRef.current = true;

    try {
      const result = await streamAI(
        {
          task: action,
          projectId,
          chapterId,
          content,
          instruction,
        },
        {
          signal: controller.signal,
          onChunk: (_chunk, full) => setOutput(full),
        }
      );
      if (!result.trim()) {
        setError("模型没有返回内容，请重试。");
      }
    } catch (err) {
      if (!controller.signal.aborted) {
        setError(
          err instanceof Error ? err.message : "生成失败，请稍后重试。"
        );
      }
    } finally {
      setStreaming(false);
    }
  }

  function stop() {
    abortRef.current?.abort();
    setStreaming(false);
  }

  function useOutput(mode: "append" | "replace") {
    if (!output.trim()) return;
    if (mode === "replace" && content.trim()) {
      setConfirmReplace(true);
      return;
    }
    onApply(output.trim(), mode);
    setApplied(true);
    toast(mode === "replace" ? "已替换正文。" : "已追加到正文结尾。");
  }

  async function copy() {
    try {
      await navigator.clipboard.writeText(output);
      toast("已复制到剪贴板。");
    } catch {
      toast("复制失败，请手动选择文本。", "error");
    }
  }

  async function sendChat() {
    const text = chatInput.trim();
    if (!text || chatStreaming) return;
    if (!hasKey) {
      setChatError("请先在「设置」中配置模型。");
      return;
    }

    const userMessage: AIMessage = { role: "user", content: text };
    const history = [...messages, userMessage];
    setMessages([...history, { role: "assistant", content: "" }]);
    setChatInput("");
    setChatError("");
    setChatStreaming(true);
    chatStickRef.current = true;

    const controller = new AbortController();
    chatAbortRef.current = controller;

    try {
      await streamAI(
        {
          task: "chat",
          projectId,
          chapterId,
          content,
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
        setChatError(
          err instanceof Error ? err.message : "对话失败，请稍后再试。"
        );
        setMessages((prev) => {
          const next = [...prev];
          const last = next[next.length - 1];
          if (last?.role === "assistant" && !last.content) {
            next.pop();
          }
          return next;
        });
      }
    } finally {
      setChatStreaming(false);
    }
  }

  function stopChat() {
    chatAbortRef.current?.abort();
    setChatStreaming(false);
  }

  function reset() {
    setOutput("");
    setError("");
    setApplied(false);
    setInstruction("");
    outputStickRef.current = true;
  }

  const outputWords = countWords(output);
  const primaryMode: "append" | "replace" =
    action === "continue" ? "append" : "replace";

  return (
    <div className="flex h-full min-h-0 flex-col bg-[#fbf8f0]">
      <div className="flex h-12 shrink-0 items-center justify-between border-b border-line px-3.5">
        <div className="flex items-center gap-1 rounded-lg bg-paper-deep/60 p-0.5">
          <button
            onClick={() => setTab("write")}
            className={cn(
              "inline-flex h-7 cursor-pointer items-center gap-1.5 rounded-md px-2.5 text-[11px] transition",
              tab === "write"
                ? "bg-card text-ink shadow-sm"
                : "text-ink-mute hover:text-ink"
            )}
          >
            <Sparkles className="h-3 w-3" />
            AI 写作
          </button>
          <button
            onClick={() => setTab("chat")}
            className={cn(
              "inline-flex h-7 cursor-pointer items-center gap-1.5 rounded-md px-2.5 text-[11px] transition",
              tab === "chat"
                ? "bg-card text-ink shadow-sm"
                : "text-ink-mute hover:text-ink"
            )}
          >
            <MessagesSquare className="h-3 w-3" />
            创作讨论
          </button>
        </div>
        <span
          className="max-w-[110px] truncate text-[9px] text-ink-mute"
          title={model}
        >
          {hasKey ? model : "未配置模型"}
        </span>
        {onClose ? (
          <button
            onClick={onClose}
            aria-label="关闭 AI 面板"
            className="inline-flex h-6 w-6 cursor-pointer items-center justify-center rounded text-ink-mute hover:bg-paper-deep hover:text-ink xl:hidden"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        ) : null}
      </div>

      {tab === "write" ? (
        <div className="flex min-h-0 flex-1 flex-col">
          {!output && !streaming ? (
            <>
              <div className="min-h-0 flex-1 overflow-y-auto p-3.5">
                {!hasKey ? (
                  <div className="mb-3 rounded-lg border border-gold/30 bg-gold-wash/60 px-3 py-2 text-[10px] leading-5 text-[#6f5728]">
                    还没有配置模型。
                    <Link
                      href="/settings"
                      className="ml-1 font-medium underline underline-offset-4"
                    >
                      去设置
                    </Link>
                  </div>
                ) : null}

                <p className="mb-2 px-0.5 text-[10px] tracking-wide text-ink-mute">
                  选择一种协作方式
                </p>
                <div className="grid grid-cols-2 gap-2">
                  {ACTIONS.map((item) => {
                    const Icon = item.icon;
                    const active = action === item.id;
                    return (
                      <button
                        key={item.id}
                        onClick={() => {
                          setAction(item.id);
                          setError("");
                        }}
                        className={cn(
                          "cursor-pointer rounded-xl border p-2.5 text-left transition",
                          active
                            ? "border-cinnabar/35 bg-cinnabar-wash/45"
                            : "border-line bg-card hover:border-[#cbbda6]"
                        )}
                      >
                        <Icon
                          className={cn(
                            "h-3.5 w-3.5",
                            active ? "text-cinnabar" : "text-ink-mute"
                          )}
                        />
                        <span
                          className={cn(
                            "mt-1.5 block text-[11px] font-medium",
                            active ? "text-cinnabar-dark" : "text-ink"
                          )}
                        >
                          {item.label}
                        </span>
                        <span className="mt-0.5 block text-[9px] leading-4 text-ink-mute">
                          {item.desc}
                        </span>
                      </button>
                    );
                  })}
                </div>

                <div className="mt-3">
                  <label
                    htmlFor="ai-instruction"
                    className="mb-1 block text-[10px] text-ink-mute"
                  >
                    补充要求（可选）
                  </label>
                  <textarea
                    id="ai-instruction"
                    value={instruction}
                    onChange={(e) => setInstruction(e.target.value)}
                    rows={3}
                    placeholder={
                      action === "custom"
                        ? "例如：写一场主角在雨夜撞见旧友背叛的戏，克制、不要心理独白。"
                        : action === "continue"
                          ? "例如：让节奏更紧一些，结尾停在门外传来的敲门声。"
                          : "例如：减少心理描写，多写动作与对话；保持冷峻的叙述语气。"
                    }
                    className="field resize-none !text-[11px] leading-5"
                  />
                </div>

                {action === "write" && content.trim() ? (
                  <p className="mt-2 rounded-md bg-gold-wash/50 px-2 py-1.5 text-[9px] leading-4 text-[#7c622f]">
                    本章已有草稿，生成时会参考它并重写。若想保留现有文字，建议使用「续写」。
                  </p>
                ) : null}

                <div className="mt-3 rounded-xl border border-line-soft bg-card/60 px-3 py-2.5">
                  <p className="text-[9px] tracking-wide text-ink-mute">
                    本次生成会读取
                  </p>
                  <div className="mt-1.5 flex flex-wrap gap-1">
                    {[
                      `${entryCount} 条世界观条目`,
                      `${characterCount} 位角色`,
                      `${recapCount} 章剧情摘要`,
                      "本章大纲",
                      ...(content.trim()
                        ? [`当前正文 ${formatWords(countWords(content))} 字`]
                        : []),
                    ].map((item) => (
                      <span
                        key={item}
                        className="rounded bg-paper-deep/70 px-1.5 py-0.5 text-[9px] text-ink-soft"
                      >
                        {item}
                      </span>
                    ))}
                  </div>
                </div>

                {error ? (
                  <p className="mt-2 rounded-lg bg-cinnabar-wash px-2.5 py-2 text-[10px] leading-5 text-cinnabar-dark">
                    {error}
                  </p>
                ) : null}
              </div>

              <div className="shrink-0 border-t border-line p-3.5">
                <Button
                  variant="seal"
                  className="w-full"
                  onClick={generate}
                  disabled={!hasKey}
                >
                  <Sparkles className="h-3.5 w-3.5" />
                  开始生成
                </Button>
                <p className="mt-2 text-center text-[9px] leading-4 text-ink-mute">
                  AI 会自动读取世界观、人物、剧情摘要与本章大纲
                </p>
              </div>
            </>
          ) : (
            <>
              <div className="flex shrink-0 items-center justify-between border-b border-line-soft px-3.5 py-2">
                <span className="flex items-center gap-1.5 text-[10px] text-ink-soft">
                  {streaming ? (
                    <>
                      <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-cinnabar" />
                      正在生成 · {ACTION_LABEL[action]}
                    </>
                  ) : (
                    <>
                      <Check className="h-3 w-3 text-jade" />
                      生成完成 · {formatWords(outputWords)} 字
                    </>
                  )}
                </span>
                <div className="flex items-center gap-1">
                  {streaming ? (
                    <button
                      onClick={stop}
                      className="inline-flex h-6 cursor-pointer items-center gap-1 rounded px-1.5 text-[10px] text-cinnabar hover:bg-cinnabar-wash"
                    >
                      <Square className="h-2.5 w-2.5 fill-current" />
                      停止
                    </button>
                  ) : (
                    <>
                      <button
                        onClick={copy}
                        title="复制"
                        className="inline-flex h-6 w-6 cursor-pointer items-center justify-center rounded text-ink-mute hover:bg-paper-deep hover:text-ink"
                      >
                        <Copy className="h-3 w-3" />
                      </button>
                      <button
                        onClick={reset}
                        title="重新开始"
                        className="inline-flex h-6 w-6 cursor-pointer items-center justify-center rounded text-ink-mute hover:bg-paper-deep hover:text-ink"
                      >
                        <RotateCcw className="h-3 w-3" />
                      </button>
                    </>
                  )}
                </div>
              </div>

              <div
                ref={outputRef}
                onScroll={(event) => {
                  const el = event.currentTarget;
                  outputStickRef.current =
                    el.scrollHeight - el.scrollTop - el.clientHeight < 80;
                }}
                className={cn(
                  "min-h-0 flex-1 overflow-y-auto px-4 py-3.5",
                  streaming && "scroll-smooth"
                )}
              >
                <div
                  className={cn(
                    "serif whitespace-pre-wrap text-[13px] leading-7 text-ink",
                    streaming && "stream-caret"
                  )}
                >
                  {output}
                </div>
                {error ? (
                  <p className="mt-3 rounded-lg bg-cinnabar-wash px-2.5 py-2 text-[10px] leading-5 text-cinnabar-dark">
                    {error}
                  </p>
                ) : null}
              </div>

              <div className="shrink-0 space-y-2 border-t border-line p-3.5">
                {applied ? (
                  <div className="flex items-center justify-between rounded-lg bg-jade-wash px-2.5 py-2 text-[10px] text-jade">
                    <span className="flex items-center gap-1">
                      <Check className="h-3 w-3" />
                      已写入正文
                    </span>
                    <button
                      onClick={reset}
                      className="cursor-pointer font-medium underline underline-offset-2"
                    >
                      再写一段
                    </button>
                  </div>
                ) : (
                  <>
                    <Button
                      variant="seal"
                      size="sm"
                      className="w-full"
                      onClick={() => useOutput(primaryMode)}
                      disabled={streaming || !output.trim()}
                    >
                      {primaryMode === "append" ? (
                        <ArrowDownToLine className="h-3.5 w-3.5" />
                      ) : (
                        <Check className="h-3.5 w-3.5" />
                      )}
                      {primaryMode === "append"
                        ? "追加到正文结尾"
                        : action === "write" && !content.trim()
                          ? "用作本章正文"
                          : "替换当前正文"}
                    </Button>
                    {action === "custom" && primaryMode === "replace" ? (
                      <Button
                        variant="outline"
                        size="sm"
                        className="w-full"
                        onClick={() => useOutput("append")}
                        disabled={streaming || !output.trim()}
                      >
                        <ArrowDownToLine className="h-3.5 w-3.5" />
                        追加到正文结尾
                      </Button>
                    ) : null}
                  </>
                )}
              </div>
            </>
          )}
        </div>
      ) : (
        <div className="flex min-h-0 flex-1 flex-col">
          <div className="flex shrink-0 items-center justify-between border-b border-line-soft px-3.5 py-1.5">
            <span className="text-[10px] text-ink-mute">
              和 AI 讨论剧情、人物与伏笔
            </span>
            {messages.length ? (
              <button
                onClick={() => {
                  setMessages([]);
                  setChatError("");
                  chatStickRef.current = true;
                }}
                className="inline-flex cursor-pointer items-center gap-1 rounded px-1.5 py-1 text-[9px] text-ink-mute hover:bg-paper-deep hover:text-ink"
              >
                <Eraser className="h-2.5 w-2.5" />
                清空
              </button>
            ) : null}
          </div>

          <div
            ref={chatScrollRef}
            onScroll={(event) => {
              const el = event.currentTarget;
              chatStickRef.current =
                el.scrollHeight - el.scrollTop - el.clientHeight < 80;
            }}
            className="min-h-0 flex-1 space-y-3 overflow-y-auto px-3.5 py-3"
          >
            {!messages.length ? (
              <div className="pt-2">
                <p className="serif text-[13px] leading-6 text-ink-soft">
                  卡住了？可以和我聊聊这一章。
                </p>
                <p className="mt-1 text-[10px] leading-5 text-ink-mute">
                  AI 已经读过你的世界观、人物、大纲、剧情摘要和本章正文。
                </p>
                <div className="mt-3 space-y-1.5">
                  {[
                    "帮我诊断这一章的节奏问题",
                    "给下一章设计三个可能的反转",
                    "这个人物目前的动机可信吗？",
                    "帮我列出还没回收的伏笔",
                  ].map((question) => (
                    <button
                      key={question}
                      onClick={() => setChatInput(question)}
                      className="block w-full cursor-pointer rounded-lg border border-line bg-card px-2.5 py-2 text-left text-[10px] leading-4 text-ink-soft transition hover:border-[#cbbda6] hover:text-ink"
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
                  {chatStreaming &&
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

          <div className="shrink-0 border-t border-line p-3">
            {!hasKey ? (
              <p className="mb-2 text-[10px] text-ink-mute">
                请先
                <Link
                  href="/settings"
                  className="mx-1 text-cinnabar underline underline-offset-2"
                >
                  配置模型
                </Link>
                再开始讨论。
              </p>
            ) : null}
            <div className="relative">
              <textarea
                value={chatInput}
                onChange={(e) => setChatInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter" && !e.shiftKey) {
                    e.preventDefault();
                    void sendChat();
                  }
                }}
                rows={2}
                placeholder="问点什么，或说说你的想法…"
                className="field resize-none pr-10 !text-[11px] leading-5"
                disabled={chatStreaming || !hasKey}
              />
              {chatStreaming ? (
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
            <p className="mt-1 text-[9px] text-ink-mute">
              Enter 发送 · Shift + Enter 换行 · 内容仅当前会话可见
            </p>
          </div>
        </div>
      )}

      <ConfirmDialog
        open={confirmReplace}
        onClose={() => setConfirmReplace(false)}
        onConfirm={() => {
          onApply(output.trim(), "replace");
          setApplied(true);
          setConfirmReplace(false);
          toast("已替换正文。");
        }}
        title="替换当前正文？"
        description="AI 生成的内容会覆盖编辑器中的全部正文。可以先用「保存快照」备份。"
        confirmText="确认替换"
      />
    </div>
  );
}
