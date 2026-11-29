import {
  createCanonFact,
  createPlotThread,
  createTimelineEvent,
  getChapter,
  getDb,
  getProject,
  listCanonFacts,
  listCharacters,
  listPlotThreads,
  listTimelineEvents,
  markChapterCanon,
  updatePlotThread,
  upsertCharacterState,
} from "@/lib/db";
import { fail, jsonError, ok, readBody, str } from "@/lib/http";
import { CANON_FACT_CATEGORIES, ThreadStatus } from "@/lib/types";

type Params = { params: Promise<{ id: string }> };

export async function POST(req: Request, { params }: Params) {
  try {
    const { id } = await params;
    const chapter = getChapter(id);
    if (!chapter) return fail("章节不存在。", 404);
    const project = getProject(chapter.project_id);
    if (!project) return fail("作品不存在。", 404);

    const body = await readBody<{
      summary?: unknown;
      facts?: unknown;
      characterStates?: unknown;
      threads?: unknown;
      timeline?: unknown;
    }>(req);

    const facts = Array.isArray(body.facts) ? body.facts : [];
    const characterStates = Array.isArray(body.characterStates)
      ? body.characterStates
      : [];
    const threads = Array.isArray(body.threads) ? body.threads : [];
    const timeline = Array.isArray(body.timeline) ? body.timeline : [];
    const summary = str(body.summary).trim().slice(0, 2000);

    if (
      !facts.length &&
      !characterStates.length &&
      !threads.length &&
      !timeline.length &&
      !summary
    ) {
      return fail("没有选中的设定事实库内容。");
    }

    const characters = listCharacters(chapter.project_id);
    const characterIds = new Set(characters.map((character) => character.id));
    const existingFactStatements = new Set(
      listCanonFacts(chapter.project_id).map((fact) =>
        fact.statement.trim().toLowerCase()
      )
    );
    const existingThreads = new Map(
      listPlotThreads(chapter.project_id).map((thread) => [
        thread.name.trim().toLowerCase(),
        thread,
      ])
    );
    const existingEvents = new Set(
      listTimelineEvents(chapter.project_id).map(
        (event) => `${event.chapter_id || ""}|${event.title.trim()}`
      )
    );

    const counts = {
      facts: 0,
      characterStates: 0,
      threads: 0,
      timeline: 0,
    };

    const db = getDb();
    const run = db.transaction(() => {
      for (const raw of facts.slice(0, 30)) {
        const item = raw as Record<string, unknown>;
        const statement = str(item.statement).trim().slice(0, 3000);
        if (!statement) continue;
        const key = statement.toLowerCase();
        if (existingFactStatements.has(key)) continue;
        const categoryRaw = str(item.category, "其他");
        const category = (CANON_FACT_CATEGORIES as readonly string[]).includes(
          categoryRaw
        )
          ? categoryRaw
          : "其他";
        createCanonFact({
          projectId: chapter.project_id,
          chapterId: chapter.id,
          category,
          statement,
          quote: str(item.quote).slice(0, 2000),
        });
        existingFactStatements.add(key);
        counts.facts += 1;
      }

      for (const raw of characterStates.slice(0, 20)) {
        const item = raw as Record<string, unknown>;
        const characterId = str(item.characterId);
        if (!characterIds.has(characterId)) continue;
        upsertCharacterState({
          projectId: chapter.project_id,
          characterId,
          chapterId: chapter.id,
          location: str(item.location).slice(0, 300),
          goal: str(item.goal).slice(0, 500),
          knowledge: str(item.knowledge).slice(0, 1000),
          inventory: str(item.inventory).slice(0, 500),
          condition: str(item.condition).slice(0, 500),
          relationships: str(item.relationships).slice(0, 1000),
        });
        counts.characterStates += 1;
      }

      for (const raw of threads.slice(0, 15)) {
        const item = raw as Record<string, unknown>;
        const name = str(item.name).trim().slice(0, 200);
        if (!name) continue;
        const key = name.toLowerCase();
        const statusRaw = str(item.status, "open");
        const status = (["open", "advanced", "resolved"].includes(statusRaw)
          ? statusRaw
          : "open") as ThreadStatus;
        const plannedPayoff = str(item.plannedPayoff).slice(0, 2000);
        const notes = str(item.notes).slice(0, 3000);
        const existing = existingThreads.get(key);
        if (existing) {
          updatePlotThread(existing.id, {
            status,
            planned_payoff: plannedPayoff || existing.planned_payoff,
            notes: notes || existing.notes,
            last_touched_chapter_id: chapter.id,
          });
        } else {
          createPlotThread({
            projectId: chapter.project_id,
            name,
            status,
            introducedChapterId: chapter.id,
            plannedPayoff,
            notes,
            lastTouchedChapterId: chapter.id,
          });
        }
        counts.threads += 1;
      }

      for (const raw of timeline.slice(0, 20)) {
        const item = raw as Record<string, unknown>;
        const title = str(item.title).trim().slice(0, 200);
        if (!title) continue;
        const key = `${chapter.id}|${title}`;
        if (existingEvents.has(key)) continue;
        createTimelineEvent({
          projectId: chapter.project_id,
          chapterId: chapter.id,
          title,
          description: str(item.description).slice(0, 1000),
          storyTime: str(item.storyTime).slice(0, 200),
          sortOrder: existingEvents.size + counts.timeline,
        });
        existingEvents.add(key);
        counts.timeline += 1;
      }

      markChapterCanon(chapter.id, summary);
    });

    run();
    return ok({ success: true, counts, summary });
  } catch (error) {
    return jsonError(error, "记入设定失败。");
  }
}
