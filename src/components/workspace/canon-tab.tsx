"use client";

import { SectionTitle } from "@/components/workspace/shared";
import { BookAuditModal } from "@/components/workspace/book-audit";
import { BatchArchiveModal } from "@/components/workspace/batch-archive";
import {
  Badge,
  Button,
  ConfirmDialog,
  EmptyState,
  Modal,
  Spinner,
} from "@/components/ui";
import { useToast } from "@/components/ui/toast";
import {
  CANON_FACT_CATEGORIES,
  CanonBundle,
  CanonFact,
  ChapterMeta,
  CharacterState,
  PlotThread,
  ThreadStatus,
} from "@/lib/types";
import {
  Archive,
  Clock3,
  Database,
  GitBranch,
  MapPin,
  Pencil,
  Plus,
  ShieldCheck,
  Trash2,
  Users,
} from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";

const THREAD_STATUS: Record<ThreadStatus, { label: string; tone: "red" | "gold" | "jade" }> = {
  open: { label: "未回收", tone: "red" },
  advanced: { label: "推进中", tone: "gold" },
  resolved: { label: "已回收", tone: "jade" },
};

export function CanonTab({
  projectId,
  projectTitle,
  chapters,
  hasKey,
  model,
}: {
  projectId: string;
  projectTitle: string;
  chapters: ChapterMeta[];
  hasKey: boolean;
  model: string;
}) {
  const [data, setData] = useState<CanonBundle | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [auditOpen, setAuditOpen] = useState(false);
  const [batchOpen, setBatchOpen] = useState(false);
  const router = useRouter();
  const [factModal, setFactModal] = useState<{
    open: boolean;
    fact?: CanonFact;
  }>({ open: false });
  const [threadModal, setThreadModal] = useState<{
    open: boolean;
    thread?: PlotThread;
  }>({ open: false });
  const [stateModal, setStateModal] = useState<CharacterState | null>(null);
  const [deleteInfo, setDeleteInfo] = useState<
    | { type: "fact"; item: CanonFact }
    | { type: "thread"; item: PlotThread }
    | null
  >(null);
  const [deleting, setDeleting] = useState(false);
  const { toast } = useToast();

  async function load() {
    setLoading(true);
    setError("");
    try {
      const res = await fetch(`/api/projects/${projectId}/canon`);
      const payload = await res.json();
      if (!res.ok) throw new Error(payload.error || "读取设定事实库失败");
      setData(payload as CanonBundle);
    } catch (err) {
      setError(err instanceof Error ? err.message : "读取设定事实库失败");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [projectId]);

  async function remove() {
    if (!deleteInfo) return;
    setDeleting(true);
    try {
      const url =
        deleteInfo.type === "fact"
          ? `/api/canon/facts/${deleteInfo.item.id}`
          : `/api/canon/threads/${deleteInfo.item.id}`;
      const res = await fetch(url, { method: "DELETE" });
      const payload = await res.json();
      if (!res.ok) throw new Error(payload.error || "删除失败");
      toast(deleteInfo.type === "fact" ? "设定事实已删除。" : "剧情线已删除。");
      setDeleteInfo(null);
      await load();
    } catch (err) {
      toast(err instanceof Error ? err.message : "删除失败", "error");
    } finally {
      setDeleting(false);
    }
  }

  const openThreads = data?.threads.filter((t) => t.status !== "resolved").length || 0;
  const stateCount = data?.characterStates.filter(
    (state) =>
      state.location ||
      state.goal ||
      state.knowledge ||
      state.inventory ||
      state.condition ||
      state.relationships
  ).length || 0;
  const doneChapters = chapters.filter((chapter) => chapter.status === "done");
  const archivedCount = doneChapters.filter((chapter) => chapter.canon_at).length;
  const batchCandidates = doneChapters.filter(
    (chapter) => !chapter.canon_at && chapter.word_count > 0
  );

  return (
    <div>
      <SectionTitle
        eyebrow="STORY CANON"
        title="设定事实库"
        description="这里保存作者确认过的事实、人物状态、剧情线与时间线。AI 写作时会优先读取这些内容，避免前后矛盾。"
        action={
          <>
            <Button
              size="sm"
              variant="secondary"
              onClick={() => setAuditOpen(true)}
            >
              <ShieldCheck className="h-3.5 w-3.5 text-gold" />
              全书体检
            </Button>
            <Button
              size="sm"
              variant="outline"
              onClick={() => setThreadModal({ open: true })}
            >
              <GitBranch className="h-3.5 w-3.5 text-gold" />
              新增剧情线
            </Button>
            <Button
              size="sm"
              variant="seal"
              onClick={() => setFactModal({ open: true })}
            >
              <Plus className="h-3.5 w-3.5" />
              新增事实
            </Button>
          </>
        }
      />

      <div className="mb-4 flex flex-wrap items-center gap-x-4 gap-y-2 text-[10px] text-ink-mute">
        <span>
          已完稿 <strong className="text-ink-soft">{doneChapters.length}</strong>{" "}
          章
        </span>
        <span>
          已记入设定{" "}
          <strong
            className={archivedCount < doneChapters.length ? "text-gold" : "text-jade"}
          >
            {archivedCount}
          </strong>{" "}
          章
        </span>
        <span>建议按「章节 → 审稿 → 记入设定」逐步补齐。</span>
        {batchCandidates.length ? (
          <Button
            size="sm"
            variant="outline"
            className="ml-auto"
            onClick={() => setBatchOpen(true)}
          >
            <Archive className="h-3.5 w-3.5 text-gold" />
            批量记入 {batchCandidates.length} 章
          </Button>
        ) : null}
      </div>

      <div className="mb-5 grid grid-cols-2 gap-3 lg:grid-cols-4">
        {[
          {
            label: "设定事实",
            value: data?.facts.length || 0,
            icon: Database,
          },
          {
            label: "未回收剧情线",
            value: openThreads,
            icon: GitBranch,
          },
          {
            label: "人物当前状态",
            value: stateCount,
            icon: Users,
          },
          {
            label: "时间线事件",
            value: data?.timeline.length || 0,
            icon: Clock3,
          },
        ].map((metric) => {
          const Icon = metric.icon;
          return (
            <div key={metric.label} className="card px-4 py-3.5">
              <div className="flex items-center justify-between">
                <p className="text-[10px] tracking-[0.14em] text-ink-mute">
                  {metric.label}
                </p>
                <Icon className="h-3.5 w-3.5 text-ink-mute/50" />
              </div>
              <p className="serif mt-1.5 text-2xl font-semibold text-ink">
                {metric.value}
              </p>
            </div>
          );
        })}
      </div>

      {error ? (
        <p className="mb-3 rounded-lg bg-cinnabar-wash px-3 py-2 text-xs text-cinnabar-dark">
          {error}
        </p>
      ) : null}

      {loading ? (
        <div className="flex justify-center py-16">
          <Spinner className="h-6 w-6 text-cinnabar" />
        </div>
      ) : (
        <div className="space-y-5">
          <section className="card p-5">
            <div className="mb-3 flex items-center justify-between">
              <div>
                <h3 className="serif text-base font-semibold text-ink">
                  设定事实
                </h3>
                <p className="mt-0.5 text-[10px] text-ink-mute">
                  作者确认后才算数；AI 的推测不会自动进入这里。
                </p>
              </div>
              <span className="text-[10px] text-ink-mute">
                {data?.facts.length || 0} 条
              </span>
            </div>
            {data?.facts.length ? (
              <ul className="space-y-2">
                {data.facts.map((fact) => (
                  <li
                    key={fact.id}
                    className="rounded-xl border border-line bg-card px-3.5 py-3"
                  >
                    <div className="flex flex-wrap items-center gap-1.5">
                      <Badge tone="gold">{fact.category}</Badge>
                      {fact.chapter_id && fact.chapter_title ? (
                        <Link
                          href={`/project/${projectId}/chapter/${fact.chapter_id}`}
                          className="text-[9px] text-ink-mute underline-offset-2 hover:text-cinnabar hover:underline"
                        >
                          来源：{fact.chapter_title}
                        </Link>
                      ) : null}
                      <div className="ml-auto flex items-center gap-1">
                        <button
                          onClick={() => setFactModal({ open: true, fact })}
                          title="编辑事实"
                          className="inline-flex h-6 w-6 cursor-pointer items-center justify-center rounded text-ink-mute hover:bg-paper-deep hover:text-ink"
                        >
                          <Pencil className="h-3 w-3" />
                        </button>
                        <button
                          onClick={() => setDeleteInfo({ type: "fact", item: fact })}
                          title="删除事实"
                          className="inline-flex h-6 w-6 cursor-pointer items-center justify-center rounded text-ink-mute hover:bg-cinnabar-wash hover:text-cinnabar"
                        >
                          <Trash2 className="h-3 w-3" />
                        </button>
                      </div>
                    </div>
                    <p className="mt-2 text-[11px] leading-5 text-ink">
                      {fact.statement}
                    </p>
                    {fact.quote ? (
                      <p className="mt-1 line-clamp-2 border-l border-line pl-2 text-[9px] leading-4 text-ink-mute">
                        原文：{fact.quote}
                      </p>
                    ) : null}
                  </li>
                ))}
              </ul>
            ) : (
              <EmptyState
                className="py-8"
                icon={<Database className="h-4 w-4" />}
                title="还没有设定事实"
                description="打开章节编辑器，点「审稿」→「记入设定」，确认后就会沉淀到这里。"
                action={
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => setFactModal({ open: true })}
                  >
                    <Plus className="h-3 w-3" />
                    手动添加
                  </Button>
                }
              />
            )}
          </section>

          <section className="card p-5">
            <div className="mb-3 flex items-center justify-between">
              <div>
                <h3 className="serif text-base font-semibold text-ink">
                  剧情线 / 伏笔
                </h3>
                <p className="mt-0.5 text-[10px] text-ink-mute">
                  未回收的线会进入 AI 写作上下文，提醒它别忘记收。
                </p>
              </div>
              <span className="text-[10px] text-ink-mute">
                {data?.threads.length || 0} 条
              </span>
            </div>
            {data?.threads.length ? (
              <div className="grid gap-2.5 sm:grid-cols-2">
                {data.threads.map((thread) => (
                  <div
                    key={thread.id}
                    className="rounded-xl border border-line bg-card px-3.5 py-3"
                  >
                    <div className="flex flex-wrap items-center gap-1.5">
                      <Badge tone={THREAD_STATUS[thread.status].tone}>
                        {THREAD_STATUS[thread.status].label}
                      </Badge>
                      <h4 className="serif min-w-0 flex-1 truncate text-sm font-semibold text-ink">
                        {thread.name}
                      </h4>
                      <button
                        onClick={() =>
                          setThreadModal({ open: true, thread })
                        }
                        title="编辑剧情线"
                        className="inline-flex h-6 w-6 cursor-pointer items-center justify-center rounded text-ink-mute hover:bg-paper-deep hover:text-ink"
                      >
                        <Pencil className="h-3 w-3" />
                      </button>
                      <button
                        onClick={() =>
                          setDeleteInfo({ type: "thread", item: thread })
                        }
                        title="删除剧情线"
                        className="inline-flex h-6 w-6 cursor-pointer items-center justify-center rounded text-ink-mute hover:bg-cinnabar-wash hover:text-cinnabar"
                      >
                        <Trash2 className="h-3 w-3" />
                      </button>
                    </div>
                    {thread.notes ? (
                      <p className="mt-2 line-clamp-3 text-[10px] leading-5 text-ink-soft">
                        {thread.notes}
                      </p>
                    ) : null}
                    {thread.planned_payoff ? (
                      <p className="mt-1 line-clamp-2 text-[9px] leading-4 text-gold">
                        计划回收：{thread.planned_payoff}
                      </p>
                    ) : null}
                    {thread.last_touched_title ? (
                      <p className="mt-1 text-[9px] text-ink-mute">
                        最近触及：{thread.last_touched_title}
                      </p>
                    ) : null}
                  </div>
                ))}
              </div>
            ) : (
              <EmptyState
                className="py-8"
                icon={<GitBranch className="h-4 w-4" />}
                title="剧情线账本还是空的"
                description="把埋下的伏笔、未解决的冲突记在这里，AI 续写时会收到提醒。"
                action={
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => setThreadModal({ open: true })}
                  >
                    <Plus className="h-3 w-3" />
                    新增剧情线
                  </Button>
                }
              />
            )}
          </section>

          <section className="card p-5">
            <div className="mb-3 flex items-center justify-between">
              <div>
                <h3 className="serif text-base font-semibold text-ink">
                  人物当前状态
                </h3>
                <p className="mt-0.5 text-[10px] text-ink-mute">
                  位置、目标、已知信息、持有物与关系变化。
                </p>
              </div>
              <span className="text-[10px] text-ink-mute">
                {data?.characterStates.length || 0} 人
              </span>
            </div>
            {data?.characterStates.length ? (
              <div className="grid gap-2.5 sm:grid-cols-2 xl:grid-cols-3">
                {data.characterStates.map((state) => (
                  <div
                    key={state.id}
                    className="rounded-xl border border-line bg-card px-3.5 py-3"
                  >
                    <div className="flex items-center gap-2">
                      <span className="seal h-7 w-7 rounded-lg text-[10px]">
                        {(state.character_name || "?").slice(0, 1)}
                      </span>
                      <h4 className="serif min-w-0 flex-1 truncate text-sm font-semibold text-ink">
                        {state.character_name}
                      </h4>
                      <button
                        onClick={() => setStateModal(state)}
                        title="编辑人物状态"
                        className="inline-flex h-6 w-6 cursor-pointer items-center justify-center rounded text-ink-mute hover:bg-paper-deep hover:text-ink"
                      >
                        <Pencil className="h-3 w-3" />
                      </button>
                    </div>
                    <div className="mt-2 space-y-1 text-[10px] leading-5 text-ink-soft">
                      {state.location ? (
                        <p className="flex items-start gap-1">
                          <MapPin className="mt-1 h-3 w-3 shrink-0 text-ink-mute" />
                          {state.location}
                        </p>
                      ) : null}
                      {state.goal ? <p>目标：{state.goal}</p> : null}
                      {state.knowledge ? <p>已知：{state.knowledge}</p> : null}
                      {state.inventory ? <p>持有：{state.inventory}</p> : null}
                      {state.condition ? <p>状态：{state.condition}</p> : null}
                      {state.relationships ? <p>关系：{state.relationships}</p> : null}
                    </div>
                    {state.chapter_title ? (
                      <p className="mt-2 border-t border-line-soft pt-1.5 text-[9px] text-ink-mute">
                        更新于 {state.chapter_title}
                      </p>
                    ) : null}
                  </div>
                ))}
              </div>
            ) : (
              <EmptyState
                className="py-8"
                icon={<Users className="h-4 w-4" />}
                title="还没有人物状态"
                description="从章节记入设定后，人物的位置、目标和知识会出现在这里。"
              />
            )}
          </section>

          <section className="card p-5">
            <div className="mb-3 flex items-center justify-between">
              <div>
                <h3 className="serif text-base font-semibold text-ink">
                  时间线
                </h3>
                <p className="mt-0.5 text-[10px] text-ink-mute">
                  关键事件按顺序排列，供 AI 判断时间与因果。
                </p>
              </div>
              <span className="text-[10px] text-ink-mute">
                {data?.timeline.length || 0} 个事件
              </span>
            </div>
            {data?.timeline.length ? (
              <ol className="relative ml-2 space-y-3 border-l border-line pl-4">
                {data.timeline.map((event) => (
                  <li key={event.id} className="relative">
                    <span className="absolute -left-[21px] top-1.5 h-2 w-2 rounded-full border border-cinnabar/30 bg-card" />
                    <div className="flex flex-wrap items-center gap-2">
                      <p className="text-[11px] font-medium text-ink">
                        {event.title}
                      </p>
                      {event.story_time ? (
                        <span className="text-[9px] text-gold">
                          {event.story_time}
                        </span>
                      ) : null}
                      {event.chapter_title ? (
                        <span className="text-[9px] text-ink-mute">
                          · {event.chapter_title}
                        </span>
                      ) : null}
                    </div>
                    {event.description ? (
                      <p className="mt-1 text-[10px] leading-5 text-ink-soft">
                        {event.description}
                      </p>
                    ) : null}
                  </li>
                ))}
              </ol>
            ) : (
              <EmptyState
                className="py-8"
                icon={<Clock3 className="h-4 w-4" />}
                title="还没有时间线事件"
                description="章节记入设定会同时提取关键事件。"
              />
            )}
          </section>
        </div>
      )}

      <FactModal
        open={factModal.open}
        fact={factModal.fact}
        projectId={projectId}
        onClose={() => setFactModal({ open: false })}
        onSaved={load}
      />
      <ThreadModal
        open={threadModal.open}
        thread={threadModal.thread}
        projectId={projectId}
        onClose={() => setThreadModal({ open: false })}
        onSaved={load}
      />
      <StateModal
        state={stateModal}
        onClose={() => setStateModal(null)}
        onSaved={load}
      />
      <BookAuditModal
        open={auditOpen}
        onClose={() => setAuditOpen(false)}
        projectId={projectId}
        projectTitle={projectTitle}
        chapters={chapters}
        hasKey={hasKey}
        model={model}
        canonFactCount={data?.facts.length || 0}
        canonThreadCount={data?.threads.length || 0}
      />
      <BatchArchiveModal
        open={batchOpen}
        onClose={() => setBatchOpen(false)}
        chapters={chapters}
        hasKey={hasKey}
        model={model}
        onFinished={() => {
          void load();
          router.refresh();
        }}
      />
      <ConfirmDialog
        open={Boolean(deleteInfo)}
        onClose={() => setDeleteInfo(null)}
        onConfirm={remove}
        loading={deleting}
        title={
          deleteInfo?.type === "fact"
            ? "删除这条设定事实？"
            : "删除这条剧情线？"
        }
        description="删除后 AI 将不再把它当作设定事实或未回收线索。"
        note="正文不会受到影响；如需恢复，需要重新添加或从章节重新记入。"
        confirmText="确认删除"
      />
    </div>
  );
}

function FactModal({
  open,
  onClose,
  projectId,
  fact,
  onSaved,
}: {
  open: boolean;
  onClose: () => void;
  projectId: string;
  fact?: CanonFact;
  onSaved: () => void;
}) {
  const [category, setCategory] = useState("其他");
  const [statement, setStatement] = useState("");
  const [quote, setQuote] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const { toast } = useToast();

  useEffect(() => {
    if (!open) return;
    setCategory(fact?.category || "其他");
    setStatement(fact?.statement || "");
    setQuote(fact?.quote || "");
    setError("");
  }, [open, fact]);

  async function save() {
    if (!statement.trim()) {
      setError("请填写事实内容。");
      return;
    }
    setSaving(true);
    setError("");
    try {
      const res = await fetch(
        fact
          ? `/api/canon/facts/${fact.id}`
          : `/api/projects/${projectId}/canon/facts`,
        {
          method: fact ? "PATCH" : "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ category, statement, quote }),
        }
      );
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "保存失败");
      toast(fact ? "设定事实已更新。" : "已加入设定事实库。");
      await onSaved();
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : "保存失败");
    } finally {
      setSaving(false);
    }
  }

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={fact ? "编辑设定事实" : "新增设定事实"}
      description="只有作者确认过的内容才会进入设定事实库，AI 的推测不要放进来。"
      size="md"
      footer={
        <>
          <Button variant="ghost" size="sm" onClick={onClose}>
            取消
          </Button>
          <Button variant="seal" size="sm" onClick={save} loading={saving}>
            保存事实
          </Button>
        </>
      }
    >
      <div className="space-y-4">
        <div>
          <label className="label">分类</label>
          <select
            value={category}
            onChange={(e) => setCategory(e.target.value)}
            className="field"
          >
            {CANON_FACT_CATEGORIES.map((item) => (
              <option key={item} value={item}>
                {item}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label className="label">事实内容</label>
          <textarea
            value={statement}
            onChange={(e) => setStatement(e.target.value)}
            rows={4}
            placeholder="例如：白塔只在午夜开放，且只有守夜人能看到入口。"
            className="field resize-none leading-6"
          />
        </div>
        <div>
          <label className="label">原文依据（可选）</label>
          <input
            value={quote}
            onChange={(e) => setQuote(e.target.value)}
            placeholder="从正文中摘一句作为依据"
            className="field"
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

function ThreadModal({
  open,
  onClose,
  projectId,
  thread,
  onSaved,
}: {
  open: boolean;
  onClose: () => void;
  projectId: string;
  thread?: PlotThread;
  onSaved: () => void;
}) {
  const [name, setName] = useState("");
  const [status, setStatus] = useState<ThreadStatus>("open");
  const [plannedPayoff, setPlannedPayoff] = useState("");
  const [notes, setNotes] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const { toast } = useToast();

  useEffect(() => {
    if (!open) return;
    setName(thread?.name || "");
    setStatus(thread?.status || "open");
    setPlannedPayoff(thread?.planned_payoff || "");
    setNotes(thread?.notes || "");
    setError("");
  }, [open, thread]);

  async function save() {
    if (!name.trim()) {
      setError("请填写剧情线名称。");
      return;
    }
    setSaving(true);
    setError("");
    try {
      const res = await fetch(
        thread
          ? `/api/canon/threads/${thread.id}`
          : `/api/projects/${projectId}/canon/threads`,
        {
          method: thread ? "PATCH" : "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ name, status, plannedPayoff, notes }),
        }
      );
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "保存失败");
      toast(thread ? "剧情线已更新。" : "剧情线已记录。");
      await onSaved();
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : "保存失败");
    } finally {
      setSaving(false);
    }
  }

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={thread ? "编辑剧情线" : "新增剧情线"}
      description="把还没有回收的伏笔和冲突写清楚，AI 会在后续章节里收到提醒。"
      size="md"
      footer={
        <>
          <Button variant="ghost" size="sm" onClick={onClose}>
            取消
          </Button>
          <Button variant="seal" size="sm" onClick={save} loading={saving}>
            保存剧情线
          </Button>
        </>
      }
    >
      <div className="space-y-4">
        <div className="grid gap-3 sm:grid-cols-[1.4fr_0.6fr]">
          <div>
            <label className="label">名称</label>
            <input
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="例如：无影孩子的锁链"
              className="field serif"
            />
          </div>
          <div>
            <label className="label">状态</label>
            <select
              value={status}
              onChange={(e) => setStatus(e.target.value as ThreadStatus)}
              className="field"
            >
              <option value="open">未回收</option>
              <option value="advanced">推进中</option>
              <option value="resolved">已回收</option>
            </select>
          </div>
        </div>
        <div>
          <label className="label">当前情况</label>
          <textarea
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            rows={3}
            placeholder="目前读者知道了什么？还差哪一块？"
            className="field resize-none leading-6"
          />
        </div>
        <div>
          <label className="label">计划回收方向</label>
          <textarea
            value={plannedPayoff}
            onChange={(e) => setPlannedPayoff(e.target.value)}
            rows={2}
            placeholder="打算在哪一卷、用什么方式回收"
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

function StateModal({
  state,
  onClose,
  onSaved,
}: {
  state: CharacterState | null;
  onClose: () => void;
  onSaved: () => void;
}) {
  const [form, setForm] = useState({
    location: "",
    goal: "",
    knowledge: "",
    inventory: "",
    condition: "",
    relationships: "",
  });
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const { toast } = useToast();

  useEffect(() => {
    if (!state) return;
    setForm({
      location: state.location,
      goal: state.goal,
      knowledge: state.knowledge,
      inventory: state.inventory,
      condition: state.condition,
      relationships: state.relationships,
    });
    setError("");
  }, [state]);

  async function save() {
    if (!state) return;
    setSaving(true);
    setError("");
    try {
      const res = await fetch(`/api/canon/states/${state.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(form),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "保存失败");
      toast("人物状态已更新。");
      await onSaved();
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : "保存失败");
    } finally {
      setSaving(false);
    }
  }

  const fields: Array<{ key: keyof typeof form; label: string; rows: number }> = [
    { key: "location", label: "所在", rows: 1 },
    { key: "goal", label: "当前目标", rows: 2 },
    { key: "knowledge", label: "已知信息", rows: 3 },
    { key: "inventory", label: "持有物", rows: 2 },
    { key: "condition", label: "身体 / 心理状态", rows: 2 },
    { key: "relationships", label: "关系变化", rows: 2 },
  ];

  return (
    <Modal
      open={Boolean(state)}
      onClose={onClose}
      title={`${state?.character_name || "人物"} · 当前状态`}
      description="这里的内容会作为人物在下一章开始时的状态提供给 AI。"
      size="lg"
      footer={
        <>
          <Button variant="ghost" size="sm" onClick={onClose}>
            取消
          </Button>
          <Button variant="seal" size="sm" onClick={save} loading={saving}>
            保存状态
          </Button>
        </>
      }
    >
      <div className="space-y-3.5">
        {state?.chapter_title ? (
          <p className="text-[10px] text-ink-mute">
            上一次更新：{state.chapter_title}
          </p>
        ) : null}
        {fields.map((field) => (
          <div key={field.key}>
            <label className="label">{field.label}</label>
            <textarea
              value={form[field.key]}
              onChange={(e) =>
                setForm((prev) => ({ ...prev, [field.key]: e.target.value }))
              }
              rows={field.rows}
              className="field resize-none leading-6"
            />
          </div>
        ))}
        {error ? (
          <p className="rounded-lg bg-cinnabar-wash px-3 py-2 text-xs text-cinnabar-dark">
            {error}
          </p>
        ) : null}
      </div>
    </Modal>
  );
}
