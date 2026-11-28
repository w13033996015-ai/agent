import { chatOnce } from "@/lib/ai";
import { getAIConfig } from "@/lib/db";
import { ok, readBody, num, str } from "@/lib/http";
import { AIConfig } from "@/lib/types";

export async function POST(req: Request) {
  try {
    const body = await readBody(req);
    const saved = getAIConfig();
    const config: AIConfig = {
      ...saved,
      provider: str(body.provider, saved.provider),
      baseURL: str(body.baseURL, saved.baseURL).trim(),
      model: str(body.model, saved.model).trim(),
      apiKey: str(body.apiKey, saved.apiKey).trim(),
      temperature: 0.2,
      maxTokens: Math.min(Math.max(num(body.maxTokens, 64), 32), 200),
    };

    if (!config.apiKey) {
      return ok({ ok: false, error: "请先填写 API Key。" });
    }

    const started = Date.now();
    const reply = await chatOnce(config, [
      {
        role: "system",
        content: "你是一个连接测试助手，只回复「连接成功」。",
      },
      { role: "user", content: "请回复：连接成功" },
    ], { sessionId: "connection_test" });
    return ok({
      ok: true,
      model: config.model,
      latency: Date.now() - started,
      reply: reply.slice(0, 120),
    });
  } catch (error) {
    return ok({
      ok: false,
      error:
        error instanceof Error ? error.message : "连接失败，请检查配置。",
    });
  }
}
