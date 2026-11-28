import { AIConfig } from "./types";

export type ChatMessage = {
  role: "system" | "user" | "assistant";
  content: string;
};

export class AIError extends Error {
  status: number;
  constructor(message: string, status = 500) {
    super(message);
    this.status = status;
  }
}

export type AIUsage = {
  promptTokens: number;
  completionTokens: number;
  totalTokens: number;
  cost: number;
};

export type AICallResult = {
  text: string;
  usage: AIUsage;
  durationMs: number;
};

const EMPTY_USAGE: AIUsage = {
  promptTokens: 0,
  completionTokens: 0,
  totalTokens: 0,
  cost: 0,
};

function tokenCount(value: unknown): number {
  const n = typeof value === "number" ? value : Number(value);
  return Number.isFinite(n) && n > 0 ? Math.round(n) : 0;
}

function dollarAmount(value: unknown): number {
  const n = typeof value === "number" ? value : Number(value);
  return Number.isFinite(n) && n > 0 ? n : 0;
}

function readUsage(data: unknown): AIUsage {
  const usage = (data as { usage?: Record<string, unknown> } | null)?.usage;
  if (!usage) return { ...EMPTY_USAGE };
  const promptTokens = tokenCount(usage.prompt_tokens ?? usage.input_tokens);
  const completionTokens = tokenCount(
    usage.completion_tokens ?? usage.output_tokens
  );
  const totalTokens =
    tokenCount(usage.total_tokens) || promptTokens + completionTokens;
  const opencode = usage.opencode as
    | { list_cost?: unknown; allowance?: unknown }
    | undefined;
  const cost =
    dollarAmount(usage.cost) ||
    dollarAmount(usage.total_cost) ||
    dollarAmount(opencode?.list_cost);
  return { promptTokens, completionTokens, totalTokens, cost };
}

export function chatEndpoint(baseURL: string): string {
  const base = (baseURL || "").trim().replace(/\/+$/, "");
  if (!base) {
    throw new AIError("尚未配置模型接口地址，请先前往「设置」填写。", 400);
  }
  if (base.endsWith("/chat/completions")) return base;
  return `${base}/chat/completions`;
}

function isOpenCodeGateway(config: AIConfig): boolean {
  return (
    config.provider === "opencode-go" ||
    /(^|\.)opencode\.ai/i.test(config.baseURL || "")
  );
}

function sessionHeader(sessionId?: string): string {
  const base = (sessionId || "noval-studio")
    .replace(/[^a-zA-Z0-9_-]/g, "")
    .slice(0, 80);
  return base.startsWith("ses_") ? base : `ses_${base}`;
}

type FetchOptions = {
  stream?: boolean;
  json?: boolean;
  temperature?: number;
  maxTokens?: number;
  sessionId?: string;
  signal?: AbortSignal;
  disableThinking?: boolean;
};

const DEFAULT_CALL_TIMEOUT_MS = 8 * 60 * 1000;

async function buildUpstreamError(res: Response): Promise<AIError> {
  let detail = "";
  try {
    const text = await res.text();
    try {
      const json = JSON.parse(text);
      detail =
        json?.error?.message ||
        json?.message ||
        json?.error ||
        text.slice(0, 300);
    } catch {
      detail = text.slice(0, 300);
    }
  } catch {
    // ignore
  }

  const hints: Record<number, string> = {
    400: "请求参数有误，请检查模型名称与接口地址。",
    401: "API Key 无效或未填写，请在「设置」中检查。",
    403: "没有访问该模型的权限，请检查账号额度或模型权限。",
    404: "接口地址或模型不存在，请检查 Base URL 和模型名称。",
    429: "请求过于频繁或额度不足，请稍后再试。",
    500: "模型服务暂时异常，请稍后再试。",
    502: "模型服务暂时不可用，请稍后再试。",
    503: "模型服务繁忙，请稍后再试。",
  };

  const hint = hints[res.status] || "模型请求失败。";
  return new AIError(
    `${hint}${detail ? `（${String(detail).slice(0, 200)}）` : ""}`,
    res.status
  );
}

function requestBody(
  config: AIConfig,
  messages: ChatMessage[],
  opts: FetchOptions
) {
  const body: Record<string, unknown> = {
    model: config.model,
    messages,
    temperature: opts.temperature ?? config.temperature,
    max_tokens: opts.maxTokens ?? config.maxTokens,
    stream: Boolean(opts.stream),
  };
  // DeepSeek / OpenCode Go 支持 JSON 模式，能显著提升结构化输出成功率
  if (
    opts.json &&
    (config.provider === "deepseek" || config.provider === "opencode-go")
  ) {
    body.response_format = { type: "json_object" };
  }
  // OpenCode Go 的推理模型在结构化审稿任务上可能把输出预算全部耗在 reasoning 上，
  // 导致 finish_reason=length 且正文为空。审稿类调用可显式关闭 thinking。
  if (opts.disableThinking && isOpenCodeGateway(config)) {
    body.thinking = { type: "disabled" };
  }
  return body;
}

async function createFetch(
  config: AIConfig,
  messages: ChatMessage[],
  opts: FetchOptions
): Promise<Response> {
  if (!config.apiKey) {
    throw new AIError("尚未填写 API Key，请先前往「设置」配置模型。", 400);
  }

  const headers: Record<string, string> = {
    "Content-Type": "application/json",
    Authorization: `Bearer ${config.apiKey}`,
    // OpenCode Go 要求客户端标识自己，而不是使用通用 SDK / HTTP 库的 UA
    "User-Agent": "NovalStudio/1.0",
  };
  if (isOpenCodeGateway(config)) {
    // Go 要求每个会话使用稳定的 session id，便于路由与 prompt 缓存
    headers["x-opencode-session"] = sessionHeader(opts.sessionId);
  }

  let res: Response;
  try {
    res = await fetch(chatEndpoint(config.baseURL), {
      method: "POST",
      headers,
      body: JSON.stringify(requestBody(config, messages, opts)),
      signal: opts.signal,
    });
  } catch (error) {
    if (opts.signal?.aborted) throw error;
    throw new AIError(
      "无法连接模型接口，请检查网络、Base URL 是否正确。",
      502
    );
  }
  if (!res.ok) {
    const error = await buildUpstreamError(res);
    if (isOpenCodeGateway(config)) {
      const note =
        res.status === 401
          ? "OpenCode Go：请确认 API Key 有效，且属于已订阅 Go 的 workspace。"
          : res.status === 403
            ? "OpenCode Go：请确认订阅有效；DeepSeek V4.1 Flash 需在 Console 隐私设置中将区域设为 Global。"
            : res.status === 429
              ? "OpenCode Go：额度可能已用完，或触发了 5 小时 / 每周限额。"
              : "";
      if (note) error.message = `${error.message}（${note}）`;
    }
    throw error;
  }
  return res;
}

export async function chatOnce(
  config: AIConfig,
  messages: ChatMessage[],
  opts: {
    json?: boolean;
    temperature?: number;
    maxTokens?: number;
    sessionId?: string;
  } = {}
): Promise<string> {
  const result = await chatOnceDetailed(config, messages, opts);
  return result.text;
}

export async function chatOnceDetailed(
  config: AIConfig,
  messages: ChatMessage[],
  opts: {
    json?: boolean;
    temperature?: number;
    maxTokens?: number;
    sessionId?: string;
    timeoutMs?: number;
    disableThinking?: boolean;
  } = {}
): Promise<AICallResult> {
  const startedAt = Date.now();
  const controller = new AbortController();
  const timeout = setTimeout(
    () => controller.abort(),
    opts.timeoutMs ?? DEFAULT_CALL_TIMEOUT_MS
  );
  try {
    const res = await createFetch(config, messages, {
      ...opts,
      signal: controller.signal,
    });
    let json: unknown;
    try {
      json = await res.json();
    } catch {
      if (controller.signal.aborted) {
        throw new AIError(
          "模型请求超时，任务已停止。可稍后重试，或在设置中换用更快的审稿模型。",
          504
        );
      }
      throw new AIError("模型返回了无法解析的内容，请重试。", 502);
    }
    const data = json as {
      choices?: Array<{
        finish_reason?: string;
        message?: { content?: string; reasoning_content?: string };
      }>;
    };
    const choice = data.choices?.[0];
    const content = choice?.message?.content;
    if (!content) {
      const hasReasoning = Boolean(choice?.message?.reasoning_content);
      console.warn("[ai] empty response", {
        finishReason: choice?.finish_reason,
        hasReasoning,
        choices: data.choices?.length ?? 0,
      });
      const detail = choice?.finish_reason
        ? `（finish_reason: ${choice.finish_reason}${
            hasReasoning ? "，只有推理内容" : ""
          }）`
        : hasReasoning
          ? "（模型只返回了推理内容）"
          : "";
      throw new AIError(
        `模型没有返回内容${detail}，请重试或更换模型。`,
        502
      );
    }
    return {
      text: content.trim(),
      usage: readUsage(data),
      durationMs: Date.now() - startedAt,
    };
  } catch (error) {
    if (controller.signal.aborted && error instanceof Error && error.name === "AbortError") {
      throw new AIError(
        "模型请求超时，任务已停止。可稍后重试，或在设置中换用更快的审稿模型。",
        504
      );
    }
    throw error;
  } finally {
    clearTimeout(timeout);
  }
}

export async function streamChat(
  config: AIConfig,
  messages: ChatMessage[],
  opts: { temperature?: number; maxTokens?: number; sessionId?: string } = {}
): Promise<ReadableStream<Uint8Array>> {
  const res = await createFetch(config, messages, { ...opts, stream: true });
  if (!res.body) {
    throw new AIError("模型没有返回内容流，请重试。", 502);
  }

  const reader = res.body.getReader();
  const decoder = new TextDecoder();
  const encoder = new TextEncoder();

  return new ReadableStream<Uint8Array>({
    async start(controller) {
      let buffer = "";
      try {
        while (true) {
          const { done, value } = await reader.read();
          if (done) break;
          buffer += decoder.decode(value, { stream: true });
          const lines = buffer.split(/\r?\n/);
          buffer = lines.pop() ?? "";
          for (const line of lines) {
            const trimmed = line.trim();
            if (!trimmed || !trimmed.startsWith("data:")) continue;
            const payload = trimmed.slice(5).trim();
            if (!payload) continue;
            if (payload === "[DONE]") {
              controller.close();
              return;
            }
            try {
              const chunk = JSON.parse(payload) as {
                choices?: Array<{
                  delta?: { content?: string | null };
                }>;
              };
              const delta = chunk.choices?.[0]?.delta?.content;
              if (delta) controller.enqueue(encoder.encode(delta));
            } catch {
              // 忽略不完整的心跳或非 JSON 数据
            }
          }
        }
        // flush 最后一行
        const trimmed = buffer.trim();
        if (trimmed.startsWith("data:")) {
          const payload = trimmed.slice(5).trim();
          if (payload && payload !== "[DONE]") {
            try {
              const chunk = JSON.parse(payload) as {
                choices?: Array<{ delta?: { content?: string | null } }>;
              };
              const delta = chunk.choices?.[0]?.delta?.content;
              if (delta) controller.enqueue(encoder.encode(delta));
            } catch {
              // ignore
            }
          }
        }
        controller.close();
      } catch (error) {
        controller.error(error);
      }
    },
    cancel(reason) {
      reader.cancel(reason).catch(() => {});
    },
  });
}

export function extractJson<T = unknown>(text: string): T {
  let cleaned = text.trim();
  cleaned = cleaned.replace(/^```(?:json)?\s*/i, "").replace(/```\s*$/i, "");
  const start = cleaned.indexOf("{");
  const end = cleaned.lastIndexOf("}");
  if (start === -1 || end === -1 || end <= start) {
    console.warn("[ai] non-json response preview", cleaned.slice(0, 400));
    throw new AIError("模型没有返回有效的 JSON，请重试或换用更稳定的模型。", 502);
  }
  try {
    return JSON.parse(cleaned.slice(start, end + 1)) as T;
  } catch {
    console.warn("[ai] invalid json response preview", cleaned.slice(0, 400));
    throw new AIError("模型返回的 JSON 格式有误，请重试。", 502);
  }
}

export function safeText(value: unknown, max = 2000): string {
  if (typeof value !== "string") return "";
  return value.trim().slice(0, max);
}
