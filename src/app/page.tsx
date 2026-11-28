import { CreateProject } from "@/components/dashboard/create-project";
import { ProjectCard } from "@/components/dashboard/project-card";
import { listProjects } from "@/lib/db";
import { formatWords } from "@/lib/utils";
import { BookOpen, Feather, Plus, Sparkles } from "lucide-react";
import Link from "next/link";

export const dynamic = "force-dynamic";

export default async function HomePage({
  searchParams,
}: {
  searchParams: Promise<{ new?: string }>;
}) {
  const projects = listProjects();
  const params = await searchParams;
  const totalWords = projects.reduce((sum, p) => sum + p.wordCount, 0);
  const totalChapters = projects.reduce((sum, p) => sum + p.chapterCount, 0);
  const doneChapters = projects.reduce((sum, p) => sum + p.doneCount, 0);

  return (
    <div className="mx-auto w-full max-w-[1440px] px-4 pb-24 sm:px-6 lg:px-10">
      <section className="grid items-center gap-10 pt-12 pb-12 lg:grid-cols-[1.35fr_0.85fr] lg:gap-16 lg:pt-20">
        <div className="animate-fade-up">
          <div className="mb-5 flex items-center gap-3">
            <span className="h-px w-8 bg-cinnabar/60" />
            <span className="text-[10px] font-semibold tracking-[0.32em] text-cinnabar">
              写作，是一场漫长的造梦
            </span>
          </div>
          <h1 className="serif text-[2.6rem] leading-[1.2] font-semibold tracking-tight text-ink sm:text-6xl">
            把故事，
            <br />
            写到
            <span className="relative mx-1 inline-block text-cinnabar">
              更远
              <svg
                className="absolute -bottom-1.5 left-0 h-2.5 w-full text-cinnabar/25"
                viewBox="0 0 100 10"
                preserveAspectRatio="none"
                aria-hidden="true"
              >
                <path
                  d="M2 7C22 3 38 8 55 5s30-3 43 1"
                  stroke="currentColor"
                  strokeWidth="3"
                  fill="none"
                  strokeLinecap="round"
                />
              </svg>
            </span>
            的地方。
          </h1>
          <p className="mt-6 max-w-xl text-sm leading-7 text-ink-soft">
            从一句设定到一整部作品。让 AI
            记住你的世界、人物与伏笔，陪你完成设定、大纲与每一章的落笔。
          </p>

          <div className="mt-8 flex flex-wrap items-center gap-3">
            <CreateProject
              autoOpen={params.new === "1"}
              button={
                <button className="inline-flex h-11 cursor-pointer items-center gap-2 rounded-xl bg-cinnabar px-5 text-sm font-medium text-[#fbeee4] shadow-[0_16px_32px_-16px_rgba(176,67,46,0.7)] transition hover:bg-cinnabar-dark">
                  <Feather className="h-4 w-4" />
                  开始一部新作品
                </button>
              }
            />
            <Link
              href="/settings"
              className="inline-flex h-11 items-center gap-2 rounded-xl border border-line bg-card/60 px-4 text-sm text-ink-soft transition hover:border-[#cbbda6] hover:text-ink"
            >
              <Sparkles className="h-4 w-4 text-gold" />
              先配置写作模型
            </Link>
          </div>

          <div className="mt-10 flex flex-wrap items-center gap-x-8 gap-y-4">
            <Stat label="在写作品" value={`${projects.length}`} unit="部" />
            <span className="hidden h-6 w-px bg-line sm:block" />
            <Stat label="累计字数" value={formatWords(totalWords)} unit="字" />
            <span className="hidden h-6 w-px bg-line sm:block" />
            <Stat
              label="完稿章节"
              value={`${doneChapters}`}
              unit={`/ ${totalChapters} 章`}
            />
          </div>
        </div>

        <div className="relative hidden lg:block">
          <div className="absolute -top-10 right-8 h-40 w-40 rounded-full bg-cinnabar/[0.055] blur-2xl" />
          <div className="card relative overflow-hidden p-8">
            <div className="pointer-events-none absolute -top-16 -right-16 h-56 w-56 rounded-full border border-gold/20" />
            <div className="pointer-events-none absolute -top-8 -right-8 h-40 w-40 rounded-full border border-gold/15" />
            <div className="flex items-center justify-between">
              <span className="text-[10px] tracking-[0.3em] text-ink-mute">
                今日 · 写作札记
              </span>
              <span className="seal h-7 w-7 rotate-3 text-xs">启</span>
            </div>
            <blockquote className="serif mt-9 text-[1.7rem] leading-[1.75] tracking-wide text-ink">
              操千曲而后晓声，
              <br />
              观千剑而后识器。
            </blockquote>
            <div className="mt-8 flex items-end justify-between">
              <span className="text-xs text-ink-mute">《文心雕龙 · 知音》</span>
              <BookOpen className="h-5 w-5 text-gold/60" />
            </div>
            <div className="mt-7 border-t border-line-soft pt-5">
              <p className="text-[11px] leading-relaxed text-ink-mute">
                故事不怕慢，怕的是停在原地。
                <br />
                今天，哪怕只写三百字。
              </p>
            </div>
          </div>
        </div>
      </section>

      <section className="pt-4">
        <div className="mb-5 flex items-end justify-between">
          <div>
            <h2 className="serif text-xl font-semibold tracking-wide text-ink">
              我的书架
            </h2>
            <p className="mt-1 text-xs text-ink-mute">
              {projects.length
                ? `共 ${projects.length} 部作品，最近更新在前`
                : "还没有作品，从一个念头开始吧"}
            </p>
          </div>
          <span className="hidden text-[11px] text-ink-mute sm:block">
            每一部未完成的故事，都在等你回来
          </span>
        </div>

        {projects.length ? (
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3">
            {projects.map((project, index) => (
              <ProjectCard
                key={project.id}
                project={project}
                index={index}
              />
            ))}
            <CreateProject
              button={
                <button className="group flex min-h-[220px] cursor-pointer flex-col items-center justify-center gap-3 rounded-2xl border border-dashed border-line bg-card/30 p-6 text-center transition hover:border-cinnabar/35 hover:bg-card/70">
                  <span className="inline-flex h-11 w-11 items-center justify-center rounded-full border border-line bg-card text-ink-mute transition group-hover:border-cinnabar/30 group-hover:text-cinnabar">
                    <Plus className="h-5 w-5" />
                  </span>
                  <span className="serif text-sm font-medium text-ink-soft group-hover:text-ink">
                    开启另一段旅程
                  </span>
                  <span className="text-[11px] text-ink-mute">
                    新作品 · 空白稿纸
                  </span>
                </button>
              }
            />
          </div>
        ) : (
          <div className="card flex flex-col items-center justify-center px-6 py-16 text-center">
            <span className="mb-5 inline-flex h-14 w-14 items-center justify-center rounded-2xl bg-cinnabar-wash text-cinnabar">
              <Feather className="h-6 w-6" />
            </span>
            <h3 className="serif text-lg font-semibold text-ink">
              稿纸已铺好，只差一个名字
            </h3>
            <p className="mt-2 max-w-sm text-xs leading-relaxed text-ink-mute">
              给故事起一个名字，剩下的交给灵感与 AI——
              设定、人物、大纲、章节，都可以慢慢长出来。
            </p>
            <div className="mt-6">
              <CreateProject
                autoOpen={params.new === "1"}
                button={
                  <button className="inline-flex h-10 cursor-pointer items-center gap-2 rounded-xl bg-cinnabar px-4 text-sm font-medium text-[#fbeee4] transition hover:bg-cinnabar-dark">
                    <Plus className="h-4 w-4" />
                    创建第一部作品
                  </button>
                }
              />
            </div>
          </div>
        )}
      </section>

      <footer className="mt-20 flex flex-col items-center gap-2 border-t border-line/60 pt-8 text-center">
        <span className="seal h-6 w-6 text-[10px]">墨</span>
        <p className="serif text-[11px] tracking-[0.2em] text-ink-mute">
          NOVAL STUDIO · 让每个故事都有归处
        </p>
      </footer>
    </div>
  );
}

function Stat({
  label,
  value,
  unit,
}: {
  label: string;
  value: string;
  unit: string;
}) {
  return (
    <div>
      <p className="text-[10px] tracking-[0.18em] text-ink-mute">{label}</p>
      <p className="mt-1.5 flex items-baseline gap-1.5">
        <span className="serif text-2xl font-semibold text-ink">{value}</span>
        <span className="text-[11px] text-ink-mute">{unit}</span>
      </p>
    </div>
  );
}
