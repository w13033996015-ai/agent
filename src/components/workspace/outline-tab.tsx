"use client";

import { ChapterModal } from "@/components/workspace/chapter-modal";
import { GenerateOutlineModal } from "@/components/workspace/generate-outline";
import { SectionTitle, StatusBadge } from "@/components/workspace/shared";
import { RevisionModal } from "@/components/editor/revision-modal";
import {
  Button,
  ConfirmDialog,
  EmptyState,
  Modal,
} from "@/components/ui";
import { useToast } from "@/components/ui/toast";
import {
  ChapterMeta,
  Revision,
  Volume,
  WorkspaceData,
} from "@/lib/types";
import { formatWords } from "@/lib/utils";
import {
  Feather,
  Layers,
  ListTree,
  MessageSquarePlus,
  Pencil,
  Plus,
  Sparkles,
  Trash2,
} from "lucide-react";
import Link from "next/link";
import { useEffect, useMemo, useState } from "react";

export function OutlineTab({
  data,
  hasKey,
  model,
  onChanged,
}: {
  data: WorkspaceData;
  hasKey: boolean;
  model: string;
  onChanged: () => void;
}) {
  const { project, volumes, chapters } = data;
  const [generateOpen, setGenerateOpen] = useState(false);
  const [volumeModal, setVolumeModal] = useState<{
    open: boolean;
    volume?: Volume;
  }>({ open: false });
  const [chapterModal, setChapterModal] = useState<{
    open: boolean;
    chapter?: ChapterMeta;
    volumeId?: string | null;
  }>({ open: false });
  const [deleteChapter, setDeleteChapter] = useState<ChapterMeta | null>(null);
  const [deleteVolume, setDeleteVolume] = useState<Volume | null>(null);
  const [revisionChapter, setRevisionChapter] = useState<ChapterMeta | null>(null);
  const [deleting, setDeleting] = useState(false);
  const { toast } = useToast();

  const hasContent = chapters.some((c) => c.word_count > 0);
  const wordCount = chapters.reduce((sum, c) => sum + c.word_count, 0);
  const doneCount = chapters.filter((c) => c.status === "done").length;

  const indexMap = useMemo(() => {
    const map = new Map<string, number>();
    chapters.forEach((chapter, index) => map.set(chapter.id, index + 1));
    return map;
  }, [chapters]);

  const grouped = useMemo(() => {
    return volumes.map((volume) => ({
      volume,
      chapters: chapters.filter((chapter) => chapter.volume_id === volume.id),
    }));
  }, [volumes, chapters]);

  const unassigned = chapters.filter(
    (chapter) => !volumes.some((volume) => volume.id === chapter.volume_id)
  );

  async function removeChapter() {
    if (!deleteChapter) return;
    setDeleting(true);
    try {
      const res = await fetch(`/api/chapters/${deleteChapter.id}`, {
        method: "DELETE",
      });
      const payload = await res.json();
      if (!res.ok) throw new Error(payload.error || "删除失败");
      toast("章节已删除。");
      setDeleteChapter(null);
      onChanged();
    } catch (err) {
      toast(err instanceof Error ? err.message : "删除失败", "error");
    } finally {
      setDeleting(false);
    }
  }

  async function removeVolume() {
    if (!deleteVolume) return;
    setDeleting(true);
    try {
      const res = await fetch(`/api/volumes/${deleteVolume.id}`, {
        method: "DELETE",
      });
      const payload = await res.json();
      if (!res.ok) throw new Error(payload.error || "删除失败");
      toast("分卷已删除，卷内章节保留为未分卷。");
      setDeleteVolume(null);
      onChanged();
    } catch (err) {
      toast(err instanceof Error ? err.message : "删除失败", "error");
    } finally {
      setDeleting(false);
    }
  }

  async function applyOutlineSuggestion(
    revision: Revision,
    replacement: string
  ) {
    const summary = replacement.trim();
    if (!summary) return false;
    try {
      const res = await fetch(`/api/chapters/${revision.chapter_id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ summary }),
      });
      const data = await res.json();
      if (!res.ok) {
        toast(data.error || "应用修改失败", "error");
        return false;
      }
      onChanged();
      return true;
    } catch {
      toast("应用修改失败，请重试。", "error");
      return false;
    }
  }

  return (
    <div>
      <SectionTitle
        eyebrow="STORY OUTLINE"
        title="分卷大纲"
        description="先把故事走一遍：每一章写清场景、冲突、转折与钩子，AI 才能真正替你动笔。"
        action={
          <>
            <Button
              size="sm"
              variant="outline"
              onClick={() => setGenerateOpen(true)}
            >
              <Sparkles className="h-3.5 w-3.5 text-gold" />
              AI 生成大纲
            </Button>
            <Button
              size="sm"
              variant="secondary"
              onClick={() => setVolumeModal({ open: true })}
            >
              <Layers className="h-3.5 w-3.5" />
              新建卷
            </Button>
            <Button
              size="sm"
              variant="seal"
              onClick={() => setChapterModal({ open: true })}
            >
              <Plus className="h-3.5 w-3.5" />
              新建章节
            </Button>
          </>
        }
      />

      {chapters.length ? (
        <div className="mb-4 flex flex-wrap items-center gap-x-5 gap-y-2 rounded-xl border border-line bg-card/50 px-4 py-2.5 text-[10px] text-ink-mute">
          <span>
            共 <strong className="text-ink-soft">{chapters.length}</strong> 章
          </span>
          <span>
            已完稿 <strong className="text-jade">{doneCount}</strong> 章
          </span>
          <span>
            正文 <strong className="text-ink-soft">{formatWords(wordCount)}</strong>{" "}
            字
          </span>
          <span className="ml-auto hidden sm:block">
            {chapters.length
              ? `完成度 ${Math.round((doneCount / chapters.length) * 100)}%`
              : ""}
          </span>
          <div className="hidden h-1 w-32 overflow-hidden rounded-full bg-paper-deep sm:block">
            <div
              className="h-full rounded-full bg-gradient-to-r from-cinnabar/70 to-gold/70"
              style={{
                width: `${chapters.length ? Math.max((doneCount / chapters.length) * 100, 2) : 0}%`,
              }}
            />
          </div>
        </div>
      ) : null}

      {chapters.length || volumes.length ? (
        <div className="space-y-4">
          {grouped.map(({ volume, chapters: volumeChapters }, index) => (
            <section
              key={volume.id}
              className="card overflow-hidden"
            >
              <div className="flex flex-wrap items-start gap-3 border-b border-line-soft bg-card-deep/30 px-4 py-3.5 sm:px-5">
                <span className="serif w-7 shrink-0 pt-0.5 text-lg font-semibold text-ink-mute/50">
                  {String(index + 1).padStart(2, "0")}
                </span>
                <div className="min-w-0 flex-1">
                  <h3 className="serif text-base font-semibold tracking-wide text-ink">
                    {volume.title}
                  </h3>
                  {volume.summary ? (
                    <p className="mt-0.5 line-clamp-2 text-[10px] leading-5 text-ink-mute">
                      {volume.summary}
                    </p>
                  ) : null}
                </div>
                <div className="flex items-center gap-1">
                  <span className="mr-1 text-[10px] text-ink-mute">
                    {volumeChapters.length} 章
                  </span>
                  <button
                    onClick={() =>
                      setChapterModal({
                        open: true,
                        volumeId: volume.id,
                      })
                    }
                    title="在本卷添加章节"
                    className="inline-flex h-7 w-7 cursor-pointer items-center justify-center rounded-md text-ink-mute transition hover:bg-paper-deep hover:text-ink"
                  >
                    <Plus className="h-3.5 w-3.5" />
                  </button>
                  <button
                    onClick={() => setVolumeModal({ open: true, volume })}
                    title="编辑分卷"
                    className="inline-flex h-7 w-7 cursor-pointer items-center justify-center rounded-md text-ink-mute transition hover:bg-paper-deep hover:text-ink"
                  >
                    <Pencil className="h-3 w-3" />
                  </button>
                  <button
                    onClick={() => setDeleteVolume(volume)}
                    title="删除分卷"
                    className="inline-flex h-7 w-7 cursor-pointer items-center justify-center rounded-md text-ink-mute transition hover:bg-cinnabar-wash hover:text-cinnabar"
                  >
                    <Trash2 className="h-3 w-3" />
                  </button>
                </div>
              </div>

              {volumeChapters.length ? (
                <ul className="divide-y divide-line-soft">
                  {volumeChapters.map((chapter) => (
                    <ChapterRow
                      key={chapter.id}
                      chapter={chapter}
                      index={indexMap.get(chapter.id) || 0}
                      projectId={project.id}
                      onEdit={() =>
                        setChapterModal({ open: true, chapter })
                      }
                      onAnnotate={() => setRevisionChapter(chapter)}
                      onDelete={() => setDeleteChapter(chapter)}
                    />
                  ))}
                </ul>
              ) : (
                <div className="flex items-center justify-between gap-3 px-5 py-5">
                  <p className="text-[11px] text-ink-mute">
                    这一卷还没有章节。
                  </p>
                  <Button
                    size="sm"
                    variant="ghost"
                    onClick={() =>
                      setChapterModal({ open: true, volumeId: volume.id })
                    }
                  >
                    <Plus className="h-3 w-3" />
                    添加章节
                  </Button>
                </div>
              )}
            </section>
          ))}

          {unassigned.length ? (
            <section className="card overflow-hidden">
              <div className="border-b border-line-soft bg-card-deep/30 px-5 py-3">
                <h3 className="serif text-sm font-semibold text-ink-soft">
                  未分卷章节
                </h3>
              </div>
              <ul className="divide-y divide-line-soft">
                {unassigned.map((chapter) => (
                  <ChapterRow
                    key={chapter.id}
                    chapter={chapter}
                    index={indexMap.get(chapter.id) || 0}
                    projectId={project.id}
                    onEdit={() => setChapterModal({ open: true, chapter })}
                    onAnnotate={() => setRevisionChapter(chapter)}
                    onDelete={() => setDeleteChapter(chapter)}
                  />
                ))}
              </ul>
            </section>
          ) : null}
        </div>
      ) : (
        <EmptyState
          icon={<ListTree className="h-5 w-5" />}
          title="故事还没有骨架"
          description="可以自己一卷一章地搭，也可以把想法交给 AI，先生成一份分卷分章大纲，再逐章打磨。"
          action={
            <div className="flex flex-wrap justify-center gap-2">
              <Button
                size="sm"
                variant="outline"
                onClick={() => setGenerateOpen(true)}
              >
                <Sparkles className="h-3.5 w-3.5 text-gold" />
                让 AI 生成大纲
              </Button>
              <Button
                size="sm"
                variant="seal"
                onClick={() => setChapterModal({ open: true })}
              >
                <Plus className="h-3.5 w-3.5" />
                手写第一章
              </Button>
            </div>
          }
        />
      )}

      <GenerateOutlineModal
        open={generateOpen}
        onClose={() => setGenerateOpen(false)}
        projectId={project.id}
        hasKey={hasKey}
        hasContent={hasContent}
        onApplied={onChanged}
      />

      <VolumeModal
        open={volumeModal.open}
        volume={volumeModal.volume}
        projectId={project.id}
        onClose={() => setVolumeModal({ open: false })}
        onSaved={onChanged}
      />

      <ChapterModal
        open={chapterModal.open}
        chapter={chapterModal.chapter}
        defaultVolumeId={chapterModal.volumeId}
        projectId={project.id}
        volumes={volumes}
        onClose={() => setChapterModal({ open: false })}
        onSaved={onChanged}
      />

      <ConfirmDialog
        open={Boolean(deleteChapter)}
        onClose={() => setDeleteChapter(null)}
        onConfirm={removeChapter}
        loading={deleting}
        title={`删除「${deleteChapter?.title || ""}」？`}
        description={
          deleteChapter?.word_count
            ? `这一章已有 ${formatWords(deleteChapter.word_count)} 字正文，删除后无法恢复。`
            : "这一章的大纲会从故事中移除。"
        }
        confirmText="永久删除"
      />

      <ConfirmDialog
        open={Boolean(deleteVolume)}
        onClose={() => setDeleteVolume(null)}
        onConfirm={removeVolume}
        loading={deleting}
        title={`删除分卷「${deleteVolume?.title || ""}」？`}
        description="卷内章节不会被删除，会移动到「未分卷章节」。"
        confirmText="删除这一卷"
      />

      <RevisionModal
        open={Boolean(revisionChapter)}
        onClose={() => setRevisionChapter(null)}
        projectId={project.id}
        chapterId={revisionChapter?.id || ""}
        chapterTitle={revisionChapter?.title || ""}
        chapterStatus={revisionChapter?.status || "outline"}
        chapterSummary={revisionChapter?.summary || ""}
        target="outline"
        currentContent={revisionChapter?.summary || ""}
        hasKey={hasKey}
        model={model}
        onApplySuggestion={applyOutlineSuggestion}
      />
    </div>
  );
}

function ChapterRow({
  chapter,
  index,
  projectId,
  onEdit,
  onAnnotate,
  onDelete,
}: {
  chapter: ChapterMeta;
  index: number;
  projectId: string;
  onEdit: () => void;
  onAnnotate: () => void;
  onDelete: () => void;
}) {
  return (
    <li className="group flex items-start gap-3 px-4 py-3 transition hover:bg-card-deep/30 sm:px-5">
      <span className="mt-1 w-6 shrink-0 text-right font-mono text-[10px] text-ink-mute/60">
        {String(index).padStart(2, "0")}
      </span>
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-center gap-2">
          <Link
            href={`/project/${projectId}/chapter/${chapter.id}`}
            className="serif text-sm font-semibold text-ink transition hover:text-cinnabar"
          >
            {chapter.title}
          </Link>
          <StatusBadge status={chapter.status} />
          {chapter.word_count ? (
            <span className="text-[10px] text-ink-mute">
              {formatWords(chapter.word_count)} 字
            </span>
          ) : null}
        </div>
        {chapter.summary ? (
          <p className="mt-1 line-clamp-2 text-[11px] leading-5 text-ink-soft">
            {chapter.summary}
          </p>
        ) : (
          <p className="mt-1 text-[10px] italic text-ink-mute">
            还没有大纲。建议先补一段本章情节。
          </p>
        )}
      </div>
      <div className="flex shrink-0 items-center gap-1 pt-0.5">
        <Link
          href={`/project/${projectId}/chapter/${chapter.id}`}
          className="inline-flex h-7 items-center gap-1 rounded-md px-2 text-[10px] text-ink-mute transition hover:bg-cinnabar-wash hover:text-cinnabar"
        >
          <Feather className="h-3 w-3" />
          <span className="hidden sm:inline">写作</span>
        </Link>
        <button
          onClick={onAnnotate}
          title="大纲批注"
          className="inline-flex h-7 w-7 cursor-pointer items-center justify-center rounded-md text-ink-mute transition hover:bg-gold-wash hover:text-[#7c622f]"
        >
          <MessageSquarePlus className="h-3 w-3" />
        </button>
        <button
          onClick={onEdit}
          title="编辑章节"
          className="inline-flex h-7 w-7 cursor-pointer items-center justify-center rounded-md text-ink-mute transition hover:bg-paper-deep hover:text-ink"
        >
          <Pencil className="h-3 w-3" />
        </button>
        <button
          onClick={onDelete}
          title="删除章节"
          className="inline-flex h-7 w-7 cursor-pointer items-center justify-center rounded-md text-ink-mute opacity-0 transition group-hover:opacity-100 hover:bg-cinnabar-wash hover:text-cinnabar"
        >
          <Trash2 className="h-3 w-3" />
        </button>
      </div>
    </li>
  );
}

function VolumeModal({
  open,
  onClose,
  projectId,
  volume,
  onSaved,
}: {
  open: boolean;
  onClose: () => void;
  projectId: string;
  volume?: Volume;
  onSaved: () => void;
}) {
  const [title, setTitle] = useState("");
  const [summary, setSummary] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const { toast } = useToast();

  useEffect(() => {
    if (!open) return;
    setTitle(volume?.title || "");
    setSummary(volume?.summary || "");
    setError("");
  }, [open, volume]);

  async function save() {
    if (!title.trim()) {
      setError("请填写卷名。");
      return;
    }
    setLoading(true);
    setError("");
    try {
      const res = await fetch(
        volume ? `/api/volumes/${volume.id}` : `/api/projects/${projectId}/volumes`,
        {
          method: volume ? "PATCH" : "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ title, summary }),
        }
      );
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "保存失败");
      toast(volume ? "分卷已更新。" : "新的一卷已建立。");
      onSaved();
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : "保存失败，请重试。");
    } finally {
      setLoading(false);
    }
  }

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={volume ? "编辑分卷" : "新建分卷"}
      description="卷是故事的大的呼吸：每一卷都应有自己的目标、升级与收束。"
      size="md"
      footer={
        <>
          <Button variant="ghost" size="sm" onClick={onClose}>
            取消
          </Button>
          <Button variant="seal" size="sm" onClick={save} loading={loading}>
            保存
          </Button>
        </>
      }
    >
      <div className="space-y-4">
        <div>
          <label className="label">卷名</label>
          <input
            autoFocus
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="例如：第一卷 · 雪落长街"
            className="field serif"
          />
        </div>
        <div>
          <label className="label">本卷主线</label>
          <textarea
            value={summary}
            onChange={(e) => setSummary(e.target.value)}
            rows={5}
            placeholder="这一卷从哪里开始，主角的目标发生了什么变化，最后停在哪一个更大的悬念上……"
            className="field resize-none leading-6"
          />
        </div>
        {error ? (
          <p className="rounded-lg bg-cinnabar-wash px-3 py-2 text-xs text-cinnabar-dark">
            {error}
          </p>
        ) : null}
      </div>
    </Modal>
  );
}
