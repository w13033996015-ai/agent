import type { Metadata } from "next";
import "./globals.css";
import { AppHeader } from "@/components/app-header";
import { ToastProvider } from "@/components/ui/toast";

export const metadata: Metadata = {
  title: "Noval Studio · 小说创作台",
  description:
    "与 AI 一起，把故事写到更远。世界观、角色、大纲、分章写作与长期记忆，一站式小说创作空间。",
};

export default function RootLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="zh-CN">
      <body className="min-h-screen">
        <ToastProvider>
          <div className="relative z-10 flex min-h-screen flex-col">
            <AppHeader />
            <main className="flex-1">{children}</main>
          </div>
        </ToastProvider>
      </body>
    </html>
  );
}
