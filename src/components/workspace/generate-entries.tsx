"use client";

import { Button, Modal, Spinner } from "@/components/ui";
import { useToast } from "@/components/ui/toast";
import { cn } from "@/lib/utils";
import { Sparkles, Wand2 } from "lucide-react";
import Link from "next/link";
import { useEffect, useState } from "react";

type Kind = "world" | "characters";

type GeneratedEntry = {
  category: string;
  name: string;
  content: string;
  tags: string;
};

type GeneratedCharacter = {
  name: string;
  role: string;
  gender: string;
  age: string;
  personality: string;
  appearance: string;
  background: string;
  relationships: string;
  arc: string;
};

export function GenerateEntriesModal({
  open,
  onClose,
  projectId,
  kind,
  hasKey,
  onApplied,
}: {
  open: boolean;
  onClose: () => void;
  projectId: string;
  kind: Kind;
  hasKey: boolean;
  onApplied: () => void;
}) {
  const [instruction, setInstruction] = useState("");
  const [loading, setLoading] = useState(false);
  const [applying, setApplying] = useState(false);
  const [error, setError] = useState("");
  const [entries, setEntries] = useState<GeneratedEntry[]>([]);
  const [characters, setCharacters] = useState<GeneratedCharacter[]>([]);
  const [selected, setSelected] = useState<Set<number>>(new Set());
  const { toast } = useToast();

  const isWorld = kind === "world";
  const count = isWorld ? entries.length : characters.length;

  useEffect(() => {
    if (!open) return;
    setInstruction("");
    setError("");
    setEntries([]);
    setCharacters([]);
    setSelected(new Set());
  }, [open]);

  async function generate() {
    if (!hasKey) {
      setError("请先在「设置」中配置模型，才能使用 AI 生成。");
      return;
    }
    setLoading(true);
    setError("");
    setEntries([]);
    setCharacters([]);
    setSelected(new Set());
    try {
      const res = await fetch("/api/ai", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          task: isWorld ? "world" : "characters",
          projectId,
          instruction,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "生成失败");
      if (isWorld) {
        const list = (data.data?.entries || []) as GeneratedEntry[];
        setEntries(list);
        setSelected(new Set(list.map((_, i) => i)));
      } else {
        const list = (data.data?.characters || []) as GeneratedCharacter[];
        setCharacters(list);
        setSelected(new Set(list.map((_, i) => i)));
      }
      toast(isWorld ? "世界观草案已生成。" : "角色草案已生成。");
    } catch (err) {
      setError(err instanceof Error ? err.message : "生成失败，请重试。");
    } finally {
      setLoading(false);
    }
  }

  async function apply() {
    if (!selected.size) return;
    setApplying(true);
    setError("");
    try {
      let items: unknown[] = [];
      if (isWorld) {
        items = entries.filter((_, i) => selected.has(i));
      } else {
        items = characters.filter((_, i) => selected.has(i));
      }
      const res = await fetch(
        isWorld
          ? `/api/projects/${projectId}/entries`
          : `/api/projects/${projectId}/characters`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ items }),
        }
      );
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "保存失败");
      toast(
        isWorld
          ? `已加入 ${selected.size} 条世界观。`
          : `已加入 ${selected.size} 位角色。`
      );
      onApplied();
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : "保存失败，请重试。");
    } finally {
      setApplying(false);
    }
  }

  function toggle(index: number) {
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(index)) next.delete(index);
      else next.add(index);
      return next;
    });
  }

  const allSelected = count > 0 && selected.size === count;

  return (
    <Modal
      open={open}
      onClose={() => {
        if (!loading && !applying) onClose();
      }}
      title={isWorld ? "AI 搭建世界观" : "AI 塑造人物"}
      description={
        isWorld
          ? "AI 会基于作品资料生成可直接用于情节的世界观条目草案，可勾选后加入。"
          : "AI 会根据故事核心生成一组有冲突、有弱点的人物草案，可勾选后加入。"
      }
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
          {count > 0 ? (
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
                disabled={!selected.size}
              >
                加入选中的 {selected.size} 项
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
              开始生成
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

      <div>
        <label className="label" htmlFor="gen-instruction">
          补充要求（可选）
        </label>
        <textarea
          id="gen-instruction"
          value={instruction}
          onChange={(e) => setInstruction(e.target.value)}
          rows={2}
          placeholder={
            isWorld
              ? "例如：偏东方古典，强调「记忆可以被交易」这一规则，多给地点与势力。"
              : "例如：主角团三人，一位叛徒，反派要有令人同情的动机。"
          }
          className="field resize-none leading-relaxed"
        />
      </div>

      {error ? (
        <p className="mt-3 rounded-lg bg-cinnabar-wash px-3 py-2 text-xs text-cinnabar-dark">
          {error}
        </p>
      ) : null}

      {loading ? (
        <div className="mt-6 flex flex-col items-center justify-center rounded-xl border border-dashed border-line py-14 text-center">
          <Spinner className="h-5 w-5 text-cinnabar" />
          <p className="serif mt-3 text-sm text-ink-soft">
            正在翻阅你的故事，构思草案……
          </p>
          <p className="mt-1 text-[10px] text-ink-mute">
            通常需要 10–40 秒，请保持页面打开
          </p>
        </div>
      ) : null}

      {!loading && count > 0 ? (
        <div className="mt-5">
          <div className="mb-3 flex items-center justify-between">
            <p className="text-[11px] text-ink-mute">
              已选择 {selected.size} / {count} 项
            </p>
            <button
              onClick={() =>
                setSelected(
                  allSelected ? new Set() : new Set(Array.from({ length: count }, (_, i) => i))
                )
              }
              className="cursor-pointer text-[11px] font-medium text-cinnabar hover:underline"
            >
              {allSelected ? "取消全选" : "全选"}
            </button>
          </div>

          <div className="grid gap-2.5 sm:grid-cols-2">
            {isWorld
              ? entries.map((entry, index) => (
                  <button
                    key={index}
                    onClick={() => toggle(index)}
                    className={cn(
                      "cursor-pointer rounded-xl border p-3.5 text-left transition",
                      selected.has(index)
                        ? "border-cinnabar/35 bg-cinnabar-wash/40"
                        : "border-line bg-card opacity-70 hover:opacity-100"
                    )}
                  >
                    <div className="flex items-start gap-2">
                      <input
                        type="checkbox"
                        checked={selected.has(index)}
                        readOnly
                        className="mt-0.5 h-3.5 w-3.5 accent-cinnabar"
                      />
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="serif text-sm font-semibold text-ink">
                            {entry.name}
                          </span>
                          <span className="rounded bg-gold-wash px-1.5 py-0.5 text-[9px] text-[#7c622f]">
                            {entry.category}
                          </span>
                        </div>
                        <p className="mt-1.5 line-clamp-3 text-[11px] leading-5 text-ink-soft">
                          {entry.content}
                        </p>
                        {entry.tags ? (
                          <p className="mt-1 text-[9px] text-ink-mute">
                            {entry.tags}
                          </p>
                        ) : null}
                      </div>
                    </div>
                  </button>
                ))
              : characters.map((character, index) => (
                  <button
                    key={index}
                    onClick={() => toggle(index)}
                    className={cn(
                      "cursor-pointer rounded-xl border p-3.5 text-left transition",
                      selected.has(index)
                        ? "border-cinnabar/35 bg-cinnabar-wash/40"
                        : "border-line bg-card opacity-70 hover:opacity-100"
                    )}
                  >
                    <div className="flex items-start gap-2.5">
                      <input
                        type="checkbox"
                        checked={selected.has(index)}
                        readOnly
                        className="mt-1 h-3.5 w-3.5 accent-cinnabar"
                      />
                      <span className="seal h-8 w-8 shrink-0 rounded-lg text-xs">
                        {character.name.slice(0, 1)}
                      </span>
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="serif text-sm font-semibold text-ink">
                            {character.name}
                          </span>
                          {character.role ? (
                            <span className="rounded bg-cinnabar-wash px-1.5 py-0.5 text-[9px] text-cinnabar-dark">
                              {character.role}
                            </span>
                          ) : null}
                          {character.gender || character.age ? (
                            <span className="text-[9px] text-ink-mute">
                              {[character.gender, character.age]
                                .filter(Boolean)
                                .join(" · ")}
                            </span>
                          ) : null}
                        </div>
                        <p className="mt-1 line-clamp-2 text-[11px] leading-5 text-ink-soft">
                          {character.personality || character.background}
                        </p>
                        {character.arc ? (
                          <p className="mt-1 line-clamp-1 text-[10px] text-ink-mute">
                            弧光：{character.arc}
                          </p>
                        ) : null}
                      </div>
                    </div>
                  </button>
                ))}
          </div>
        </div>
      ) : null}
    </Modal>
  );
}
