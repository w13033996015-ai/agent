import {
  chatOnceDetailed,
  extractJson,
  safeText,
} from "@/lib/ai";
import {
  getChapter,
  getProject,
  getReviewConfig,
  listCanonFacts,
  listChapters,
  listCharacterStates,
  listPlotThreads,
  listTimelineEvents,
  recordAiUsage,
} from "@/lib/db";
import { fail, jsonError, ok, readBody, str } from "@/lib/http";
import { buildChapterImpactMessages } from "@/lib/prompts";
import { ImpactDependency, ImpactedChapter } from "@/lib/types";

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
    if (!content.trim()) return fail("本章还没有正文，无法分析影响。");

    const chapters = listChapters(chapter.project_id);
    const index = chapters.findIndex((item) => item.id === chapter.id);
    const later = chapters.slice(index + 1);

    const facts = listCanonFacts(chapter.project_id).filter(
      (fact) => fact.chapter_id === chapter.id
    );
    const states = listCharacterStates(chapter.project_id).filter(
      (state) => state.chapter_id === chapter.id
    );
    const threads = listPlotThreads(chapter.project_id).filter(
      (thread) =>
        thread.introduced_chapter_id === chapter.id ||
        thread.last_touched_chapter_id === chapter.id
    );
    const timeline = listTimelineEvents(chapter.project_id).filter(
      (event) => event.chapter_id === chapter.id
    );

    const dependencies: ImpactDependency[] = [
      ...facts.map((fact) => ({
        type: "fact" as const,
        label: `【${fact.category}】${fact.statement}`,
        detail: fact.quote,
      })),
      ...states.map((state) => ({
        type: "state" as const,
        label: `${state.character_name || "人物"}的当前状态`,
        detail: [
          state.location && `所在：${state.location}`,
          state.goal && `目标：${state.goal}`,
          state.knowledge && `已知：${state.knowledge}`,
        ]
          .filter(Boolean)
          .join("；"),
      })),
      ...threads.map((thread) => ({
        type: "thread" as const,
        label: `${thread.name}【${thread.status}】`,
        detail: thread.notes,
      })),
      ...timeline.map((event) => ({
        type: "timeline" as const,
        label: event.title,
        detail: [
          event.story_time,
          event.description,
        ]
          .filter(Boolean)
          .join(" · "),
      })),
    ];

    if (!later.length) {
      return ok({
        summary: "本章是当前最后一章，没有后续章节会直接受到这次改动影响。",
        dependencies,
        affected: [],
      });
    }

    const { messages } = buildChapterImpactMessages({
      projectId: chapter.project_id,
      chapterId: chapter.id,
      content,
    });
    const result = await chatOnceDetailed(config, messages, {
      json: true,
      temperature: 0.3,
      maxTokens: 16384,
      sessionId: chapter.project_id,
      disableThinking: !config.reviewThinking,
    });
    recordAiUsage({
      projectId: chapter.project_id,
      chapterId: chapter.id,
      kind: "impact",
      model: config.model,
      promptTokens: result.usage.promptTokens,
      completionTokens: result.usage.completionTokens,
      cost: result.usage.cost,
      durationMs: result.durationMs,
    });
    const parsed = extractJson<{
      summary?: unknown;
      affected?: unknown;
    }>(result.text);

    const laterByTitle = new Map(later.map((item) => [item.title, item]));
    const severities = ["high", "medium", "low"] as const;
    const affected: ImpactedChapter[] = (
      Array.isArray(parsed.affected) ? parsed.affected : []
    )
      .slice(0, 15)
      .map((item) => {
        const raw = item as Record<string, unknown>;
        const matched = laterByTitle.get(safeText(raw.chapter, 300));
        if (!matched) return null;
        const severityRaw = safeText(raw.severity, 20);
        const severity = (severities as readonly string[]).includes(
          severityRaw
        )
          ? (severityRaw as ImpactedChapter["severity"])
          : "medium";
        return {
          chapter_id: matched.id,
          title: matched.title,
          severity,
          reason: safeText(raw.reason, 1500),
        };
      })
      .filter((item): item is ImpactedChapter => Boolean(item));

    const order: Record<string, number> = { high: 0, medium: 1, low: 2 };
    affected.sort((a, b) => order[a.severity] - order[b.severity]);

    return ok({
      summary: safeText(parsed.summary, 1000),
      dependencies,
      affected,
    });
  } catch (error) {
    return jsonError(error, "改动影响检查失败。");
  }
}
