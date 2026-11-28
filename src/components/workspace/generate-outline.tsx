"use client";

import { Button, Modal, Spinner } from "@/components/ui";
import { useToast } from "@/components/ui/toast";
import { cn } from "@/lib/utils";
import { Sparkles, TriangleAlert, Wand2 } from "lucide-react";
import Link from "next/link";
import { useEffect, useMemo, useState } from "react";

type VolumeDraft = {
  title: string;
  summary: string;
  chapters: Array<{ title: string; summary: string }>;
};

export function GenerateOutlineModal({
  open,
  onClose,
  projectId,
  hasKey,
  hasContent,
  onApplied,
}: {
  open: boolean;
  onClose: () => void;
  projectId: string;
  hasKey: boolean;
  hasContent: boolean;
  onApplied: () => void;
}) {
  const [instruction, setInstruction] = useState("");
  const [chapterCount, setChapterCount] = useState(12);
  const [loading, setLoading] = useState(false);
  const [applying, setApplying] = useState(false);
  const [error, setError] = useState("");
  const [volumes, setVolumes] = useState<VolumeDraft[]>([]);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [replace, setReplace] = useState(false);
  const [forceAck, setForceAck] = useState(false);
  const { toast } = useToast();

  useEffect(() => {
    if (!open) return;
    setInstruction("");
    setChapterCount(12);
    setError("");
    setVolumes([]);
    setSelected(new Set());
    setReplace(false);
    setForceAck(false);
  }, [open]);

  const totalChapters = useMemo(
    () => volumes.reduce((sum, v) => sum + v.chapters.length, 0),
    [volumes]
  );

  async function generate() {
    if (!hasKey) {
      setError("请先在「设置」中配置模型，才能使用 AI 生成大纲。");
      return;
    }
    setLoading(true);
    setError("");
    setVolumes([]);
    setSelected(new Set());
    try {
      const res = await fetch("/api/ai", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          task: "outline",
          projectId,
          instruction,
          chapterCount,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "生成失败");
      const list = (data.data?.volumes || []) as VolumeDraft[];
      setVolumes(list);
      const all = new Set<string>();
      list.forEach((volume, vi) =>
        volume.chapters.forEach((_, ci) => all.add(`${vi}-${ci}`))
      );
      setSelected(all);
      toast("分卷大纲草案已生成。");
    } catch (err) {
      setError(err instanceof Error ? err.message : "生成失败，请重试。");
    } finally {
      setLoading(false);
    }
  }

  async function apply() {
    if (!selected.size) {
      setError("请至少选择一章。");
      return;
    }
    if (replace && hasContent && !forceAck) {
      setError("替换现有大纲会删除已有正文，请勾选确认后再应用。");
      return;
    }
    setApplying(true);
    setError("");
    try {
      const payload = volumes
        .map((volume, vi) => ({
          title: volume.title,
          summary: volume.summary,
          chapters: volume.chapters.filter((_, ci) =>
            selected.has(`${vi}-${ci}`)
          ),
        }))
        .filter((volume) => volume.chapters.length > 0);

      const res = await fetch(`/api/projects/${projectId}/outline`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          volumes: payload,
          replace,
          force: replace && hasContent ? forceAck : false,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "应用失败");
      toast(
        `已${replace ? "替换为" : "加入"} ${data.chapterCount} 章大纲。`
      );
      onApplied();
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : "应用失败，请重试。");
    } finally {
      setApplying(false);
    }
  }

  function toggle(key: string) {
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });
  }

  function toggleVolume(vi: number, volume: VolumeDraft) {
    const keys = volume.chapters.map((_, ci) => `${vi}-${ci}`);
    const allSelected = keys.every((key) => selected.has(key));
    setSelected((prev) => {
      const next = new Set(prev);
      keys.forEach((key) => {
        if (allSelected) next.delete(key);
        else next.add(key);
      });
      return next;
    });
  }

  return (
    <Modal
      open={open}
      onClose={() => {
        if (!loading && !applying) onClose();
      }}
      title="AI 生成分卷大纲"
      description="AI 会读取作品资料、人物与现有前情，设计可直接开写的章节大纲。"
      size="xl"
      footer={
        <>
          <Button
            variant="ghost"
            size="sm"
            onClick={onClose}
            disabled={loading || applying}
          >
            取消
          </Button>
          {volumes.length ? (
            <>
              <Button
                variant="outline"
                size="sm"
                onClick={generate}
                loading={loading}
              >
                重新生成
              </Button>
              <Button
                variant="seal"
                size="sm"
                onClick={apply}
                loading={applying}
                disabled={!selected.size || (replace && hasContent && !forceAck)}
              >
                应用选中的 {selected.size} 章
              </Button>
            </>
          ) : (
            <Button
              variant="seal"
              size="sm"
              onClick={generate}
              loading={loading}
              disabled={!hasKey}
            >
              {!loading && <Wand2 className="h-3.5 w-3.5" />}
              生成大纲
            </Button>
          )}
        </>
      }
    >
      {!hasKey ? (
        <div className="mb-4 flex items-center gap-2 rounded-lg border border-gold/30 bg-gold-wash/60 px-3 py-2 text-[11px] text-[#6f5728]">
          <Sparkles className="h-3.5 w-3.5" />
          还没有配置模型。
          <Link href="/settings" className="font-medium underline underline-offset-4">
            去设置
          </Link>
        </div>
      ) : null}

      <div className="grid gap-3 sm:grid-cols-[120px_1fr]">
        <div>
          <label className="label" htmlFor="chapter-count">
            总章节数
          </label>
          <input
            id="chapter-count"
            type="number"
            min={3}
            max={60}
            value={chapterCount}
            onChange={(e) => setChapterCount(Number(e.target.value))}
            className="field"
          />
        </div>
        <div>
          <label className="label" htmlFor="outline-instruction">
            创作方向（可选）
          </label>
          <textarea
            id="outline-instruction"
            value={instruction}
            onChange={(e) => setInstruction(e.target.value)}
            rows={2}
            placeholder="例如：第一人称、双线叙事；第一卷结尾要有一次身份反转；节奏偏悬疑。"
            className="field resize-none leading-relaxed"
          />
        </div>
      </div>

      {error ? (
        <p className="mt-3 rounded-lg bg-cinnabar-wash px-3 py-2 text-xs text-cinnabar-dark">
          {error}
        </p>
      ) : null}

      {loading ? (
        <div className="mt-5 flex flex-col items-center justify-center rounded-xl border border-dashed border-line py-16 text-center">
          <Spinner className="h-5 w-5 text-cinnabar" />
          <p className="serif mt-3 text-sm text-ink-soft">
            正在推演故事的骨架……
          </p>
          <p className="mt-1 text-[10px] text-ink-mute">
            章节数越多耗时越长，通常需要 20–60 秒
          </p>
        </div>
      ) : null}

      {!loading && volumes.length ? (
        <div className="mt-5">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <p className="text-[11px] text-ink-mute">
              已选择 {selected.size} / {totalChapters} 章 · 共 {volumes.length}{" "}
              卷
            </p>
            <button
              onClick={() =>
                setSelected(
                  selected.size === totalChapters
                    ? new Set()
                    : new Set(
                        volumes.flatMap((volume, vi) =>
                          volume.chapters.map((_, ci) => `${vi}-${ci}`)
                        )
                      )
                )
              }
              className="cursor-pointer text-[11px] font-medium text-cinnabar hover:underline"
            >
              {selected.size === totalChapters ? "取消全选" : "全选"}
            </button>
          </div>

          <div className="space-y-3">
            {volumes.map((volume, vi) => {
              const allSelected = volume.chapters.every((_, ci) =>
                selected.has(`${vi}-${ci}`)
              );
              return (
                <div
                  key={vi}
                  className="rounded-xl border border-line bg-card/60 p-3.5"
                >
                  <div className="flex items-start gap-2">
                    <input
                      type="checkbox"
                      checked={allSelected}
                      onChange={() => toggleVolume(vi, volume)}
                      className="mt-1 h-3.5 w-3.5 accent-cinnabar"
                    />
                    <div className="min-w-0 flex-1">
                      <h3 className="serif text-sm font-semibold text-ink">
                        {volume.title}
                      </h3>
                      {volume.summary ? (
                        <p className="mt-0.5 text-[10px] leading-5 text-ink-mute">
                          {volume.summary}
                        </p>
                      ) : null}
                    </div>
                    <span className="shrink-0 text-[9px] text-ink-mute">
                      {volume.chapters.length} 章
                    </span>
                  </div>

                  <div className="mt-2.5 space-y-1.5 border-t border-line-soft pt-2.5">
                    {volume.chapters.map((chapter, ci) => {
                      const key = `${vi}-${ci}`;
                      return (
                        <button
                          key={key}
                          onClick={() => toggle(key)}
                          className={cn(
                            "flex w-full cursor-pointer items-start gap-2 rounded-lg px-2 py-2 text-left transition",
                            selected.has(key)
                              ? "bg-cinnabar-wash/35"
                              : "opacity-55 hover:opacity-90"
                          )}
                        >
                          <input
                            type="checkbox"
                            checked={selected.has(key)}
                            readOnly
                            className="mt-1 h-3.5 w-3.5 shrink-0 accent-cinnabar"
                          />
                          <span className="min-w-0">
                            <span className="block text-xs font-medium text-ink">
                              {chapter.title}
                            </span>
                            <span className="mt-0.5 line-clamp-2 block text-[10px] leading-5 text-ink-soft">
                              {chapter.summary}
                            </span>
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              );
            })}
          </div>

          <div className="mt-4 rounded-xl border border-line bg-paper-deep/30 p-3.5">
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-[11px] font-medium text-ink">应用方式</span>
              <button
                onClick={() => {
                  setReplace(false);
                  setError("");
                }}
                className={cn(
                  "h-7 cursor-pointer rounded-md border px-2.5 text-[10px] transition",
                  !replace
                    ? "border-ink bg-ink text-paper"
                    : "border-line bg-card text-ink-soft"
                )}
              >
                追加到现有大纲
              </button>
              <button
                onClick={() => {
                  setReplace(true);
                  setError("");
                }}
                className={cn(
                  "h-7 cursor-pointer rounded-md border px-2.5 text-[10px] transition",
                  replace
                    ? "border-cinnabar bg-cinnabar text-white"
                    : "border-line bg-card text-ink-soft"
                )}
              >
                替换全部大纲
              </button>
            </div>
            {replace && hasContent ? (
              <div className="mt-2.5 rounded-lg bg-cinnabar-wash px-2.5 py-2">
                <p className="flex items-start gap-1.5 text-[10px] leading-5 text-cinnabar-dark">
                  <TriangleAlert className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                  现有章节中已有正文。替换大纲会连同这些正文一起删除，且无法恢复。
                </p>
                <label className="mt-1 flex cursor-pointer items-center gap-1.5 text-[10px] text-cinnabar-dark">
                  <input
                    type="checkbox"
                    checked={forceAck}
                    onChange={(e) => setForceAck(e.target.checked)}
                    className="h-3 w-3 accent-cinnabar"
                  />
                  我已经备份，确认删除现有正文
                </label>
              </div>
            ) : null}
            {!replace ? (
              <p className="mt-1.5 text-[10px] leading-4 text-ink-mute">
                追加会把新卷章排在现有大纲之后，不影响已有正文。
              </p>
            ) : null}
          </div>
        </div>
      ) : null}
    </Modal>
  );
}
