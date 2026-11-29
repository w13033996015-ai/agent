import {
  createCanonFact,
  createChapter,
  createCharacter,
  createEntry,
  createPlotThread,
  createVolume,
  getDb,
  listCanonFacts,
  listChapters,
  listCharacters,
  listEntries,
  listPlotThreads,
  listVolumes,
  updateChapter,
  updateCharacter,
  updateEntry,
  updateVolume,
} from "./db";
import {
  CANON_FACT_CATEGORIES,
  ChapterChange,
  CharacterChange,
  EntryChange,
  FactChange,
  ProjectChangeProposal,
  ThreadChange,
  ThreadStatus,
  VolumeChange,
} from "./types";

function text(value: unknown, max = 3000): string {
  return typeof value === "string" ? value.trim().slice(0, max) : "";
}

function isAction(value: unknown): value is "create" | "update" {
  return value === "create" || value === "update";
}

function changeAction(valid: boolean): "create" | "update" {
  return valid ? "update" : "create";
}

function category(value: unknown, allowed: readonly string[]): string {
  const raw = text(value, 40);
  return allowed.includes(raw) ? raw : "其他";
}

export function normalizeProjectChangeProposal(
  projectId: string,
  raw: unknown
): ProjectChangeProposal {
  const source = (raw || {}) as Record<string, unknown>;
  const entries = listEntries(projectId);
  const characters = listCharacters(projectId);
  const volumes = listVolumes(projectId);
  const chapters = listChapters(projectId);
  const facts = listCanonFacts(projectId);
  const threads = listPlotThreads(projectId);

  const entryIds = new Set(entries.map((item) => item.id));
  const characterIds = new Set(characters.map((item) => item.id));
  const volumeIds = new Set(volumes.map((item) => item.id));
  const chapterIds = new Set(chapters.map((item) => item.id));
  const factStatements = new Set(
    facts.map((item) => item.statement.trim().toLowerCase())
  );
  const threadNames = new Set(
    threads.map((item) => item.name.trim().toLowerCase())
  );

  const entryChanges: EntryChange[] = (
    Array.isArray(source.entries) ? source.entries : []
  )
    .slice(0, 12)
    .map((item) => {
      const row = item as Record<string, unknown>;
      const action = isAction(row.action) ? row.action : "create";
      const id = text(row.id, 80);
      const valid = action === "update" && entryIds.has(id);
      const name = text(row.name, 200);
      return {
        action: changeAction(valid),
        ...(valid ? { id } : {}),
        category: category(
          row.category,
          ["世界观", "地点", "势力", "物品", "规则", "历史", "其他"]
        ),
        name,
        content: text(row.content, 4000),
        tags: text(row.tags, 300),
        reason: text(row.reason, 500),
      };
    })
    .filter((item) => item.name || item.content);

  const characterChanges: CharacterChange[] = (
    Array.isArray(source.characters) ? source.characters : []
  )
    .slice(0, 10)
    .map((item) => {
      const row = item as Record<string, unknown>;
      const action = isAction(row.action) ? row.action : "create";
      const id = text(row.id, 80);
      const valid = action === "update" && characterIds.has(id);
      return {
        action: changeAction(valid),
        ...(valid ? { id } : {}),
        name: text(row.name, 120),
        role: text(row.role, 80),
        gender: text(row.gender, 40),
        age: text(row.age, 80),
        personality: text(row.personality, 1200),
        appearance: text(row.appearance, 1200),
        background: text(row.background, 2000),
        relationships: text(row.relationships, 2000),
        arc: text(row.arc, 1200),
        reason: text(row.reason, 500),
      };
    })
    .filter((item) => item.name);

  const volumeChanges: VolumeChange[] = (
    Array.isArray(source.volumes) ? source.volumes : []
  )
    .slice(0, 6)
    .map((item) => {
      const row = item as Record<string, unknown>;
      const action = isAction(row.action) ? row.action : "create";
      const id = text(row.id, 80);
      const valid = action === "update" && volumeIds.has(id);
      return {
        action: changeAction(valid),
        ...(valid ? { id } : {}),
        title: text(row.title, 200),
        summary: text(row.summary, 2000),
        reason: text(row.reason, 500),
      };
    })
    .filter((item) => item.title);

  const chapterChanges: ChapterChange[] = (
    Array.isArray(source.chapters) ? source.chapters : []
  )
    .slice(0, 30)
    .map((item) => {
      const row = item as Record<string, unknown>;
      const action = isAction(row.action) ? row.action : "create";
      const id = text(row.id, 80);
      const valid = action === "update" && chapterIds.has(id);
      const rawVolumeId = text(row.volume_id, 80);
      const volumeId = volumeIds.has(rawVolumeId) ? rawVolumeId : null;
      const volumeTitle = text(row.volumeTitle, 200);
      const matchedVolume =
        volumeId ||
        volumes.find((item) => item.title.trim() === volumeTitle)?.id ||
        null;
      return {
        action: changeAction(valid),
        ...(valid ? { id } : {}),
        volume_id: matchedVolume,
        volumeTitle,
        title: text(row.title, 200),
        summary: text(row.summary, 2000),
        reason: text(row.reason, 500),
      };
    })
    .filter((item) => item.title);

  const factChanges: FactChange[] = (
    Array.isArray(source.facts) ? source.facts : []
  )
    .slice(0, 20)
    .map((item) => {
      const row = item as Record<string, unknown>;
      return {
        action: "create" as const,
        category: category(row.category, CANON_FACT_CATEGORIES),
        statement: text(row.statement, 2000),
        quote: text(row.quote, 1000),
        reason: text(row.reason, 500),
      };
    })
    .filter(
      (item) =>
        item.statement &&
        !factStatements.has(item.statement.toLowerCase())
    );

  const threadChanges: ThreadChange[] = (
    Array.isArray(source.threads) ? source.threads : []
  )
    .slice(0, 12)
    .map((item) => {
      const row = item as Record<string, unknown>;
      const status = text(row.status, 20);
      return {
        action: "create" as const,
        name: text(row.name, 200),
        status: (["open", "advanced", "resolved"].includes(status)
          ? status
          : "open") as ThreadStatus,
        plannedPayoff: text(row.plannedPayoff ?? row.planned_payoff, 2000),
        notes: text(row.notes, 3000),
        reason: text(row.reason, 500),
      };
    })
    .filter(
      (item) =>
        item.name && !threadNames.has(item.name.toLowerCase())
    );

  return {
    summary: text(source.summary, 1000),
    entries: entryChanges,
    characters: characterChanges,
    volumes: volumeChanges,
    chapters: chapterChanges,
    facts: factChanges,
    threads: threadChanges,
  };
}

export function applyProjectChanges(
  projectId: string,
  proposal: ProjectChangeProposal
) {
  const db = getDb();
  const counts = {
    entries: 0,
    characters: 0,
    volumes: 0,
    chapters: 0,
    facts: 0,
    threads: 0,
  };

  const apply = db.transaction(() => {
    const entries = new Map(
      listEntries(projectId).map((item) => [item.id, item])
    );
    for (const change of proposal.entries) {
      if (change.action === "update" && change.id) {
        const existing = entries.get(change.id);
        if (!existing) continue;
        updateEntry(change.id, {
          ...(change.name ? { name: change.name } : {}),
          ...(change.content ? { content: change.content } : {}),
          ...(change.tags ? { tags: change.tags } : {}),
          ...(change.category ? { category: change.category } : {}),
        });
      } else {
        if (!change.name) continue;
        createEntry({
          projectId,
          category: change.category,
          name: change.name,
          content: change.content,
          tags: change.tags,
        });
      }
      counts.entries += 1;
    }

    const characters = new Map(
      listCharacters(projectId).map((item) => [item.id, item])
    );
    for (const change of proposal.characters) {
      if (change.action === "update" && change.id) {
        if (!characters.has(change.id)) continue;
        updateCharacter(change.id, {
          ...(change.name ? { name: change.name } : {}),
          ...(change.role ? { role: change.role } : {}),
          ...(change.gender ? { gender: change.gender } : {}),
          ...(change.age ? { age: change.age } : {}),
          ...(change.personality ? { personality: change.personality } : {}),
          ...(change.appearance ? { appearance: change.appearance } : {}),
          ...(change.background ? { background: change.background } : {}),
          ...(change.relationships
            ? { relationships: change.relationships }
            : {}),
          ...(change.arc ? { arc: change.arc } : {}),
        });
      } else {
        if (!change.name) continue;
        createCharacter(projectId, {
          name: change.name,
          role: change.role,
          gender: change.gender,
          age: change.age,
          personality: change.personality,
          appearance: change.appearance,
          background: change.background,
          relationships: change.relationships,
          arc: change.arc,
        });
      }
      counts.characters += 1;
    }

    const volumes = new Map(
      listVolumes(projectId).map((item) => [item.id, item])
    );
    for (const change of proposal.volumes) {
      if (change.action === "update" && change.id) {
        if (!volumes.has(change.id)) continue;
        updateVolume(change.id, {
          ...(change.title ? { title: change.title } : {}),
          ...(change.summary ? { summary: change.summary } : {}),
        });
      } else {
        if (!change.title) continue;
        createVolume(projectId, change.title, change.summary);
      }
      counts.volumes += 1;
    }

    const chapters = new Map(
      listChapters(projectId).map((item) => [item.id, item])
    );
    for (const change of proposal.chapters) {
      if (change.action === "update" && change.id) {
        if (!chapters.has(change.id)) continue;
        updateChapter(change.id, {
          ...(change.title ? { title: change.title } : {}),
          ...(change.summary ? { summary: change.summary } : {}),
        });
      } else {
        if (!change.title) continue;
        createChapter({
          projectId,
          volumeId: change.volume_id || null,
          title: change.title,
          summary: change.summary,
          status: "outline",
        });
      }
      counts.chapters += 1;
    }

    const factStatements = new Set(
      listCanonFacts(projectId).map((item) =>
        item.statement.trim().toLowerCase()
      )
    );
    for (const change of proposal.facts) {
      if (!change.statement) continue;
      const key = change.statement.toLowerCase();
      if (factStatements.has(key)) continue;
      createCanonFact({
        projectId,
        category: change.category,
        statement: change.statement,
        quote: change.quote,
      });
      factStatements.add(key);
      counts.facts += 1;
    }

    const threadNames = new Set(
      listPlotThreads(projectId).map((item) =>
        item.name.trim().toLowerCase()
      )
    );
    for (const change of proposal.threads) {
      if (!change.name) continue;
      const key = change.name.toLowerCase();
      if (threadNames.has(key)) continue;
      createPlotThread({
        projectId,
        name: change.name,
        status: change.status,
        plannedPayoff: change.plannedPayoff,
        notes: change.notes,
      });
      threadNames.add(key);
      counts.threads += 1;
    }
  });

  apply();
  return counts;
}
