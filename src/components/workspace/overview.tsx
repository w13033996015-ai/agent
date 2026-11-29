"use client";

import { Metric, SectionTitle } from "@/components/workspace/shared";
import { RelativeTime } from "@/components/relative-time";
import { Button } from "@/components/ui";
import { CHAPTER_STATUS_LABEL, WorkspaceData } from "@/lib/types";
import { formatWords } from "@/lib/utils";
import {
  ArrowRight,
  ArrowUpRight,
  Check,
  Circle,
  Feather,
  Globe2,
  ListTree,
  PenLine,
  ScrollText,
  Sparkles,
  Users,
} from "lucide-react";
import Link from "next/link";
import type { WorkspaceTab } from "./workspace";

export function OverviewTab({
  data,
  onNavigate,
  onCreateChapter,
  onEditProject,
}: {
  data: WorkspaceData;
  onNavigate: (tab: WorkspaceTab) => void;
  onCreateChapter: () => void;
  onEditProject: () => void;
}) {
  const { project, entries, characters, volumes, chapters } = data;
  const totalWords = chapters.reduce((sum, c) => sum + c.word_count, 0);
  const doneCount = chapters.filter((c) => c.status === "done").length;
  const memoryCount = chapters.filter((c) => c.recap?.trim()).length;

  const nextChapter =
    chapters.find((c) => c.status !== "done" && c.word_count > 0) ||
    chapters.find((c) => c.status !== "done" && c.summary) ||
    chapters.find((c) => c.status !== "done") ||
    chapters[chapters.length - 1];

  const recent = [...chapters]
    .sort(
      (a, b) =>
        new Date(b.updated_at).getTime() - new Date(a.updated_at).getTime()
    )
    .slice(0, 4);

  const checklist = [
    {
      label: "补全作品资料",
      hint: "类型、文风与故事简介",
      done: Boolean(project.synopsis && project.genre),
      action: onEditProject,
    },
    {
      label: "搭建世界观",
      hint: `${entries.length} 条世界观条目`,
      done: entries.length > 0,
      action: () => onNavigate("entries"),
    },
    {
      label: "塑造人物",
      hint: `${characters.length} 位角色`,
      done: characters.length > 0,
      action: () => onNavigate("characters"),
    },
    {
      label: "规划分章大纲",
      hint: `${chapters.length} 章 · ${volumes.length} 卷`,
      done: chapters.length > 0,
      action: () => onNavigate("outline"),
    },
    {
      label: "写下第一段正文",
      hint: totalWords ? `已写 ${formatWords(totalWords)} 字` : "还没有落笔",
      done: totalWords > 0,
      action: () => onNavigate("chapters"),
    },
  ];

  const doneSteps = checklist.filter((item) => item.done).length;

  return (
    <div className="space-y-5">
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Metric
          label="累计字数"
          value={formatWords(totalWords)}
          suffix="字"
          hint={totalWords ? "继续积累" : "从第一个句子开始"}
        />
        <Metric
          label="章节进度"
          value={`${doneCount}/${chapters.length}`}
          suffix="章完稿"
          hint={
            chapters.length
              ? `完成度 ${Math.round((doneCount / chapters.length) * 100)}%`
              : "尚未规划章节"
          }
        />
        <Metric
          label="世界与人物"
          value={`${entries.length + characters.length}`}
          suffix="条"
          hint={`${entries.length} 条目 · ${characters.length} 角色`}
        />
        <Metric
          label="长期记忆"
          value={`${memoryCount}`}
          suffix="章"
          hint="已保存剧情摘要，供 AI 续写调用"
        />
      </div>

      <div className="grid gap-5 lg:grid-cols-[1.55fr_1fr]">
        <div className="space-y-5">
          <section className="card p-5 sm:p-6">
            <SectionTitle
              eyebrow="STORY CORE"
              title="故事核心"
              action={
                <button
                  onClick={() => onNavigate("entries")}
                  className="inline-flex items-center gap-1 text-[11px] text-ink-mute transition hover:text-cinnabar"
                >
                  世界观
                  <ArrowUpRight className="h-3 w-3" />
                </button>
              }
            />
            <p className="serif text-[15px] leading-8 text-ink-soft">
              {project.synopsis ||
                "还没有故事简介。先想清楚：谁，想要什么，被什么阻挡，失败会失去什么。哪怕只有一句话，也能成为整部作品的锚点。"}
            </p>
            <div className="mt-5 flex flex-wrap gap-x-5 gap-y-2 border-t border-line-soft pt-4 text-[11px] text-ink-mute">
              <span>类型 · {project.genre || "待定"}</span>
              <span>文风 · {project.style || "待定"}</span>
              <span>分卷 · {volumes.length}</span>
              <span>章节 · {chapters.length}</span>
            </div>
            {characters.length ? (
              <div className="mt-4 flex flex-wrap items-center gap-2">
                <span className="text-[10px] tracking-wide text-ink-mute">
                  登场人物
                </span>
                {characters.slice(0, 7).map((character) => (
                  <span
                    key={character.id}
                    className="inline-flex items-center gap-1.5 rounded-full border border-line bg-card-deep/60 py-1 pr-2.5 pl-1 text-[10px] text-ink-soft"
                  >
                    <span className="seal h-4.5 w-4.5 rounded-full text-[9px]">
                      {character.name.slice(0, 1)}
                    </span>
                    {character.name}
                  </span>
                ))}
                {characters.length > 7 ? (
                  <span className="text-[10px] text-ink-mute">
                    +{characters.length - 7}
                  </span>
                ) : null}
              </div>
            ) : null}
          </section>

          <section className="relative overflow-hidden rounded-2xl bg-[#211c16] p-6 text-[#f4ecdd] shadow-[0_30px_60px_-38px_rgba(28,23,18,0.65)] sm:p-7">
            <div className="pointer-events-none absolute -top-20 -right-16 h-56 w-56 rounded-full border border-gold/15" />
            <div className="pointer-events-none absolute -top-8 -right-4 h-36 w-36 rounded-full border border-gold/10" />
            <div className="flex items-start justify-between gap-4">
              <div>
                <p className="text-[10px] font-semibold tracking-[0.26em] text-gold">
                  接下来写
                </p>
                <h3 className="serif mt-2 text-2xl font-semibold tracking-wide">
                  {nextChapter ? nextChapter.title : "还没有章节"}
                </h3>
                {nextChapter?.summary ? (
                  <p className="mt-2 line-clamp-3 max-w-xl text-xs leading-6 text-[#bfb3a1]">
                    {nextChapter.summary}
                  </p>
                ) : nextChapter ? (
                  <p className="mt-2 text-xs leading-6 text-[#bfb3a1]">
                    这一章还没有大纲。可以先补一段情节，再让 AI 动笔。
                  </p>
                ) : (
                  <p className="mt-2 text-xs leading-6 text-[#bfb3a1]">
                    先规划分卷分章，故事才有可走的路。
                  </p>
                )}
                {nextChapter ? (
                  <div className="mt-3 flex flex-wrap items-center gap-3 text-[10px] text-[#8f8371]">
                    <span>
                      {CHAPTER_STATUS_LABEL[nextChapter.status]} ·{" "}
                      {formatWords(nextChapter.word_count)} 字
                    </span>
                    <span><RelativeTime iso={nextChapter.updated_at} suffix="更新" /></span>
                  </div>
                ) : null}
              </div>
              <span className="seal h-9 w-9 rotate-3 text-sm">写</span>
            </div>
            <div className="mt-6 flex flex-wrap gap-2">
              {nextChapter ? (
                <Link
                  href={`/project/${project.id}/chapter/${nextChapter.id}`}
                  className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-[#f4ecdd] px-4 text-xs font-medium text-ink transition hover:bg-white"
                >
                  <Feather className="h-3.5 w-3.5" />
                  {nextChapter.word_count > 0 ? "继续这一章" : "开始写这一章"}
                </Link>
              ) : (
                <Button
                  variant="seal"
                  size="sm"
                  onClick={() => onNavigate("outline")}
                >
                  <Sparkles className="h-3.5 w-3.5" />
                  去生成大纲
                </Button>
              )}
              <button
                onClick={onCreateChapter}
                className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-white/15 px-3.5 text-xs text-[#d8ccbb] transition hover:border-white/30 hover:text-white"
              >
                添加一章
              </button>
            </div>
          </section>
        </div>

        <div className="space-y-5">
          <section className="card p-5">
            <div className="mb-4 flex items-center justify-between">
              <h2 className="serif text-base font-semibold text-ink">
                创作准备
              </h2>
              <span className="text-[10px] text-ink-mute">
                {doneSteps}/{checklist.length}
              </span>
            </div>
            <div className="mb-4 h-1 overflow-hidden rounded-full bg-paper-deep">
              <div
                className="h-full rounded-full bg-gradient-to-r from-cinnabar/80 to-gold/70 transition-all"
                style={{
                  width: `${(doneSteps / checklist.length) * 100}%`,
                }}
              />
            </div>
            <ul className="space-y-1">
              {checklist.map((item) => (
                <li key={item.label}>
                  <button
                    onClick={() => {
                      item.action();
                    }}
                    className="group flex w-full cursor-pointer items-center gap-2.5 rounded-lg px-2 py-2 text-left transition hover:bg-paper-deep/60"
                  >
                    {item.done ? (
                      <span className="inline-flex h-4.5 w-4.5 shrink-0 items-center justify-center rounded-full bg-jade text-white">
                        <Check className="h-2.5 w-2.5" strokeWidth={3} />
                      </span>
                    ) : (
                      <Circle className="h-4.5 w-4.5 shrink-0 text-ink-mute/50" />
                    )}
                    <span className="min-w-0 flex-1">
                      <span
                        className={`block text-xs ${
                          item.done ? "text-ink-mute" : "text-ink"
                        }`}
                      >
                        {item.label}
                      </span>
                      <span className="block text-[10px] text-ink-mute">
                        {item.hint}
                      </span>
                    </span>
                    <ArrowRight className="h-3 w-3 shrink-0 text-ink-mute/40 transition group-hover:translate-x-0.5 group-hover:text-cinnabar" />
                  </button>
                </li>
              ))}
            </ul>
          </section>

          <section className="card p-5">
            <div className="mb-3 flex items-center justify-between">
              <h2 className="serif text-base font-semibold text-ink">
                最近更新
              </h2>
              <button
                onClick={() => onNavigate("chapters")}
                className="text-[10px] text-ink-mute transition hover:text-cinnabar"
              >
                全部章节
              </button>
            </div>
            {recent.length ? (
              <ul className="divide-y divide-line-soft">
                {recent.map((chapter) => (
                  <li key={chapter.id}>
                    <Link
                      href={`/project/${project.id}/chapter/${chapter.id}`}
                      className="group flex items-center gap-2.5 py-2.5"
                    >
                      <ScrollText className="h-3.5 w-3.5 shrink-0 text-ink-mute/60" />
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-xs text-ink group-hover:text-cinnabar">
                          {chapter.title}
                        </span>
                        <span className="block text-[10px] text-ink-mute">
                          {formatWords(chapter.word_count)} 字 ·{" "}
                          <RelativeTime iso={chapter.updated_at} />
                        </span>
                      </span>
                      <ArrowUpRight className="h-3 w-3 shrink-0 text-ink-mute/40 transition group-hover:text-cinnabar" />
                    </Link>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="py-4 text-[11px] leading-5 text-ink-mute">
                还没有章节。先去「大纲」规划故事，或者直接新建一章。
              </p>
            )}
            <div className="mt-3 flex flex-wrap gap-2 border-t border-line-soft pt-3">
              <button
                onClick={() => onNavigate("entries")}
                className="inline-flex items-center gap-1 rounded-md bg-paper-deep/60 px-2 py-1 text-[10px] text-ink-soft transition hover:text-cinnabar"
              >
                <Globe2 className="h-3 w-3" />
                世界观
              </button>
              <button
                onClick={() => onNavigate("characters")}
                className="inline-flex items-center gap-1 rounded-md bg-paper-deep/60 px-2 py-1 text-[10px] text-ink-soft transition hover:text-cinnabar"
              >
                <Users className="h-3 w-3" />
                人物
              </button>
              <button
                onClick={() => onNavigate("outline")}
                className="inline-flex items-center gap-1 rounded-md bg-paper-deep/60 px-2 py-1 text-[10px] text-ink-soft transition hover:text-cinnabar"
              >
                <ListTree className="h-3 w-3" />
                大纲
              </button>
              <button
                onClick={() => onNavigate("chapters")}
                className="inline-flex items-center gap-1 rounded-md bg-paper-deep/60 px-2 py-1 text-[10px] text-ink-soft transition hover:text-cinnabar"
              >
                <PenLine className="h-3 w-3" />
                正文
              </button>
            </div>
          </section>
        </div>
      </div>
    </div>
  );
}
