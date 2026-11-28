"use client";

import { Button, Modal, Spinner } from "@/components/ui";
import { useToast } from "@/components/ui/toast";
import { formatDateTime, formatWords } from "@/lib/utils";
import { History, RotateCcw, Save } from "lucide-react";
import { useEffect, useState } from "react";

type VersionMeta = {
  id: string;
  chapter_id: string;
  word_count: number;
  note: string;
  created_at: string;
};

export function VersionsModal({
  open,
  onClose,
  chapterId,
  onRestore,
}: {
  open: boolean;
  onClose: () => void;
  chapterId: string;
  onRestore: (content: string) => void;
}) {
  const [versions, setVersions] = useState<VersionMeta[]>([]);
  const [loading, setLoading] = useState(false);
  const [creating, setCreating] = useState(false);
  const [restoring, setRestoring] = useState<string | null>(null);
  const [error, setError] = useState("");
  const { toast } = useToast();

  async function refresh() {
    setLoading(true);
    try {
      const res = await fetch(`/api/chapters/${chapterId}/versions`);
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "读取失败");
      setVersions(data as VersionMeta[]);
    } catch (err) {
      setError(err instanceof Error ? err.message : "读取历史版本失败。");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    if (!open) return;
    setError("");
    void refresh();
  }, [open, chapterId]);

  async function snapshot() {
    setCreating(true);
    setError("");
    try {
      const res = await fetch(`/api/chapters/${chapterId}/versions`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ note: "手动快照" }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "保存失败");
      toast("当前正文已保存为快照。");
      await refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "保存快照失败。");
    } finally {
      setCreating(false);
    }
  }

  async function restore(version: VersionMeta) {
    setRestoring(version.id);
    setError("");
    try {
      // 恢复前自动备份当前正文，避免误操作丢失
      await fetch(`/api/chapters/${chapterId}/versions`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ note: "恢复前自动备份" }),
      });

      const res = await fetch(`/api/versions/${version.id}`);
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "读取版本失败");
      onRestore(String(data.content || ""));
      toast("已恢复历史版本，恢复前的内容也已备份。");
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : "恢复失败，请重试。");
    } finally {
      setRestoring(null);
    }
  }

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="历史版本"
      description="手动保存的快照会保留完整正文。恢复前会自动备份当前版本。"
      size="lg"
      footer={
        <>
          <Button variant="ghost" size="sm" onClick={onClose}>
            关闭
          </Button>
          <Button
            variant="seal"
            size="sm"
            onClick={snapshot}
            loading={creating}
          >
            {!creating && <Save className="h-3.5 w-3.5" />}
            保存当前快照
          </Button>
        </>
      }
    >
      {error ? (
        <p className="mb-3 rounded-lg bg-cinnabar-wash px-3 py-2 text-xs text-cinnabar-dark">
          {error}
        </p>
      ) : null}

      {loading ? (
        <div className="flex items-center justify-center py-12">
          <Spinner className="h-5 w-5 text-cinnabar" />
        </div>
      ) : versions.length ? (
        <ul className="space-y-2">
          {versions.map((version) => (
            <li
              key={version.id}
              className="flex flex-wrap items-center gap-3 rounded-xl border border-line bg-card px-3.5 py-3"
            >
              <span className="inline-flex h-8 w-8 items-center justify-center rounded-lg bg-paper-deep text-ink-mute">
                <History className="h-3.5 w-3.5" />
              </span>
              <div className="min-w-0 flex-1">
                <p className="text-xs font-medium text-ink">
                  {version.note || "快照"}
                </p>
                <p className="mt-0.5 text-[10px] text-ink-mute">
                  {formatDateTime(version.created_at)} ·{" "}
                  {formatWords(version.word_count)} 字
                </p>
              </div>
              <Button
                variant="outline"
                size="sm"
                onClick={() => restore(version)}
                loading={restoring === version.id}
              >
                {restoring !== version.id && (
                  <RotateCcw className="h-3 w-3" />
                )}
                恢复
              </Button>
            </li>
          ))}
        </ul>
      ) : (
        <div className="rounded-xl border border-dashed border-line py-10 text-center">
          <History className="mx-auto h-5 w-5 text-ink-mute" />
          <p className="serif mt-3 text-sm text-ink-soft">
            还没有历史快照
          </p>
          <p className="mt-1 text-[10px] text-ink-mute">
            在进行大的修改或让 AI 重写前，建议先保存一份。
          </p>
        </div>
      )}
    </Modal>
  );
}
