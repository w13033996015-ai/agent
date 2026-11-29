"use client";

import { Badge, Button, Modal, Spinner } from "@/components/ui";
import {
  BookAuditIssue,
  BookAuditResult,
  ChapterMeta,
} from "@/lib/types";
import { cn, formatDateTime } from "@/lib/utils";
import {
  ArrowUpRight,
  CheckCircle2,
  ShieldCheck,
  Sparkles,
} from "lucide-react";
import Link from "next/link";
import { useEffect, useState } from "react";

const SEVERITY = {
  blocking: { label: "硬矛盾", tone: "red" as const },
  warning: { label: "需确认", tone: "gold" as const },
  info: { label: "提醒", tone: "neutral" as const },
};

export function BookAuditModal({
  open,
  onClose,
  projectId,
  projectTitle,
  chapters,
  hasKey,
  model,
  canonFactCount,
  canonThreadCount,
}: {
  open: boolean;
  onClose: () => void;
  projectId: string;
  projectTitle: string;
  chapters: ChapterMeta[];
  hasKey: boolean;
  model: string;
  canonFactCount: number;
  canonThreadCount: number;
}) {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [result, setResult] = useState<BookAuditResult | null>(null);
  const [lastRunAt, setLastRunAt] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    let cancelled = false;
    fetch(`/api/projects/${projectId}/audit`)
      .then(async (res) => {
        if (!res.ok) return null;
        return res.json();
      })
      .then((data) => {
        if (cancelled || !data?.result) return;
        setResult(data.result as BookAuditResult);
        setLastRunAt(data.created_at || null);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [open, projectId]);

  const doneChapters = chapters.filter((chapter) => chapter.status === "done");
  const archived = doneChapters.filter((chapter) => chapter.canon_at);

  async function run() {
    if (!hasKey) {
      setError("请先在「设置」中配置模型。");
      return;
    }
    setLoading(true);
    setError("");
    setResult(null);
    try {
      const res = await fetch(`/api/projects/${projectId}/audit`, {
        method: "POST",
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "全书体检失败");
      setResult(data as BookAuditResult);
      setLastRunAt(data.createdAt || null);
    } catch (err) {
      setError(err instanceof Error ? err.message : "全书体检失败");
    } finally {
      setLoading(false);
    }
  }

  function chapterId(title: string) {
    return chapters.find((chapter) => chapter.title === title)?.id;
  }

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="全书体检"
      description={`站在整本书视角检查《${projectTitle.replace(
        /^《|》$/g,
        ""
      )}》的跨章矛盾、人物知识、时间线与伏笔。`}
      size="xl"
      footer={
        <Button variant="ghost" size="sm" onClick={onClose}>
          关闭
        </Button>
      }
    >
      <div className="rounded-xl border border-line bg-card/50 p-3.5">
        <div className="flex flex-wrap items-start gap-3">
          <div className="min-w-0 flex-1">
            <p className="text-[11px] font-medium text-ink">
              一次检查整部作品，而不只是当前章
            </p>
            <p className="mt-1 text-[10px] leading-5 text-ink-mute">
              它读取全部章节大纲、剧情摘要、设定事实、人物状态和未回收剧情线。
              体检不会修改正文，只给出问题清单。
            </p>
            <div className="mt-2 flex flex-wrap gap-1.5 text-[9px] text-ink-mute">
              <span className="rounded bg-paper-deep/70 px-1.5 py-0.5">
                {chapters.length} 章
              </span>
              <span className="rounded bg-paper-deep/70 px-1.5 py-0.5">
                完稿 {doneChapters.length} 章
              </span>
              <span
                className={cn(
                  "rounded px-1.5 py-0.5",
                  archived.length < doneChapters.length
                    ? "bg-gold-wash text-[#7c622f]"
                    : "bg-jade-wash text-jade"
                )}
              >
                已记入 {archived.length}/{doneChapters.length}
              </span>
              <span className="rounded bg-paper-deep/70 px-1.5 py-0.5">
                设定事实 {canonFactCount}
              </span>
              <span className="rounded bg-paper-deep/70 px-1.5 py-0.5">
                剧情线 {canonThreadCount}
              </span>
              {lastRunAt ? (
                <span className="rounded bg-paper-deep/70 px-1.5 py-0.5">
                  上次体检 {formatDateTime(lastRunAt)}
                </span>
              ) : null}
            </div>
          </div>
          <Button
            variant="seal"
            size="sm"
            onClick={run}
            loading={loading}
            disabled={!hasKey}
          >
            {!loading && <ShieldCheck className="h-3.5 w-3.5" />}
            运行体检
          </Button>
        </div>

        {canonFactCount === 0 ? (
          <p className="mt-2.5 rounded-lg bg-gold-wash/60 px-2.5 py-2 text-[9px] leading-4 text-[#7c622f]">
            当前设定事实库还是空的。体检主要依据全书大纲与剧情摘要，可能有漏检。
            建议先在章节编辑器里「审稿 → 记入设定」。
          </p>
        ) : null}
      </div>

      {error ? (
        <p className="mt-3 rounded-lg bg-cinnabar-wash px-3 py-2 text-[11px] text-cinnabar-dark">
          {error}
        </p>
      ) : null}

      {loading ? (
        <div className="mt-4 flex flex-col items-center justify-center rounded-xl border border-dashed border-line py-14">
          <Spinner className="h-5 w-5 text-cinnabar" />
          <p className="serif mt-3 text-sm text-ink-soft">
            正在通读全书资料，寻找跨章矛盾……
          </p>
          <p className="mt-1 text-[10px] text-ink-mute">
            章节越多耗时越长，通常 1–3 分钟（模型会先推理再输出）
          </p>
        </div>
      ) : null}

      {result ? (
        <div className="mt-4">
          <div className="flex flex-wrap items-center gap-2">
            <p className="text-[11px] font-medium text-ink">体检结论</p>
            <span className="text-[10px] text-ink-mute">
              {result.issues.length} 个问题
            </span>
          </div>
          <p className="mt-1.5 rounded-lg bg-paper-deep/50 px-3 py-2 text-[10px] leading-5 text-ink-soft">
            {result.summary || "全书体检完成。"}
          </p>

          {result.issues.length ? (
            <div className="mt-3 space-y-2">
              {result.issues.map((issue, index) => (
                <AuditIssueCard
                  key={index}
                  issue={issue}
                  projectId={projectId}
                  chapterId={chapterId}
                />
              ))}
            </div>
          ) : (
            <div className="mt-3 flex items-center gap-2 rounded-xl border border-jade/20 bg-jade-wash/60 px-3 py-2.5 text-[11px] text-jade">
              <CheckCircle2 className="h-4 w-4" />
              没有发现明显的全书连续性问题。
            </div>
          )}
        </div>
      ) : !loading ? (
        <div className="mt-4 rounded-xl border border-dashed border-line py-12 text-center">
          <Sparkles className="mx-auto h-5 w-5 text-ink-mute" />
          <p className="serif mt-3 text-sm text-ink-soft">还没有运行全书体检</p>
          <p className="mt-1 text-[10px] text-ink-mute">
            适合在写完一卷、或准备开下一卷前运行。
          </p>
        </div>
      ) : null}

      {!hasKey ? (
        <p className="mt-3 rounded-lg border border-gold/30 bg-gold-wash/55 px-3 py-2 text-[10px] text-[#6f5728]">
          还没有配置模型。
          <Link
            href="/settings"
            className="ml-1 font-medium underline underline-offset-4"
          >
            去设置
          </Link>
        </p>
      ) : null}

      <p className="mt-4 text-right text-[9px] text-ink-mute">
        使用模型：{hasKey ? model : "未配置"}
      </p>
    </Modal>
  );
}

function AuditIssueCard({
  issue,
  projectId,
  chapterId,
}: {
  issue: BookAuditIssue;
  projectId: string;
  chapterId: (title: string) => string | undefined;
}) {
  return (
    <div className="rounded-xl border border-line bg-card px-3.5 py-3">
      <div className="flex flex-wrap items-center gap-1.5">
        <Badge tone={SEVERITY[issue.severity].tone}>
          {SEVERITY[issue.severity].label}
        </Badge>
        <Badge tone="neutral">{issue.category}</Badge>
        {issue.chapters.length ? (
          <div className="ml-auto flex flex-wrap gap-1">
            {issue.chapters.map((title) => {
              const id = chapterId(title);
              return id ? (
                <Link
                  key={title}
                  href={`/project/${projectId}/chapter/${id}`}
                  className="inline-flex items-center gap-0.5 rounded bg-paper-deep/70 px-1.5 py-0.5 text-[9px] text-ink-soft transition hover:text-cinnabar"
                >
                  {title}
                  <ArrowUpRight className="h-2.5 w-2.5" />
                </Link>
              ) : null;
            })}
          </div>
        ) : null}
      </div>
      <p className="mt-2 text-[11px] leading-5 text-ink">{issue.issue}</p>
      {issue.evidence ? (
        <p className="mt-1 text-[10px] leading-5 text-ink-soft">
          依据：{issue.evidence}
        </p>
      ) : null}
      {issue.suggestion ? (
        <p className="mt-1 text-[10px] leading-5 text-gold">
          建议：{issue.suggestion}
        </p>
      ) : null}
    </div>
  );
}
