import {
  chatOnceDetailed,
  extractJson,
  safeText,
} from "@/lib/ai";
import {
  getChapter,
  getProject,
  getReviewConfig,
  listCharacters,
  recordAiUsage,
} from "@/lib/db";
import { fail, jsonError, ok, readBody, str } from "@/lib/http";
import { buildCanonExtractionMessages } from "@/lib/prompts";
import {
  CANON_FACT_CATEGORIES,
  CanonProposal,
  ThreadStatus,
} from "@/lib/types";

type Params = { params: Promise<{ id: string }> };

export async function POST(req: Request, { params }: Params) {
  try {
    const { id } = await params;
    const chapter = getChapter(id);
    if (!chapter) return fail("章节不存在。", 404);
    if (!getProject(chapter.project_id)) return fail("作品不存在。", 404);

    const config = getReviewConfig();
    if (!config.apiKey) {
      return fail("尚未配置模型，请先前往「设置」填写 API Key。", 400);
    }

    const body = await readBody(req);
    const content = str(body.content) || chapter.content;
    if (!content.trim()) return fail("本章还没有正文，无法提取设定事实库。");

    const { messages } = buildCanonExtractionMessages({
      projectId: chapter.project_id,
      chapterId: chapter.id,
      content,
    });
    const result = await chatOnceDetailed(config, messages, {
      json: true,
      temperature: 0.4,
      maxTokens: 16384,
      sessionId: chapter.project_id,
      disableThinking: !config.reviewThinking,
    });
    recordAiUsage({
      projectId: chapter.project_id,
      chapterId: chapter.id,
      kind: "canon_extract",
      model: config.model,
      promptTokens: result.usage.promptTokens,
      completionTokens: result.usage.completionTokens,
      cost: result.usage.cost,
      durationMs: result.durationMs,
    });
    const parsed = extractJson<{
      summary?: unknown;
      facts?: unknown;
      characterStates?: unknown;
      threads?: unknown;
      timeline?: unknown;
    }>(result.text);

    const characters = listCharacters(chapter.project_id);
    const findCharacter = (name: string) =>
      characters.find((character) => character.name.trim() === name.trim());

    const facts = (Array.isArray(parsed.facts) ? parsed.facts : [])
      .slice(0, 20)
      .map((item) => {
        const fact = item as Record<string, unknown>;
        const category = safeText(fact.category, 40);
        return {
          category: (CANON_FACT_CATEGORIES as readonly string[]).includes(
            category
          )
            ? category
            : "其他",
          statement: safeText(fact.statement, 2000),
          quote: safeText(fact.quote, 500),
        };
      })
      .filter((fact) => fact.statement);

    const characterStates = (
      Array.isArray(parsed.characterStates) ? parsed.characterStates : []
    )
      .slice(0, 20)
      .map((item) => {
        const state = item as Record<string, unknown>;
        const name = safeText(state.name, 80);
        const character = findCharacter(name);
        if (!character) return null;
        return {
          characterId: character.id,
          characterName: character.name,
          location: safeText(state.location, 300),
          goal: safeText(state.goal, 500),
          knowledge: safeText(state.knowledge, 1000),
          inventory: safeText(state.inventory, 500),
          condition: safeText(state.condition, 500),
          relationships: safeText(state.relationships, 1000),
        };
      })
      .filter((item): item is NonNullable<typeof item> => Boolean(item));

    const threads = (Array.isArray(parsed.threads) ? parsed.threads : [])
      .slice(0, 12)
      .map((item) => {
        const thread = item as Record<string, unknown>;
        const status = safeText(thread.status, 20);
        return {
          name: safeText(thread.name, 200),
          status: (["open", "advanced", "resolved"].includes(status)
            ? status
            : "open") as ThreadStatus,
          plannedPayoff: safeText(
            thread.plannedPayoff ?? thread.planned_payoff,
            1000
          ),
          notes: safeText(thread.notes, 2000),
        };
      })
      .filter((thread) => thread.name);

    const timeline = (Array.isArray(parsed.timeline) ? parsed.timeline : [])
      .slice(0, 12)
      .map((item) => {
        const event = item as Record<string, unknown>;
        return {
          title: safeText(event.title, 200),
          description: safeText(event.description, 1000),
          storyTime: safeText(event.storyTime ?? event.story_time, 200),
        };
      })
      .filter((event) => event.title);

    const proposal: CanonProposal = {
      summary: safeText(parsed.summary, 1200),
      facts,
      characterStates,
      threads,
      timeline,
    };

    return ok({ proposal });
  } catch (error) {
    return jsonError(error, "提取设定事实库失败。");
  }
}
