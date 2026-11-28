"use client";

import { GenerateEntriesModal } from "@/components/workspace/generate-entries";
import { SectionTitle } from "@/components/workspace/shared";
import {
  Badge,
  Button,
  ConfirmDialog,
  EmptyState,
  Modal,
} from "@/components/ui";
import { useToast } from "@/components/ui/toast";
import { Character, WorkspaceData } from "@/lib/types";
import {
  Pencil,
  Plus,
  Search,
  Sparkles,
  Trash2,
  Users,
} from "lucide-react";
import { useEffect, useMemo, useState } from "react";

export function CharactersTab({
  data,
  hasKey,
  onChanged,
}: {
  data: WorkspaceData;
  hasKey: boolean;
  onChanged: () => void;
}) {
  const [query, setQuery] = useState("");
  const [modal, setModal] = useState<{ open: boolean; character?: Character }>({
    open: false,
  });
  const [generateOpen, setGenerateOpen] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<Character | null>(null);
  const [deleting, setDeleting] = useState(false);
  const { toast } = useToast();
  const { characters, project } = data;

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return characters;
    return characters.filter((character) =>
      [
        character.name,
        character.role,
        character.personality,
        character.background,
        character.relationships,
      ]
        .join(" ")
        .toLowerCase()
        .includes(q)
    );
  }, [characters, query]);

  async function remove() {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      const res = await fetch(`/api/characters/${deleteTarget.id}`, {
        method: "DELETE",
      });
      const payload = await res.json();
      if (!res.ok) throw new Error(payload.error || "删除失败");
      toast("角色已删除。");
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
        eyebrow="CHARACTERS"
        title="人物档案"
        description="欲望、弱点与秘密，是人物开始行动的地方。AI 会依据这些档案保持人物言行一致。"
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
              新建角色
            </Button>
          </>
        }
      />

      <div className="mb-4 flex justify-end">
        <div className="relative w-full sm:w-64">
          <Search className="absolute top-1/2 left-2.5 h-3.5 w-3.5 -translate-y-1/2 text-ink-mute" />
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="搜索角色…"
            className="field h-8 !pl-8 !text-xs"
          />
        </div>
      </div>

      {filtered.length ? (
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
          {filtered.map((character) => (
            <div key={character.id} className="group relative">
              <button
                onClick={() => setModal({ open: true, character })}
                className="card flex h-full w-full cursor-pointer flex-col p-4 text-left transition hover:-translate-y-0.5 hover:border-[#cdbca2] hover:shadow-[0_20px_40px_-30px_rgba(36,31,25,0.4)]"
              >
                <div className="flex items-start gap-3">
                  <span className="seal h-10 w-10 shrink-0 rounded-xl text-sm">
                    {character.name.slice(0, 1)}
                  </span>
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <h3 className="serif text-base font-semibold tracking-wide text-ink">
                        {character.name}
                      </h3>
                      {character.role ? (
                        <Badge tone="red">{character.role}</Badge>
                      ) : null}
                    </div>
                    <p className="mt-0.5 text-[10px] text-ink-mute">
                      {[character.gender, character.age]
                        .filter(Boolean)
                        .join(" · ") || "身份未定"}
                    </p>
                  </div>
                </div>

                <p className="mt-3 line-clamp-2 text-[11px] leading-5 text-ink-soft">
                  {character.personality ||
                    character.background ||
                    "还没有填写性格与背景。"}
                </p>

                {character.relationships ? (
                  <p className="mt-2 line-clamp-1 text-[10px] text-ink-mute">
                    关系 · {character.relationships}
                  </p>
                ) : null}

                <span className="mt-auto flex items-center gap-1 pt-3 text-[10px] text-ink-mute opacity-0 transition group-hover:opacity-100">
                  <Pencil className="h-3 w-3" />
                  点击查看档案
                </span>
              </button>
              <button
                onClick={(e) => {
                  e.stopPropagation();
                  setDeleteTarget(character);
                }}
                aria-label="删除角色"
                className="absolute top-3 right-3 inline-flex h-6 w-6 cursor-pointer items-center justify-center rounded-md text-ink-mute opacity-0 transition group-hover:opacity-100 hover:bg-cinnabar-wash hover:text-cinnabar"
              >
                <Trash2 className="h-3 w-3" />
              </button>
            </div>
          ))}
        </div>
      ) : (
        <EmptyState
          icon={<Users className="h-5 w-5" />}
          title={characters.length ? "没有找到这个角色" : "舞台上还没有人"}
          description={
            characters.length
              ? "换个名字或关键词试试。"
              : "一个好故事从一个人的欲望开始。先写写主角最想要什么，又最怕失去什么。"
          }
          action={
            characters.length ? undefined : (
              <div className="flex gap-2">
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => setGenerateOpen(true)}
                >
                  <Sparkles className="h-3.5 w-3.5 text-gold" />
                  AI 生成角色组
                </Button>
                <Button
                  size="sm"
                  variant="seal"
                  onClick={() => setModal({ open: true })}
                >
                  <Plus className="h-3.5 w-3.5" />
                  手写角色
                </Button>
              </div>
            )
          }
        />
      )}

      <CharacterModal
        open={modal.open}
        character={modal.character}
        projectId={project.id}
        onClose={() => setModal({ open: false })}
        onSaved={onChanged}
      />

      <GenerateEntriesModal
        open={generateOpen}
        onClose={() => setGenerateOpen(false)}
        projectId={project.id}
        kind="characters"
        hasKey={hasKey}
        onApplied={onChanged}
      />

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        onConfirm={remove}
        loading={deleting}
        title={`删除「${deleteTarget?.name || ""}」？`}
        description="该角色将从人物档案中移除，AI 之后的写作不会再使用这份设定。"
      />
    </div>
  );
}

function CharacterModal({
  open,
  onClose,
  projectId,
  character,
  onSaved,
}: {
  open: boolean;
  onClose: () => void;
  projectId: string;
  character?: Character;
  onSaved: () => void;
}) {
  const [form, setForm] = useState({
    name: "",
    role: "",
    gender: "",
    age: "",
    personality: "",
    appearance: "",
    background: "",
    relationships: "",
    arc: "",
  });
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const { toast } = useToast();

  useEffect(() => {
    if (!open) return;
    setForm({
      name: character?.name || "",
      role: character?.role || "",
      gender: character?.gender || "",
      age: character?.age || "",
      personality: character?.personality || "",
      appearance: character?.appearance || "",
      background: character?.background || "",
      relationships: character?.relationships || "",
      arc: character?.arc || "",
    });
    setError("");
  }, [open, character]);

  async function save() {
    if (!form.name.trim()) {
      setError("请填写角色姓名。");
      return;
    }
    setLoading(true);
    setError("");
    try {
      const editing = Boolean(character?.id);
      const res = await fetch(
        editing
          ? `/api/characters/${character!.id}`
          : `/api/projects/${projectId}/characters`,
        {
          method: editing ? "PATCH" : "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(form),
        }
      );
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "保存失败");
      toast(editing ? "角色档案已更新。" : "角色已登场。");
      onSaved();
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : "保存失败，请重试。");
    } finally {
      setLoading(false);
    }
  }

  const fields: Array<{
    key: keyof typeof form;
    label: string;
    placeholder: string;
    rows?: number;
  }> = [
    {
      key: "personality",
      label: "性格",
      placeholder: "外表与内里的反差、说话方式、习惯动作……",
      rows: 3,
    },
    {
      key: "appearance",
      label: "外貌",
      placeholder: "最有辨识度的一两个特征即可。",
      rows: 2,
    },
    {
      key: "background",
      label: "背景经历",
      placeholder: "出身、创伤、秘密、来到故事开始前的处境……",
      rows: 3,
    },
    {
      key: "relationships",
      label: "人物关系",
      placeholder: "与主角/反派/其他角色的关系与张力……",
      rows: 2,
    },
    {
      key: "arc",
      label: "人物弧光",
      placeholder: "故事结束时，他会变成什么样的人？需要付出什么代价？",
      rows: 2,
    },
  ];

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={character ? "角色档案" : "新建角色"}
      description="档案越具体，AI 写出的对话与选择越像这个人。"
      size="lg"
      footer={
        <>
          <Button variant="ghost" size="sm" onClick={onClose}>
            取消
          </Button>
          <Button variant="seal" size="sm" onClick={save} loading={loading}>
            保存档案
          </Button>
        </>
      }
    >
      <div className="space-y-4">
        <div className="grid gap-3 sm:grid-cols-4">
          <div className="sm:col-span-2">
            <label className="label">姓名</label>
            <input
              value={form.name}
              onChange={(e) =>
                setForm((prev) => ({ ...prev, name: e.target.value }))
              }
              placeholder="角色名"
              className="field serif"
            />
          </div>
          <div>
            <label className="label">定位</label>
            <input
              value={form.role}
              onChange={(e) =>
                setForm((prev) => ({ ...prev, role: e.target.value }))
              }
              placeholder="主角 / 反派"
              list="character-roles"
              className="field"
            />
            <datalist id="character-roles">
              {["主角", "女主", "反派", "重要配角", "配角", "其他"].map(
                (role) => (
                  <option key={role} value={role} />
                )
              )}
            </datalist>
          </div>
          <div>
            <label className="label">年龄</label>
            <input
              value={form.age}
              onChange={(e) =>
                setForm((prev) => ({ ...prev, age: e.target.value }))
              }
              placeholder="例如：27"
              className="field"
            />
          </div>
        </div>

        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className="label">性别</label>
            <input
              value={form.gender}
              onChange={(e) =>
                setForm((prev) => ({ ...prev, gender: e.target.value }))
              }
              placeholder="男 / 女 / 其他"
              className="field"
            />
          </div>
          <div className="flex items-end pb-2">
            <p className="text-[10px] leading-4 text-ink-mute">
              「关系」与「弧光」是 AI 理解人物动机的关键。
            </p>
          </div>
        </div>

        {fields.map((field) => (
          <div key={field.key}>
            <label className="label">{field.label}</label>
            <textarea
              value={form[field.key]}
              onChange={(e) =>
                setForm((prev) => ({ ...prev, [field.key]: e.target.value }))
              }
              rows={field.rows || 2}
              placeholder={field.placeholder}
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
