import { SettingsForm } from "@/components/settings/settings-form";
import { getAIConfig } from "@/lib/db";

export const dynamic = "force-dynamic";

export default function SettingsPage() {
  const config = getAIConfig();
  return (
    <div className="mx-auto w-full max-w-5xl px-4 py-12 sm:px-6 lg:px-10">
      <div className="mb-9">
        <div className="mb-4 flex items-center gap-3">
          <span className="h-px w-8 bg-cinnabar/60" />
          <span className="text-[10px] font-semibold tracking-[0.3em] text-cinnabar">
            写作引擎
          </span>
        </div>
        <h1 className="serif text-3xl font-semibold tracking-wide text-ink sm:text-4xl">
          模型与接口
        </h1>
        <p className="mt-3 max-w-2xl text-sm leading-7 text-ink-soft">
          Noval Studio 通过 OpenAI 兼容接口调用大模型。推荐使用 DeepSeek，
          中文文笔稳定、长上下文便宜；也可以接入你已有的任意兼容服务。
        </p>
      </div>
      <SettingsForm initial={config} />
    </div>
  );
}
