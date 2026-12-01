"use client";

import { StatusBadge } from "@/components/workspace/shared";
import { RelativeTime } from "@/components/relative-time";
import { EmptyState } from "@/components/ui";
import {
  CHAPTER_STATUS_LABEL,
  ChapterMeta,
  ChapterStatus,
  WorkspaceData,
} from "@/lib/types";
import { cn, formatWords } from "@/lib/utils";
import { ArrowUpRight, BookOpen, Feather } from "lucide-react";
import Link from "next/link";
import { useMemo, useState } from "react";

const FILTERS: Array<{ id: "all" | ChapterStatus; label: string }> = [
  { id: "all", label: "全部" },
  { id: "outline", label: "大纲" },
  { id: "drafting", label: "草稿" },
  { id: "done", label: "完稿" },
];

export function ChaptersTab({ data }: { data: WorkspaceData }) {
  const { project, volumes, chapters } = data;
  const [filter, setFilter] = useState<"all" | ChapterStatus>("all");

  const wordCount = chapters.reduce((sum, c) => sum + c.word_count, 0);
  const doneCount = chapters.filter((c) => c.status === "done").length;

  const filtered = useMemo(
    () =>
      filter === "all"
        ? chapters
        : chapters.filter((chapter) => chapter.status === filter),
    [chapters, filter]
  );

  const groups = useMemo(() => {
    return volumes
      .map((volume) => ({
        volume,
        chapters: filtered.filter((chapter) => chapter.volume_id === volume.id),
      }))
      .filter((group) => group.chapters.length > 0);
  }, [volumes, filtered]);

  const unassigned = filtered.filter(
    (chapter) => !volumes.some((volume) => volume.id === chapter.volume_id)
  );

  return (
    <div>
      <div className="mb-5 flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="mb-1 text-[10px] font-semibold tracking-[0.22em] text-cinnabar">
            MANUSCRIPT
          </p>
          <h2 className="serif text-xl font-semibold tracking-wide text-ink">
            章节与进度
          </h2>
          <p className="mt-1 text-xs text-ink-mute">
            {chapters.length} 章 · {formatWords(wordCount)} 字 · 完稿{" "}
            {doneCount} 章
          </p>
        </div>
        <div className="flex items-center gap-1.5">
          {FILTERS.map((item) => {
            const count =
              item.id === "all"
                ? chapters.length
                : chapters.filter((c) => c.status === item.id).length;
            return (
              <button
                key={item.id}
                onClick={() => setFilter(item.id)}
                className={cn(
                  "inline-flex h-8 cursor-pointer items-center gap-1 rounded-md px-2.5 text-[11px] transition sm:h-7",
                  filter === item.id
                    ? "bg-ink text-paper"
                    : "border border-line bg-card/60 text-ink-soft hover:border-[#cbbda6]"
                )}
              >
                {item.label}
                <span
                  className={cn(
                    "text-[9px]",
                    filter === item.id ? "text-paper/60" : "text-ink-mute"
                  )}
                >
                  {count}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {!chapters.length ? (
        <EmptyState
          icon={<BookOpen className="h-5 w-5" />}
          title="还没有可以写的章节"
          description="去「大纲」规划故事，或者新建一章，直接开始写。"
          action={
            <Link
              href={`/project/${project.id}`}
              className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-ink px-4 text-xs font-medium text-paper"
            >
              回到作品
            </Link>
          }
        />
      ) : !filtered.length ? (
        <EmptyState
          icon={<BookOpen className="h-5 w-5" />}
          title={`没有${CHAPTER_STATUS_LABEL[filter as ChapterStatus]}状态的章节`}
          description="切换筛选条件看看其他章节。"
        />
      ) : (
        <div className="space-y-4">
          {groups.map(({ volume, chapters: list }) => (
            <section key={volume.id} className="card overflow-hidden">
              <div className="flex items-center justify-between border-b border-line-soft bg-card-deep/30 px-4 py-2.5 sm:px-5">
                <h3 className="serif text-sm font-semibold text-ink-soft">
                  {volume.title}
                </h3>
                <span className="text-[10px] text-ink-mute">
                  {list.length} 章 ·{" "}
                  {formatWords(list.reduce((sum, c) => sum + c.word_count, 0))}{" "}
                  字
                </span>
              </div>
              <ul className="divide-y divide-line-soft">
                {list.map((chapter, index) => (
                  <ChapterItem
                    key={chapter.id}
                    chapter={chapter}
                    index={index + 1}
                    projectId={project.id}
                  />
                ))}
              </ul>
            </section>
          ))}

          {unassigned.length ? (
            <section className="card overflow-hidden">
              <div className="flex items-center justify-between border-b border-line-soft bg-card-deep/30 px-4 py-2.5 sm:px-5">
                <h3 className="serif text-sm font-semibold text-ink-soft">
                  未分卷
                </h3>
                <span className="text-[10px] text-ink-mute">
                  {unassigned.length} 章
                </span>
              </div>
              <ul className="divide-y divide-line-soft">
                {unassigned.map((chapter, index) => (
                  <ChapterItem
                    key={chapter.id}
                    chapter={chapter}
                    index={index + 1}
                    projectId={project.id}
                  />
                ))}
              </ul>
            </section>
          ) : null}
        </div>
      )}
    </div>
  );
}

function ChapterItem({
  chapter,
  index,
  projectId,
}: {
  chapter: ChapterMeta;
  index: number;
  projectId: string;
}) {
  return (
    <li className="group transition hover:bg-card-deep/25">
      <Link
        href={`/project/${projectId}/chapter/${chapter.id}`}
        className="flex items-start gap-3 px-4 py-3.5 sm:px-5"
      >
        <span className="serif mt-0.5 w-7 shrink-0 text-lg font-semibold text-ink-mute/35">
          {String(index).padStart(2, "0")}
        </span>
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <h4 className="serif text-sm font-semibold text-ink transition group-hover:text-cinnabar">
              {chapter.title}
            </h4>
            <StatusBadge status={chapter.status} />
            <span className="text-[10px] text-ink-mute">
              {formatWords(chapter.word_count)} 字
            </span>
          </div>
          <p className="mt-1 line-clamp-1 text-[11px] leading-5 text-ink-soft">
            {chapter.summary || "暂无大纲"}
          </p>
          <p className="mt-0.5 text-[9px] text-ink-mute">
            <RelativeTime iso={chapter.updated_at} suffix="更新" />
          </p>
        </div>
        <span className="mt-1 inline-flex shrink-0 items-center gap-1 rounded-md px-2 py-1 text-[10px] text-ink-mute transition group-hover:bg-cinnabar-wash group-hover:text-cinnabar">
          <Feather className="h-3 w-3" />
          <span className="hidden sm:inline">
            {chapter.word_count ? "继续写" : "开始写"}
          </span>
          <ArrowUpRight className="h-3 w-3" />
        </span>
      </Link>
    </li>
  );
}
