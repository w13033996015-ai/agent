"use client";

import { AIPanel } from "@/components/editor/ai-panel";
import { RevisionModal } from "@/components/editor/revision-modal";
import { StoryDoctorModal } from "@/components/editor/story-doctor";
import { SummaryModal } from "@/components/editor/summary-modal";
import { VersionsModal } from "@/components/editor/versions-modal";
import { Spinner } from "@/components/ui";
import {
  Chapter,
  ChapterMeta,
  ChapterStatus,
  Project,
  Revision,
  Volume,
} from "@/lib/types";
import { cn, countWords, formatWords } from "@/lib/utils";
import {
  AlertCircle,
  ArrowLeft,
  CheckCircle2,
  Clapperboard,
  Download,
  History,
  MessageSquarePlus,
  MoreHorizontal,
  PanelLeft,
  Plus,
  ScrollText,
  ShieldCheck,
  Sparkles,
  X,
} from "lucide-react";
import Link from "next/link";
import {
  useCallback,
  useEffect,
  useRef,
  useState,
} from "react";

type SaveState = "saved" | "dirty" | "saving" | "error";

export function ChapterEditor({
  project,
  chapter,
  chapters,
  volumes,
  hasKey,
  model,
  entryCount,
  characterCount,
  recapCount,
}: {
  project: Project;
  chapter: Chapter;
  chapters: ChapterMeta[];
  volumes: Volume[];
  hasKey: boolean;
  model: string;
  entryCount: number;
  characterCount: number;
  recapCount: number;
}) {
  const [title, setTitle] = useState(chapter.title);
  const [content, setContent] = useState(chapter.content);
  const [recap, setRecap] = useState(chapter.recap);
  const [recapStale, setRecapStale] = useState(Boolean(chapter.recap_stale));
  const [status, setStatus] = useState<ChapterStatus>(chapter.status);
  const [saveState, setSaveState] = useState<SaveState>("saved");
  const [savedAt, setSavedAt] = useState(chapter.updated_at);
  const [drawer, setDrawer] = useState<"chapters" | "ai" | null>(null);
  const [summaryOpen, setSummaryOpen] = useState(false);
  const [versionsOpen, setVersionsOpen] = useState(false);
  const [revisionOpen, setRevisionOpen] = useState(false);
  const [revisionCount, setRevisionCount] = useState(0);
  const [doctorOpen, setDoctorOpen] = useState(false);

  useEffect(() => {
    if (!drawer) return;
    const previous = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") setDrawer(null);
    };
    window.addEventListener("keydown", onKey);
    return () => {
      document.body.style.overflow = previous;
      window.removeEventListener("keydown", onKey);
    };
  }, [drawer]);

  const textareaRef = useRef<HTMLTextAreaElement | null>(null);
  const mainRef = useRef<HTMLDivElement | null>(null);
  const latestRef = useRef({ title, content, recap, status });
  latestRef.current = { title, content, recap, status };

  const savedSnapRef = useRef(
    JSON.stringify({
      title: chapter.title,
      content: chapter.content,
      recap: chapter.recap,
      status: chapter.status,
    })
  );
  const dirtyRef = useRef(false);
  const seqRef = useRef(0);

  const persist = useCallback(
    async (
      payload: {
        title: string;
        content: string;
        recap: string;
        status: ChapterStatus;
      },
      keepalive = false
    ) => {
      const seq = ++seqRef.current;
      if (!keepalive) setSaveState("saving");
      try {
        const res = await fetch(`/api/chapters/${chapter.id}`, {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload),
          keepalive,
        });
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || "保存失败");
        if (typeof data.recap_stale === "number") {
          setRecapStale(Boolean(data.recap_stale));
        }
        if (seq !== seqRef.current) return true;
        savedSnapRef.current = JSON.stringify(payload);
        const latestSnap = JSON.stringify(latestRef.current);
        if (latestSnap === savedSnapRef.current) {
          dirtyRef.current = false;
          setSaveState("saved");
          setSavedAt(new Date().toISOString());
        } else {
          dirtyRef.current = true;
          setSaveState("dirty");
        }
        return true;
      } catch {
        if (seq === seqRef.current && !keepalive) {
          dirtyRef.current = true;
          setSaveState("error");
        }
        return false;
      }
    },
    [chapter.id]
  );

  // 自动保存
  useEffect(() => {
    const snap = JSON.stringify({ title, content, recap, status });
    if (snap === savedSnapRef.current) return;
    dirtyRef.current = true;
    setSaveState("dirty");
    const timer = setTimeout(() => {
      void persist(latestRef.current);
    }, 1200);
    return () => clearTimeout(timer);
  }, [title, content, recap, status, persist]);

  // 键盘保存 / 离开提示 / 卸载前兜底保存
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "s") {
        event.preventDefault();
        void persist(latestRef.current);
      }
    };
    const onBeforeUnload = (event: BeforeUnloadEvent) => {
      if (dirtyRef.current) {
        event.preventDefault();
        event.returnValue = "";
      }
    };
    window.addEventListener("keydown", onKeyDown);
    window.addEventListener("beforeunload", onBeforeUnload);
    return () => {
      window.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("beforeunload", onBeforeUnload);
    };
  }, [persist]);

  useEffect(() => {
    return () => {
      if (dirtyRef.current) {
        fetch(`/api/chapters/${chapter.id}`, {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(latestRef.current),
          keepalive: true,
        }).catch(() => {});
      }
    };
  }, [chapter.id]);

  // 编辑器高度随内容增长。不要每次都先设为 auto，否则正文区高度会瞬间塌陷，
  // 外层滚动容器会被浏览器拉回顶部。
  useEffect(() => {
    const el = textareaRef.current;
    if (!el) return;
    const next = el.scrollHeight;
    if (next > el.clientHeight + 1) {
      el.style.height = `${next}px`;
    }
  }, [content, title]);

  // 切换章节时重置一次高度，避免沿用上一章的高度。
  useEffect(() => {
    const el = textareaRef.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = `${el.scrollHeight}px`;
    mainRef.current?.scrollTo({ top: 0 });
  }, [chapter.id]);

  // 宽度变化（例如主滚动条出现 / 字体加载）后重新计算文本框高度，
  // 避免文本框内部出现第二条滚动条
  useEffect(() => {
    const el = textareaRef.current;
    if (!el) return;

    const recalc = () => {
      el.style.height = `${el.scrollHeight}px`;
    };

    let lastWidth = el.clientWidth;
    const observer = new ResizeObserver(() => {
      if (Math.abs(el.clientWidth - lastWidth) > 1) {
        lastWidth = el.clientWidth;
        recalc();
      }
    });
    observer.observe(el);

    const onResize = () => recalc();
    window.addEventListener("resize", onResize);
    if (document.fonts?.ready) {
      void document.fonts.ready.then(recalc);
    }

    return () => {
      observer.disconnect();
      window.removeEventListener("resize", onResize);
    };
  }, []);

  useEffect(() => {
    const el = document.getElementById(`chapter-link-${chapter.id}`);
    el?.scrollIntoView({ block: "nearest" });
  }, [chapter.id]);

  useEffect(() => {
    let cancelled = false;
    fetch(`/api/chapters/${chapter.id}/revisions?target=content`)
      .then(async (res) => {
        const data = await res.json();
        if (!res.ok || !Array.isArray(data)) return;
        if (!cancelled) {
          setRevisionCount(
            (data as Array<{ status: string }>).filter(
              (item) => item.status === "open"
            ).length
          );
        }
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [chapter.id]);

  const wordCount = countWords(content);
  const index =
    chapters.findIndex((item) => item.id === chapter.id) >= 0
      ? chapters.findIndex((item) => item.id === chapter.id) + 1
      : 1;
  const volumeName =
    volumes.find((volume) => volume.id === chapter.volume_id)?.title || "未分卷";

  const groups = volumes.map((volume) => ({
    volume,
    items: chapters.filter((item) => item.volume_id === volume.id),
  }));
  const unassigned = chapters.filter(
    (item) => !volumes.some((volume) => volume.id === item.volume_id)
  );

  function applyAIText(text: string, mode: "append" | "replace") {
    setContent((prev) => {
      if (mode === "replace") return text;
      if (!prev.trim()) return text;
      return `${prev.replace(/\s+$/, "")}\n\n${text}`;
    });
    if (status === "outline") setStatus("drafting");
    if (drawer) setDrawer(null);
    requestAnimationFrame(() => {
      requestAnimationFrame(() => {
        const el = mainRef.current;
        if (!el) return;
        el.scrollTo({
          top: mode === "replace" ? 0 : el.scrollHeight,
          behavior: "smooth",
        });
      });
    });
  }

  function restoreVersion(restored: string) {
    setContent(restored);
    if (status === "outline") setStatus("drafting");
    requestAnimationFrame(() => {
      mainRef.current?.scrollTo({ top: 0 });
    });
  }

  function getEditorSelection() {
    const el = textareaRef.current;
    if (!el) return null;
    let start = el.selectionStart;
    let end = el.selectionEnd;
    if (start === end) {
      const before = content.lastIndexOf("\n\n", Math.max(0, start - 1));
      const after = content.indexOf("\n\n", end);
      start = before === -1 ? 0 : before + 2;
      end = after === -1 ? content.length : after;
    }
    const raw = content.slice(start, end);
    const leading = raw.length - raw.trimStart().length;
    const text = raw.trim();
    if (!text) return null;
    return { text, start: start + leading, end: start + leading + text.length };
  }

  function locateRevision(start: number, end: number, quote: string) {
    const el = textareaRef.current;
    let nextStart = start;
    let nextEnd = end;
    if (quote) {
      const near = content.indexOf(quote, Math.max(0, start - 200));
      if (near >= 0) {
        nextStart = near;
        nextEnd = near + quote.length;
      } else {
        const anywhere = content.indexOf(quote);
        if (anywhere >= 0) {
          nextStart = anywhere;
          nextEnd = anywhere + quote.length;
        }
      }
    }
    nextStart = Math.max(0, Math.min(nextStart, content.length));
    nextEnd = Math.max(nextStart, Math.min(nextEnd, content.length));

    const main = mainRef.current;
    if (main) {
      const ratio = nextStart / Math.max(content.length, 1);
      main.scrollTo({
        top: Math.max(
          0,
          ratio * (main.scrollHeight - main.clientHeight) - 100
        ),
        behavior: "smooth",
      });
    }
    requestAnimationFrame(() => {
      el?.focus();
      el?.setSelectionRange(nextStart, nextEnd);
    });
  }

  async function saveRecap(value: string) {
    setRecap(value);
    setRecapStale(false);
    try {
      const res = await fetch(`/api/chapters/${chapter.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          content: latestRef.current.content,
          recap: value,
          confirm_recap: true,
        }),
      });
      const data = await res.json();
      if (res.ok && typeof data.recap_stale === "number") {
        setRecapStale(Boolean(data.recap_stale));
      }
    } catch {
      // 自动保存会兜底写入；这里失败不阻断摘要更新
    }
  }

  async function applyRevisionSuggestion(
    revision: Revision,
    replacement: string
  ) {
    const trimmed = replacement.trim();
    if (!trimmed) return false;
    const current = latestRef.current.content;
    let start = revision.start_offset ?? -1;
    let end = revision.end_offset ?? -1;
    if (
      start < 0 ||
      end <= start ||
      !revision.quote ||
      current.slice(start, end) !== revision.quote
    ) {
      const found = revision.quote ? current.indexOf(revision.quote) : -1;
      if (found < 0) return false;
      start = found;
      end = found + revision.quote.length;
    }

    const saved = await persist(latestRef.current);
    if (!saved) return false;

    try {
      const snapshot = await fetch(
        `/api/chapters/${chapter.id}/versions`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ note: "应用 AI 修订建议前自动备份" }),
        }
      );
      if (!snapshot.ok) return false;
    } catch {
      return false;
    }

    setContent(current.slice(0, start) + trimmed + current.slice(end));
    if (status === "outline") setStatus("drafting");
    requestAnimationFrame(() => {
      const main = mainRef.current;
      if (main) {
        const ratio = start / Math.max(current.length, 1);
        main.scrollTo({
          top: Math.max(
            0,
            ratio * (main.scrollHeight - main.clientHeight) - 100
          ),
          behavior: "smooth",
        });
      }
    });
    return true;
  }

  function saveBeforeNavigate() {
    if (dirtyRef.current) {
      void persist(latestRef.current, true);
    }
  }

  return (
    <div className="flex h-[calc(100dvh-4rem)] flex-col overflow-hidden">
      <header className="relative z-30 flex h-14 shrink-0 items-center gap-1.5 border-b border-line bg-paper/92 px-2.5 backdrop-blur sm:gap-2 sm:px-4">
        <Link
          href={`/project/${project.id}?tab=chapters`}
          onClick={saveBeforeNavigate}
          aria-label="返回作品"
          className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-lg text-ink-soft transition hover:bg-card hover:text-ink sm:h-8 sm:w-8"
        >
          <ArrowLeft className="h-4 w-4" />
        </Link>
        <span className="hidden h-5 w-px bg-line sm:block" />
        <div className="min-w-0 flex-1">
          <p className="truncate text-[9px] tracking-wide text-ink-mute">
            {project.title} · {volumeName}
          </p>
          <p className="truncate text-xs font-medium text-ink">
            {title || "未命名章节"}
          </p>
        </div>

        <SaveIndicator
          state={saveState}
          savedAt={savedAt}
          onRetry={() => void persist(latestRef.current)}
        />

        <div className="mx-1 hidden h-5 w-px bg-line sm:block" />

        <button
          onClick={() => setSummaryOpen(true)}
          title={
            recapStale
              ? "剧情摘要可能已过时，建议重新生成"
              : "剧情摘要（供后续章节使用）"
          }
          className="hidden h-8 cursor-pointer items-center gap-1.5 rounded-lg px-2 text-[10px] text-ink-soft transition hover:bg-card hover:text-ink sm:inline-flex"
        >
          <ScrollText className="h-3.5 w-3.5" />
          <span>摘要</span>
          {recap ? (
            <span
              className={`h-1 w-1 rounded-full ${
                recapStale ? "bg-gold" : "bg-jade"
              }`}
            />
          ) : null}
        </button>
        <button
          onClick={() => {
            if (dirtyRef.current) void persist(latestRef.current);
            setVersionsOpen(true);
          }}
          title="历史版本"
          className="hidden h-8 cursor-pointer items-center gap-1.5 rounded-lg px-2 text-[10px] text-ink-soft transition hover:bg-card hover:text-ink sm:inline-flex"
        >
          <History className="h-3.5 w-3.5" />
          <span>历史</span>
        </button>
        <button
          onClick={() => setRevisionOpen(true)}
          title="修订批注"
          className="hidden h-8 cursor-pointer items-center gap-1.5 rounded-lg px-2 text-[10px] text-ink-soft transition hover:bg-card hover:text-ink sm:inline-flex"
        >
          <MessageSquarePlus className="h-3.5 w-3.5" />
          <span>修订</span>
          {revisionCount > 0 ? (
            <span className="inline-flex h-4 min-w-4 items-center justify-center rounded-full bg-cinnabar-wash px-1 text-[9px] font-medium text-cinnabar-dark">
              {revisionCount}
            </span>
          ) : null}
        </button>
        <button
          onClick={() => setDoctorOpen(true)}
          title="连续性审稿与记入事实库"
          className="hidden h-8 cursor-pointer items-center gap-1.5 rounded-lg px-2 text-[10px] text-ink-soft transition hover:bg-card hover:text-ink sm:inline-flex"
        >
          <ShieldCheck className="h-3.5 w-3.5" />
          <span>审稿</span>
        </button>
        <Link
          href={`/project/${project.id}?tab=director&chapter=${chapter.id}`}
          onClick={saveBeforeNavigate}
          title="让自动写作策划、起草并审稿本章"
          className="hidden h-8 items-center gap-1.5 rounded-lg px-2 text-[10px] text-ink-soft transition hover:bg-card hover:text-ink sm:inline-flex"
        >
          <Clapperboard className="h-3.5 w-3.5" />
          <span>自动写作</span>
        </Link>

        <details className="relative sm:hidden">
          <summary
            aria-label="更多操作"
            className="inline-flex h-10 w-10 cursor-pointer list-none items-center justify-center rounded-lg text-ink-soft transition hover:bg-card hover:text-ink [&::-webkit-details-marker]:hidden"
          >
            <MoreHorizontal className="h-4 w-4" />
          </summary>
          <div className="absolute top-12 right-0 z-[60] w-48 rounded-xl border border-line bg-card p-1 shadow-[0_24px_60px_-24px_rgba(36,31,25,0.55)]">
            <button
              onClick={(event) => {
                event.currentTarget.closest("details")?.removeAttribute("open");
                setSummaryOpen(true);
              }}
              className="flex w-full cursor-pointer items-center gap-2 rounded-lg px-3 py-2.5 text-left text-[11px] text-ink-soft transition hover:bg-paper-deep hover:text-ink"
            >
              <ScrollText className="h-4 w-4" />
              剧情摘要
              {recap ? (
                <span
                  className={`ml-auto h-1.5 w-1.5 rounded-full ${
                    recapStale ? "bg-gold" : "bg-jade"
                  }`}
                />
              ) : null}
            </button>
            <button
              onClick={(event) => {
                event.currentTarget.closest("details")?.removeAttribute("open");
                if (dirtyRef.current) void persist(latestRef.current);
                setVersionsOpen(true);
              }}
              className="flex w-full cursor-pointer items-center gap-2 rounded-lg px-3 py-2.5 text-left text-[11px] text-ink-soft transition hover:bg-paper-deep hover:text-ink"
            >
              <History className="h-4 w-4" />
              历史版本
            </button>
            <button
              onClick={(event) => {
                event.currentTarget.closest("details")?.removeAttribute("open");
                setRevisionOpen(true);
              }}
              className="flex w-full cursor-pointer items-center gap-2 rounded-lg px-3 py-2.5 text-left text-[11px] text-ink-soft transition hover:bg-paper-deep hover:text-ink"
            >
              <MessageSquarePlus className="h-4 w-4" />
              修订批注
              {revisionCount > 0 ? (
                <span className="ml-auto rounded bg-cinnabar-wash px-1.5 py-0.5 text-[9px] text-cinnabar-dark">
                  {revisionCount}
                </span>
              ) : null}
            </button>
            <button
              onClick={(event) => {
                event.currentTarget.closest("details")?.removeAttribute("open");
                setDoctorOpen(true);
              }}
              className="flex w-full cursor-pointer items-center gap-2 rounded-lg px-3 py-2.5 text-left text-[11px] text-ink-soft transition hover:bg-paper-deep hover:text-ink"
            >
              <ShieldCheck className="h-4 w-4" />
              审稿与事实库
            </button>
            <Link
              href={`/project/${project.id}?tab=director&chapter=${chapter.id}`}
              onClick={(event) => {
                event.currentTarget.closest("details")?.removeAttribute("open");
                saveBeforeNavigate();
              }}
              className="flex w-full items-center gap-2 rounded-lg px-3 py-2.5 text-left text-[11px] text-ink-soft transition hover:bg-paper-deep hover:text-ink"
            >
              <Clapperboard className="h-4 w-4" />
              自动写作
            </Link>
          </div>
        </details>

        <button
          onClick={() => setDrawer("chapters")}
          title="章节目录"
          className="inline-flex h-10 w-10 cursor-pointer items-center justify-center rounded-lg text-ink-soft transition hover:bg-card hover:text-ink sm:h-9 sm:w-9 lg:hidden"
        >
          <PanelLeft className="h-4 w-4" />
        </button>
        <button
          onClick={() => setDrawer("ai")}
          className="inline-flex h-10 cursor-pointer items-center gap-1 rounded-lg bg-cinnabar-wash px-2.5 text-[10px] font-medium text-cinnabar-dark transition hover:bg-[#f0ddd5] sm:h-9 xl:hidden"
        >
          <Sparkles className="h-3 w-3" />
          AI
        </button>
      </header>

      <div className="flex min-h-0 flex-1">
        <aside
          className={cn(
            "flex-col border-line bg-[#faf6ec]",
            drawer === "chapters"
              ? "fixed top-16 bottom-0 left-0 z-50 flex w-[min(86vw,320px)] border-r shadow-[20px_0_60px_-30px_rgba(36,31,25,0.6)]"
              : "hidden lg:flex lg:w-60 lg:shrink-0 lg:border-r",
            "lg:static lg:top-auto lg:bottom-auto lg:z-auto lg:w-60 lg:shrink-0 lg:border-r lg:shadow-none"
          )}
        >
          <div className="flex h-11 shrink-0 items-center justify-between border-b border-line-soft px-3">
            <Link
              href={`/project/${project.id}?tab=outline`}
              onClick={saveBeforeNavigate}
              className="text-[10px] font-medium tracking-wide text-ink-soft transition hover:text-cinnabar"
            >
              章节目录
            </Link>
            <div className="flex items-center gap-1">
              <span className="text-[9px] text-ink-mute">
                {chapters.length} 章
              </span>
              <button
                onClick={() => setDrawer(null)}
                aria-label="关闭目录"
                className="inline-flex h-8 w-8 cursor-pointer items-center justify-center rounded-lg text-ink-mute hover:bg-paper-deep hover:text-ink lg:hidden"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>

          <div className="min-h-0 flex-1 overflow-y-auto px-2 py-2.5">
            {groups.map(({ volume, items }) => (
              <div key={volume.id} className="mb-3">
                <p className="mb-1 px-2 text-[9px] font-medium tracking-wide text-ink-mute">
                  {volume.title}
                </p>
                <ul className="space-y-0.5">
                  {items.map((item) => (
                    <li key={item.id}>
                      <ChapterSidebarLink
                        item={item}
                        projectId={project.id}
                        active={item.id === chapter.id}
                        index={chapters.findIndex((c) => c.id === item.id) + 1}
                        onNavigate={saveBeforeNavigate}
                      />
                    </li>
                  ))}
                  {!items.length ? (
                    <li className="px-2 py-1 text-[9px] text-ink-mute/70">
                      暂无章节
                    </li>
                  ) : null}
                </ul>
              </div>
            ))}
            {unassigned.length ? (
              <div className="mb-3">
                <p className="mb-1 px-2 text-[9px] font-medium tracking-wide text-ink-mute">
                  未分卷
                </p>
                <ul className="space-y-0.5">
                  {unassigned.map((item) => (
                    <li key={item.id}>
                      <ChapterSidebarLink
                        item={item}
                        projectId={project.id}
                        active={item.id === chapter.id}
                        index={chapters.findIndex((c) => c.id === item.id) + 1}
                        onNavigate={saveBeforeNavigate}
                      />
                    </li>
                  ))}
                </ul>
              </div>
            ) : null}

            <Link
              href={`/project/${project.id}?tab=outline`}
              onClick={saveBeforeNavigate}
              className="mt-2 flex items-center justify-center gap-1 rounded-lg border border-dashed border-line px-2 py-2 text-[9px] text-ink-mute transition hover:border-cinnabar/30 hover:text-cinnabar"
            >
              <Plus className="h-3 w-3" />
              添加新章节
            </Link>
          </div>
        </aside>

        <main
          ref={mainRef}
          className="editor-scroll min-w-0 flex-1 overflow-y-auto bg-[#fbf7ed]"
        >
          <div className="mx-auto w-full max-w-3xl px-4 py-6 sm:px-8 sm:py-10 lg:px-12">
            <div className="mb-7 flex flex-wrap items-center gap-x-2 gap-y-1 text-[10px] text-ink-mute">
              <span>{volumeName}</span>
              <span className="text-line">/</span>
              <span>第 {index} 章</span>
              <span className="ml-auto hidden items-center gap-1 sm:flex">
                <Download className="h-3 w-3" />
                <button
                  onClick={async () => {
                    if (dirtyRef.current) {
                      await persist(latestRef.current);
                    }
                    window.location.href = `/api/export?projectId=${project.id}&chapterId=${chapter.id}&format=txt`;
                  }}
                  className="cursor-pointer transition hover:text-cinnabar"
                >
                  导出本章
                </button>
              </span>
            </div>

            <div className="relative">
              <div className="pointer-events-none absolute top-1 -left-5 hidden h-[calc(100%-8px)] w-px bg-gradient-to-b from-transparent via-cinnabar/20 to-transparent sm:block" />

              <input
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="未命名章节"
                className="serif w-full bg-transparent text-[1.6rem] leading-snug font-semibold tracking-wide text-ink outline-none placeholder:text-ink-mute/40 sm:text-3xl"
              />

              <div className="mt-4 flex flex-wrap items-center gap-x-3 gap-y-2 border-b border-line-soft pb-4 text-[11px] text-ink-mute sm:text-[10px]">
                <select
                  value={status}
                  onChange={(e) =>
                    setStatus(e.target.value as ChapterStatus)
                  }
                  className="h-8 cursor-pointer rounded-md border border-line bg-card px-2 text-[11px] text-ink-soft outline-none focus:border-cinnabar/40 sm:h-7 sm:text-[10px]"
                >
                  <option value="outline">大纲</option>
                  <option value="drafting">草稿</option>
                  <option value="done">完稿</option>
                </select>
                <span>{formatWords(wordCount)} 字</span>
                <span className="text-line">·</span>
                <span>{volumeName}</span>
                {chapter.summary ? (
                  <span
                    className="hidden max-w-[300px] truncate sm:inline"
                    title={chapter.summary}
                  >
                    · 本章大纲：{chapter.summary}
                  </span>
                ) : (
                  <span className="hidden text-ink-mute/70 sm:inline">
                    · 暂无本章大纲
                  </span>
                )}
                {recap ? (
                  <span className="hidden items-center gap-1 text-jade lg:inline-flex">
                    · 剧情摘要已沉淀
                  </span>
                ) : content.trim() ? (
                  <button
                    onClick={() => setSummaryOpen(true)}
                    className="hidden text-[10px] text-gold transition hover:underline lg:inline"
                  >
                    · 生成本章剧情摘要
                  </button>
                ) : null}
                <span className="ml-auto hidden text-[9px] text-ink-mute/70 sm:inline">
                  Ctrl / ⌘ + S 保存
                </span>
              </div>
            </div>

            <textarea
              ref={textareaRef}
              value={content}
              onChange={(e) => setContent(e.target.value)}
              placeholder="从这里开始写下第一句……&#10;&#10;不知道怎么写？可以先写下人物此刻最想做的一件事。"
              spellCheck={false}
              className="editor-textarea mt-6 min-h-[48vh] overflow-hidden pb-24 sm:mt-8 sm:pb-20"
            />

            <div className="mt-6 flex items-center justify-between border-t border-line-soft pt-4 text-[10px] text-ink-mute sm:text-[9px]">
              <span className="serif tracking-wide">
                慢慢写，故事会自己找到路。
              </span>
              <span>
                {formatWords(wordCount)} 字 · 自动保存已开启
              </span>
            </div>
          </div>
        </main>

        <aside
          className={cn(
            "flex-col border-line bg-[#fbf8f0]",
            drawer === "ai"
              ? "fixed top-16 right-0 bottom-0 z-50 flex w-[min(94vw,400px)] border-l shadow-[-20px_0_60px_-30px_rgba(36,31,25,0.6)]"
              : "hidden xl:flex xl:w-[360px] xl:shrink-0 xl:border-l",
            "xl:static xl:top-auto xl:right-auto xl:bottom-auto xl:z-auto xl:w-[360px] xl:shrink-0 xl:border-l xl:shadow-none"
          )}
        >
          <AIPanel
            projectId={project.id}
            chapterId={chapter.id}
            content={content}
            hasKey={hasKey}
            model={model}
            entryCount={entryCount}
            characterCount={characterCount}
            recapCount={recapCount}
            onApply={applyAIText}
            onClose={() => setDrawer(null)}
          />
        </aside>
      </div>

      {drawer ? (
        <div
          className={cn(
            "fixed inset-0 top-16 z-40 bg-ink/35 backdrop-blur-[1px]",
            drawer === "chapters" ? "lg:hidden" : "xl:hidden"
          )}
          onClick={() => setDrawer(null)}
          aria-hidden="true"
        />
      ) : null}

      <SummaryModal
        open={summaryOpen}
        onClose={() => setSummaryOpen(false)}
        projectId={project.id}
        chapterId={chapter.id}
        content={content}
        initialRecap={recap}
        recapStale={recapStale}
        hasKey={hasKey}
        onSave={(value) => {
          void saveRecap(value);
        }}
      />

      <VersionsModal
        open={versionsOpen}
        onClose={() => setVersionsOpen(false)}
        chapterId={chapter.id}
        onRestore={restoreVersion}
      />

      <RevisionModal
        open={revisionOpen}
        onClose={() => setRevisionOpen(false)}
        projectId={project.id}
        chapterId={chapter.id}
        chapterTitle={title || chapter.title}
        chapterStatus={status}
        chapterSummary={chapter.summary}
        target="content"
        currentContent={content}
        hasKey={hasKey}
        model={model}
        getSelection={getEditorSelection}
        onLocate={locateRevision}
        onApplySuggestion={applyRevisionSuggestion}
        onCountChange={(count) => setRevisionCount(count)}
      />

      <StoryDoctorModal
        open={doctorOpen}
        onClose={() => setDoctorOpen(false)}
        projectId={project.id}
        chapterId={chapter.id}
        chapterTitle={title || chapter.title}
        chapterStatus={status}
        chapterSummary={chapter.summary}
        content={content}
        hasKey={hasKey}
        model={model}
        onRecapSaved={(value) => {
          setRecap(value);
          setRecapStale(false);
        }}
        onRevisionCreated={() => setRevisionCount((count) => count + 1)}
        onContentApplied={(next) => {
          setContent(next);
          if (status === "outline") setStatus("drafting");
          if (recap.trim()) setRecapStale(true);
        }}
      />
    </div>
  );
}

function ChapterSidebarLink({
  item,
  projectId,
  active,
  index,
  onNavigate,
}: {
  item: ChapterMeta;
  projectId: string;
  active: boolean;
  index: number;
  onNavigate: () => void;
}) {
  return (
    <Link
      id={`chapter-link-${item.id}`}
      href={`/project/${projectId}/chapter/${item.id}`}
      onClick={onNavigate}
      className={cn(
        "group flex items-center gap-2 rounded-lg px-2 py-1.5 transition",
        active
          ? "bg-cinnabar-wash/80 text-cinnabar-dark"
          : "text-ink-soft hover:bg-paper-deep/60 hover:text-ink"
      )}
    >
      <span
        className={cn(
          "h-1.5 w-1.5 shrink-0 rounded-full",
          item.status === "done"
            ? "bg-jade"
            : item.status === "drafting"
              ? "bg-gold"
              : "bg-ink-mute/30"
        )}
      />
      <span className="min-w-0 flex-1">
        <span className="block truncate text-[10px] leading-4">
          {item.title}
        </span>
        <span className="block text-[8px] text-ink-mute">
          {String(index).padStart(2, "0")} · {formatWords(item.word_count)} 字
        </span>
      </span>
    </Link>
  );
}

function SaveIndicator({
  state,
  savedAt,
  onRetry,
}: {
  state: SaveState;
  savedAt: string;
  onRetry: () => void;
}) {
  if (state === "saving") {
    return (
      <span className="inline-flex items-center gap-1 text-[9px] text-ink-mute">
        <Spinner className="h-3 w-3" />
        <span className="hidden sm:inline">保存中</span>
      </span>
    );
  }
  if (state === "dirty") {
    return (
      <span className="inline-flex items-center gap-1 text-[9px] text-ink-mute">
        <span className="h-1.5 w-1.5 rounded-full bg-gold" />
        <span className="hidden sm:inline">未保存</span>
      </span>
    );
  }
  if (state === "error") {
    return (
      <button
        onClick={onRetry}
        className="inline-flex cursor-pointer items-center gap-1 rounded px-1 text-[9px] text-cinnabar hover:bg-cinnabar-wash"
      >
        <AlertCircle className="h-3 w-3" />
        保存失败，重试
      </button>
    );
  }
  return (
    <span
      className="inline-flex items-center gap-1 text-[9px] text-ink-mute"
      title={`上次保存 ${new Date(savedAt).toLocaleString("zh-CN")}`}
    >
      <CheckCircle2 className="h-3 w-3 text-jade/70" />
      <span className="hidden sm:inline">已保存</span>
    </span>
  );
}
