"use client";

import { Button, Modal } from "@/components/ui";
import { useToast } from "@/components/ui/toast";
import { Project } from "@/lib/types";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";

export function ProjectMetaModal({
  open,
  onClose,
  project,
}: {
  open: boolean;
  onClose: () => void;
  project: Project;
}) {
  const [form, setForm] = useState({
    title: project.title,
    author: project.author,
    genre: project.genre,
    style: project.style,
    synopsis: project.synopsis,
  });
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const router = useRouter();
  const { toast } = useToast();

  useEffect(() => {
    if (!open) return;
    setForm({
      title: project.title,
      author: project.author,
      genre: project.genre,
      style: project.style,
      synopsis: project.synopsis,
    });
    setError("");
  }, [open, project]);

  async function save() {
    if (!form.title.trim()) {
      setError("作品名不能为空。");
      return;
    }
    setLoading(true);
    setError("");
    try {
      const res = await fetch(`/api/projects/${project.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(form),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "保存失败");
      toast("作品资料已更新。");
      router.refresh();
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
      title="作品资料"
      description="这些信息会持续提供给 AI，越具体，写出来的故事越贴近你的设想。"
      size="md"
      footer={
        <>
          <Button variant="ghost" size="sm" onClick={onClose}>
            取消
          </Button>
          <Button variant="seal" size="sm" onClick={save} loading={loading}>
            保存资料
          </Button>
        </>
      }
    >
      <div className="space-y-4">
        <div className="grid gap-3 sm:grid-cols-[1.5fr_1fr]">
          <div>
            <label className="label">作品名</label>
            <input
              value={form.title}
              onChange={(e) =>
                setForm((prev) => ({ ...prev, title: e.target.value }))
              }
              className="field serif"
            />
          </div>
          <div>
            <label className="label">作者</label>
            <input
              value={form.author}
              onChange={(e) =>
                setForm((prev) => ({ ...prev, author: e.target.value }))
              }
              placeholder="笔名"
              className="field"
            />
          </div>
        </div>
        <div className="grid gap-3 sm:grid-cols-2">
          <div>
            <label className="label">类型</label>
            <input
              value={form.genre}
              onChange={(e) =>
                setForm((prev) => ({ ...prev, genre: e.target.value }))
              }
              placeholder="玄幻 / 悬疑 / 科幻…"
              className="field"
            />
          </div>
          <div>
            <label className="label">文风</label>
            <input
              value={form.style}
              onChange={(e) =>
                setForm((prev) => ({ ...prev, style: e.target.value }))
              }
              placeholder="细腻克制 / 冷峻凌厉…"
              className="field"
            />
          </div>
        </div>
        <div>
          <label className="label">故事简介</label>
          <textarea
            value={form.synopsis}
            onChange={(e) =>
              setForm((prev) => ({ ...prev, synopsis: e.target.value }))
            }
            rows={5}
            placeholder="用几句话讲清楚：谁，想要什么，被什么阻挡，代价是什么……"
            className="field resize-none leading-relaxed"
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
