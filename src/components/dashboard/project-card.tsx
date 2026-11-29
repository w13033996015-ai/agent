"use client";

import { ConfirmDialog } from "@/components/ui";
import { RelativeTime } from "@/components/relative-time";
import { useToast } from "@/components/ui/toast";
import { formatWords } from "@/lib/utils";
import { ProjectStats } from "@/lib/types";
import { ArrowUpRight, Trash2 } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";

export function ProjectCard({
  project,
  index = 0,
}: {
  project: ProjectStats;
  index?: number;
}) {
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const router = useRouter();
  const { toast } = useToast();

  const progress = project.chapterCount
    ? Math.round((project.doneCount / project.chapterCount) * 100)
    : 0;

  async function remove() {
    setDeleting(true);
    try {
      const res = await fetch(`/api/projects/${project.id}`, {
        method: "DELETE",
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "删除失败");
      toast("已移入回收站，可在书架右上角恢复。");
      setConfirmOpen(false);
      router.refresh();
    } catch (err) {
      toast(err instanceof Error ? err.message : "删除失败", "error");
    } finally {
      setDeleting(false);
    }
  }

  return (
    <>
      <div
        className="group relative animate-fade-up"
        style={{ animationDelay: `${Math.min(index * 45, 260)}ms` }}
      >
        <Link
          href={`/project/${project.id}`}
          className="card relative flex h-full min-h-[220px] flex-col overflow-hidden p-5 transition-all duration-300 hover:-translate-y-0.5 hover:border-[#cdbca2] hover:shadow-[0_24px_50px_-32px_rgba(36,31,25,0.45)]"
        >
          <div className="pointer-events-none absolute top-0 left-0 h-full w-[3px] bg-gradient-to-b from-cinnabar/55 via-gold/35 to-transparent opacity-0 transition-opacity duration-300 group-hover:opacity-100" />

          <div className="flex items-center gap-2">
            <span className="rounded-md bg-cinnabar-wash px-2 py-1 text-[10px] font-medium tracking-wide text-cinnabar-dark">
              {project.genre || "未定类型"}
            </span>
            <span className="text-[10px] text-ink-mute">
              <RelativeTime iso={project.updated_at} suffix="更新" />
            </span>
          </div>

          <h3 className="serif mt-4 text-xl leading-snug font-semibold tracking-wide text-ink transition-colors group-hover:text-cinnabar-dark">
            {project.title}
          </h3>
          <p className="mt-2 line-clamp-2 text-xs leading-6 text-ink-soft">
            {project.synopsis || "这是一个还没有写下简介的故事。"}
          </p>

          <div className="mt-auto pt-6">
            <div className="flex items-center justify-between text-[11px] text-ink-mute">
              <span>
                {project.chapterCount} 章 · {formatWords(project.wordCount)} 字
              </span>
              <span className="inline-flex items-center gap-0.5 text-ink-soft transition group-hover:text-cinnabar">
                继续写
                <ArrowUpRight className="h-3 w-3" />
              </span>
            </div>
            <div className="mt-2 h-1 overflow-hidden rounded-full bg-paper-deep">
              <div
                className="h-full rounded-full bg-gradient-to-r from-cinnabar/70 to-gold/70 transition-all duration-500"
                style={{ width: `${Math.max(progress, project.chapterCount ? 3 : 0)}%` }}
              />
            </div>
            <div className="mt-1.5 flex items-center justify-between text-[10px] text-ink-mute">
              <span>完稿进度</span>
              <span>
                {project.doneCount}/{project.chapterCount || 0} 章
              </span>
            </div>
          </div>
        </Link>

        <button
          onClick={() => setConfirmOpen(true)}
          title="删除作品"
          aria-label={`移除${project.title}`}
          className="absolute right-3.5 bottom-3.5 z-10 inline-flex h-7 w-7 cursor-pointer items-center justify-center rounded-md bg-card/80 text-ink-mute opacity-0 backdrop-blur transition group-hover:opacity-100 hover:bg-cinnabar-wash hover:text-cinnabar"
        >
          <Trash2 className="h-3.5 w-3.5" />
        </button>
      </div>

      <ConfirmDialog
        open={confirmOpen}
        onClose={() => setConfirmOpen(false)}
        onConfirm={remove}
        loading={deleting}
        title={`移除「${project.title}」？`}
        description="作品会从书架移除，放进回收站。"
        note="世界观、角色、章节与正文都不会丢失，可在书架右上角的「回收站」中随时恢复。"
        confirmText="移入回收站"
      />
    </>
  );
}
