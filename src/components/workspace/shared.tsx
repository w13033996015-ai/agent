"use client";

import { Badge } from "@/components/ui";
import { ChapterStatus, CHAPTER_STATUS_LABEL } from "@/lib/types";
import { cn } from "@/lib/utils";
import type { ReactNode } from "react";

export function StatusBadge({
  status,
  className,
}: {
  status: ChapterStatus;
  className?: string;
}) {
  const tone =
    status === "done" ? "jade" : status === "drafting" ? "gold" : "neutral";
  return (
    <Badge tone={tone} className={className}>
      {CHAPTER_STATUS_LABEL[status]}
    </Badge>
  );
}

export function SectionTitle({
  eyebrow,
  title,
  description,
  action,
}: {
  eyebrow?: string;
  title: string;
  description?: string;
  action?: ReactNode;
}) {
  return (
    <div className="mb-4 flex flex-wrap items-end justify-between gap-3">
      <div>
        {eyebrow ? (
          <p className="mb-1 text-[10px] font-semibold tracking-[0.22em] text-cinnabar">
            {eyebrow}
          </p>
        ) : null}
        <h2 className="serif text-xl font-semibold tracking-wide text-ink">
          {title}
        </h2>
        {description ? (
          <p className="mt-1 text-xs leading-5 text-ink-mute">{description}</p>
        ) : null}
      </div>
      {action ? (
        <div className="flex w-full flex-wrap items-center gap-2 sm:w-auto">
          {action}
        </div>
      ) : null}
    </div>
  );
}

export function Metric({
  label,
  value,
  suffix,
  hint,
  className,
}: {
  label: string;
  value: ReactNode;
  suffix?: string;
  hint?: string;
  className?: string;
}) {
  return (
    <div className={cn("card px-4 py-3.5", className)}>
      <p className="text-[10px] tracking-[0.16em] text-ink-mute">{label}</p>
      <p className="mt-1.5 flex items-baseline gap-1">
        <span className="serif text-2xl font-semibold text-ink">{value}</span>
        {suffix ? (
          <span className="text-[10px] text-ink-mute">{suffix}</span>
        ) : null}
      </p>
      {hint ? <p className="mt-0.5 text-[10px] text-ink-mute">{hint}</p> : null}
    </div>
  );
}
