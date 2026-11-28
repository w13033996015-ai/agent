import Database from "better-sqlite3";
import fs from "node:fs";
import path from "node:path";
import {
  AIConfig,
  Chapter,
  ChapterMeta,
  ChapterStatus,
  Character,
  DEFAULT_AI_CONFIG,
  Entry,
  Project,
  ProjectStats,
  Revision,
  RevisionMessage,
  RevisionTarget,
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
      status TEXT NOT NULL DEFAULT 'outline',
      sort_order INTEGER NOT NULL DEFAULT 0,
      word_count INTEGER NOT NULL DEFAULT 0,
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
  `);

  // 轻量迁移：为旧数据库补上前情记忆字段
  const chapterCols = db
    .prepare("PRAGMA table_info(chapters)")
    .all() as Array<{ name: string }>;
  if (!chapterCols.some((column) => column.name === "recap")) {
    db.exec("ALTER TABLE chapters ADD COLUMN recap TEXT NOT NULL DEFAULT ''");
  }

  // 轻量迁移：作品回收站（软删除）
  const projectCols = db
    .prepare("PRAGMA table_info(projects)")
    .all() as Array<{ name: string }>;
  if (!projectCols.some((column) => column.name === "deleted_at")) {
    db.exec("ALTER TABLE projects ADD COLUMN deleted_at TEXT");
  }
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
      `SELECT id, project_id, volume_id, title, summary, recap, status, sort_order, word_count, created_at, updated_at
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
  }
  if (!sets.length) return;
  sets.push("updated_at = ?");
  values.push(now(), id);
  db.prepare(`UPDATE chapters SET ${sets.join(", ")} WHERE id = ?`).run(
    ...values
  );
  touchProject(existing.project_id);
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

export function createVersion(chapterId: string, note = "") {
  const chapter = getChapter(chapterId);
  if (!chapter) throw new Error("章节不存在");
  const id = uid();
  getDb()
    .prepare(
      "INSERT INTO chapter_versions (id, chapter_id, content, word_count, note, created_at) VALUES (?, ?, ?, ?, ?, ?)"
    )
    .run(id, chapterId, chapter.content, chapter.word_count, note, now());
  return id;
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
}): Revision {
  const id = uid();
  const ts = now();
  getDb()
    .prepare(
      `INSERT INTO revisions
        (id, project_id, chapter_id, target, quote, note, category, status, start_offset, end_offset, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, 'open', ?, ?, ?, ?)`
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
