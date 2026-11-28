"use client";

import { GenerateEntriesModal } from "@/components/workspace/generate-entries";
import { SectionTitle } from "@/components/workspace/shared";
import {
  Button,
  ConfirmDialog,
  EmptyState,
  Modal,
  Badge,
} from "@/components/ui";
import { useToast } from "@/components/ui/toast";
import { ENTRY_CATEGORIES, Entry, WorkspaceData } from "@/lib/types";
import { cn } from "@/lib/utils";
import {
  Globe2,
  Pencil,
  Plus,
  Search,
  Sparkles,
  Trash2,
} from "lucide-react";
import { useEffect, useMemo, useState } from "react";

export function EntriesTab({
  data,
  hasKey,
  onChanged,
}: {
  data: WorkspaceData;
  hasKey: boolean;
  onChanged: () => void;
}) {
  const [category, setCategory] = useState<string>("全部");
  const [query, setQuery] = useState("");
  const [modal, setModal] = useState<{ open: boolean; entry?: Entry }>({
    open: false,
  });
  const [generateOpen, setGenerateOpen] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<Entry | null>(null);
  const [deleting, setDeleting] = useState(false);
  const { toast } = useToast();

  const { entries, project } = data;

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return entries.filter((entry) => {
      if (category !== "全部" && entry.category !== category) return false;
      if (!q) return true;
      return [entry.name, entry.content, entry.tags, entry.category]
        .join(" ")
        .toLowerCase()
        .includes(q);
    });
  }, [entries, category, query]);

  const categories = ["全部", ...ENTRY_CATEGORIES];

  async function remove() {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      const res = await fetch(`/api/entries/${deleteTarget.id}`, {
        method: "DELETE",
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "删除失败");
      toast("设定已删除。");
      setDeleteTarget(null);
      onChanged();
    } catch (err) {
      toast(err instanceof Error ? err.message : "删除失败", "error");
    } finally {
      setDeleting(false);
    }
  }

  return (
    <div>
      <SectionTitle
        eyebrow="WORLD BUILDING"
        title="世界观设定"
        description="地点、势力、规则与历史。AI 写作时会自动读取这些内容，保持世界一致。"
        action={
          <>
            <Button
              size="sm"
              variant="outline"
              onClick={() => setGenerateOpen(true)}
            >
              <Sparkles className="h-3.5 w-3.5 text-gold" />
              AI 生成
            </Button>
            <Button
              size="sm"
              variant="seal"
              onClick={() => setModal({ open: true })}
            >
              <Plus className="h-3.5 w-3.5" />
              新建设定
            </Button>
          </>
        }
      />

      <div className="mb-4 flex flex-col gap-2.5 lg:flex-row lg:items-center lg:justify-between">
        <div className="flex items-center gap-1.5 overflow-x-auto pb-1 lg:pb-0">
          {categories.map((item) => {
            const count =
              item === "全部"
                ? entries.length
                : entries.filter((entry) => entry.category === item).length;
            if (item !== "全部" && count === 0) return null;
            return (
              <button
                key={item}
                onClick={() => setCategory(item)}
                className={cn(
                  "inline-flex h-7 shrink-0 cursor-pointer items-center gap-1 rounded-md px-2.5 text-[11px] transition",
                  category === item
                    ? "bg-ink text-paper"
                    : "border border-line bg-card/60 text-ink-soft hover:border-[#cbbda6]"
                )}
              >
                {item}
                <span
                  className={cn(
                    "text-[9px]",
                    category === item ? "text-paper/60" : "text-ink-mute"
                  )}
                >
                  {count}
                </span>
              </button>
            );
          })}
        </div>
        <div className="relative w-full lg:w-60">
          <Search className="absolute top-1/2 left-2.5 h-3.5 w-3.5 -translate-y-1/2 text-ink-mute" />
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="搜索设定…"
            className="field h-8 !pl-8 !text-xs"
          />
        </div>
      </div>

      {filtered.length ? (
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
          {filtered.map((entry) => (
            <div key={entry.id} className="group relative">
              <button
                onClick={() => setModal({ open: true, entry })}
                className="card flex h-full w-full cursor-pointer flex-col p-4 text-left transition hover:-translate-y-0.5 hover:border-[#cdbca2] hover:shadow-[0_20px_40px_-30px_rgba(36,31,25,0.4)]"
              >
                <div className="flex items-center gap-2">
                  <Badge tone="gold">{entry.category}</Badge>
                  {entry.tags
                    ? entry.tags
                        .split(/[,，]/)
                        .filter(Boolean)
                        .slice(0, 2)
                        .map((tag) => (
                          <span
                            key={tag}
                            className="text-[9px] text-ink-mute"
                          >
                            #{tag.trim()}
                          </span>
                        ))
                    : null}
                </div>
                <h3 className="serif mt-2.5 text-base font-semibold tracking-wide text-ink">
                  {entry.name}
                </h3>
                <p className="mt-1.5 line-clamp-3 text-[11px] leading-5 text-ink-soft">
                  {entry.content || "尚未填写内容。"}
                </p>
                <span className="mt-auto flex items-center gap-1 pt-3 text-[10px] text-ink-mute opacity-0 transition group-hover:opacity-100">
                  <Pencil className="h-3 w-3" />
                  点击编辑
                </span>
              </button>
              <button
                onClick={(e) => {
                  e.stopPropagation();
                  setDeleteTarget(entry);
                }}
                aria-label="删除设定"
                className="absolute top-3 right-3 inline-flex h-6 w-6 cursor-pointer items-center justify-center rounded-md text-ink-mute opacity-0 transition group-hover:opacity-100 hover:bg-cinnabar-wash hover:text-cinnabar"
              >
                <Trash2 className="h-3 w-3" />
              </button>
            </div>
          ))}
        </div>
      ) : (
        <EmptyState
          icon={<Globe2 className="h-5 w-5" />}
          title={
            entries.length ? "没有匹配的设定" : "世界还是一片空白"
          }
          description={
            entries.length
              ? "换个关键词，或者切换分类看看。"
              : "从一条最关键的规则开始：这个世界与现实最大的不同是什么？"
          }
          action={
            entries.length ? undefined : (
              <div className="flex gap-2">
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => setGenerateOpen(true)}
                >
                  <Sparkles className="h-3.5 w-3.5 text-gold" />
                  AI 生成草案
                </Button>
                <Button
                  size="sm"
                  variant="seal"
                  onClick={() => setModal({ open: true })}
                >
                  <Plus className="h-3.5 w-3.5" />
                  手写一条
                </Button>
              </div>
            )
          }
        />
      )}

      <EntryModal
        open={modal.open}
        entry={modal.entry}
        projectId={project.id}
        onClose={() => setModal({ open: false })}
        onSaved={onChanged}
      />

      <GenerateEntriesModal
        open={generateOpen}
        onClose={() => setGenerateOpen(false)}
        projectId={project.id}
        kind="world"
        hasKey={hasKey}
        onApplied={onChanged}
      />

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        onConfirm={remove}
        loading={deleting}
        title={`删除「${deleteTarget?.name || ""}」？`}
        description="这条设定将从世界中去掉，AI 之后的写作也不会再参考它。"
      />
    </div>
  );
}

function EntryModal({
  open,
  onClose,
  projectId,
  entry,
  onSaved,
}: {
  open: boolean;
  onClose: () => void;
  projectId: string;
  entry?: Entry;
  onSaved: () => void;
}) {
  const [form, setForm] = useState({
    category: "世界观",
    name: "",
    content: "",
    tags: "",
  });
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const { toast } = useToast();

  useEffect(() => {
    if (!open) return;
    setForm({
      category: entry?.category || "世界观",
      name: entry?.name || "",
      content: entry?.content || "",
      tags: entry?.tags || "",
    });
    setError("");
  }, [open, entry]);

  async function save() {
    if (!form.name.trim()) {
      setError("请填写设定名称。");
      return;
    }
    setLoading(true);
    setError("");
    try {
      const editing = Boolean(entry?.id);
      const res = await fetch(
        editing ? `/api/entries/${entry!.id}` : `/api/projects/${projectId}/entries`,
        {
          method: editing ? "PATCH" : "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(form),
        }
      );
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "保存失败");
      toast(editing ? "设定已更新。" : "设定已加入世界。");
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
      title={entry ? "编辑设定" : "新建设定"}
      description="具体的细节比宏大的概念更有用，它们会直接变成场景与冲突。"
      size="md"
      footer={
        <>
          <Button variant="ghost" size="sm" onClick={onClose}>
            取消
          </Button>
          <Button variant="seal" size="sm" onClick={save} loading={loading}>
            保存设定
          </Button>
        </>
      }
    >
      <div className="space-y-4">
        <div className="grid gap-3 sm:grid-cols-[1fr_2fr]">
          <div>
            <label className="label">分类</label>
            <select
              value={form.category}
              onChange={(e) =>
                setForm((prev) => ({ ...prev, category: e.target.value }))
              }
              className="field"
            >
              {ENTRY_CATEGORIES.map((item) => (
                <option key={item} value={item}>
                  {item}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="label">名称</label>
            <input
              value={form.name}
              onChange={(e) =>
                setForm((prev) => ({ ...prev, name: e.target.value }))
              }
              placeholder="例如：永夜城、守夜人议会"
              className="field serif"
            />
          </div>
        </div>
        <div>
          <label className="label">内容</label>
          <textarea
            value={form.content}
            onChange={(e) =>
              setForm((prev) => ({ ...prev, content: e.target.value }))
            }
            rows={9}
            placeholder="它是什么？如何运作？谁会因它受益或受害？有哪些只有圈内人才知道的细节？"
            className="field resize-none leading-6"
          />
        </div>
        <div>
          <label className="label">标签</label>
          <input
            value={form.tags}
            onChange={(e) =>
              setForm((prev) => ({ ...prev, tags: e.target.value }))
            }
            placeholder="用逗号分隔，例如：核心设定,禁忌,伏笔"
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
