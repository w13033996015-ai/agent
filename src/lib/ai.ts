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

export function chatEndpoint(baseURL: string): string {
  const base = (baseURL || "").trim().replace(/\/+$/, "");
  if (!base) {
    throw new AIError("尚未配置模型接口地址，请先前往「设置」填写。", 400);
  }
  if (base.endsWith("/chat/completions")) return base;
  return `${base}/chat/completions`;
}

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
  opts: { stream?: boolean; json?: boolean; temperature?: number; maxTokens?: number }
) {
  const body: Record<string, unknown> = {
    model: config.model,
    messages,
    temperature: opts.temperature ?? config.temperature,
    max_tokens: opts.maxTokens ?? config.maxTokens,
    stream: Boolean(opts.stream),
  };
  // DeepSeek 的 JSON 模式能显著提升结构化输出成功率
  if (opts.json && config.provider === "deepseek") {
    body.response_format = { type: "json_object" };
  }
  return body;
}

async function createFetch(
  config: AIConfig,
  messages: ChatMessage[],
  opts: { stream?: boolean; json?: boolean; temperature?: number; maxTokens?: number }
): Promise<Response> {
  if (!config.apiKey) {
    throw new AIError("尚未填写 API Key，请先前往「设置」配置模型。", 400);
  }
  let res: Response;
  try {
    res = await fetch(chatEndpoint(config.baseURL), {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${config.apiKey}`,
      },
      body: JSON.stringify(requestBody(config, messages, opts)),
    });
  } catch {
    throw new AIError(
      "无法连接模型接口，请检查网络、Base URL 是否正确。",
      502
    );
  }
  if (!res.ok) throw await buildUpstreamError(res);
  return res;
}

export async function chatOnce(
  config: AIConfig,
  messages: ChatMessage[],
  opts: {
    json?: boolean;
    temperature?: number;
    maxTokens?: number;
  } = {}
): Promise<string> {
  const res = await createFetch(config, messages, opts);
  let json: unknown;
  try {
    json = await res.json();
  } catch {
    throw new AIError("模型返回了无法解析的内容，请重试。", 502);
  }
  const data = json as {
    choices?: Array<{ message?: { content?: string } }>;
  };
  const content = data.choices?.[0]?.message?.content;
  if (!content) {
    throw new AIError("模型没有返回内容，请重试或更换模型。", 502);
  }
  return content.trim();
}

export async function streamChat(
  config: AIConfig,
  messages: ChatMessage[],
  opts: { temperature?: number; maxTokens?: number } = {}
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
    throw new AIError("模型没有返回有效的 JSON，请重试或换用更稳定的模型。", 502);
  }
  try {
    return JSON.parse(cleaned.slice(start, end + 1)) as T;
  } catch {
    throw new AIError("模型返回的 JSON 格式有误，请重试。", 502);
  }
}

export function safeText(value: unknown, max = 2000): string {
  if (typeof value !== "string") return "";
  return value.trim().slice(0, max);
}
