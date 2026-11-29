import { chatOnceDetailed, extractJson } from "@/lib/ai";
import {
  getProject,
  getReviewConfig,
  recordAiUsage,
} from "@/lib/db";
import { fail, jsonError, ok, readBody, str } from "@/lib/http";
import { buildProjectChangeProposalMessages } from "@/lib/prompts";
import { normalizeProjectChangeProposal } from "@/lib/project-changes";
import { ChatMessage } from "@/lib/ai";

type Params = { params: Promise<{ id: string }> };

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(req: Request, { params }: Params) {
  try {
    const { id } = await params;
    const project = getProject(id);
    if (!project) return fail("作品不存在。", 404);

    const body = await readBody(req);
    const rawHistory = Array.isArray(body.history) ? body.history : [];
    const history: ChatMessage[] = rawHistory
      .slice(-30)
      .map((item) => {
        const row = item as Record<string, unknown>;
        const role = str(row.role);
        return {
          role:
            role === "assistant"
              ? ("assistant" as const)
              : ("user" as const),
          content: str(row.content).slice(0, 8000),
        };
      })
      .filter((message) => message.content.trim());
    if (!history.length) {
      return fail("还没有可整理的讨论内容。");
    }

    const config = getReviewConfig();
    if (!config.apiKey) {
      return fail("尚未配置模型，请先前往「设置」填写 API Key。", 400);
    }

    const { messages } = buildProjectChangeProposalMessages({
      projectId: id,
      history,
    });
    const result = await chatOnceDetailed(config, messages, {
      json: true,
      temperature: 0.3,
      maxTokens: 16384,
      sessionId: id,
      disableThinking: !config.reviewThinking,
    });
    const parsed = extractJson<Record<string, unknown>>(result.text);
    const proposal = normalizeProjectChangeProposal(id, parsed);
    recordAiUsage({
      projectId: id,
      kind: "change_proposal",
      model: config.model,
      promptTokens: result.usage.promptTokens,
      completionTokens: result.usage.completionTokens,
      cost: result.usage.cost,
      durationMs: result.durationMs,
    });

    return ok({ proposal });
  } catch (error) {
    return jsonError(error, "整理项目变更失败。");
  }
}
