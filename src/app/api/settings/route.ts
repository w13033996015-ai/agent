import { getAIConfig, saveAIConfig } from "@/lib/db";
import { fail, jsonError, ok, readBody, num, str } from "@/lib/http";
import { AIConfig, DEFAULT_AI_CONFIG } from "@/lib/types";

export async function GET() {
  try {
    return ok(getAIConfig());
  } catch (error) {
    return jsonError(error, "读取设置失败。");
  }
}

export async function PUT(req: Request) {
  try {
    const body = await readBody(req);
    const baseURL = str(body.baseURL).trim();
    const model = str(body.model).trim();
    const apiKey = str(body.apiKey).trim();
    const provider = str(body.provider, "custom");

    if (!baseURL) {
      return fail("请填写 Base URL。");
    }
    if (!model) {
      return fail("请填写模型名称。");
    }
    if (!/^https?:\/\//i.test(baseURL)) {
      return fail("Base URL 需要以 http:// 或 https:// 开头。");
    }

    const config: AIConfig = {
      ...DEFAULT_AI_CONFIG,
      provider,
      baseURL,
      model,
      reviewModel: str(body.reviewModel).trim(),
      reviewThinking: body.reviewThinking === true,
      apiKey,
      temperature: Math.min(Math.max(num(body.temperature, 0.85), 0), 2),
      maxTokens: Math.min(Math.max(num(body.maxTokens, 4096), 256), 16384),
    };
    saveAIConfig(config);
    return ok(config);
  } catch (error) {
    return jsonError(error, "保存设置失败。");
  }
}
