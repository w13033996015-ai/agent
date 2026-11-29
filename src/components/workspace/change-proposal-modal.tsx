"use client";

import { Badge, Button, Modal } from "@/components/ui";
import { useToast } from "@/components/ui/toast";
import {
  ChapterChange,
  CharacterChange,
  EntryChange,
  FactChange,
  ProjectChangeProposal,
  ThreadChange,
  VolumeChange,
} from "@/lib/types";
import { cn } from "@/lib/utils";
import {
  BookOpen,
  Check,
  FileText,
  GitBranch,
  ListTree,
  ScrollText,
  Sparkles,
  Users,
} from "lucide-react";
import { useEffect, useMemo, useState } from "react";

export function ChangeProposalModal({
  open,
  onClose,
  projectId,
  proposal,
  onApplied,
}: {
  open: boolean;
  onClose: () => void;
  projectId: string;
  proposal: ProjectChangeProposal | null;
  onApplied: () => void;
}) {
  const [draft, setDraft] = useState<ProjectChangeProposal | null>(null);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [applying, setApplying] = useState(false);
  const [error, setError] = useState("");
  const { toast } = useToast();

  useEffect(() => {
    if (!open || !proposal) return;
    setDraft(JSON.parse(JSON.stringify(proposal)) as ProjectChangeProposal);
    const keys: string[] = [];
    proposal.entries.forEach((_, index) => keys.push(`entry-${index}`));
    proposal.characters.forEach((_, index) =>
      keys.push(`character-${index}`)
    );
    proposal.volumes.forEach((_, index) => keys.push(`volume-${index}`));
    proposal.chapters.forEach((_, index) => keys.push(`chapter-${index}`));
    proposal.facts.forEach((_, index) => keys.push(`fact-${index}`));
    proposal.threads.forEach((_, index) => keys.push(`thread-${index}`));
    setSelected(new Set(keys));
    setError("");
  }, [open, proposal]);

  const total = draft
    ? draft.entries.length +
      draft.characters.length +
      draft.volumes.length +
      draft.chapters.length +
      draft.facts.length +
      draft.threads.length
    : 0;

  const selectedCount = selected.size;

  function toggle(key: string) {
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });
  }

  function toggleSection(keys: string[]) {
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

  function updateEntry(index: number, patch: Partial<EntryChange>) {
    setDraft((prev) =>
      prev
        ? {
            ...prev,
            entries: prev.entries.map((item, current) =>
              current === index ? { ...item, ...patch } : item
            ),
          }
        : prev
    );
  }
  function updateCharacter(index: number, patch: Partial<CharacterChange>) {
    setDraft((prev) =>
      prev
        ? {
            ...prev,
            characters: prev.characters.map((item, current) =>
              current === index ? { ...item, ...patch } : item
            ),
          }
        : prev
    );
  }
  function updateVolume(index: number, patch: Partial<VolumeChange>) {
    setDraft((prev) =>
      prev
        ? {
            ...prev,
            volumes: prev.volumes.map((item, current) =>
              current === index ? { ...item, ...patch } : item
            ),
          }
        : prev
    );
  }
  function updateChapter(index: number, patch: Partial<ChapterChange>) {
    setDraft((prev) =>
      prev
        ? {
            ...prev,
            chapters: prev.chapters.map((item, current) =>
              current === index ? { ...item, ...patch } : item
            ),
          }
        : prev
    );
  }
  function updateFact(index: number, patch: Partial<FactChange>) {
    setDraft((prev) =>
      prev
        ? {
            ...prev,
            facts: prev.facts.map((item, current) =>
              current === index ? { ...item, ...patch } : item
            ),
          }
        : prev
    );
  }
  function updateThread(index: number, patch: Partial<ThreadChange>) {
    setDraft((prev) =>
      prev
        ? {
            ...prev,
            threads: prev.threads.map((item, current) =>
              current === index ? { ...item, ...patch } : item
            ),
          }
        : prev
    );
  }

  const selectedKeys = useMemo(
    () => ({
      entries: draft?.entries.map((_, index) => `entry-${index}`) || [],
      characters:
        draft?.characters.map((_, index) => `character-${index}`) || [],
      volumes: draft?.volumes.map((_, index) => `volume-${index}`) || [],
      chapters: draft?.chapters.map((_, index) => `chapter-${index}`) || [],
      facts: draft?.facts.map((_, index) => `fact-${index}`) || [],
      threads: draft?.threads.map((_, index) => `thread-${index}`) || [],
    }),
    [draft]
  );

  async function apply() {
    if (!draft || !selected.size) return;
    setApplying(true);
    setError("");
    try {
      const payload: ProjectChangeProposal = {
        ...draft,
        entries: draft.entries.filter((_, index) =>
          selected.has(`entry-${index}`)
        ),
        characters: draft.characters.filter((_, index) =>
          selected.has(`character-${index}`)
        ),
        volumes: draft.volumes.filter((_, index) =>
          selected.has(`volume-${index}`)
        ),
        chapters: draft.chapters.filter((_, index) =>
          selected.has(`chapter-${index}`)
        ),
        facts: draft.facts.filter((_, index) =>
          selected.has(`fact-${index}`)
        ),
        threads: draft.threads.filter((_, index) =>
          selected.has(`thread-${index}`)
        ),
      };
      const res = await fetch(`/api/projects/${projectId}/changes/apply`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ proposal: payload }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "应用变更失败");
      toast(
        `已应用：${data.counts.entries} 条世界观条目、${data.counts.characters} 个人物、${data.counts.volumes} 卷、${data.counts.chapters} 章、${data.counts.facts} 条事实、${data.counts.threads} 条剧情线。`
      );
      onApplied();
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : "应用变更失败");
    } finally {
      setApplying(false);
    }
  }

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="项目变更提案"
      description="AI 只整理讨论中已经确认的结论。请逐项检查、修改，再选择要应用的内容。"
      size="xl"
      footer={
        <>
          <span className="mr-auto text-[9px] text-ink-mute">
            已选择 {selectedCount} / {total} 项
          </span>
          <Button variant="ghost" size="sm" onClick={onClose}>
            取消
          </Button>
          <Button
            variant="seal"
            size="sm"
            onClick={apply}
            loading={applying}
            disabled={!selectedCount}
          >
            <Check className="h-3.5 w-3.5" />
            应用选中变更
          </Button>
        </>
      }
    >
      {error ? (
        <p className="mb-3 rounded-lg bg-cinnabar-wash px-3 py-2 text-[11px] text-cinnabar-dark">
          {error}
        </p>
      ) : null}
      {draft ? (
        <div className="space-y-5">
          {draft.summary ? (
            <p className="rounded-xl bg-paper-deep/50 px-3 py-2 text-[11px] leading-5 text-ink-soft">
              {draft.summary}
            </p>
          ) : null}

          {draft.entries.length ? (
            <Section
              title="世界观"
              icon={<BookOpen className="h-3.5 w-3.5" />}
              count={draft.entries.length}
              selectedCount={
                selectedKeys.entries.filter((key) => selected.has(key)).length
              }
              onToggleAll={() => toggleSection(selectedKeys.entries)}
            >
              {draft.entries.map((item, index) => {
                const key = `entry-${index}`;
                return (
                  <ChangeItem
                    key={key}
                    checked={selected.has(key)}
                    onToggle={() => toggle(key)}
                    action={item.action}
                    reason={item.reason}
                  >
                    <div className="grid gap-2 sm:grid-cols-[1fr_120px]">
                      <input
                        value={item.name}
                        onChange={(event) =>
                          updateEntry(index, { name: event.target.value })
                        }
                        className="field h-7 !px-2 !text-[10px]"
                        placeholder="条目名称"
                      />
                      <input
                        value={item.category}
                        onChange={(event) =>
                          updateEntry(index, { category: event.target.value })
                        }
                        className="field h-7 !px-2 !text-[10px]"
                        placeholder="分类"
                      />
                    </div>
                    <textarea
                      value={item.content}
                      onChange={(event) =>
                        updateEntry(index, { content: event.target.value })
                      }
                      rows={2}
                      className="field mt-1.5 resize-none !text-[10px] leading-5"
                      placeholder="条目内容"
                    />
                  </ChangeItem>
                );
              })}
            </Section>
          ) : null}

          {draft.characters.length ? (
            <Section
              title="人物"
              icon={<Users className="h-3.5 w-3.5" />}
              count={draft.characters.length}
              selectedCount={
                selectedKeys.characters.filter((key) => selected.has(key))
                  .length
              }
              onToggleAll={() => toggleSection(selectedKeys.characters)}
            >
              {draft.characters.map((item, index) => {
                const key = `character-${index}`;
                return (
                  <ChangeItem
                    key={key}
                    checked={selected.has(key)}
                    onToggle={() => toggle(key)}
                    action={item.action}
                    reason={item.reason}
                  >
                    <div className="grid gap-2 sm:grid-cols-[1fr_100px]">
                      <input
                        value={item.name}
                        onChange={(event) =>
                          updateCharacter(index, { name: event.target.value })
                        }
                        className="field h-7 !px-2 !text-[10px]"
                        placeholder="姓名"
                      />
                      <input
                        value={item.role}
                        onChange={(event) =>
                          updateCharacter(index, { role: event.target.value })
                        }
                        className="field h-7 !px-2 !text-[10px]"
                        placeholder="身份"
                      />
                    </div>
                    <textarea
                      value={item.personality}
                      onChange={(event) =>
                        updateCharacter(index, {
                          personality: event.target.value,
                        })
                      }
                      rows={2}
                      className="field mt-1.5 resize-none !text-[10px] leading-5"
                      placeholder="性格 / 动机"
                    />
                    <details className="mt-1.5">
                      <summary className="cursor-pointer text-[9px] text-ink-mute hover:text-ink">
                        更多人物字段
                      </summary>
                      <div className="mt-1.5 space-y-1.5">
                        {[
                          ["background", "背景", item.background],
                          ["relationships", "关系", item.relationships],
                          ["arc", "人物弧光", item.arc],
                          ["appearance", "外貌", item.appearance],
                        ].map(([field, label, value]) => (
                          <label key={field} className="block">
                            <span className="mb-0.5 block text-[8px] text-ink-mute">
                              {label}
                            </span>
                            <textarea
                              value={String(value || "")}
                              onChange={(event) =>
                                updateCharacter(index, {
                                  [field]: event.target.value,
                                } as Partial<CharacterChange>)
                              }
                              rows={2}
                              className="field resize-none !text-[10px] leading-5"
                            />
                          </label>
                        ))}
                      </div>
                    </details>
                  </ChangeItem>
                );
              })}
            </Section>
          ) : null}

          {draft.volumes.length ? (
            <Section
              title="分卷"
              icon={<ListTree className="h-3.5 w-3.5" />}
              count={draft.volumes.length}
              selectedCount={
                selectedKeys.volumes.filter((key) => selected.has(key)).length
              }
              onToggleAll={() => toggleSection(selectedKeys.volumes)}
            >
              {draft.volumes.map((item, index) => {
                const key = `volume-${index}`;
                return (
                  <ChangeItem
                    key={key}
                    checked={selected.has(key)}
                    onToggle={() => toggle(key)}
                    action={item.action}
                    reason={item.reason}
                  >
                    <input
                      value={item.title}
                      onChange={(event) =>
                        updateVolume(index, { title: event.target.value })
                      }
                      className="field h-7 !px-2 !text-[10px]"
                      placeholder="卷名"
                    />
                    <textarea
                      value={item.summary}
                      onChange={(event) =>
                        updateVolume(index, { summary: event.target.value })
                      }
                      rows={2}
                      className="field mt-1.5 resize-none !text-[10px] leading-5"
                      placeholder="本卷主线"
                    />
                  </ChangeItem>
                );
              })}
            </Section>
          ) : null}

          {draft.chapters.length ? (
            <Section
              title="章节大纲"
              icon={<FileText className="h-3.5 w-3.5" />}
              count={draft.chapters.length}
              selectedCount={
                selectedKeys.chapters.filter((key) => selected.has(key)).length
              }
              onToggleAll={() => toggleSection(selectedKeys.chapters)}
            >
              {draft.chapters.map((item, index) => {
                const key = `chapter-${index}`;
                return (
                  <ChangeItem
                    key={key}
                    checked={selected.has(key)}
                    onToggle={() => toggle(key)}
                    action={item.action}
                    reason={item.reason}
                  >
                    <div className="grid gap-2 sm:grid-cols-[1fr_140px]">
                      <input
                        value={item.title}
                        onChange={(event) =>
                          updateChapter(index, { title: event.target.value })
                        }
                        className="field h-7 !px-2 !text-[10px]"
                        placeholder="章节名"
                      />
                      <input
                        value={item.volumeTitle || ""}
                        onChange={(event) =>
                          updateChapter(index, {
                            volumeTitle: event.target.value,
                          })
                        }
                        className="field h-7 !px-2 !text-[10px]"
                        placeholder="所属卷（可空）"
                      />
                    </div>
                    <textarea
                      value={item.summary}
                      onChange={(event) =>
                        updateChapter(index, { summary: event.target.value })
                      }
                      rows={3}
                      className="field mt-1.5 resize-none !text-[10px] leading-5"
                      placeholder="章节大纲"
                    />
                  </ChangeItem>
                );
              })}
            </Section>
          ) : null}

          {draft.facts.length ? (
            <Section
              title="确认事实"
              icon={<ScrollText className="h-3.5 w-3.5" />}
              count={draft.facts.length}
              selectedCount={
                selectedKeys.facts.filter((key) => selected.has(key)).length
              }
              onToggleAll={() => toggleSection(selectedKeys.facts)}
            >
              {draft.facts.map((item, index) => {
                const key = `fact-${index}`;
                return (
                  <ChangeItem
                    key={key}
                    checked={selected.has(key)}
                    onToggle={() => toggle(key)}
                    action="create"
                    reason={item.reason}
                  >
                    <textarea
                      value={item.statement}
                      onChange={(event) =>
                        updateFact(index, { statement: event.target.value })
                      }
                      rows={2}
                      className="field resize-none !text-[10px] leading-5"
                      placeholder="已经确认的事实"
                    />
                  </ChangeItem>
                );
              })}
            </Section>
          ) : null}

          {draft.threads.length ? (
            <Section
              title="剧情线 / 伏笔"
              icon={<GitBranch className="h-3.5 w-3.5" />}
              count={draft.threads.length}
              selectedCount={
                selectedKeys.threads.filter((key) => selected.has(key)).length
              }
              onToggleAll={() => toggleSection(selectedKeys.threads)}
            >
              {draft.threads.map((item, index) => {
                const key = `thread-${index}`;
                return (
                  <ChangeItem
                    key={key}
                    checked={selected.has(key)}
                    onToggle={() => toggle(key)}
                    action="create"
                    reason={item.reason}
                  >
                    <div className="grid gap-2 sm:grid-cols-[1fr_100px]">
                      <input
                        value={item.name}
                        onChange={(event) =>
                          updateThread(index, { name: event.target.value })
                        }
                        className="field h-7 !px-2 !text-[10px]"
                        placeholder="剧情线名称"
                      />
                      <select
                        value={item.status}
                        onChange={(event) =>
                          updateThread(index, {
                            status: event.target
                              .value as ThreadChange["status"],
                          })
                        }
                        className="field h-7 !px-2 !text-[10px]"
                      >
                        <option value="open">未回收</option>
                        <option value="advanced">推进中</option>
                        <option value="resolved">已回收</option>
                      </select>
                    </div>
                    <textarea
                      value={item.notes}
                      onChange={(event) =>
                        updateThread(index, { notes: event.target.value })
                      }
                      rows={2}
                      className="field mt-1.5 resize-none !text-[10px] leading-5"
                      placeholder="当前状态 / 计划回收"
                    />
                  </ChangeItem>
                );
              })}
            </Section>
          ) : null}

          {!total ? (
            <div className="rounded-xl border border-dashed border-line py-10 text-center">
              <Sparkles className="mx-auto h-5 w-5 text-ink-mute" />
              <p className="serif mt-2 text-sm text-ink-soft">
                这次讨论没有整理出确定的项目变更
              </p>
              <p className="mt-1 text-[10px] text-ink-mute">
                可以继续讨论，明确要采用的方案后再试一次。
              </p>
            </div>
          ) : null}
        </div>
      ) : null}
    </Modal>
  );
}

function Section({
  title,
  icon,
  count,
  selectedCount,
  onToggleAll,
  children,
}: {
  title: string;
  icon: React.ReactNode;
  count: number;
  selectedCount: number;
  onToggleAll: () => void;
  children: React.ReactNode;
}) {
  return (
    <section>
      <div className="mb-2 flex items-center gap-2">
        <span className="text-ink-mute">{icon}</span>
        <h3 className="text-[11px] font-semibold text-ink">{title}</h3>
        <span className="text-[9px] text-ink-mute">
          {selectedCount}/{count}
        </span>
        <button
          onClick={onToggleAll}
          className="ml-auto cursor-pointer text-[9px] text-cinnabar hover:underline"
        >
          全选 / 取消
        </button>
      </div>
      <div className="space-y-2">{children}</div>
    </section>
  );
}

function ChangeItem({
  checked,
  onToggle,
  action,
  reason,
  children,
}: {
  checked: boolean;
  onToggle: () => void;
  action: "create" | "update";
  reason: string;
  children: React.ReactNode;
}) {
  return (
    <div
      className={cn(
        "rounded-xl border p-2.5 transition",
        checked
          ? "border-cinnabar/20 bg-cinnabar-wash/10"
          : "border-line-soft bg-card/40 opacity-60"
      )}
    >
      <div className="flex items-start gap-2">
        <input
          type="checkbox"
          checked={checked}
          onChange={onToggle}
          className="mt-1 h-3 w-3 shrink-0 accent-cinnabar"
        />
        <div className="min-w-0 flex-1">
          <div className="mb-1.5 flex flex-wrap items-center gap-1.5">
            <Badge tone={action === "update" ? "gold" : "jade"}>
              {action === "update" ? "更新" : "新增"}
            </Badge>
            {reason ? (
              <span className="line-clamp-1 text-[9px] text-ink-mute">
                {reason}
              </span>
            ) : null}
          </div>
          {children}
        </div>
      </div>
    </div>
  );
}
