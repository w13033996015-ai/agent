"use client";

import { cn } from "@/lib/utils";
import { X } from "lucide-react";
import { useEffect, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";

type ButtonVariant =
  | "primary"
  | "secondary"
  | "ghost"
  | "outline"
  | "danger"
  | "seal";

const variants: Record<ButtonVariant, string> = {
  primary:
    "bg-ink text-paper hover:bg-[#3a322a] shadow-[0_8px_20px_-12px_rgba(36,31,25,0.8)]",
  secondary:
    "bg-card text-ink border border-line hover:border-[#cbbda6] hover:bg-[#fffdf8]",
  outline:
    "bg-transparent text-ink border border-line hover:bg-card hover:border-[#cbbda6]",
  ghost: "bg-transparent text-ink-soft hover:bg-[rgba(36,31,25,0.05)] hover:text-ink",
  danger: "bg-cinnabar text-white hover:bg-cinnabar-dark",
  seal: "bg-cinnabar text-[#fbeee4] hover:bg-cinnabar-dark",
};

const sizes = {
  sm: "h-8 px-3 text-xs gap-1.5 rounded-lg max-sm:h-9",
  md: "h-9.5 px-4 text-sm gap-2 rounded-[10px]",
  lg: "h-11 px-5 text-sm gap-2 rounded-xl",
  icon: "h-8 w-8 rounded-lg max-sm:h-9 max-sm:w-9",
} as const;

type ButtonProps = React.ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: ButtonVariant;
  size?: keyof typeof sizes;
  loading?: boolean;
};

export function Button({
  className,
  variant = "secondary",
  size = "md",
  loading,
  disabled,
  children,
  ...props
}: ButtonProps) {
  return (
    <button
      className={cn(
        "inline-flex shrink-0 cursor-pointer items-center justify-center font-medium transition-all duration-150 select-none",
        "disabled:cursor-not-allowed disabled:opacity-45 disabled:shadow-none",
        "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-cinnabar/50",
        variants[variant],
        sizes[size],
        className
      )}
      disabled={disabled || loading}
      {...props}
    >
      {loading ? <Spinner className="h-3.5 w-3.5" /> : null}
      {children}
    </button>
  );
}

export function Spinner({ className }: { className?: string }) {
  return (
    <svg
      className={cn("animate-spin", className)}
      viewBox="0 0 24 24"
      fill="none"
      aria-hidden="true"
    >
      <circle
        cx="12"
        cy="12"
        r="9"
        stroke="currentColor"
        strokeWidth="2.5"
        opacity="0.25"
      />
      <path
        d="M21 12a9 9 0 0 0-9-9"
        stroke="currentColor"
        strokeWidth="2.5"
        strokeLinecap="round"
      />
    </svg>
  );
}

type BadgeTone = "neutral" | "red" | "gold" | "jade" | "ink";

export function Badge({
  children,
  tone = "neutral",
  className,
}: {
  children: ReactNode;
  tone?: BadgeTone;
  className?: string;
}) {
  const tones: Record<BadgeTone, string> = {
    neutral: "bg-[#efe7d8] text-ink-soft",
    red: "bg-cinnabar-wash text-cinnabar-dark",
    gold: "bg-gold-wash text-[#7c622f]",
    jade: "bg-jade-wash text-jade",
    ink: "bg-ink/8 text-ink-soft",
  };
  return (
    <span
      className={cn(
        "inline-flex h-5.5 items-center rounded-md px-2 text-[11px] font-medium tracking-wide",
        tones[tone],
        className
      )}
    >
      {children}
    </span>
  );
}

export function Modal({
  open,
  onClose,
  title,
  description,
  children,
  footer,
  size = "md",
}: {
  open: boolean;
  onClose: () => void;
  title?: ReactNode;
  description?: ReactNode;
  children: ReactNode;
  footer?: ReactNode;
  size?: "sm" | "md" | "lg" | "xl";
}) {
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    setMounted(true);
  }, []);

  useEffect(() => {
    if (!open) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    document.addEventListener("keydown", onKey);
    const previous = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = previous;
    };
  }, [open, onClose]);

  if (!open || !mounted) return null;

  const widths = {
    sm: "max-w-sm",
    md: "max-w-lg",
    lg: "max-w-2xl",
    xl: "max-w-4xl",
  };

  return createPortal(
    <div className="fixed inset-0 z-[80] flex items-end justify-center p-0 sm:items-center sm:p-6">
      <div
        className="absolute inset-0 bg-[#1c1712]/45 backdrop-blur-[3px] animate-fade-in"
        onClick={onClose}
        aria-hidden="true"
      />
      <div
        role="dialog"
        aria-modal="true"
        className={cn(
          "relative z-10 flex max-h-[96dvh] w-full flex-col overflow-hidden rounded-t-2xl border border-line bg-[#faf6ec] shadow-[0_40px_90px_-40px_rgba(28,23,18,0.6)] animate-fade-up sm:max-h-[92dvh] sm:rounded-2xl",
          widths[size]
        )}
      >
        <div className="flex shrink-0 items-start justify-between gap-4 border-b border-line-soft px-4 py-3.5 sm:px-6 sm:py-4">
          <div>
            {title ? (
              <h2 className="serif text-lg font-semibold tracking-wide text-ink">
                {title}
              </h2>
            ) : null}
            {description ? (
              <p className="mt-1 text-xs leading-relaxed text-ink-mute">
                {description}
              </p>
            ) : null}
          </div>
          <button
            onClick={onClose}
            aria-label="关闭"
            className="mt-0.5 inline-flex h-9 w-9 shrink-0 cursor-pointer items-center justify-center rounded-lg text-ink-mute transition hover:bg-ink/5 hover:text-ink sm:h-7 sm:w-7 sm:rounded-md"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
        <div className="min-h-0 flex-1 overflow-y-auto px-4 py-4 sm:px-6 sm:py-5">
          {children}
        </div>
        {footer ? (
          <div className="flex shrink-0 flex-wrap items-center justify-end gap-2 border-t border-line-soft bg-[#f7f1e5]/60 px-4 py-3.5 sm:px-6 max-sm:flex-col-reverse max-sm:items-stretch max-sm:justify-stretch">
            {footer}
          </div>
        ) : null}
      </div>
    </div>,
    document.body
  );
}

export function EmptyState({
  icon,
  title,
  description,
  action,
  className,
}: {
  icon?: ReactNode;
  title: string;
  description?: string;
  action?: ReactNode;
  className?: string;
}) {
  return (
    <div
      className={cn(
        "flex flex-col items-center justify-center rounded-2xl border border-dashed border-line px-6 py-14 text-center",
        className
      )}
    >
      {icon ? (
        <div className="mb-4 inline-flex h-12 w-12 items-center justify-center rounded-xl bg-card-deep text-ink-mute">
          {icon}
        </div>
      ) : null}
      <h3 className="serif text-base font-semibold text-ink">{title}</h3>
      {description ? (
        <p className="mt-2 max-w-sm text-xs leading-relaxed text-ink-mute">
          {description}
        </p>
      ) : null}
      {action ? <div className="mt-5">{action}</div> : null}
    </div>
  );
}

export function ConfirmDialog({
  open,
  onClose,
  onConfirm,
  title,
  description,
  note,
  confirmText = "确认删除",
  loading,
}: {
  open: boolean;
  onClose: () => void;
  onConfirm: () => void;
  title: string;
  description?: string;
  note?: string;
  confirmText?: string;
  loading?: boolean;
}) {
  return (
    <Modal
      open={open}
      onClose={onClose}
      title={title}
      description={description}
      size="sm"
      footer={
        <>
          <Button variant="ghost" size="sm" onClick={onClose}>
            取消
          </Button>
          <Button
            variant="danger"
            size="sm"
            onClick={onConfirm}
            loading={loading}
          >
            {confirmText}
          </Button>
        </>
      }
    >
      <p className="text-sm leading-relaxed text-ink-soft">
        {note || "此操作不可撤销，请确认后继续。"}
      </p>
    </Modal>
  );
}
