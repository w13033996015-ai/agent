"use client";

import { Button, Modal } from "@/components/ui";
import { useToast } from "@/components/ui/toast";
import { Chapter, ChapterStatus, Volume } from "@/lib/types";
import { useEffect, useState } from "react";

export function ChapterModal({
  open,
  onClose,
  projectId,
  volumes,
  chapter,
  defaultVolumeId,
  onSaved,
}: {
  open: boolean;
  onClose: () => void;
  projectId: string;
  volumes: Volume[];
  chapter?: Pick<
    Chapter,
    "id" | "title" | "summary" | "recap" | "volume_id" | "status"
  > | null;
  defaultVolumeId?: string | null;
  onSaved?: (chapter: Chapter) => void;
}) {
  const [title, setTitle] = useState("");
  const [summary, setSummary] = useState("");
  const [volumeId, setVolumeId] = useState("");
  const [status, setStatus] = useState<ChapterStatus>("outline");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const { toast } = useToast();

  useEffect(() => {
    if (!open) return;
    setTitle(chapter?.title || "");
    setSummary(chapter?.summary || "");
    setVolumeId(chapter?.volume_id || defaultVolumeId || volumes[0]?.id || "");
    setStatus(chapter?.status || "outline");
    setError("");
  }, [open, chapter, defaultVolumeId, volumes]);

  async function submit() {
    if (!title.trim()) {
      setError("请填写章节名。");
      return;
    }
    setLoading(true);
    setError("");
    try {
      const editing = Boolean(chapter?.id);
      const res = await fetch(
        editing
          ? `/api/chapters/${chapter!.id}`
          : `/api/projects/${projectId}/chapters`,
        {
          method: editing ? "PATCH" : "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            title,
            summary,
            volumeId: volumeId || null,
            volume_id: volumeId || null,
            status,
          }),
        }
      );
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "保存失败");
      toast(editing ? "章节信息已更新。" : "新章节已加入大纲。");
      onSaved?.(
        editing
          ? ({
              ...chapter,
              title,
              summary,
              recap: chapter?.recap || "",
              volume_id: volumeId || null,
              status,
            } as Chapter)
          : (data as Chapter)
      );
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
      title={chapter?.id ? "编辑章节" : "新建章节"}
      description="章节大纲会作为 AI 写作时的核心上下文。"
      size="md"
      footer={
        <>
          <Button variant="ghost" size="sm" onClick={onClose}>
            取消
          </Button>
          <Button variant="seal" size="sm" onClick={submit} loading={loading}>
            {chapter?.id ? "保存修改" : "创建章节"}
          </Button>
        </>
      }
    >
      <div className="space-y-4">
        <div>
          <label className="label" htmlFor="chapter-title">
            章节名 <span className="text-cinnabar">*</span>
          </label>
          <input
            id="chapter-title"
            autoFocus
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="例如：雪落长街"
            className="field serif"
          />
        </div>

        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className="label" htmlFor="chapter-volume">
              所属卷
            </label>
            <select
              id="chapter-volume"
              value={volumeId}
              onChange={(e) => setVolumeId(e.target.value)}
              className="field"
            >
              <option value="">未分卷</option>
              {volumes.map((volume) => (
                <option key={volume.id} value={volume.id}>
                  {volume.title}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="label" htmlFor="chapter-status">
              状态
            </label>
            <select
              id="chapter-status"
              value={status}
              onChange={(e) => setStatus(e.target.value as ChapterStatus)}
              className="field"
            >
              <option value="outline">大纲</option>
              <option value="drafting">草稿</option>
              <option value="done">完稿</option>
            </select>
          </div>
        </div>

        <div>
          <label className="label" htmlFor="chapter-summary">
            本章大纲
          </label>
          <textarea
            id="chapter-summary"
            value={summary}
            onChange={(e) => setSummary(e.target.value)}
            rows={5}
            placeholder="写下本章要发生的事：场景、冲突、转折与结尾钩子……"
            className="field resize-none leading-relaxed"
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
