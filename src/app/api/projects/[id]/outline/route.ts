import { getDb, getProject, now, uid } from "@/lib/db";
import { fail, jsonError, ok, readBody, str } from "@/lib/http";

type Params = { params: Promise<{ id: string }> };

type OutlineVolume = {
  title?: unknown;
  summary?: unknown;
  chapters?: Array<{ title?: unknown; summary?: unknown }>;
};

export async function POST(req: Request, { params }: Params) {
  try {
    const { id } = await params;
    if (!getProject(id)) return fail("作品不存在。", 404);

    const body = await readBody<{
      volumes?: OutlineVolume[];
      replace?: boolean;
      force?: boolean;
    }>(req);

    const volumes = Array.isArray(body.volumes) ? body.volumes : [];
    if (!volumes.length) return fail("大纲为空，无法应用。");

    const db = getDb();
    const replace = Boolean(body.replace);

    if (replace) {
      const risk = db
        .prepare(
          "SELECT COUNT(*) AS count FROM chapters WHERE project_id = ? AND word_count > 0"
        )
        .get(id) as { count: number };
      if (risk.count > 0 && !body.force) {
        return fail(
          `现有 ${risk.count} 个章节已有正文，替换大纲会一并删除正文。请确认后再试。`,
          409
        );
      }
    }

    const insertVolume = db.prepare(
      "INSERT INTO volumes (id, project_id, title, summary, sort_order, created_at) VALUES (?, ?, ?, ?, ?, ?)"
    );
    const insertChapter = db.prepare(
      `INSERT INTO chapters (id, project_id, volume_id, title, summary, content, status, sort_order, word_count, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, '', 'outline', ?, 0, ?, ?)`
    );

    let volumeCount = 0;
    let chapterCount = 0;

    const tx = db.transaction(() => {
      if (replace) {
        db.prepare("DELETE FROM chapters WHERE project_id = ?").run(id);
        db.prepare("DELETE FROM volumes WHERE project_id = ?").run(id);
      }

      const volMeta = db
        .prepare(
          "SELECT COALESCE(MAX(sort_order), -1) AS maxOrder FROM volumes WHERE project_id = ?"
        )
        .get(id) as { maxOrder: number };
      const chapMeta = db
        .prepare(
          "SELECT COALESCE(MAX(sort_order), -1) AS maxOrder FROM chapters WHERE project_id = ?"
        )
        .get(id) as { maxOrder: number };

      let volOrder = volMeta.maxOrder + 1;
      let chapOrder = chapMeta.maxOrder + 1;
      const ts = now();

      for (const vol of volumes) {
        const volId = uid();
        insertVolume.run(
          volId,
          id,
          str(vol.title).trim() || `第${volOrder + 1}卷`,
          str(vol.summary),
          volOrder,
          ts
        );
        volOrder += 1;
        volumeCount += 1;

        const chapters = Array.isArray(vol.chapters) ? vol.chapters : [];
        for (const chap of chapters) {
          const title = str(chap.title).trim();
          if (!title) continue;
          insertChapter.run(
            uid(),
            id,
            volId,
            title,
            str(chap.summary),
            chapOrder,
            ts,
            ts
          );
          chapOrder += 1;
          chapterCount += 1;
        }
      }

      db.prepare("UPDATE projects SET updated_at = ? WHERE id = ?").run(ts, id);
    });

    tx();
    return ok({ volumeCount, chapterCount });
  } catch (error) {
    return jsonError(error, "应用大纲失败。");
  }
}
