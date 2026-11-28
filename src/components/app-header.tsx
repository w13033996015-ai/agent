"use client";

import { cn } from "@/lib/utils";
import { Feather, Library, Settings2 } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";

export function AppHeader() {
  const pathname = usePathname();
  const isSettings = pathname?.startsWith("/settings");

  return (
    <header className="sticky top-0 z-40 border-b border-line/80 bg-paper/82 backdrop-blur-md">
      <div className="mx-auto flex h-16 w-full max-w-[1440px] items-center gap-6 px-4 sm:px-6 lg:px-10">
        <Link href="/" className="group flex items-center gap-3">
          <span className="seal h-9 w-9 text-lg font-bold">墨</span>
          <span className="flex flex-col leading-none">
            <span className="text-[13px] font-semibold tracking-[0.24em] text-ink">
              NOVAL STUDIO
            </span>
            <span className="mt-1 text-[10px] tracking-[0.32em] text-ink-mute">
              小说创作台
            </span>
          </span>
        </Link>

        <nav className="ml-2 hidden items-center gap-1 sm:flex">
          <Link
            href="/"
            className={cn(
              "inline-flex h-9 items-center gap-1.5 rounded-lg px-3 text-xs font-medium transition",
              pathname === "/"
                ? "bg-ink/6 text-ink"
                : "text-ink-soft hover:bg-ink/4 hover:text-ink"
            )}
          >
            <Library className="h-3.5 w-3.5" />
            我的书架
          </Link>
          <Link
            href="/settings"
            className={cn(
              "inline-flex h-9 items-center gap-1.5 rounded-lg px-3 text-xs font-medium transition",
              isSettings
                ? "bg-ink/6 text-ink"
                : "text-ink-soft hover:bg-ink/4 hover:text-ink"
            )}
          >
            <Settings2 className="h-3.5 w-3.5" />
            模型设置
          </Link>
        </nav>

        <div className="ml-auto flex items-center gap-3">
          <span className="hidden text-[10px] tracking-[0.22em] text-ink-mute md:block">
            一纸一世界 · 一笔一浮生
          </span>
          <Link
            href="/settings"
            aria-label="模型设置"
            className="inline-flex h-9 w-9 items-center justify-center rounded-lg text-ink-soft transition hover:bg-ink/5 hover:text-ink sm:hidden"
          >
            <Settings2 className="h-4 w-4" />
          </Link>
          <Link
            href="/?new=1"
            className="inline-flex h-9 items-center gap-1.5 rounded-[10px] bg-ink px-3.5 text-xs font-medium text-paper transition hover:bg-[#3a322a]"
          >
            <Feather className="h-3.5 w-3.5" />
            新作品
          </Link>
        </div>
      </div>
    </header>
  );
}
