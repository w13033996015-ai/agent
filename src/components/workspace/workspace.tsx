"use client";

import { ChapterModal } from "@/components/workspace/chapter-modal";
import { OverviewTab } from "@/components/workspace/overview";
import { ProjectMetaModal } from "@/components/workspace/project-meta-modal";
import { StoryConsultant } from "@/components/workspace/story-consultant";
import { Button, Badge } from "@/components/ui";
import { WorkspaceData } from "@/lib/types";import { formatWords } from "@/lib/utils";
import {
  BookOpen,
  ChevronLeft,
  Download,
  Feather,
  FileText,
  Pencil,
  Plus,
  MessagesSquare,
  Settings2,
  Sparkles,
} from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { RelativeTime } from "@/components/relative-time";
import { EntriesTab } from "./entries-tab";
import { CharactersTab } from "./characters-tab";
import { OutlineTab } from "./outline-tab";
import { ChaptersTab } from "./chapters-tab";
import { CanonTab } from "./canon-tab";
import { DirectorTab } from "./director-tab";
import { EvalTab } from "./eval-tab";

export type WorkspaceTab =
  | "overview"
  | "director"
  | "eval"
  | "entries"
  | "characters"
  | "canon"
  | "outline"
  | "chapters";

const TABS: Array<{ id: WorkspaceTab; label: string }> = [
  { id: "overview", label: "概览" },
  { id: "director", label: "导演" },
  { id: "eval", label: "评测" },
  { id: "entries", label: "设定" },
  { id: "characters", label: "角色" },
  { id: "canon", label: "正史" },
  { id: "outline", label: "大纲" },
  { id: "chapters", label: "章节" },
];

export function Workspace({
  data,
  hasKey,
  model,
  reviewModel,
  reviewThinking,
  modelOptions,
  initialTab,
  initialChapterId,
}: {
  data: WorkspaceData;
  hasKey: boolean;
  model: string;
  reviewModel: string;
  reviewThinking: boolean;
  modelOptions: string[];
  initialTab?: string;
  initialChapterId?: string;
}) {
  const { project, entries, characters, volumes, chapters } = data;
  const [tab, setTab] = useState<WorkspaceTab>(
    (TABS.find((t) => t.id === initialTab)?.id as WorkspaceTab) || "overview"
  );
  const [metaOpen, setMetaOpen] = useState(false);
  const [chapterOpen, setChapterOpen] = useState(false);
  const [storyOpen, setStoryOpen] = useState(false);
  const router = useRouter();

  const totalWords = chapters.reduce((sum, c) => sum + c.word_count, 0);
  const doneCount = chapters.filter((c) => c.status === "done").length;

  const counts: Record<WorkspaceTab, number | null> = {
    overview: null,
    director: null,
    eval: null,
    entries: entries.length,
    characters: characters.length,
    canon: null,
    outline: chapters.length,
    chapters: chapters.length,
  };

  function onChapterCreated() {
    router.refresh();
  }

  return (
    <div>
      <div className="mx-auto w-full max-w-[1440px] px-4 pt-8 sm:px-6 lg:px-10">
        <Link
          href="/"
          className="mb-5 inline-flex items-center gap-1 text-[11px] text-ink-mute transition hover:text-ink"
        >
          <ChevronLeft className="h-3.5 w-3.5" />
          返回书架
        </Link>

        <div className="flex flex-col gap-5 pb-6 lg:flex-row lg:items-end lg:justify-between">
          <div className="min-w-0">
            <div className="mb-3 flex flex-wrap items-center gap-2">
              <Badge tone="red">{project.genre || "未定类型"}</Badge>
              <span className="text-[10px] text-ink-mute">
                <RelativeTime iso={project.updated_at} suffix="更新" />
              </span>
              {project.author ? (
                <span className="text-[10px] text-ink-mute">
                  · {project.author}
                </span>
              ) : null}
            </div>
            <h1 className="serif truncate text-3xl font-semibold tracking-wide text-ink sm:text-4xl">
              {project.title}
            </h1>
            <p className="mt-2 line-clamp-1 max-w-2xl text-xs leading-6 text-ink-soft">
              {project.synopsis || "还没有写下简介，点「编辑资料」补全故事的核心。"}
            </p>
            <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px] text-ink-mute">
              <span>{chapters.length} 章</span>
              <span>{formatWords(totalWords)} 字</span>
              <span>
                完稿 {doneCount}/{chapters.length}
              </span>
              {project.style ? <span>文风 · {project.style}</span> : null}
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <Button
              variant="outline"
              size="sm"
              onClick={() => setMetaOpen(true)}
            >
              <Pencil className="h-3.5 w-3.5" />
              编辑资料
            </Button>
            <Button
              variant="secondary"
              size="sm"
              onClick={() => setStoryOpen(true)}
            >
              <MessagesSquare className="h-3.5 w-3.5 text-gold" />
              AI 讨论
            </Button>
            <details className="group relative">
              <summary className="inline-flex h-8 cursor-pointer list-none items-center gap-1.5 rounded-lg border border-line bg-transparent px-3 text-xs text-ink transition hover:bg-card [&::-webkit-details-marker]:hidden">
                <Download className="h-3.5 w-3.5" />
                导出
              </summary>
              <div className="absolute top-full right-0 z-40 mt-1 w-40 overflow-hidden rounded-xl border border-line bg-card p-1 shadow-[0_20px_40px_-24px_rgba(36,31,25,0.45)]">
                <a
                  href={`/api/export?projectId=${project.id}&format=txt`}
                  className="flex items-center gap-2 rounded-lg px-2.5 py-2 text-xs text-ink-soft hover:bg-paper-deep"
                >
                  <FileText className="h-3.5 w-3.5" />
                  导出 TXT 全文
                </a>
                <a
                  href={`/api/export?projectId=${project.id}&format=md`}
                  className="flex items-center gap-2 rounded-lg px-2.5 py-2 text-xs text-ink-soft hover:bg-paper-deep"
                >
                  <BookOpen className="h-3.5 w-3.5" />
                  导出 Markdown
                </a>
              </div>
            </details>
            <Button variant="seal" size="sm" onClick={() => setChapterOpen(true)}>
              <Plus className="h-3.5 w-3.5" />
              新建章节
            </Button>
          </div>
        </div>

        {!hasKey ? (
          <div className="mb-5 flex flex-wrap items-center gap-2 rounded-xl border border-gold/30 bg-gold-wash/60 px-4 py-2.5 text-[11px] text-[#6f5728]">
            <Sparkles className="h-3.5 w-3.5 shrink-0" />
            <span>AI 功能尚未启用。配置模型后，才能生成设定、大纲与正文。</span>
            <Link
              href="/settings"
              className="ml-auto inline-flex items-center gap-1 font-medium underline decoration-gold/40 underline-offset-4 hover:decoration-gold"
            >
              <Settings2 className="h-3 w-3" />
              去配置模型
            </Link>
          </div>
        ) : null}
      </div>

      <div className="sticky top-16 z-30 border-y border-line/70 bg-paper/88 backdrop-blur-md">
        <div className="mx-auto flex w-full max-w-[1440px] items-center gap-1 overflow-x-auto px-4 sm:px-6 lg:px-10">
          {TABS.map((item) => (
            <button
              key={item.id}
              onClick={() => setTab(item.id)}
              className={`relative inline-flex h-12 shrink-0 cursor-pointer items-center gap-1.5 px-3.5 text-xs font-medium transition ${
                tab === item.id
                  ? "text-cinnabar-dark"
                  : "text-ink-soft hover:text-ink"
              }`}
            >
              {item.label}
              {counts[item.id] !== null ? (
                <span
                  className={`rounded px-1 py-0.5 text-[9px] ${
                    tab === item.id
                      ? "bg-cinnabar-wash text-cinnabar-dark"
                      : "bg-ink/5 text-ink-mute"
                  }`}
                >
                  {counts[item.id]}
                </span>
              ) : null}
              {tab === item.id ? (
                <span className="absolute inset-x-3 bottom-0 h-0.5 rounded-full bg-cinnabar" />
              ) : null}
            </button>
          ))}
          <span className="ml-auto hidden items-center gap-1.5 pr-1 text-[10px] text-ink-mute lg:flex">
            <Feather className="h-3 w-3" />
            {hasKey
              ? reviewModel && reviewModel !== model
                ? `写作 ${model} · 审稿 ${reviewModel}`
                : `写作引擎 · ${model}`
              : "等待配置模型"}
          </span>
        </div>
      </div>

      <div className="mx-auto w-full max-w-[1440px] px-4 py-6 sm:px-6 lg:px-10">
        <div key={tab} className="animate-fade-in">
          {tab === "overview" ? (
            <OverviewTab
              data={data}
              onNavigate={setTab}
              onCreateChapter={() => setChapterOpen(true)}
              onEditProject={() => setMetaOpen(true)}
            />
          ) : null}
          {tab === "director" ? (
            <DirectorTab
              projectId={project.id}
              chapters={chapters}
              hasKey={hasKey}
              model={model}
              reviewModel={reviewModel}
              initialChapterId={initialChapterId}
              onChanged={() => router.refresh()}
            />
          ) : null}
          {tab === "eval" ? (
            <EvalTab
              projectId={project.id}
              chapters={chapters}
              hasKey={hasKey}
              model={model}
              reviewModel={reviewModel}
              reviewThinking={reviewThinking}
              modelOptions={modelOptions}
              onChanged={() => router.refresh()}
            />
          ) : null}
          {tab === "entries" ? (
            <EntriesTab
              data={data}
              hasKey={hasKey}
              onChanged={() => router.refresh()}
            />
          ) : null}
          {tab === "characters" ? (
            <CharactersTab
              data={data}
              hasKey={hasKey}
              onChanged={() => router.refresh()}
            />
          ) : null}
          {tab === "canon" ? (
            <CanonTab
              projectId={project.id}
              projectTitle={project.title}
              chapters={chapters}
              hasKey={hasKey}
              model={model}
            />
          ) : null}
          {tab === "outline" ? (
            <OutlineTab
              data={data}
              hasKey={hasKey}
              model={model}
              onChanged={() => router.refresh()}
            />
          ) : null}
          {tab === "chapters" ? (
            <ChaptersTab data={data} />
          ) : null}
        </div>
      </div>

      <ProjectMetaModal
        open={metaOpen}
        onClose={() => setMetaOpen(false)}
        project={project}
      />
      <StoryConsultant
        open={storyOpen}
        onClose={() => setStoryOpen(false)}
        projectId={project.id}
        projectTitle={project.title}
        hasKey={hasKey}
        model={model}
      />
      <ChapterModal
        open={chapterOpen}
        onClose={() => setChapterOpen(false)}
        projectId={project.id}
        volumes={volumes}
        onSaved={onChapterCreated}
      />
    </div>
  );
}
