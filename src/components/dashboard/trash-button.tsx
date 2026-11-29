"use client";

import { Button, Modal, Spinner } from "@/components/ui";
import { useToast } from "@/components/ui/toast";
import { ProjectStats } from "@/lib/types";
import { formatDateTime, formatWords } from "@/lib/utils";
import { Loader2, RotateCcw, Trash2 } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";

export function TrashButton({ count }: { count: number }) {
  const [open, setOpen] = useState(false);
  const [items, setItems] = useState<ProjectStats[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [restoringId, setRestoringId] = useState<string | null>(null);
  const [confirmingId, setConfirmingId] = useState<string | null>(null);
  const [purgingId, setPurgingId] = useState<string | null>(null);
  const { toast } = useToast();
  const router = useRouter();

  useEffect(() => {
    if (!open) return;
    let cancelled = false;
    setLoading(true);
    setError("");
    fetch("/api/projects/trash")
      .then(async (res) => {
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || "读取回收站失败");
        if (!cancelled) setItems(data as ProjectStats[]);
      })
      .catch((err) => {
        if (!cancelled)
          setError(err instanceof Error ? err.message : "读取回收站失败");
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [open]);

  async function restore(project: ProjectStats) {
    setRestoringId(project.id);
    setError("");
    try {
      const res = await fetch(`/api/projects/${project.id}/restore`, {
        method: "POST",
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "恢复失败");
      setItems((prev) => prev.filter((item) => item.id !== project.id));
      toast("作品已恢复到书架。");
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "恢复失败，请重试。");
    } finally {
      setRestoringId(null);
    }
  }

  async function purge(project: ProjectStats) {
    setPurgingId(project.id);
    setError("");
    try {
      const res = await fetch(`/api/projects/${project.id}/purge`, {
        method: "DELETE",
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "永久删除失败");
      setItems((prev) => prev.filter((item) => item.id !== project.id));
      setConfirmingId(null);
      toast("作品已永久删除。");
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "永久删除失败，请重试。");
    } finally {
      setPurgingId(null);
    }
  }

  return (
    <>
      <button
        onClick={() => setOpen(true)}
        className="inline-flex h-8 shrink-0 cursor-pointer items-center gap-1.5 rounded-lg border border-line bg-card/60 px-2.5 text-[11px] text-ink-soft transition hover:border-[#cbbda6] hover:text-ink"
      >
        <Trash2 className="h-3.5 w-3.5" />
        回收站
        {count > 0 ? (
          <span className="inline-flex h-4 min-w-4 items-center justify-center rounded-full bg-cinnabar-wash px-1 text-[9px] font-medium text-cinnabar-dark">
            {count}
          </span>
        ) : null}
      </button>

      <Modal
        open={open}
        onClose={() => setOpen(false)}
        title="回收站"
        description="被移除的作品会完整保留在这里，随时可以恢复。"
        size="lg"
        footer={
          <Button variant="ghost" size="sm" onClick={() => setOpen(false)}>
            关闭
          </Button>
        }
      >
        {error ? (
          <p className="mb-3 rounded-lg bg-cinnabar-wash px-3 py-2 text-xs text-cinnabar-dark">
            {error}
          </p>
        ) : null}

        {loading ? (
          <div className="flex items-center justify-center py-14">
            <Spinner className="h-5 w-5 text-cinnabar" />
          </div>
        ) : items.length ? (
          <ul className="space-y-2.5">
            {items.map((project) => (
              <li
                key={project.id}
                className="rounded-xl border border-line bg-card px-3.5 py-3"
              >
                <div className="flex flex-wrap items-start gap-3">
                  <span className="seal mt-0.5 h-8 w-8 shrink-0 rounded-lg text-xs">
                    {project.title.replace(/[《》]/g, "").slice(0, 1) || "书"}
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="serif truncate text-sm font-semibold text-ink">
                      {project.title}
                    </p>
                    <p className="mt-1 text-[10px] text-ink-mute">
                      {project.chapterCount} 章 · {formatWords(project.wordCount)}{" "}
                      字 · {formatDateTime(project.deleted_at || project.updated_at)}
                      移除
                    </p>
                  </div>
                  <div className="flex shrink-0 items-center gap-1.5">
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => restore(project)}
                      loading={restoringId === project.id}
                    >
                      {restoringId !== project.id && (
                        <RotateCcw className="h-3 w-3" />
                      )}
                      恢复
                    </Button>
                    <button
                      onClick={() => setConfirmingId(project.id)}
                      title="永久删除"
                      aria-label="永久删除"
                      className="inline-flex h-8 w-8 cursor-pointer items-center justify-center rounded-lg text-ink-mute transition hover:bg-cinnabar-wash hover:text-cinnabar"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>

                {confirmingId === project.id ? (
                  <div className="mt-3 rounded-lg border border-cinnabar/20 bg-cinnabar-wash/60 px-3 py-2.5">
                    <p className="text-[10px] leading-5 text-cinnabar-dark">
                      确认永久删除《{project.title.replace(/[《》]/g, "")}》？
                      所有世界观资料、角色、章节与正文都会彻底消失，无法恢复。
                    </p>
                    <div className="mt-2 flex justify-end gap-2">
                      <Button
                        size="sm"
                        variant="ghost"
                        onClick={() => setConfirmingId(null)}
                        disabled={purgingId === project.id}
                      >
                        取消
                      </Button>
                      <Button
                        size="sm"
                        variant="danger"
                        onClick={() => purge(project)}
                        loading={purgingId === project.id}
                      >
                        {purgingId !== project.id && (
                          <Loader2 className="h-3 w-3" />
                        )}
                        确认永久删除
                      </Button>
                    </div>
                  </div>
                ) : null}
              </li>
            ))}
          </ul>
        ) : (
          <div className="rounded-xl border border-dashed border-line py-14 text-center">
            <Trash2 className="mx-auto h-5 w-5 text-ink-mute" />
            <p className="serif mt-3 text-sm text-ink-soft">回收站是空的</p>
            <p className="mt-1 text-[10px] text-ink-mute">
              移除作品后，它会出现在这里，可随时恢复。
            </p>
          </div>
        )}
      </Modal>
    </>
  );
}
