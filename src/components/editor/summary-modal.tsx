"use client";

import { Button, Modal, Spinner } from "@/components/ui";
import { useToast } from "@/components/ui/toast";
import { streamAI } from "@/lib/client-ai";
import { Sparkles } from "lucide-react";
import { useEffect, useState } from "react";

export function SummaryModal({
  open,
  onClose,
  projectId,
  chapterId,
  content,
  initialRecap,
  recapStale,
  hasKey,
  onSave,
}: {
  open: boolean;
  onClose: () => void;
  projectId: string;
  chapterId: string;
  content: string;
  initialRecap: string;
  recapStale?: boolean;
  hasKey: boolean;
  onSave: (recap: string) => void;
}) {
  const [recap, setRecap] = useState(initialRecap);
  const [generating, setGenerating] = useState(false);
  const [error, setError] = useState("");
  const { toast } = useToast();

  useEffect(() => {
    if (!open) return;
    setRecap(initialRecap);
    setError("");
  }, [open, initialRecap]);

  async function generate() {
    if (!content.trim()) {
      setError("本章还没有正文，先写一点再生成剧情摘要。");
      return;
    }
    if (!hasKey) {
      setError("请先在「设置」中配置模型。");
      return;
    }
    setGenerating(true);
    setError("");
    try {
      const result = await streamAI({
        task: "summary",
        projectId,
        chapterId,
        content,
      });
      if (!result.trim()) throw new Error("模型没有返回内容，请重试。");
      setRecap(result.trim());
      toast("剧情摘要已生成，记得保存。");
    } catch (err) {
      setError(err instanceof Error ? err.message : "生成失败，请重试。");
    } finally {
      setGenerating(false);
    }
  }

  function save() {
    onSave(recap.trim());
    toast("剧情摘要已保存，后续章节会读到它。");
    onClose();
  }

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="剧情摘要"
      description="用 120–220 字记录本章真正发生的事：人物、冲突、转折与结尾状态。AI 写后续章节时，只会读取这份摘要，而不会读取本章大纲，避免剧透式生成。"
      size="md"
      footer={
        <>
          <Button variant="ghost" size="sm" onClick={onClose}>
            取消
          </Button>
          <Button variant="seal" size="sm" onClick={save}>
            保存摘要
          </Button>
        </>
      }
    >
      <div className="space-y-3">
        {recapStale ? (
          <p className="rounded-lg border border-gold/30 bg-gold-wash/60 px-3 py-2 text-[10px] leading-5 text-[#6f5728]">
            正文已经改过，这份剧情摘要可能过时。建议重新生成，或确认内容仍然准确后保存。
          </p>
        ) : null}
        <textarea
          value={recap}
          onChange={(e) => setRecap(e.target.value)}
          rows={7}
          placeholder="本章中，谁做了什么？冲突如何升级？留下了什么钩子？"
          className="field resize-none leading-6"
        />
        <div className="flex flex-wrap items-center gap-2">
          <Button
            variant="outline"
            size="sm"
            onClick={generate}
            loading={generating}
            disabled={!hasKey}
          >
            {!generating && <Sparkles className="h-3.5 w-3.5 text-gold" />}
            AI 生成摘要
          </Button>
          {generating ? (
            <span className="inline-flex items-center gap-1 text-[10px] text-ink-mute">
              <Spinner className="h-3 w-3" />
              正在回顾本章……
            </span>
          ) : (
            <span className="text-[10px] text-ink-mute">
              建议在完稿后生成，摘要会更准确
            </span>
          )}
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
