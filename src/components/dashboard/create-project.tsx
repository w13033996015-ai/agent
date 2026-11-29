"use client";

import { Button, Modal } from "@/components/ui";
import { useToast } from "@/components/ui/toast";
import { cn } from "@/lib/utils";
import { Loader2, PenLine, Sparkles } from "lucide-react";
import { useRouter } from "next/navigation";
import {
  useState,
  type FormEvent,
  type ReactNode,
} from "react";

const GENRES = [
  "玄幻",
  "都市",
  "悬疑",
  "科幻",
  "历史",
  "武侠",
  "言情",
  "奇幻",
];

const STYLES = [
  "细腻克制",
  "冷峻凌厉",
  "轻松诙谐",
  "史诗厚重",
  "悬疑紧张",
  "古典雅致",
];

export function CreateProject({
  button,
  autoOpen = false,
}: {
  button: ReactNode;
  autoOpen?: boolean;
}) {
  const [open, setOpen] = useState(autoOpen);
  const [title, setTitle] = useState("");
  const [genre, setGenre] = useState("");
  const [style, setStyle] = useState("");
  const [synopsis, setSynopsis] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const router = useRouter();
  const { toast } = useToast();

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (!title.trim()) {
      setError("请先给作品起一个名字。");
      return;
    }
    setLoading(true);
    setError("");
    try {
      const res = await fetch("/api/projects", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ title, genre, style, synopsis }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "创建失败");
      toast("作品已创建，开始落笔吧。");
      router.push(`/project/${data.id}`);
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "创建失败，请重试。");
      setLoading(false);
    }
  }

  return (
    <>
      <span className="contents" onClick={() => setOpen(true)}>
        {button}
      </span>

      <Modal
        open={open}
        onClose={() => {
          if (loading) return;
          setOpen(false);
        }}
        title="开启一部新作品"
        description="先给它一个名字。世界观、人物与大纲，我们之后慢慢补全。"
        size="md"
        footer={
          <>
            <Button
              variant="ghost"
              size="sm"
              onClick={() => setOpen(false)}
              disabled={loading}
            >
              取消
            </Button>
            <Button
              variant="seal"
              size="sm"
              onClick={submit}
              loading={loading}
            >
              {!loading && <PenLine className="h-3.5 w-3.5" />}
              创建并开始
            </Button>
          </>
        }
      >
        <form onSubmit={submit} className="space-y-5">
          <div>
            <label className="label" htmlFor="project-title">
              作品名 <span className="text-cinnabar">*</span>
            </label>
            <input
              id="project-title"
              autoFocus
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="例如：长夜将明"
              maxLength={80}
              className="field serif !text-base"
            />
          </div>

          <div>
            <span className="label">类型</span>
            <div className="flex flex-wrap gap-1.5">
              {GENRES.map((item) => (
                <button
                  key={item}
                  type="button"
                  onClick={() => setGenre(genre === item ? "" : item)}
                  className={cn(
                    "h-7 cursor-pointer rounded-md border px-2.5 text-[11px] transition",
                    genre === item
                      ? "border-cinnabar/30 bg-cinnabar-wash text-cinnabar-dark"
                      : "border-line bg-card text-ink-soft hover:border-[#cbbda6]"
                  )}
                >
                  {item}
                </button>
              ))}
            </div>
          </div>

          <div>
            <span className="label">文风偏好</span>
            <div className="flex flex-wrap gap-1.5">
              {STYLES.map((item) => (
                <button
                  key={item}
                  type="button"
                  onClick={() => setStyle(style === item ? "" : item)}
                  className={cn(
                    "h-7 cursor-pointer rounded-md border px-2.5 text-[11px] transition",
                    style === item
                      ? "border-gold/40 bg-gold-wash text-[#7c622f]"
                      : "border-line bg-card text-ink-soft hover:border-[#cbbda6]"
                  )}
                >
                  {item}
                </button>
              ))}
            </div>
          </div>

          <div>
            <label className="label" htmlFor="project-synopsis">
              一句话简介
            </label>
            <textarea
              id="project-synopsis"
              value={synopsis}
              onChange={(e) => setSynopsis(e.target.value)}
              placeholder="一个守夜人，在永夜的城邦里寻找第一缕晨光……"
              rows={3}
              className="field resize-none leading-relaxed"
            />
            <p className="mt-1.5 flex items-center gap-1 text-[10px] text-ink-mute">
              <Sparkles className="h-3 w-3" />
              简介会作为 AI 理解故事的核心上下文，可以随时修改。
            </p>
          </div>

          {error ? (
            <p className="rounded-lg bg-cinnabar-wash px-3 py-2 text-xs text-cinnabar-dark">
              {error}
            </p>
          ) : null}
          {loading ? (
            <p className="flex items-center gap-1.5 text-[11px] text-ink-mute">
              <Loader2 className="h-3 w-3 animate-spin" />
              正在铺开稿纸……
            </p>
          ) : null}
        </form>
      </Modal>
    </>
  );
}
