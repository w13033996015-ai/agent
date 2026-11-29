"use client";

import { GenerateEntriesModal } from "@/components/workspace/generate-entries";
import { GenerateOutlineModal } from "@/components/workspace/generate-outline";
import { Button } from "@/components/ui";
import {
  BookOpen,
  ListTree,
  Sparkles,
  Users,
} from "lucide-react";
import { useState } from "react";

const CARDS = [
  {
    id: "world" as const,
    title: "批量生成世界观",
    description:
      "一次生成 8–12 条地点、势力、规则或历史设定。适合新书起步，或补齐缺失的世界观。",
    icon: BookOpen,
  },
  {
    id: "characters" as const,
    title: "批量生成人物",
    description:
      "一次生成 6–8 位核心与重要配角，带身份、性格、背景、关系与人物弧光。",
    icon: Users,
  },
  {
    id: "outline" as const,
    title: "批量生成大纲",
    description:
      "生成分卷分章大纲，适合从零搭结构，或大改一卷的章节安排。",
    icon: ListTree,
  },
];

export function BulkGenerateTab({
  projectId,
  hasKey,
  hasContent,
  onChanged,
}: {
  projectId: string;
  hasKey: boolean;
  hasContent: boolean;
  onChanged: () => void;
}) {
  const [worldOpen, setWorldOpen] = useState(false);
  const [charactersOpen, setCharactersOpen] = useState(false);
  const [outlineOpen, setOutlineOpen] = useState(false);

  return (
    <div>
      <div className="mb-5 rounded-2xl border border-line bg-card/45 p-5">
        <div className="flex items-center gap-2">
          <span className="inline-flex h-8 w-8 items-center justify-center rounded-lg bg-cinnabar-wash text-cinnabar-dark">
            <Sparkles className="h-4 w-4" />
          </span>
          <div>
            <h2 className="serif text-lg font-semibold text-ink">批量生成</h2>
            <p className="text-[10px] text-ink-mute">
              从零开始，或大改整体结构时使用
            </p>
          </div>
        </div>
        <p className="mt-3 max-w-2xl text-[11px] leading-6 text-ink-soft">
          这些是从零搭框架的工具。日常写作中零散的想法，更适合在「AI
          讨论」里聊清楚，再用「整理为项目变更」落到具体位置。
        </p>
      </div>

      <div className="grid gap-3 lg:grid-cols-3">
        {CARDS.map((card) => {
          const Icon = card.icon;
          return (
            <div
              key={card.id}
              className="flex flex-col rounded-2xl border border-line bg-card/50 p-4"
            >
              <span className="inline-flex h-9 w-9 items-center justify-center rounded-xl bg-paper-deep/70 text-ink-soft">
                <Icon className="h-4 w-4" />
              </span>
              <h3 className="serif mt-3 text-sm font-semibold text-ink">
                {card.title}
              </h3>
              <p className="mt-1.5 flex-1 text-[10px] leading-5 text-ink-mute">
                {card.description}
              </p>
              <Button
                variant="outline"
                size="sm"
                className="mt-3 w-full"
                onClick={() => {
                  if (card.id === "world") setWorldOpen(true);
                  else if (card.id === "characters") setCharactersOpen(true);
                  else setOutlineOpen(true);
                }}
                disabled={!hasKey}
              >
                <Sparkles className="h-3.5 w-3.5 text-gold" />
                开始生成
              </Button>
            </div>
          );
        })}
      </div>

      {!hasKey ? (
        <p className="mt-3 rounded-lg border border-gold/30 bg-gold-wash/55 px-3 py-2 text-[10px] text-[#6f5728]">
          还没有配置模型。先在「设置」里填写 API Key，才能使用批量生成。
        </p>
      ) : null}

      <GenerateEntriesModal
        open={worldOpen}
        onClose={() => setWorldOpen(false)}
        projectId={projectId}
        kind="world"
        hasKey={hasKey}
        onApplied={onChanged}
      />
      <GenerateEntriesModal
        open={charactersOpen}
        onClose={() => setCharactersOpen(false)}
        projectId={projectId}
        kind="characters"
        hasKey={hasKey}
        onApplied={onChanged}
      />
      <GenerateOutlineModal
        open={outlineOpen}
        onClose={() => setOutlineOpen(false)}
        projectId={projectId}
        hasKey={hasKey}
        hasContent={hasContent}
        onApplied={onChanged}
      />
    </div>
  );
}
