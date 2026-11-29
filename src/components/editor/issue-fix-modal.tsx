"use client";

import { Badge, Button, Modal, Spinner } from "@/components/ui";
import { useToast } from "@/components/ui/toast";
import { ContinuityIssue } from "@/lib/types";
import { cn } from "@/lib/utils";
import {
  Check,
  FileText,
  RefreshCw,
  Sparkles,
  Wand2,
} from "lucide-react";
import { useEffect, useState } from "react";

type Suggestion = {
  label: string;
  reason: string;
  text: string;
};

export function IssueFixModal({
  open,
  onClose,
  chapterId,
  issue,
  content,
  hasKey,
  onApplied,
}: {
  open: boolean;
  onClose: () => void;
  chapterId: string;
  issue: ContinuityIssue | null;
  content: string;
  hasKey: boolean;
  onApplied: (next: string) => void;
}) {
  const [loading, setLoading] = useState(false);
  const [applying, setApplying] = useState(false);
  const [error, setError] = useState("");
  const [diagnosis, setDiagnosis] = useState("");
  const [anchor, setAnchor] = useState("");
  const [suggestions, setSuggestions] = useState<Suggestion[]>([]);
  const [selected, setSelected] = useState(0);
  const { toast } = useToast();

  useEffect(() => {
    if (!open || !issue) return;
    setDiagnosis("");
    setAnchor("");
    setSuggestions([]);
    setSelected(0);
    setError("");
    if (!hasKey) {
      setError("请先在「设置」中配置模型。");
      return;
    }
    void generate();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, issue?.quote, hasKey]);

  async function generate() {
    if (!issue) return;
    setLoading(true);
    setError("");
    setSuggestions([]);
    setSelected(0);
    try {
      const res = await fetch(`/api/chapters/${chapterId}/issues/fix`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ issue, content }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "生成修改方案失败");
      setDiagnosis(data.diagnosis || "");
      setAnchor(data.anchor || issue.quote || "");
      setSuggestions(data.suggestions || []);
    } catch (err) {
      setError(err instanceof Error ? err.message : "生成修改方案失败");
    } finally {
      setLoading(false);
    }
  }

  async function apply() {
    if (!issue || !suggestions[selected] || !anchor) return;
    setApplying(true);
    setError("");
    try {
      const res = await fetch(`/api/chapters/${chapterId}/issues/apply`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          content,
          quote: anchor,
          replacement: suggestions[selected].text,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "应用修改失败");
      toast("已应用审稿修改，并保存了修改前快照。");
      onApplied(data.content as string);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : "应用修改失败");
    } finally {
      setApplying(false);
    }
  }

  const current = suggestions[selected];

  return (
    <Modal
      open={open}
      onClose={() => {
        if (!applying) onClose();
      }}
      title="采纳并修改"
      description="AI 只生成替换这一段原文的方案，应用前会保存历史快照。"
      size="lg"
      footer={
        <>
          <Button
            variant="ghost"
            size="sm"
            onClick={onClose}
            disabled={applying}
          >
            取消
          </Button>
          <Button
            variant="outline"
            size="sm"
            onClick={generate}
            loading={loading}
            disabled={!hasKey || !issue}
          >
            {!loading && <RefreshCw className="h-3.5 w-3.5" />}
            重新生成
          </Button>
          <Button
            variant="seal"
            size="sm"
            onClick={apply}
            loading={applying}
            disabled={!current || !anchor || loading}
          >
            <Check className="h-3.5 w-3.5" />
            应用选中方案
          </Button>
        </>
      }
    >
      {issue ? (
        <div className="space-y-3">
          <div className="rounded-xl border border-line-soft bg-card/40 p-3">
            <div className="flex flex-wrap items-center gap-1.5">
              <Badge
                tone={
                  issue.severity === "blocking"
                    ? "red"
                    : issue.severity === "warning"
                      ? "gold"
                      : "neutral"
                }
              >
                {issue.severity === "blocking"
                  ? "高"
                  : issue.severity === "warning"
                    ? "中"
                    : "提示"}
              </Badge>
              <Badge tone="neutral">{issue.category}</Badge>
            </div>
            <p className="mt-1.5 text-[11px] leading-5 text-ink">
              {issue.issue}
            </p>
            {issue.evidence ? (
              <p className="mt-1 text-[9px] leading-4 text-ink-mute">
                依据：{issue.evidence}
              </p>
            ) : null}
            {anchor || issue.quote ? (
              <p className="mt-2 rounded-lg bg-paper-deep/60 px-2.5 py-1.5 text-[10px] leading-5 text-ink-soft">
                <FileText className="mr-1 inline h-3 w-3" />
                将替换：{anchor || issue.quote}
              </p>
            ) : null}
          </div>

          {loading ? (
            <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-line py-10">
              <Spinner className="h-5 w-5 text-cinnabar" />
              <p className="serif mt-3 text-sm text-ink-soft">
                正在生成替换方案……
              </p>
            </div>
          ) : null}

          {error ? (
            <p className="rounded-lg bg-cinnabar-wash px-3 py-2 text-[11px] text-cinnabar-dark">
              {error}
            </p>
          ) : null}

          {!loading && !error && diagnosis ? (
            <p className="rounded-lg bg-paper-deep/50 px-3 py-2 text-[10px] leading-5 text-ink-soft">
              {diagnosis}
            </p>
          ) : null}

          {!loading && suggestions.length ? (
            <div className="grid gap-2 lg:grid-cols-[220px_1fr]">
              <div className="space-y-1.5">
                {suggestions.map((suggestion, index) => (
                  <button
                    key={index}
                    onClick={() => setSelected(index)}
                    className={cn(
                      "w-full cursor-pointer rounded-xl border px-3 py-2.5 text-left transition",
                      selected === index
                        ? "border-cinnabar/30 bg-cinnabar-wash/20"
                        : "border-line-soft bg-card/40 hover:border-[#cbbda6]"
                    )}
                  >
                    <p className="text-[10px] font-medium text-ink">
                      {suggestion.label}
                    </p>
                    <p className="mt-0.5 line-clamp-2 text-[9px] leading-4 text-ink-mute">
                      {suggestion.reason || "查看替换文本"}
                    </p>
                  </button>
                ))}
              </div>
              <div className="min-h-[180px] rounded-xl border border-line bg-card/50 p-3">
                <p className="mb-1.5 flex items-center gap-1.5 text-[9px] text-ink-mute">
                  <Wand2 className="h-3 w-3" />
                  替换后的文本
                </p>
                <p className="whitespace-pre-wrap text-[11px] leading-6 text-ink-soft">
                  {current?.text || "（暂无）"}
                </p>
              </div>
            </div>
          ) : null}

          {!loading && !suggestions.length && !error ? (
            <div className="rounded-xl border border-dashed border-line px-3 py-8 text-center text-[10px] text-ink-mute">
              <Sparkles className="mx-auto mb-2 h-4 w-4" />
              还没有修改方案。可以点「重新生成」。
            </div>
          ) : null}
        </div>
      ) : null}
    </Modal>
  );
}
