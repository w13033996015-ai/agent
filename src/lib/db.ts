import Database from "better-sqlite3";
import fs from "node:fs";
import path from "node:path";
import { aggregateVariants } from "./eval-aggregate";
import {
  AgentRun,
  AgentRunDetail,
  AgentRunMode,
  AgentRunOptions,
  AgentRunStatus,
  AgentStep,
  AgentStepKey,
  AgentStepStatus,
  AIConfig,
  CanonFact,
  Character,
  CharacterState,
  Chapter,
  ChapterMeta,
  ChapterStatus,
  ContinuityResult,
  DEFAULT_AI_CONFIG,
  Entry,
  EvalBatch,
  EvalBatchDetail,
  EvalExperiment,
  EvalExperimentDetail,
  EvalMetrics,
  EvalRatings,
  EvalVariant,
  EvalVariantConfig,
  EvalVariantDetail,
  PlotThread,
  Project,
  ProjectStats,
  Revision,
  RevisionMessage,
  RevisionTarget,
  TimelineEvent,
  UsageBreakdownRow,
  UsageSummary,
  Volume,
} from "./types";

const globalForDb = globalThis as unknown as { __novalDb?: Database.Database };

function initDb(db: Database.Database) {
  db.pragma("journal_mode = WAL");
  db.pragma("foreign_keys = ON");
  db.exec(`
    CREATE TABLE IF NOT EXISTS projects (
      id TEXT PRIMARY KEY,
      title TEXT NOT NULL,
      author TEXT NOT NULL DEFAULT '',
      genre TEXT NOT NULL DEFAULT '',
      style TEXT NOT NULL DEFAULT '',
      synopsis TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL,
      deleted_at TEXT
    );

    CREATE TABLE IF NOT EXISTS entries (
      id TEXT PRIMARY KEY,
      project_id TEXT NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
      category TEXT NOT NULL DEFAULT '世界观',
      name TEXT NOT NULL,
      content TEXT NOT NULL DEFAULT '',
      tags TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS characters (
      id TEXT PRIMARY KEY,
      project_id TEXT NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
      name TEXT NOT NULL,
      role TEXT NOT NULL DEFAULT '',
      gender TEXT NOT NULL DEFAULT '',
      age TEXT NOT NULL DEFAULT '',
      personality TEXT NOT NULL DEFAULT '',
      appearance TEXT NOT NULL DEFAULT '',
      background TEXT NOT NULL DEFAULT '',
      relationships TEXT NOT NULL DEFAULT '',
      arc TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS volumes (
      id TEXT PRIMARY KEY,
      project_id TEXT NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
      title TEXT NOT NULL,
      summary TEXT NOT NULL DEFAULT '',
      sort_order INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS chapters (
      id TEXT PRIMARY KEY,
      project_id TEXT NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
      volume_id TEXT REFERENCES volumes(id) ON DELETE SET NULL,
      title TEXT NOT NULL,
      summary TEXT NOT NULL DEFAULT '',
      content TEXT NOT NULL DEFAULT '',
      recap TEXT NOT NULL DEFAULT '',
      recap_stale INTEGER NOT NULL DEFAULT 0,
      status TEXT NOT NULL DEFAULT 'outline',
      sort_order INTEGER NOT NULL DEFAULT 0,
      word_count INTEGER NOT NULL DEFAULT 0,
      canon_at TEXT,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS chapter_versions (
      id TEXT PRIMARY KEY,
      chapter_id TEXT NOT NULL REFERENCES chapters(id) ON DELETE CASCADE,
      content TEXT NOT NULL,
      word_count INTEGER NOT NULL DEFAULT 0,
      note TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS revisions (
      id TEXT PRIMARY KEY,
      project_id TEXT NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
      chapter_id TEXT NOT NULL REFERENCES chapters(id) ON DELETE CASCADE,
      target TEXT NOT NULL DEFAULT 'content',
      quote TEXT NOT NULL DEFAULT '',
      note TEXT NOT NULL DEFAULT '',
      category TEXT NOT NULL DEFAULT '其他',
      status TEXT NOT NULL DEFAULT 'open',
      start_offset INTEGER,
      end_offset INTEGER,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL,
      resolved_at TEXT
    );

    CREATE TABLE IF NOT EXISTS revision_messages (
      id TEXT PRIMARY KEY,
      revision_id TEXT NOT NULL REFERENCES revisions(id) ON DELETE CASCADE,
      role TEXT NOT NULL,
      content TEXT NOT NULL,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS canon_facts (
      id TEXT PRIMARY KEY,
      project_id TEXT NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
      chapter_id TEXT REFERENCES chapters(id) ON DELETE SET NULL,
      category TEXT NOT NULL DEFAULT '其他',
      statement TEXT NOT NULL,
      quote TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS character_states (
      id TEXT PRIMARY KEY,
      project_id TEXT NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
      character_id TEXT NOT NULL UNIQUE REFERENCES characters(id) ON DELETE CASCADE,
      chapter_id TEXT REFERENCES chapters(id) ON DELETE SET NULL,
      location TEXT NOT NULL DEFAULT '',
      goal TEXT NOT NULL DEFAULT '',
      knowledge TEXT NOT NULL DEFAULT '',
      inventory TEXT NOT NULL DEFAULT '',
      condition TEXT NOT NULL DEFAULT '',
      relationships TEXT NOT NULL DEFAULT '',
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS plot_threads (
      id TEXT PRIMARY KEY,
      project_id TEXT NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
      name TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'open',
      introduced_chapter_id TEXT REFERENCES chapters(id) ON DELETE SET NULL,
      planned_payoff TEXT NOT NULL DEFAULT '',
      notes TEXT NOT NULL DEFAULT '',
      last_touched_chapter_id TEXT REFERENCES chapters(id) ON DELETE SET NULL,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS timeline_events (
      id TEXT PRIMARY KEY,
      project_id TEXT NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
      chapter_id TEXT REFERENCES chapters(id) ON DELETE SET NULL,
      title TEXT NOT NULL,
      description TEXT NOT NULL DEFAULT '',
      story_time TEXT NOT NULL DEFAULT '',
      sort_order INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS book_audits (
      id TEXT PRIMARY KEY,
      project_id TEXT NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
      result TEXT NOT NULL,
      model TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS agent_runs (
      id TEXT PRIMARY KEY,
      project_id TEXT NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
      chapter_id TEXT REFERENCES chapters(id) ON DELETE SET NULL,
      mode TEXT NOT NULL DEFAULT 'full',
      status TEXT NOT NULL DEFAULT 'queued',
      current_step TEXT NOT NULL DEFAULT '',
      options TEXT NOT NULL DEFAULT '{}',
      error TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL,
      started_at TEXT,
      finished_at TEXT,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS agent_steps (
      id TEXT PRIMARY KEY,
      run_id TEXT NOT NULL REFERENCES agent_runs(id) ON DELETE CASCADE,
      step_key TEXT NOT NULL,
      title TEXT NOT NULL,
      role TEXT NOT NULL DEFAULT '',
      sort_order INTEGER NOT NULL DEFAULT 0,
      status TEXT NOT NULL DEFAULT 'pending',
      output TEXT NOT NULL DEFAULT '',
      data TEXT NOT NULL DEFAULT '{}',
      error TEXT NOT NULL DEFAULT '',
      model TEXT NOT NULL DEFAULT '',
      prompt_tokens INTEGER NOT NULL DEFAULT 0,
      completion_tokens INTEGER NOT NULL DEFAULT 0,
      cost REAL NOT NULL DEFAULT 0,
      duration_ms INTEGER NOT NULL DEFAULT 0,
      started_at TEXT,
      finished_at TEXT,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS ai_usage (
      id TEXT PRIMARY KEY,
      project_id TEXT NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
      chapter_id TEXT REFERENCES chapters(id) ON DELETE SET NULL,
      kind TEXT NOT NULL,
      model TEXT NOT NULL DEFAULT '',
      prompt_tokens INTEGER NOT NULL DEFAULT 0,
      completion_tokens INTEGER NOT NULL DEFAULT 0,
      cost REAL NOT NULL DEFAULT 0,
      duration_ms INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS eval_batches (
      id TEXT PRIMARY KEY,
      project_id TEXT NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
      name TEXT NOT NULL,
      prompt_version TEXT NOT NULL DEFAULT '',
      notes TEXT NOT NULL DEFAULT '',
      chapter_ids TEXT NOT NULL DEFAULT '[]',
      variant_configs TEXT NOT NULL DEFAULT '[]',
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS eval_experiments (
      id TEXT PRIMARY KEY,
      project_id TEXT NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
      batch_id TEXT REFERENCES eval_batches(id) ON DELETE CASCADE,
      chapter_id TEXT REFERENCES chapters(id) ON DELETE SET NULL,
      name TEXT NOT NULL,
      prompt_version TEXT NOT NULL DEFAULT '',
      notes TEXT NOT NULL DEFAULT '',
      baseline_content TEXT NOT NULL DEFAULT '',
      baseline_status TEXT NOT NULL DEFAULT 'drafting',
      baseline_canon_at TEXT,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS eval_variants (
      id TEXT PRIMARY KEY,
      experiment_id TEXT NOT NULL REFERENCES eval_experiments(id) ON DELETE CASCADE,
      label TEXT NOT NULL,
      model TEXT NOT NULL DEFAULT '',
      review_model TEXT NOT NULL DEFAULT '',
      review_thinking INTEGER NOT NULL DEFAULT 0,
      agent_run_id TEXT REFERENCES agent_runs(id) ON DELETE SET NULL,
      generated_content TEXT NOT NULL DEFAULT '',
      metrics TEXT NOT NULL DEFAULT '',
      ratings TEXT NOT NULL DEFAULT '{}',
      notes TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS app_settings (
      key TEXT PRIMARY KEY,
      value TEXT NOT NULL
    );

    CREATE INDEX IF NOT EXISTS idx_entries_project ON entries(project_id);
    CREATE INDEX IF NOT EXISTS idx_characters_project ON characters(project_id);
    CREATE INDEX IF NOT EXISTS idx_volumes_project ON volumes(project_id);
    CREATE INDEX IF NOT EXISTS idx_chapters_project ON chapters(project_id);
    CREATE INDEX IF NOT EXISTS idx_chapters_volume ON chapters(volume_id);
    CREATE INDEX IF NOT EXISTS idx_versions_chapter ON chapter_versions(chapter_id);
    CREATE INDEX IF NOT EXISTS idx_revisions_chapter ON revisions(chapter_id, target);
    CREATE INDEX IF NOT EXISTS idx_revision_messages ON revision_messages(revision_id);
    CREATE INDEX IF NOT EXISTS idx_canon_facts_project ON canon_facts(project_id);
    CREATE INDEX IF NOT EXISTS idx_character_states_project ON character_states(project_id);
    CREATE INDEX IF NOT EXISTS idx_plot_threads_project ON plot_threads(project_id);
    CREATE INDEX IF NOT EXISTS idx_timeline_project ON timeline_events(project_id);
    CREATE INDEX IF NOT EXISTS idx_book_audits_project ON book_audits(project_id, created_at);
    CREATE INDEX IF NOT EXISTS idx_agent_runs_project ON agent_runs(project_id, created_at);
    CREATE INDEX IF NOT EXISTS idx_agent_runs_status ON agent_runs(status);
    CREATE INDEX IF NOT EXISTS idx_agent_steps_run ON agent_steps(run_id, sort_order);
    CREATE INDEX IF NOT EXISTS idx_ai_usage_project ON ai_usage(project_id, created_at);
    CREATE INDEX IF NOT EXISTS idx_eval_experiments_project ON eval_experiments(project_id, created_at);
    CREATE INDEX IF NOT EXISTS idx_eval_variants_experiment ON eval_variants(experiment_id);
    CREATE INDEX IF NOT EXISTS idx_eval_batches_project ON eval_batches(project_id, created_at);
  `);

  // 轻量迁移：为旧数据库补上剧情摘要字段
  const chapterCols = db
    .prepare("PRAGMA table_info(chapters)")
    .all() as Array<{ name: string }>;
  if (!chapterCols.some((column) => column.name === "recap")) {
    db.exec("ALTER TABLE chapters ADD COLUMN recap TEXT NOT NULL DEFAULT ''");
  }
  if (!chapterCols.some((column) => column.name === "canon_at")) {
    db.exec("ALTER TABLE chapters ADD COLUMN canon_at TEXT");
  }
  if (!chapterCols.some((column) => column.name === "recap_stale")) {
    db.exec(
      "ALTER TABLE chapters ADD COLUMN recap_stale INTEGER NOT NULL DEFAULT 0"
    );
  }

  // 轻量迁移：作品回收站（软删除）
  const projectCols = db
    .prepare("PRAGMA table_info(projects)")
    .all() as Array<{ name: string }>;
  if (!projectCols.some((column) => column.name === "deleted_at")) {
    db.exec("ALTER TABLE projects ADD COLUMN deleted_at TEXT");
  }

  // 轻量迁移：记录批注由哪次自动写作任务生成，便于重跑时清理
  const revisionCols = db
    .prepare("PRAGMA table_info(revisions)")
    .all() as Array<{ name: string }>;
  if (!revisionCols.some((column) => column.name === "agent_run_id")) {
    db.exec("ALTER TABLE revisions ADD COLUMN agent_run_id TEXT");
  }

  // 轻量迁移：记录调用费用（OpenCode Go 返回 list_cost）
  const stepCols = db
    .prepare("PRAGMA table_info(agent_steps)")
    .all() as Array<{ name: string }>;
  if (!stepCols.some((column) => column.name === "cost")) {
    db.exec("ALTER TABLE agent_steps ADD COLUMN cost REAL NOT NULL DEFAULT 0");
  }
  const usageCols = db
    .prepare("PRAGMA table_info(ai_usage)")
    .all() as Array<{ name: string }>;
  if (!usageCols.some((column) => column.name === "cost")) {
    db.exec("ALTER TABLE ai_usage ADD COLUMN cost REAL NOT NULL DEFAULT 0");
  }

  // 轻量迁移：多章评测集
  const evalCols = db
    .prepare("PRAGMA table_info(eval_experiments)")
    .all() as Array<{ name: string }>;
  if (!evalCols.some((column) => column.name === "batch_id")) {
    db.exec("ALTER TABLE eval_experiments ADD COLUMN batch_id TEXT");
  }
  db.exec(
    "CREATE INDEX IF NOT EXISTS idx_eval_experiments_batch ON eval_experiments(batch_id)"
  );
}

export function getDb(): Database.Database {
  if (!globalForDb.__novalDb) {
    const dbPath =
      process.env.NOVAL_DB_PATH ||
      path.join(process.cwd(), "data", "noval.db");
    fs.mkdirSync(path.dirname(dbPath), { recursive: true });
    const db = new Database(dbPath);
    initDb(db);
    globalForDb.__novalDb = db;
  }
  return globalForDb.__novalDb;
}

export function now(): string {
  return new Date().toISOString();
}

export function uid(): string {
  return crypto.randomUUID();
}

export function countWords(text: string): number {
  return text.replace(/\s/g, "").length;
}

export function touchProject(projectId: string) {
  getDb()
    .prepare("UPDATE projects SET updated_at = ? WHERE id = ?")
    .run(now(), projectId);
}

/* ------------------------------- projects ------------------------------- */

export function listProjects(): ProjectStats[] {
  const db = getDb();
  return db
    .prepare(
      `SELECT p.*,
        COUNT(c.id) AS chapterCount,
        COALESCE(SUM(c.word_count), 0) AS wordCount,
        COALESCE(SUM(CASE WHEN c.status = 'done' THEN 1 ELSE 0 END), 0) AS doneCount
       FROM projects p
       LEFT JOIN chapters c ON c.project_id = p.id
       WHERE p.deleted_at IS NULL
       GROUP BY p.id
       ORDER BY p.updated_at DESC`
    )
    .all() as ProjectStats[];
}

export function listDeletedProjects(): ProjectStats[] {
  const db = getDb();
  return db
    .prepare(
      `SELECT p.*,
        COUNT(c.id) AS chapterCount,
        COALESCE(SUM(c.word_count), 0) AS wordCount,
        COALESCE(SUM(CASE WHEN c.status = 'done' THEN 1 ELSE 0 END), 0) AS doneCount
       FROM projects p
       LEFT JOIN chapters c ON c.project_id = p.id
       WHERE p.deleted_at IS NOT NULL
       GROUP BY p.id
       ORDER BY p.deleted_at DESC`
    )
    .all() as ProjectStats[];
}

export function getProject(id: string): Project | undefined {
  return getDb()
    .prepare("SELECT * FROM projects WHERE id = ? AND deleted_at IS NULL")
    .get(id) as Project | undefined;
}

export function getDeletedProject(id: string): Project | undefined {
  return getDb()
    .prepare("SELECT * FROM projects WHERE id = ? AND deleted_at IS NOT NULL")
    .get(id) as Project | undefined;
}

export function createProject(input: {
  title: string;
  author?: string;
  genre?: string;
  style?: string;
  synopsis?: string;
}): Project {
  const db = getDb();
  const id = uid();
  const ts = now();
  db.prepare(
    `INSERT INTO projects (id, title, author, genre, style, synopsis, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
  ).run(
    id,
    input.title.trim(),
    input.author?.trim() || "",
    input.genre?.trim() || "",
    input.style?.trim() || "",
    input.synopsis?.trim() || "",
    ts,
    ts
  );

  // 默认创建第一卷，省去新手一步操作
  db.prepare(
    "INSERT INTO volumes (id, project_id, title, summary, sort_order, created_at) VALUES (?, ?, ?, '', 0, ?)"
  ).run(uid(), id, "第一卷", ts);

  return getProject(id)!;
}

export function updateProject(
  id: string,
  patch: Partial<Pick<Project, "title" | "author" | "genre" | "style" | "synopsis">>
) {
  const allowed = ["title", "author", "genre", "style", "synopsis"] as const;
  const sets: string[] = [];
  const values: unknown[] = [];
  for (const key of allowed) {
    if (patch[key] !== undefined) {
      sets.push(`${key} = ?`);
      values.push(patch[key]);
    }
  }
  if (!sets.length) return;
  sets.push("updated_at = ?");
  values.push(now(), id);
  getDb()
    .prepare(`UPDATE projects SET ${sets.join(", ")} WHERE id = ?`)
    .run(...values);
}

export function softDeleteProject(id: string) {
  const ts = now();
  getDb()
    .prepare(
      "UPDATE projects SET deleted_at = ?, updated_at = ? WHERE id = ? AND deleted_at IS NULL"
    )
    .run(ts, ts, id);
}

export function restoreProject(id: string) {
  const ts = now();
  getDb()
    .prepare(
      "UPDATE projects SET deleted_at = NULL, updated_at = ? WHERE id = ? AND deleted_at IS NOT NULL"
    )
    .run(ts, id);
}

export function purgeProject(id: string) {
  const db = getDb();
  const row = db
    .prepare("SELECT deleted_at FROM projects WHERE id = ?")
    .get(id) as { deleted_at: string | null } | undefined;
  if (!row || row.deleted_at === null) {
    throw new Error("只能永久删除回收站中的作品。");
  }
  db.prepare("DELETE FROM projects WHERE id = ?").run(id);
}

/* -------------------------------- entries ------------------------------- */

export function listEntries(projectId: string): Entry[] {
  return getDb()
    .prepare(
      "SELECT * FROM entries WHERE project_id = ? ORDER BY category, created_at"
    )
    .all(projectId) as Entry[];
}

export function createEntry(input: {
  projectId: string;
  category: string;
  name: string;
  content?: string;
  tags?: string;
}): Entry {
  const db = getDb();
  const id = uid();
  const ts = now();
  db.prepare(
    `INSERT INTO entries (id, project_id, category, name, content, tags, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
  ).run(
    id,
    input.projectId,
    input.category || "世界观",
    input.name.trim(),
    input.content || "",
    input.tags || "",
    ts,
    ts
  );
  touchProject(input.projectId);
  return db.prepare("SELECT * FROM entries WHERE id = ?").get(id) as Entry;
}

export function updateEntry(
  id: string,
  patch: Partial<Pick<Entry, "category" | "name" | "content" | "tags">>
) {
  const allowed = ["category", "name", "content", "tags"] as const;
  const sets: string[] = [];
  const values: unknown[] = [];
  for (const key of allowed) {
    if (patch[key] !== undefined) {
      sets.push(`${key} = ?`);
      values.push(patch[key]);
    }
  }
  if (!sets.length) return;
  sets.push("updated_at = ?");
  values.push(now(), id);
  getDb()
    .prepare(`UPDATE entries SET ${sets.join(", ")} WHERE id = ?`)
    .run(...values);
  const row = getDb()
    .prepare("SELECT project_id FROM entries WHERE id = ?")
    .get(id) as { project_id: string } | undefined;
  if (row) touchProject(row.project_id);
}

export function deleteEntry(id: string) {
  const row = getDb()
    .prepare("SELECT project_id FROM entries WHERE id = ?")
    .get(id) as { project_id: string } | undefined;
  getDb().prepare("DELETE FROM entries WHERE id = ?").run(id);
  if (row) touchProject(row.project_id);
}

/* ------------------------------- characters ----------------------------- */

export function listCharacters(projectId: string): Character[] {
  return getDb()
    .prepare("SELECT * FROM characters WHERE project_id = ? ORDER BY created_at")
    .all(projectId) as Character[];
}

const CHARACTER_FIELDS = [
  "name",
  "role",
  "gender",
  "age",
  "personality",
  "appearance",
  "background",
  "relationships",
  "arc",
] as const;

export function createCharacter(
  projectId: string,
  data: Partial<Record<(typeof CHARACTER_FIELDS)[number], string>>
): Character {
  const db = getDb();
  const id = uid();
  const ts = now();
  db.prepare(
    `INSERT INTO characters (id, project_id, name, role, gender, age, personality, appearance, background, relationships, arc, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
  ).run(
    id,
    projectId,
    (data.name || "未命名角色").trim(),
    data.role || "",
    data.gender || "",
    data.age || "",
    data.personality || "",
    data.appearance || "",
    data.background || "",
    data.relationships || "",
    data.arc || "",
    ts,
    ts
  );
  touchProject(projectId);
  return db
    .prepare("SELECT * FROM characters WHERE id = ?")
    .get(id) as Character;
}

export function updateCharacter(
  id: string,
  patch: Partial<Record<(typeof CHARACTER_FIELDS)[number], string>>
) {
  const sets: string[] = [];
  const values: unknown[] = [];
  for (const key of CHARACTER_FIELDS) {
    if (patch[key] !== undefined) {
      sets.push(`${key} = ?`);
      values.push(patch[key]);
    }
  }
  if (!sets.length) return;
  sets.push("updated_at = ?");
  values.push(now(), id);
  getDb()
    .prepare(`UPDATE characters SET ${sets.join(", ")} WHERE id = ?`)
    .run(...values);
  const row = getDb()
    .prepare("SELECT project_id FROM characters WHERE id = ?")
    .get(id) as { project_id: string } | undefined;
  if (row) touchProject(row.project_id);
}

export function deleteCharacter(id: string) {
  const row = getDb()
    .prepare("SELECT project_id FROM characters WHERE id = ?")
    .get(id) as { project_id: string } | undefined;
  getDb().prepare("DELETE FROM characters WHERE id = ?").run(id);
  if (row) touchProject(row.project_id);
}

/* -------------------------------- volumes ------------------------------- */

export function listVolumes(projectId: string): Volume[] {
  return getDb()
    .prepare(
      "SELECT * FROM volumes WHERE project_id = ? ORDER BY sort_order, created_at"
    )
    .all(projectId) as Volume[];
}

export function createVolume(projectId: string, title: string, summary = "") {
  const db = getDb();
  const max = db
    .prepare(
      "SELECT COALESCE(MAX(sort_order), -1) AS maxOrder FROM volumes WHERE project_id = ?"
    )
    .get(projectId) as { maxOrder: number };
  const id = uid();
  db.prepare(
    "INSERT INTO volumes (id, project_id, title, summary, sort_order, created_at) VALUES (?, ?, ?, ?, ?, ?)"
  ).run(id, projectId, title.trim() || "新的一卷", summary, max.maxOrder + 1, now());
  touchProject(projectId);
  return db.prepare("SELECT * FROM volumes WHERE id = ?").get(id) as Volume;
}

export function updateVolume(
  id: string,
  patch: Partial<Pick<Volume, "title" | "summary">>
) {
  const sets: string[] = [];
  const values: unknown[] = [];
  if (patch.title !== undefined) {
    sets.push("title = ?");
    values.push(patch.title);
  }
  if (patch.summary !== undefined) {
    sets.push("summary = ?");
    values.push(patch.summary);
  }
  if (!sets.length) return;
  values.push(id);
  getDb()
    .prepare(`UPDATE volumes SET ${sets.join(", ")} WHERE id = ?`)
    .run(...values);
  const row = getDb()
    .prepare("SELECT project_id FROM volumes WHERE id = ?")
    .get(id) as { project_id: string } | undefined;
  if (row) touchProject(row.project_id);
}

export function deleteVolume(id: string) {
  const row = getDb()
    .prepare("SELECT project_id FROM volumes WHERE id = ?")
    .get(id) as { project_id: string } | undefined;
  getDb().prepare("DELETE FROM volumes WHERE id = ?").run(id);
  if (row) touchProject(row.project_id);
}

/* ------------------------------- chapters ------------------------------- */

export function listChapters(projectId: string): ChapterMeta[] {
  return getDb()
    .prepare(
      `SELECT id, project_id, volume_id, title, summary, recap, recap_stale, status, sort_order, word_count, canon_at, created_at, updated_at
       FROM chapters WHERE project_id = ? ORDER BY sort_order, created_at`
    )
    .all(projectId) as ChapterMeta[];
}

export function getChapter(id: string): Chapter | undefined {
  return getDb().prepare("SELECT * FROM chapters WHERE id = ?").get(id) as
    | Chapter
    | undefined;
}

export function createChapter(input: {
  projectId: string;
  volumeId?: string | null;
  title: string;
  summary?: string;
  content?: string;
  recap?: string;
  status?: ChapterStatus;
}): Chapter {
  const db = getDb();
  const max = db
    .prepare(
      "SELECT COALESCE(MAX(sort_order), -1) AS maxOrder FROM chapters WHERE project_id = ?"
    )
    .get(input.projectId) as { maxOrder: number };
  const id = uid();
  const ts = now();
  const content = input.content || "";
  db.prepare(
    `INSERT INTO chapters (id, project_id, volume_id, title, summary, content, recap, status, sort_order, word_count, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
  ).run(
    id,
    input.projectId,
    input.volumeId || null,
    input.title.trim(),
    input.summary || "",
    content,
    input.recap || "",
    input.status || (content ? "drafting" : "outline"),
    max.maxOrder + 1,
    countWords(content),
    ts,
    ts
  );
  touchProject(input.projectId);
  return getChapter(id)!;
}

export function updateChapter(
  id: string,
  patch: Partial<
    Pick<
      Chapter,
      "title" | "summary" | "content" | "recap" | "volume_id" | "status"
    > & {
      sort_order: number;
      recap_stale?: number;
    }
  >
) {
  const db = getDb();
  const existing = getChapter(id);
  if (!existing) return;
  const sets: string[] = [];
  const values: unknown[] = [];
  for (const key of [
    "title",
    "summary",
    "content",
    "recap",
    "volume_id",
    "status",
    "sort_order",
  ] as const) {
    if (patch[key] !== undefined) {
      sets.push(`${key} = ?`);
      values.push(patch[key]);
    }
  }
  if (patch.content !== undefined) {
    sets.push("word_count = ?");
    values.push(countWords(patch.content));
    if (patch.content !== existing.content) {
      // 正文发生实质变化后，之前的条目记入不再对应当前内容，需要重新记入。
      sets.push("canon_at = NULL");
    }
  }

  let recapStale: number | undefined;
  if (
    patch.content !== undefined &&
    patch.content !== existing.content &&
    existing.recap.trim()
  ) {
    recapStale = 1;
  }
  if (patch.recap !== undefined && patch.recap !== existing.recap) {
    recapStale = 0;
  }
  if (patch.recap_stale !== undefined) {
    sets.push("recap_stale = ?");
    values.push(patch.recap_stale);
  } else if (recapStale !== undefined) {
    sets.push("recap_stale = ?");
    values.push(recapStale);
  }
  if (!sets.length) return;
  sets.push("updated_at = ?");
  values.push(now(), id);
  db.prepare(`UPDATE chapters SET ${sets.join(", ")} WHERE id = ?`).run(
    ...values
  );
  touchProject(existing.project_id);
}

export function restoreChapterSnapshot(
  id: string,
  snapshot: {
    content: string;
    status: ChapterStatus;
    canon_at: string | null;
  }
) {
  const chapter = getChapter(id);
  if (!chapter) return;
  getDb()
    .prepare(
      `UPDATE chapters
       SET content = ?, status = ?, word_count = ?, canon_at = ?, updated_at = ?
       WHERE id = ?`
    )
    .run(
      snapshot.content,
      snapshot.status,
      countWords(snapshot.content),
      snapshot.canon_at,
      now(),
      id
    );
  touchProject(chapter.project_id);
}

export function deleteChapter(id: string) {
  const existing = getChapter(id);
  if (!existing) return;
  getDb().prepare("DELETE FROM chapters WHERE id = ?").run(id);
  touchProject(existing.project_id);
}

export function listVersions(chapterId: string) {
  return getDb()
    .prepare(
      "SELECT id, chapter_id, word_count, note, created_at FROM chapter_versions WHERE chapter_id = ? ORDER BY created_at DESC"
    )
    .all(chapterId) as Array<{
    id: string;
    chapter_id: string;
    word_count: number;
    note: string;
    created_at: string;
  }>;
}

export function createVersionWithContent(
  chapterId: string,
  content: string,
  note = ""
) {
  const chapter = getChapter(chapterId);
  if (!chapter) throw new Error("章节不存在");
  const id = uid();
  getDb()
    .prepare(
      "INSERT INTO chapter_versions (id, chapter_id, content, word_count, note, created_at) VALUES (?, ?, ?, ?, ?, ?)"
    )
    .run(id, chapterId, content, countWords(content), note, now());
  return id;
}

export function createVersion(chapterId: string, note = "") {
  const chapter = getChapter(chapterId);
  if (!chapter) throw new Error("章节不存在");
  return createVersionWithContent(chapterId, chapter.content, note);
}

export function getVersion(id: string) {
  return getDb()
    .prepare("SELECT * FROM chapter_versions WHERE id = ?")
    .get(id) as
    | {
        id: string;
        chapter_id: string;
        content: string;
        word_count: number;
        note: string;
        created_at: string;
      }
    | undefined;
}

/* ------------------------------- revisions ------------------------------ */

const REVISION_SELECT = `
  SELECT r.*,
    (SELECT COUNT(*) FROM revision_messages m WHERE m.revision_id = r.id) AS message_count
  FROM revisions r
`;

export function listRevisions(
  chapterId: string,
  target?: RevisionTarget
): Revision[] {
  const db = getDb();
  if (target) {
    return db
      .prepare(
        `${REVISION_SELECT}
         WHERE r.chapter_id = ? AND r.target = ?
         ORDER BY CASE r.status WHEN 'open' THEN 0 ELSE 1 END, r.created_at DESC`
      )
      .all(chapterId, target) as Revision[];
  }
  return db
    .prepare(
      `${REVISION_SELECT}
       WHERE r.chapter_id = ?
       ORDER BY CASE r.status WHEN 'open' THEN 0 ELSE 1 END, r.created_at DESC`
    )
    .all(chapterId) as Revision[];
}

export function getRevision(id: string): Revision | undefined {
  return getDb()
    .prepare(`${REVISION_SELECT} WHERE r.id = ?`)
    .get(id) as Revision | undefined;
}

export function createRevision(input: {
  projectId: string;
  chapterId: string;
  target: RevisionTarget;
  quote?: string;
  note: string;
  category: string;
  startOffset?: number | null;
  endOffset?: number | null;
  agentRunId?: string | null;
}): Revision {
  const id = uid();
  const ts = now();
  getDb()
    .prepare(
      `INSERT INTO revisions
        (id, project_id, chapter_id, target, quote, note, category, status, start_offset, end_offset, agent_run_id, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, 'open', ?, ?, ?, ?, ?)`
    )
    .run(
      id,
      input.projectId,
      input.chapterId,
      input.target,
      input.quote || "",
      input.note,
      input.category,
      input.startOffset ?? null,
      input.endOffset ?? null,
      input.agentRunId || null,
      ts,
      ts
    );
  return getRevision(id)!;
}

export function updateRevision(
  id: string,
  patch: Partial<Pick<Revision, "note" | "category" | "status">>
) {
  const sets: string[] = [];
  const values: unknown[] = [];
  for (const key of ["note", "category", "status"] as const) {
    if (patch[key] !== undefined) {
      sets.push(`${key} = ?`);
      values.push(patch[key]);
    }
  }
  if (!sets.length) return;
  if (patch.status !== undefined) {
    sets.push("resolved_at = ?");
    values.push(patch.status === "resolved" ? now() : null);
  }
  sets.push("updated_at = ?");
  values.push(now(), id);
  getDb()
    .prepare(`UPDATE revisions SET ${sets.join(", ")} WHERE id = ?`)
    .run(...values);
}

export function deleteRevision(id: string) {
  getDb().prepare("DELETE FROM revisions WHERE id = ?").run(id);
}

export function listRevisionMessages(revisionId: string): RevisionMessage[] {
  return getDb()
    .prepare(
      "SELECT * FROM revision_messages WHERE revision_id = ? ORDER BY created_at, rowid"
    )
    .all(revisionId) as RevisionMessage[];
}

export function addRevisionMessage(
  revisionId: string,
  role: "user" | "assistant",
  content: string
): RevisionMessage {
  const id = uid();
  const ts = now();
  getDb()
    .prepare(
      "INSERT INTO revision_messages (id, revision_id, role, content, created_at) VALUES (?, ?, ?, ?, ?)"
    )
    .run(id, revisionId, role, content, ts);
  return getDb()
    .prepare("SELECT * FROM revision_messages WHERE id = ?")
    .get(id) as RevisionMessage;
}

/* --------------------------------- canon -------------------------------- */

export function listCanonFacts(projectId: string): CanonFact[] {
  return getDb()
    .prepare(
      `SELECT f.*, ch.title AS chapter_title
       FROM canon_facts f
       LEFT JOIN chapters ch ON ch.id = f.chapter_id
       WHERE f.project_id = ?
       ORDER BY f.created_at DESC`
    )
    .all(projectId) as CanonFact[];
}

export function createCanonFact(input: {
  projectId: string;
  chapterId?: string | null;
  category: string;
  statement: string;
  quote?: string;
}): CanonFact {
  const id = uid();
  const ts = now();
  getDb()
    .prepare(
      `INSERT INTO canon_facts
        (id, project_id, chapter_id, category, statement, quote, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
    )
    .run(
      id,
      input.projectId,
      input.chapterId || null,
      input.category,
      input.statement,
      input.quote || "",
      ts,
      ts
    );
  return getDb()
    .prepare("SELECT * FROM canon_facts WHERE id = ?")
    .get(id) as CanonFact;
}

export function updateCanonFact(
  id: string,
  patch: Partial<Pick<CanonFact, "category" | "statement" | "quote">>
) {
  const sets: string[] = [];
  const values: unknown[] = [];
  for (const key of ["category", "statement", "quote"] as const) {
    if (patch[key] !== undefined) {
      sets.push(`${key} = ?`);
      values.push(patch[key]);
    }
  }
  if (!sets.length) return;
  sets.push("updated_at = ?");
  values.push(now(), id);
  getDb()
    .prepare(`UPDATE canon_facts SET ${sets.join(", ")} WHERE id = ?`)
    .run(...values);
}

export function deleteCanonFact(id: string) {
  getDb().prepare("DELETE FROM canon_facts WHERE id = ?").run(id);
}

export function listCharacterStates(projectId: string): CharacterState[] {
  return getDb()
    .prepare(
      `SELECT s.*, c.name AS character_name, ch.title AS chapter_title
       FROM character_states s
       JOIN characters c ON c.id = s.character_id
       LEFT JOIN chapters ch ON ch.id = s.chapter_id
       WHERE s.project_id = ?
       ORDER BY c.created_at`
    )
    .all(projectId) as CharacterState[];
}

export function upsertCharacterState(input: {
  projectId: string;
  characterId: string;
  chapterId?: string | null;
  location?: string;
  goal?: string;
  knowledge?: string;
  inventory?: string;
  condition?: string;
  relationships?: string;
}) {
  const ts = now();
  getDb()
    .prepare(
      `INSERT INTO character_states
        (id, project_id, character_id, chapter_id, location, goal, knowledge, inventory, condition, relationships, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
       ON CONFLICT(character_id) DO UPDATE SET
         project_id = excluded.project_id,
         chapter_id = excluded.chapter_id,
         location = excluded.location,
         goal = excluded.goal,
         knowledge = excluded.knowledge,
         inventory = excluded.inventory,
         condition = excluded.condition,
         relationships = excluded.relationships,
         updated_at = excluded.updated_at`
    )
    .run(
      uid(),
      input.projectId,
      input.characterId,
      input.chapterId || null,
      input.location || "",
      input.goal || "",
      input.knowledge || "",
      input.inventory || "",
      input.condition || "",
      input.relationships || "",
      ts
    );
}

export function updateCharacterState(
  id: string,
  patch: Partial<
    Pick<
      CharacterState,
      | "location"
      | "goal"
      | "knowledge"
      | "inventory"
      | "condition"
      | "relationships"
    >
  >
) {
  const sets: string[] = [];
  const values: unknown[] = [];
  for (const key of [
    "location",
    "goal",
    "knowledge",
    "inventory",
    "condition",
    "relationships",
  ] as const) {
    if (patch[key] !== undefined) {
      sets.push(`${key} = ?`);
      values.push(patch[key]);
    }
  }
  if (!sets.length) return;
  sets.push("updated_at = ?");
  values.push(now(), id);
  getDb()
    .prepare(`UPDATE character_states SET ${sets.join(", ")} WHERE id = ?`)
    .run(...values);
}

export function listPlotThreads(projectId: string): PlotThread[] {
  return getDb()
    .prepare(
      `SELECT t.*, i.title AS introduced_title, l.title AS last_touched_title
       FROM plot_threads t
       LEFT JOIN chapters i ON i.id = t.introduced_chapter_id
       LEFT JOIN chapters l ON l.id = t.last_touched_chapter_id
       WHERE t.project_id = ?
       ORDER BY CASE t.status
         WHEN 'open' THEN 0
         WHEN 'advanced' THEN 1
         ELSE 2
       END, t.updated_at DESC`
    )
    .all(projectId) as PlotThread[];
}

export function createPlotThread(input: {
  projectId: string;
  name: string;
  status?: string;
  introducedChapterId?: string | null;
  plannedPayoff?: string;
  notes?: string;
  lastTouchedChapterId?: string | null;
}): PlotThread {
  const id = uid();
  const ts = now();
  getDb()
    .prepare(
      `INSERT INTO plot_threads
        (id, project_id, name, status, introduced_chapter_id, planned_payoff, notes, last_touched_chapter_id, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    )
    .run(
      id,
      input.projectId,
      input.name,
      input.status || "open",
      input.introducedChapterId || null,
      input.plannedPayoff || "",
      input.notes || "",
      input.lastTouchedChapterId || input.introducedChapterId || null,
      ts,
      ts
    );
  return getDb()
    .prepare("SELECT * FROM plot_threads WHERE id = ?")
    .get(id) as PlotThread;
}

export function updatePlotThread(
  id: string,
  patch: Partial<
    Pick<
      PlotThread,
      "name" | "status" | "planned_payoff" | "notes" | "last_touched_chapter_id"
    >
  >
) {
  const sets: string[] = [];
  const values: unknown[] = [];
  for (const key of [
    "name",
    "status",
    "planned_payoff",
    "notes",
    "last_touched_chapter_id",
  ] as const) {
    if (patch[key] !== undefined) {
      sets.push(`${key} = ?`);
      values.push(patch[key]);
    }
  }
  if (!sets.length) return;
  sets.push("updated_at = ?");
  values.push(now(), id);
  getDb()
    .prepare(`UPDATE plot_threads SET ${sets.join(", ")} WHERE id = ?`)
    .run(...values);
}

export function deletePlotThread(id: string) {
  getDb().prepare("DELETE FROM plot_threads WHERE id = ?").run(id);
}

export function listTimelineEvents(projectId: string): TimelineEvent[] {
  return getDb()
    .prepare(
      `SELECT e.*, ch.title AS chapter_title
       FROM timeline_events e
       LEFT JOIN chapters ch ON ch.id = e.chapter_id
       WHERE e.project_id = ?
       ORDER BY e.sort_order, e.created_at`
    )
    .all(projectId) as TimelineEvent[];
}

export function createTimelineEvent(input: {
  projectId: string;
  chapterId?: string | null;
  title: string;
  description?: string;
  storyTime?: string;
  sortOrder?: number;
}) {
  getDb()
    .prepare(
      `INSERT INTO timeline_events
        (id, project_id, chapter_id, title, description, story_time, sort_order, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
    )
    .run(
      uid(),
      input.projectId,
      input.chapterId || null,
      input.title,
      input.description || "",
      input.storyTime || "",
      input.sortOrder ?? 0,
      now()
    );
}

export function getCanonBundle(projectId: string) {
  return {
    facts: listCanonFacts(projectId),
    characterStates: listCharacterStates(projectId),
    threads: listPlotThreads(projectId),
    timeline: listTimelineEvents(projectId),
  };
}

export function markChapterCanon(chapterId: string, recap?: string) {
  const ts = now();
  if (recap && recap.trim()) {
    getDb()
      .prepare(
        "UPDATE chapters SET recap = ?, recap_stale = 0, canon_at = ?, updated_at = ? WHERE id = ?"
      )
      .run(recap.trim(), ts, ts, chapterId);
  } else {
    getDb()
      .prepare("UPDATE chapters SET canon_at = ?, updated_at = ? WHERE id = ?")
      .run(ts, ts, chapterId);
  }
}

export function saveBookAudit(
  projectId: string,
  result: unknown,
  model: string
) {
  const id = uid();
  const ts = now();
  getDb()
    .prepare(
      "INSERT INTO book_audits (id, project_id, result, model, created_at) VALUES (?, ?, ?, ?, ?)"
    )
    .run(id, projectId, JSON.stringify(result), model, ts);
  return { id, created_at: ts };
}

export function getLatestBookAudit(projectId: string) {
  const row = getDb()
    .prepare(
      "SELECT id, project_id, result, model, created_at FROM book_audits WHERE project_id = ? ORDER BY created_at DESC LIMIT 1"
    )
    .get(projectId) as
    | {
        id: string;
        project_id: string;
        result: string;
        model: string;
        created_at: string;
      }
    | undefined;
  if (!row) return null;
  try {
    return {
      id: row.id,
      model: row.model,
      created_at: row.created_at,
      result: JSON.parse(row.result) as unknown,
    };
  } catch {
    return null;
  }
}

/* ------------------------------- agent runs ------------------------------ */

type AgentRunRow = {
  id: string;
  project_id: string;
  chapter_id: string | null;
  mode: string;
  status: string;
  current_step: string;
  options: string;
  error: string;
  created_at: string;
  started_at: string | null;
  finished_at: string | null;
  updated_at: string;
  chapter_title?: string | null;
};

type AgentStepRow = {
  id: string;
  run_id: string;
  step_key: string;
  title: string;
  role: string;
  sort_order: number;
  status: string;
  output: string;
  data: string;
  error: string;
  model: string;
  prompt_tokens: number;
  completion_tokens: number;
  cost: number;
  duration_ms: number;
  started_at: string | null;
  finished_at: string | null;
  created_at: string;
  updated_at: string;
};

function jsonObject(value: string): Record<string, unknown> {
  try {
    const parsed = JSON.parse(value);
    return parsed && typeof parsed === "object"
      ? (parsed as Record<string, unknown>)
      : {};
  } catch {
    return {};
  }
}

function mapAgentRun(row: AgentRunRow): AgentRun {
  const options = jsonObject(row.options);
  const mode: AgentRunMode =
    row.mode === "review" ? "review" : row.mode === "eval" ? "eval" : "full";
  return {
    id: row.id,
    project_id: row.project_id,
    chapter_id: row.chapter_id,
    mode,
    status: row.status as AgentRunStatus,
    current_step: row.current_step,
    options: {
      overwrite: Boolean(options.overwrite),
      annotate: options.annotate !== false,
      evalVariantId:
        typeof options.evalVariantId === "string"
          ? options.evalVariantId
          : undefined,
      model: typeof options.model === "string" ? options.model : undefined,
      reviewModel:
        typeof options.reviewModel === "string"
          ? options.reviewModel
          : undefined,
      reviewThinking:
        typeof options.reviewThinking === "boolean"
          ? options.reviewThinking
          : undefined,
      writingThinking:
        typeof options.writingThinking === "boolean"
          ? options.writingThinking
          : undefined,
    },
    error: row.error,
    created_at: row.created_at,
    started_at: row.started_at,
    finished_at: row.finished_at,
    updated_at: row.updated_at,
    chapter_title: row.chapter_title || undefined,
  };
}

function mapAgentStep(row: AgentStepRow): AgentStep {
  return {
    id: row.id,
    run_id: row.run_id,
    step_key: row.step_key as AgentStepKey,
    title: row.title,
    role: row.role,
    sort_order: row.sort_order,
    status: row.status as AgentStepStatus,
    output: row.output,
    data: jsonObject(row.data),
    error: row.error,
    model: row.model,
    prompt_tokens: row.prompt_tokens,
    completion_tokens: row.completion_tokens,
    cost: row.cost,
    duration_ms: row.duration_ms,
    started_at: row.started_at,
    finished_at: row.finished_at,
    created_at: row.created_at,
    updated_at: row.updated_at,
  };
}

export function listAgentSteps(runId: string): AgentStep[] {
  return (
    getDb()
      .prepare(
        "SELECT * FROM agent_steps WHERE run_id = ? ORDER BY sort_order, created_at"
      )
      .all(runId) as AgentStepRow[]
  ).map(mapAgentStep);
}

export function getAgentRun(id: string): AgentRun | undefined {
  const row = getDb()
    .prepare(
      `SELECT r.*, ch.title AS chapter_title
       FROM agent_runs r
       LEFT JOIN chapters ch ON ch.id = r.chapter_id
       WHERE r.id = ?`
    )
    .get(id) as AgentRunRow | undefined;
  return row ? mapAgentRun(row) : undefined;
}

export function getAgentRunDetail(id: string): AgentRunDetail | undefined {
  const run = getAgentRun(id);
  if (!run) return undefined;
  return { ...run, steps: listAgentSteps(id) };
}

export function listAgentRuns(projectId: string, limit = 12): AgentRunDetail[] {
  const rows = getDb()
    .prepare(
      `SELECT r.*, ch.title AS chapter_title
       FROM agent_runs r
       LEFT JOIN chapters ch ON ch.id = r.chapter_id
       WHERE r.project_id = ?
       ORDER BY r.created_at DESC
       LIMIT ?`
    )
    .all(projectId, Math.min(Math.max(limit, 1), 50)) as AgentRunRow[];
  return rows.map((row) => ({
    ...mapAgentRun(row),
    steps: listAgentSteps(row.id),
  }));
}

export function createAgentRun(input: {
  projectId: string;
  chapterId: string;
  mode: AgentRunMode;
  options: AgentRunOptions;
  steps: Array<{ stepKey: AgentStepKey; title: string; role: string }>;
}): AgentRunDetail {
  const db = getDb();
  const ts = now();
  const runId = uid();
  const insertRun = db.prepare(
    `INSERT INTO agent_runs
      (id, project_id, chapter_id, mode, status, current_step, options, error, created_at, updated_at)
     VALUES (?, ?, ?, ?, 'queued', '', ?, '', ?, ?)`
  );
  const insertStep = db.prepare(
    `INSERT INTO agent_steps
      (id, run_id, step_key, title, role, sort_order, status, output, data, error, model, prompt_tokens, completion_tokens, duration_ms, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, 'pending', '', '{}', '', '', 0, 0, 0, ?, ?)`
  );
  const create = db.transaction(() => {
    insertRun.run(
      runId,
      input.projectId,
      input.chapterId,
      input.mode,
      JSON.stringify(input.options),
      ts,
      ts
    );
    input.steps.forEach((step, index) => {
      insertStep.run(
        uid(),
        runId,
        step.stepKey,
        step.title,
        step.role,
        index,
        ts,
        ts
      );
    });
  });
  create();
  return getAgentRunDetail(runId)!;
}

export function updateAgentRun(
  id: string,
  patch: Partial<{
    status: AgentRunStatus;
    current_step: string;
    error: string;
    started_at: string | null;
    finished_at: string | null;
  }>
) {
  const sets: string[] = [];
  const values: unknown[] = [];
  for (const key of [
    "status",
    "current_step",
    "error",
    "started_at",
    "finished_at",
  ] as const) {
    if (patch[key] !== undefined) {
      sets.push(`${key} = ?`);
      values.push(patch[key]);
    }
  }
  if (!sets.length) return;
  sets.push("updated_at = ?");
  values.push(now(), id);
  getDb()
    .prepare(`UPDATE agent_runs SET ${sets.join(", ")} WHERE id = ?`)
    .run(...values);
}

export function updateAgentStep(
  id: string,
  patch: Partial<{
    status: AgentStepStatus;
    output: string;
    data: Record<string, unknown>;
    error: string;
    model: string;
    prompt_tokens: number;
    completion_tokens: number;
    cost: number;
    duration_ms: number;
    started_at: string | null;
    finished_at: string | null;
  }>
) {
  const sets: string[] = [];
  const values: unknown[] = [];
  for (const key of [
    "status",
    "output",
    "error",
    "model",
    "prompt_tokens",
    "completion_tokens",
    "cost",
    "duration_ms",
    "started_at",
    "finished_at",
  ] as const) {
    if (patch[key] !== undefined) {
      sets.push(`${key} = ?`);
      values.push(patch[key]);
    }
  }
  if (patch.data !== undefined) {
    sets.push("data = ?");
    values.push(JSON.stringify(patch.data));
  }
  if (!sets.length) return;
  sets.push("updated_at = ?");
  values.push(now(), id);
  getDb()
    .prepare(`UPDATE agent_steps SET ${sets.join(", ")} WHERE id = ?`)
    .run(...values);
}

export function claimNextAgentRun(): AgentRun | undefined {
  const db = getDb();
  const claim = db.transaction(() => {
    const row = db
      .prepare(
        `SELECT r.*, ch.title AS chapter_title
         FROM agent_runs r
         LEFT JOIN chapters ch ON ch.id = r.chapter_id
         WHERE r.status = 'queued'
         ORDER BY r.created_at
         LIMIT 1`
      )
      .get() as AgentRunRow | undefined;
    if (!row) return undefined;
    const ts = now();
    const result = db
      .prepare(
        "UPDATE agent_runs SET status = 'running', started_at = COALESCE(started_at, ?), updated_at = ? WHERE id = ? AND status = 'queued'"
      )
      .run(ts, ts, row.id);
    if (result.changes !== 1) return undefined;
    return mapAgentRun({
      ...row,
      status: "running",
      started_at: row.started_at || ts,
      updated_at: ts,
    });
  });
  return claim();
}

export function recoverInterruptedAgentRuns() {
  const db = getDb();
  const ts = now();
  db.prepare(
    "UPDATE agent_steps SET status = 'pending', started_at = NULL, updated_at = ? WHERE status = 'running'"
  ).run(ts);
  db.prepare(
    "UPDATE agent_runs SET status = 'paused', error = ?, updated_at = ? WHERE status = 'running'"
  ).run(
    "应用重启，任务已暂停。点击「继续」可从当前步骤恢复。",
    ts
  );
}

export function resetAgentRunFromStep(runId: string, stepKey?: string) {
  const run = getAgentRun(runId);
  if (!run) throw new Error("任务不存在。");
  if (run.status === "running" || run.status === "queued") {
    throw new Error("任务正在执行，请先暂停或等待完成。");
  }
  const steps = listAgentSteps(runId);
  if (!steps.length) throw new Error("任务没有可重试的步骤。");

  let index = -1;
  if (stepKey) {
    index = steps.findIndex((step) => step.step_key === stepKey);
    if (index < 0) throw new Error("找不到要重试的步骤。");
  } else {
    index = steps.findIndex(
      (step) => step.status === "failed" || step.status === "pending"
    );
    if (index < 0) index = steps.length - 1;
  }

  const db = getDb();
  const ts = now();
  const reset = db.transaction(() => {
    for (const step of steps.slice(index)) {
      db.prepare(
        `UPDATE agent_steps
         SET status = 'pending', output = '', data = '{}', error = '',
             model = '', prompt_tokens = 0, completion_tokens = 0,
             cost = 0, duration_ms = 0, started_at = NULL, finished_at = NULL,
             updated_at = ?
         WHERE id = ?`
      ).run(ts, step.id);
    }
    db.prepare(
      `UPDATE agent_runs
       SET status = 'queued', error = '', current_step = '',
           finished_at = NULL, updated_at = ?
       WHERE id = ?`
    ).run(ts, runId);
  });
  reset();
  return getAgentRunDetail(runId)!;
}

export function hasQueuedAgentRuns(): boolean {
  const row = getDb()
    .prepare("SELECT COUNT(*) AS count FROM agent_runs WHERE status = 'queued'")
    .get() as { count: number };
  return row.count > 0;
}

export function deleteAgentRun(id: string) {
  const run = getAgentRun(id);
  if (!run) return;
  if (run.status === "running" || run.status === "queued") {
    throw new Error("任务正在执行，不能删除。");
  }
  const db = getDb();
  const remove = db.transaction(() => {
    db.prepare(
      "UPDATE revisions SET agent_run_id = NULL WHERE agent_run_id = ?"
    ).run(id);
    db.prepare("DELETE FROM agent_runs WHERE id = ?").run(id);
  });
  remove();
}

export function deleteAgentRunRevisions(runId: string) {
  getDb().prepare("DELETE FROM revisions WHERE agent_run_id = ?").run(runId);
}

/* --------------------------------- usage -------------------------------- */

export function recordAiUsage(input: {
  projectId: string;
  chapterId?: string | null;
  kind: string;
  model: string;
  promptTokens: number;
  completionTokens: number;
  cost?: number;
  durationMs: number;
}) {
  getDb()
    .prepare(
      `INSERT INTO ai_usage
        (id, project_id, chapter_id, kind, model, prompt_tokens, completion_tokens, cost, duration_ms, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    )
    .run(
      uid(),
      input.projectId,
      input.chapterId || null,
      input.kind,
      input.model,
      Math.max(0, Math.round(input.promptTokens)),
      Math.max(0, Math.round(input.completionTokens)),
      Math.max(0, input.cost || 0),
      Math.max(0, Math.round(input.durationMs)),
      now()
    );
}

export function getProjectUsage(projectId: string) {
  return getDb()
    .prepare(
      `SELECT COUNT(*) AS calls,
              COALESCE(SUM(prompt_tokens), 0) AS promptTokens,
              COALESCE(SUM(completion_tokens), 0) AS completionTokens,
              COALESCE(SUM(cost), 0) AS cost
       FROM ai_usage WHERE project_id = ?`
    )
    .get(projectId) as {
    calls: number;
    promptTokens: number;
    completionTokens: number;
    cost: number;
  };
}

export function getUsageBreakdown(projectId: string): {
  rows: UsageBreakdownRow[];
  summary: UsageSummary;
} {
  const rows = getDb()
    .prepare(
      `SELECT model, kind,
              COUNT(*) AS calls,
              COALESCE(SUM(prompt_tokens), 0) AS promptTokens,
              COALESCE(SUM(completion_tokens), 0) AS completionTokens,
              COALESCE(SUM(cost), 0) AS cost,
              COALESCE(SUM(duration_ms), 0) AS durationMs
       FROM ai_usage
       WHERE project_id = ?
       GROUP BY model, kind
       ORDER BY calls DESC`
    )
    .all(projectId) as UsageBreakdownRow[];

  const modelMap = new Map<
    string,
    { model: string; calls: number; tokens: number; cost: number }
  >();
  const kindMap = new Map<
    string,
    { kind: string; calls: number; tokens: number; cost: number }
  >();
  let calls = 0;
  let promptTokens = 0;
  let completionTokens = 0;
  let cost = 0;

  for (const row of rows) {
    const tokens = row.promptTokens + row.completionTokens;
    calls += row.calls;
    promptTokens += row.promptTokens;
    completionTokens += row.completionTokens;
    cost += row.cost;

    const model = modelMap.get(row.model) || {
      model: row.model || "未记录",
      calls: 0,
      tokens: 0,
      cost: 0,
    };
    model.calls += row.calls;
    model.tokens += tokens;
    model.cost += row.cost;
    modelMap.set(row.model, model);

    const kind = kindMap.get(row.kind) || {
      kind: row.kind,
      calls: 0,
      tokens: 0,
      cost: 0,
    };
    kind.calls += row.calls;
    kind.tokens += tokens;
    kind.cost += row.cost;
    kindMap.set(row.kind, kind);
  }

  return {
    rows,
    summary: {
      calls,
      promptTokens,
      completionTokens,
      cost,
      byModel: [...modelMap.values()].sort((a, b) => b.calls - a.calls),
      byKind: [...kindMap.values()].sort((a, b) => b.calls - a.calls),
    },
  };
}

/* --------------------------------- eval --------------------------------- */

type EvalExperimentRow = {
  id: string;
  project_id: string;
  batch_id: string | null;
  chapter_id: string | null;
  name: string;
  prompt_version: string;
  notes: string;
  baseline_content: string;
  baseline_status: string;
  baseline_canon_at: string | null;
  created_at: string;
  updated_at: string;
  chapter_title?: string | null;
};

type EvalVariantRow = {
  id: string;
  experiment_id: string;
  label: string;
  model: string;
  review_model: string;
  review_thinking: number;
  agent_run_id: string | null;
  generated_content: string;
  metrics: string;
  ratings: string;
  notes: string;
  created_at: string;
  updated_at: string;
};

function parseEvalMetrics(value: string): EvalMetrics | null {
  if (!value) return null;
  try {
    const parsed = JSON.parse(value);
    return parsed && typeof parsed === "object"
      ? (parsed as EvalMetrics)
      : null;
  } catch {
    return null;
  }
}

function parseEvalRatings(value: string): EvalRatings {
  try {
    const parsed = JSON.parse(value);
    return parsed && typeof parsed === "object"
      ? (parsed as EvalRatings)
      : {};
  } catch {
    return {};
  }
}

function mapEvalExperiment(row: EvalExperimentRow): EvalExperiment {
  return {
    id: row.id,
    project_id: row.project_id,
    batch_id: row.batch_id,
    chapter_id: row.chapter_id,
    name: row.name,
    prompt_version: row.prompt_version,
    notes: row.notes,
    baseline_content: row.baseline_content,
    baseline_status: row.baseline_status as ChapterStatus,
    baseline_canon_at: row.baseline_canon_at,
    created_at: row.created_at,
    updated_at: row.updated_at,
    chapter_title: row.chapter_title || undefined,
  };
}

function mapEvalVariant(row: EvalVariantRow): EvalVariant {
  return {
    id: row.id,
    experiment_id: row.experiment_id,
    label: row.label,
    model: row.model,
    review_model: row.review_model,
    review_thinking: Boolean(row.review_thinking),
    agent_run_id: row.agent_run_id,
    generated_content: row.generated_content,
    metrics: parseEvalMetrics(row.metrics),
    ratings: parseEvalRatings(row.ratings),
    notes: row.notes,
    created_at: row.created_at,
    updated_at: row.updated_at,
  };
}

export function createEvalExperiment(input: {
  projectId: string;
  batchId?: string | null;
  chapterId: string;
  name: string;
  promptVersion: string;
  notes: string;
  baselineContent: string;
  baselineStatus: ChapterStatus;
  baselineCanonAt: string | null;
  variants: Array<{
    label: string;
    model: string;
    reviewModel: string;
    reviewThinking: boolean;
  }>;
}): EvalExperimentDetail {
  const db = getDb();
  const ts = now();
  const experimentId = uid();
  const insertExperiment = db.prepare(
    `INSERT INTO eval_experiments
      (id, project_id, batch_id, chapter_id, name, prompt_version, notes, baseline_content, baseline_status, baseline_canon_at, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
  );
  const insertVariant = db.prepare(
    `INSERT INTO eval_variants
      (id, experiment_id, label, model, review_model, review_thinking, agent_run_id, generated_content, metrics, ratings, notes, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, NULL, '', '', '{}', '', ?, ?)`
  );
  const create = db.transaction(() => {
    insertExperiment.run(
      experimentId,
      input.projectId,
      input.batchId || null,
      input.chapterId,
      input.name,
      input.promptVersion,
      input.notes,
      input.baselineContent,
      input.baselineStatus,
      input.baselineCanonAt,
      ts,
      ts
    );
    input.variants.forEach((variant) => {
      insertVariant.run(
        uid(),
        experimentId,
        variant.label,
        variant.model,
        variant.reviewModel,
        variant.reviewThinking ? 1 : 0,
        ts,
        ts
      );
    });
  });
  create();
  return getEvalExperimentDetail(experimentId)!;
}

export function listEvalVariants(experimentId: string): EvalVariant[] {
  return (
    getDb()
      .prepare(
        "SELECT * FROM eval_variants WHERE experiment_id = ? ORDER BY created_at, rowid"
      )
      .all(experimentId) as EvalVariantRow[]
  ).map(mapEvalVariant);
}

export function getEvalVariant(id: string): EvalVariant | undefined {
  const row = getDb()
    .prepare("SELECT * FROM eval_variants WHERE id = ?")
    .get(id) as EvalVariantRow | undefined;
  return row ? mapEvalVariant(row) : undefined;
}

export function getEvalVariantContext(variantId: string):
  | {
      variant_id: string;
      experiment_id: string;
      project_id: string;
      chapter_id: string | null;
      baseline_content: string;
      baseline_status: ChapterStatus;
      baseline_canon_at: string | null;
    }
  | undefined {
  const row = getDb()
    .prepare(
      `SELECT v.id AS variant_id, v.experiment_id, e.project_id, e.chapter_id,
              e.baseline_content, e.baseline_status, e.baseline_canon_at
       FROM eval_variants v
       JOIN eval_experiments e ON e.id = v.experiment_id
       WHERE v.id = ?`
    )
    .get(variantId) as
    | {
        variant_id: string;
        experiment_id: string;
        project_id: string;
        chapter_id: string | null;
        baseline_content: string;
        baseline_status: string;
        baseline_canon_at: string | null;
      }
    | undefined;
  if (!row) return undefined;
  return {
    ...row,
    baseline_status: row.baseline_status as ChapterStatus,
  };
}

export function updateEvalVariant(
  id: string,
  patch: Partial<{
    agent_run_id: string | null;
    generated_content: string;
    metrics: EvalMetrics | null;
    ratings: EvalRatings;
    notes: string;
  }>
) {
  const sets: string[] = [];
  const values: unknown[] = [];
  for (const key of [
    "agent_run_id",
    "generated_content",
    "notes",
  ] as const) {
    if (patch[key] !== undefined) {
      sets.push(`${key} = ?`);
      values.push(patch[key]);
    }
  }
  if (patch.metrics !== undefined) {
    sets.push("metrics = ?");
    values.push(patch.metrics ? JSON.stringify(patch.metrics) : "");
  }
  if (patch.ratings !== undefined) {
    sets.push("ratings = ?");
    values.push(JSON.stringify(patch.ratings));
  }
  if (!sets.length) return;
  sets.push("updated_at = ?");
  values.push(now(), id);
  getDb()
    .prepare(`UPDATE eval_variants SET ${sets.join(", ")} WHERE id = ?`)
    .run(...values);
}

export function clearEvalVariantResult(id: string) {
  updateEvalVariant(id, {
    generated_content: "",
    metrics: null,
    ratings: {},
    notes: "",
  });
}

export function getEvalExperiment(id: string): EvalExperiment | undefined {
  const row = getDb()
    .prepare(
      `SELECT e.*, ch.title AS chapter_title
       FROM eval_experiments e
       LEFT JOIN chapters ch ON ch.id = e.chapter_id
       WHERE e.id = ?`
    )
    .get(id) as EvalExperimentRow | undefined;
  return row ? mapEvalExperiment(row) : undefined;
}

export function getEvalExperimentDetail(
  id: string
): EvalExperimentDetail | undefined {
  const experiment = getEvalExperiment(id);
  if (!experiment) return undefined;

  const variants: EvalVariantDetail[] = listEvalVariants(id).map((variant) => {
    const run = variant.agent_run_id
      ? getAgentRun(variant.agent_run_id)
      : undefined;
    const steps = run ? listAgentSteps(run.id) : [];
    const reviewStep = steps.find((step) => step.step_key === "review");
    const review =
      (reviewStep?.data.result as ContinuityResult | undefined) || null;
    return {
      ...variant,
      run_status: run?.status || null,
      run_current_step: run?.current_step || "",
      run_error: run?.error || "",
      steps_done: steps.filter(
        (step) => step.status === "completed" || step.status === "skipped"
      ).length,
      steps_total: steps.length,
      review,
    };
  });

  return {
    ...experiment,
    baseline_words: countWords(experiment.baseline_content),
    variants,
  };
}

export function listEvalExperiments(
  projectId: string,
  limit = 8
): EvalExperimentDetail[] {
  const rows = getDb()
    .prepare(
      "SELECT id FROM eval_experiments WHERE project_id = ? ORDER BY created_at DESC LIMIT ?"
    )
    .all(projectId, Math.min(Math.max(limit, 1), 30)) as Array<{ id: string }>;
  return rows
    .map((row) => getEvalExperimentDetail(row.id))
    .filter((row): row is EvalExperimentDetail => Boolean(row));
}

export function deleteEvalExperiment(id: string) {
  const detail = getEvalExperimentDetail(id);
  if (!detail) return;
  if (
    detail.variants.some(
      (variant) =>
        variant.run_status === "running" ||
        variant.run_status === "queued" ||
        variant.run_status === "paused"
    )
  ) {
    throw new Error("有变体正在排队、运行或暂停，请先处理后再删除实验。");
  }
  const db = getDb();
  const remove = db.transaction(() => {
    db.prepare("DELETE FROM eval_experiments WHERE id = ?").run(id);
  });
  remove();
  for (const variant of detail.variants) {
    if (!variant.agent_run_id) continue;
    const run = getAgentRun(variant.agent_run_id);
    if (run) {
      deleteAgentRun(run.id);
    }
  }
}

/* ------------------------------- eval batch ------------------------------ */

type EvalBatchRow = {
  id: string;
  project_id: string;
  name: string;
  prompt_version: string;
  notes: string;
  chapter_ids: string;
  variant_configs: string;
  created_at: string;
  updated_at: string;
};

function jsonArray<T>(value: string): T[] {
  try {
    const parsed = JSON.parse(value);
    return Array.isArray(parsed) ? (parsed as T[]) : [];
  } catch {
    return [];
  }
}

function mapEvalBatch(row: EvalBatchRow): EvalBatch {
  return {
    id: row.id,
    project_id: row.project_id,
    name: row.name,
    prompt_version: row.prompt_version,
    notes: row.notes,
    chapter_ids: jsonArray<string>(row.chapter_ids),
    variant_configs: jsonArray<EvalVariantConfig>(row.variant_configs),
    created_at: row.created_at,
    updated_at: row.updated_at,
  };
}

export function createEvalBatch(input: {
  projectId: string;
  name: string;
  promptVersion: string;
  notes: string;
  chapterIds: string[];
  variantConfigs: EvalVariantConfig[];
}): EvalBatch {
  const id = uid();
  const ts = now();
  getDb()
    .prepare(
      `INSERT INTO eval_batches
        (id, project_id, name, prompt_version, notes, chapter_ids, variant_configs, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
    )
    .run(
      id,
      input.projectId,
      input.name,
      input.promptVersion,
      input.notes,
      JSON.stringify(input.chapterIds),
      JSON.stringify(input.variantConfigs),
      ts,
      ts
    );
  return getEvalBatch(id)!;
}

export function getEvalBatch(id: string): EvalBatch | undefined {
  const row = getDb()
    .prepare("SELECT * FROM eval_batches WHERE id = ?")
    .get(id) as EvalBatchRow | undefined;
  return row ? mapEvalBatch(row) : undefined;
}

export function getEvalBatchDetail(
  id: string
): EvalBatchDetail | undefined {
  const batch = getEvalBatch(id);
  if (!batch) return undefined;
  const rows = getDb()
    .prepare(
      "SELECT id FROM eval_experiments WHERE batch_id = ? ORDER BY created_at, rowid"
    )
    .all(id) as Array<{ id: string }>;
  const experiments = rows
    .map((row) => getEvalExperimentDetail(row.id))
    .filter((item): item is EvalExperimentDetail => Boolean(item));
  return {
    ...batch,
    experiments,
    aggregate: aggregateVariants(experiments),
  };
}

export function listEvalBatches(
  projectId: string,
  limit = 5
): EvalBatchDetail[] {
  const rows = getDb()
    .prepare(
      "SELECT id FROM eval_batches WHERE project_id = ? ORDER BY created_at DESC LIMIT ?"
    )
    .all(projectId, Math.min(Math.max(limit, 1), 20)) as Array<{ id: string }>;
  return rows
    .map((row) => getEvalBatchDetail(row.id))
    .filter((item): item is EvalBatchDetail => Boolean(item));
}

export function deleteEvalBatch(id: string) {
  const detail = getEvalBatchDetail(id);
  if (!detail) return;
  const active = detail.experiments.some((experiment) =>
    experiment.variants.some(
      (variant) =>
        variant.run_status === "running" ||
        variant.run_status === "queued" ||
        variant.run_status === "paused"
    )
  );
  if (active) {
    throw new Error("评测集中还有方案在排队、运行或暂停，请先处理后再删除。");
  }
  for (const experiment of detail.experiments) {
    deleteEvalExperiment(experiment.id);
  }
  getDb().prepare("DELETE FROM eval_batches WHERE id = ?").run(id);
}

export function listAllEvalExperiments(
  projectId: string,
  limit = 50
): EvalExperimentDetail[] {
  const rows = getDb()
    .prepare(
      "SELECT id FROM eval_experiments WHERE project_id = ? ORDER BY created_at DESC LIMIT ?"
    )
    .all(projectId, Math.min(Math.max(limit, 1), 100)) as Array<{ id: string }>;
  return rows
    .map((row) => getEvalExperimentDetail(row.id))
    .filter((item): item is EvalExperimentDetail => Boolean(item));
}

/* ------------------------------- settings ------------------------------- */

export function getAIConfig(): AIConfig {
  const row = getDb()
    .prepare("SELECT value FROM app_settings WHERE key = 'ai'")
    .get() as { value: string } | undefined;
  if (!row) return { ...DEFAULT_AI_CONFIG };
  try {
    return { ...DEFAULT_AI_CONFIG, ...(JSON.parse(row.value) as Partial<AIConfig>) };
  } catch {
    return { ...DEFAULT_AI_CONFIG };
  }
}

export function getReviewConfig(): AIConfig {
  const config = getAIConfig();
  const model = (config.reviewModel || "").trim();
  return {
    ...config,
    model: model || config.model,
    temperature: 0.3,
  };
}

export function saveAIConfig(config: AIConfig) {
  getDb()
    .prepare(
      "INSERT INTO app_settings (key, value) VALUES ('ai', ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value"
    )
    .run(JSON.stringify(config));
}

/* ------------------------------ workspace ------------------------------- */

export function getWorkspace(projectId: string) {
  const project = getProject(projectId);
  if (!project) return null;
  return {
    project,
    entries: listEntries(projectId),
    characters: listCharacters(projectId),
    volumes: listVolumes(projectId),
    chapters: listChapters(projectId),
  };
}
