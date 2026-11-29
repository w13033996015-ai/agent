"use client";

import { Button } from "@/components/ui";
import { useToast } from "@/components/ui/toast";
import { cn } from "@/lib/utils";
import {
  AIConfig,
  PROVIDER_PRESETS,
} from "@/lib/types";
import {
  BadgeCheck,
  CircleAlert,
  Eye,
  EyeOff,
  KeyRound,
  PlugZap,
  ShieldCheck,
  SlidersHorizontal,
} from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";

export function SettingsForm({ initial }: { initial: AIConfig }) {
  const [form, setForm] = useState<AIConfig>(initial);
  const [showKey, setShowKey] = useState(false);
  const [saving, setSaving] = useState(false);
  const [testing, setTesting] = useState(false);
  const [testResult, setTestResult] = useState<
    { ok: boolean; message: string } | null
  >(null);
  const { toast } = useToast();
  const router = useRouter();

  const preset =
    PROVIDER_PRESETS.find((p) => p.id === form.provider) ||
    PROVIDER_PRESETS[PROVIDER_PRESETS.length - 1];
  const isGo = form.provider === "opencode-go";

  function update<K extends keyof AIConfig>(key: K, value: AIConfig[K]) {
    setForm((prev) => ({ ...prev, [key]: value }));
    if (
      key === "apiKey" ||
      key === "baseURL" ||
      key === "model" ||
      key === "reviewModel"
    ) {
      setTestResult(null);
    }
  }

  function chooseProvider(id: string) {
    const next = PROVIDER_PRESETS.find((p) => p.id === id);
    if (!next) return;
    setForm((prev) => ({
      ...prev,
      provider: id,
      baseURL: next.baseURL || prev.baseURL,
      model: next.models[0] || prev.model,
      reviewModel: "",
    }));
    setTestResult(null);
  }

  async function save() {
    setSaving(true);
    try {
      const res = await fetch("/api/settings", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(form),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "保存失败");
      toast("模型设置已保存到本机。");
      router.refresh();
    } catch (err) {
      toast(err instanceof Error ? err.message : "保存失败", "error");
    } finally {
      setSaving(false);
    }
  }

  async function test() {
    setTesting(true);
    setTestResult(null);
    try {
      const res = await fetch("/api/settings/test", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(form),
      });
      const data = await res.json();
      if (data.ok) {
        setTestResult({
          ok: true,
          message: `连接成功 · ${data.model} · ${data.latency}ms`,
        });
        toast("模型连接正常。");
      } else {
        setTestResult({ ok: false, message: data.error || "连接失败" });
      }
    } catch {
      setTestResult({ ok: false, message: "无法连接本地服务，请重试。" });
    } finally {
      setTesting(false);
    }
  }

  const ready = Boolean(form.apiKey && form.baseURL && form.model);

  return (
    <div className="grid gap-6 lg:grid-cols-[1fr_300px]">
      <div className="space-y-5">
        <section className="card p-5 sm:p-6">
          <div className="mb-4 flex items-center gap-2">
            <span className="inline-flex h-7 w-7 items-center justify-center rounded-lg bg-ink/6 text-ink-soft">
              <SlidersHorizontal className="h-3.5 w-3.5" />
            </span>
            <h2 className="serif text-base font-semibold text-ink">
              选择服务商
            </h2>
          </div>
          <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
            {PROVIDER_PRESETS.map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => chooseProvider(item.id)}
                className={cn(
                  "cursor-pointer rounded-xl border px-3.5 py-3 text-left transition",
                  form.provider === item.id
                    ? "border-cinnabar/35 bg-cinnabar-wash/70 shadow-[inset_0_0_0_1px_rgba(176,67,46,0.08)]"
                    : "border-line bg-card hover:border-[#cbbda6]"
                )}
              >
                <div className="flex items-center justify-between">
                  <span
                    className={cn(
                      "text-xs font-semibold",
                      form.provider === item.id
                        ? "text-cinnabar-dark"
                        : "text-ink"
                    )}
                  >
                    {item.name}
                  </span>
                  {form.provider === item.id ? (
                    <BadgeCheck className="h-3.5 w-3.5 text-cinnabar" />
                  ) : null}
                </div>
                <p
                  className="mt-1 truncate text-[10px] leading-4 text-ink-mute"
                  title={item.baseURL || "自定义兼容接口"}
                >
                  {item.baseURL || "自定义兼容接口"}
                </p>
              </button>
            ))}
          </div>
        </section>

        <section className="card p-5 sm:p-6">
          <div className="mb-5 flex items-center gap-2">
            <span className="inline-flex h-7 w-7 items-center justify-center rounded-lg bg-ink/6 text-ink-soft">
              <KeyRound className="h-3.5 w-3.5" />
            </span>
            <h2 className="serif text-base font-semibold text-ink">接口配置</h2>
          </div>

          <div className="space-y-4">
            {isGo ? (
              <div className="rounded-xl border border-gold/30 bg-gold-wash/55 p-3.5">
                <p className="flex items-center gap-1.5 text-[11px] font-semibold text-[#6f5728]">
                  <KeyRound className="h-3.5 w-3.5" />
                  OpenCode Go 接入说明
                </p>
                <ol className="mt-2 space-y-1 pl-4 text-[10px] leading-5 text-ink-soft [list-style:decimal]">
                  <li>
                    在 OpenCode Console 订阅 Go，并创建 Personal API Key（
                    <code className="font-mono">oc_sk_...</code>）。
                  </li>
                  <li>
                    Console → Settings → Privacy → Regions，把 DeepSeek V4.1
                    Flash 设为 <strong>Global</strong>。
                  </li>
                  <li>
                    本应用会自动附加 OpenCode Go 要求的{" "}
                    <code className="font-mono">x-opencode-session</code> 与
                    <code className="ml-1 font-mono">NovalStudio</code> User-Agent。
                  </li>
                </ol>
                <div className="mt-2 flex flex-wrap items-center gap-3">
                  <a
                    href="https://opencode.ai/console/go"
                    target="_blank"
                    rel="noreferrer"
                    className="text-[10px] font-medium text-[#7c622f] underline decoration-gold/40 underline-offset-4 hover:decoration-gold"
                  >
                    打开 OpenCode Console
                  </a>
                  <span className="text-[9px] leading-4 text-ink-mute">
                    Go 官方定位为编码 Agent 流量，个人创作可用，不建议作为公开产品后端。
                  </span>
                </div>
              </div>
            ) : null}

            <div>
              <label className="label" htmlFor="base-url">
                Base URL
              </label>
              <input
                id="base-url"
                value={form.baseURL}
                onChange={(e) => update("baseURL", e.target.value)}
                placeholder="https://api.deepseek.com"
                className="field font-mono !text-xs"
              />
              <p className="mt-1.5 text-[10px] text-ink-mute">{preset.hint}</p>
            </div>

            <div>
              <label className="label" htmlFor="api-key">
                API Key
              </label>
              <div className="relative">
                <input
                  id="api-key"
                  type={showKey ? "text" : "password"}
                  value={form.apiKey}
                  onChange={(e) => update("apiKey", e.target.value)}
                  placeholder={isGo ? "oc_sk_..." : "sk-..."}
                  autoComplete="off"
                  className="field pr-10 font-mono !text-xs"
                />
                <button
                  type="button"
                  onClick={() => setShowKey((v) => !v)}
                  aria-label={showKey ? "隐藏 API Key" : "显示 API Key"}
                  className="absolute top-1/2 right-2 inline-flex h-6 w-6 -translate-y-1/2 cursor-pointer items-center justify-center rounded text-ink-mute hover:bg-ink/5 hover:text-ink"
                >
                  {showKey ? (
                    <EyeOff className="h-3.5 w-3.5" />
                  ) : (
                    <Eye className="h-3.5 w-3.5" />
                  )}
                </button>
              </div>
            </div>

            <div>
              <label className="label" htmlFor="model">
                模型名称
              </label>
              <input
                id="model"
                value={form.model}
                onChange={(e) => update("model", e.target.value)}
                placeholder="deepseek-chat"
                list="model-suggestions"
                className="field font-mono !text-xs"
              />
              <datalist id="model-suggestions">
                {preset.models.map((model) => (
                  <option key={model} value={model} />
                ))}
              </datalist>
            </div>

            <div>
              <label className="label" htmlFor="review-model">
                审稿模型 · 可选
              </label>
              <input
                id="review-model"
                value={form.reviewModel}
                onChange={(e) => update("reviewModel", e.target.value)}
                placeholder={form.model || "留空则沿用写作模型"}
                list="model-suggestions"
                className="field font-mono !text-xs"
              />
              <p className="mt-1.5 text-[10px] leading-5 text-ink-mute">
                用于连续性审稿、全书体检、确认事实提取、改动影响检查与自动写作审稿。
                可以填同网关下更稳的模型；留空则使用写作模型。
              </p>
            </div>

            <label className="flex cursor-pointer items-start gap-2 rounded-xl border border-line bg-card/50 px-3 py-2.5">
              <input
                type="checkbox"
                checked={form.reviewThinking}
                onChange={(e) => update("reviewThinking", e.target.checked)}
                className="mt-0.5 h-3.5 w-3.5 accent-cinnabar"
              />
              <span>
                <span className="block text-[11px] font-medium text-ink">
                  允许审稿模型深度思考
                </span>
                <span className="mt-0.5 block text-[10px] leading-5 text-ink-mute">
                  默认关闭，审稿更快、更省 token，结构化 JSON 更稳定。
                  开启后可能提升复杂矛盾的发现率，但推理模型容易把输出预算耗尽。
                  仅对 OpenCode Go 生效。
                </span>
              </span>
            </label>

            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label className="label" htmlFor="temperature">
                  创意温度 · {form.temperature.toFixed(2)}
                </label>
                <input
                  id="temperature"
                  type="range"
                  min={0}
                  max={2}
                  step={0.05}
                  value={form.temperature}
                  onChange={(e) =>
                    update("temperature", Number(e.target.value))
                  }
                  className="mt-2 h-1.5 w-full cursor-pointer appearance-none rounded-full bg-paper-deep accent-cinnabar"
                />
                <div className="mt-1 flex justify-between text-[9px] text-ink-mute">
                  <span>严谨</span>
                  <span>奔放</span>
                </div>
              </div>
              <div>
                <label className="label" htmlFor="max-tokens">
                  单次最大输出 Tokens
                </label>
                <input
                  id="max-tokens"
                  type="number"
                  min={256}
                  max={16384}
                  step={256}
                  value={form.maxTokens}
                  onChange={(e) =>
                    update("maxTokens", Number(e.target.value))
                  }
                  className="field font-mono !text-xs"
                />
                <p className="mt-1 text-[10px] text-ink-mute">
                  写 3000 字章节建议 4096 以上。
                </p>
              </div>
            </div>
          </div>

          <div className="mt-6 flex flex-wrap items-center gap-2 border-t border-line-soft pt-4">
            <Button onClick={save} loading={saving} variant="seal" size="sm">
              保存设置
            </Button>
            <Button
              onClick={test}
              loading={testing}
              variant="outline"
              size="sm"
            >
              {!testing && <PlugZap className="h-3.5 w-3.5" />}
              测试连接
            </Button>
            {testResult ? (
              <span
                className={cn(
                  "inline-flex items-center gap-1.5 rounded-md px-2 py-1 text-[11px]",
                  testResult.ok
                    ? "bg-jade-wash text-jade"
                    : "bg-cinnabar-wash text-cinnabar-dark"
                )}
              >
                {testResult.ok ? (
                  <BadgeCheck className="h-3.5 w-3.5" />
                ) : (
                  <CircleAlert className="h-3.5 w-3.5" />
                )}
                {testResult.message}
              </span>
            ) : null}
          </div>
        </section>
      </div>

      <aside className="space-y-4">
        <div className="card p-5">
          <div className="flex items-center gap-2">
            <span
              className={cn(
                "h-2 w-2 rounded-full",
                ready ? "bg-jade" : "bg-gold"
              )}
            />
            <span className="text-xs font-medium text-ink">
              {ready ? "写作引擎就绪" : "尚未完成配置"}
            </span>
          </div>
          <p className="mt-2 text-[11px] leading-5 text-ink-soft">
            {ready
              ? "现在可以创建作品，并使用 AI 生成世界观、角色、大纲与章节正文。"
              : "填写 API Key 与模型名称后，就可以让 AI 开始协作。"}
          </p>
          <div className="mt-4 space-y-2 border-t border-line-soft pt-4 text-[10px] leading-5 text-ink-mute">
            <p className="flex items-start gap-1.5">
              <ShieldCheck className="mt-0.5 h-3.5 w-3.5 shrink-0 text-jade" />
              Key 仅保存在本机 SQLite 数据库，不会上传到任何第三方服务器
              （只会发送给你填写的模型服务商）。
            </p>
          </div>
        </div>

        {isGo ? (
          <div className="rounded-2xl border border-gold/25 bg-gold-wash/50 p-5">
            <h3 className="serif text-sm font-semibold text-[#6f5728]">
              OpenCode Go · 使用提示
            </h3>
            <ul className="mt-3 space-y-2 text-[11px] leading-5 text-ink-soft">
              <li>· 使用 Go 订阅额度，无需再单独购买 DeepSeek API。</li>
              <li>· DeepSeek V4.1 Flash 需在 Console 隐私设置中启用 Global。</li>
              <li>· 本应用会自动附加 Go 所需的会话头与客户端标识。</li>
              <li>· 额度在 Console 查看，5 小时 / 每周 / 每月均有上限。</li>
            </ul>
            <a
              href="https://opencode.ai/console/go"
              target="_blank"
              rel="noreferrer"
              className="mt-3 inline-flex items-center gap-1 text-[11px] font-medium text-[#7c622f] underline decoration-gold/40 underline-offset-4 hover:decoration-gold"
            >
              查看 Go 额度与模型
            </a>
            <p className="mt-2 border-t border-gold/20 pt-2 text-[9px] leading-4 text-ink-mute">
              Go 面向编码 Agent 流量，个人创作可用，不建议作为公开产品后端。
            </p>
          </div>
        ) : (
          <div className="rounded-2xl border border-gold/25 bg-gold-wash/50 p-5">
            <h3 className="serif text-sm font-semibold text-[#6f5728]">
              DeepSeek 快速上手
            </h3>
            <ol className="mt-3 space-y-2 text-[11px] leading-5 text-ink-soft">
              <li>1. 前往 platform.deepseek.com 注册并创建 API Key。</li>
              <li>2. Base URL 保持 https://api.deepseek.com。</li>
              <li>3. 模型选择 deepseek-chat，温度建议 0.8–0.9。</li>
              <li>4. 点击「测试连接」确认可用后保存。</li>
            </ol>
            <a
              href="https://platform.deepseek.com/api_keys"
              target="_blank"
              rel="noreferrer"
              className="mt-3 inline-flex items-center gap-1 text-[11px] font-medium text-[#7c622f] underline decoration-gold/40 underline-offset-4 hover:decoration-gold"
            >
              打开 DeepSeek 开放平台
            </a>
          </div>
        )}

        <div className="rounded-2xl border border-line bg-card/50 p-5">
          <h3 className="serif text-sm font-semibold text-ink">写作小贴士</h3>
          <p className="mt-2 text-[11px] leading-5 text-ink-mute">
            生成 3000 字章节时，若模型频繁中途截断，可把最大输出调至 8192，
            或在章节编辑器里使用「续写」分段完成。
          </p>
        </div>
      </aside>
    </div>
  );
}
