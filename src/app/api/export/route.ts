import { getChapter, getProject, listChapters, listVolumes } from "@/lib/db";
import { fail, jsonError } from "@/lib/http";

export async function GET(req: Request) {
  try {
    const url = new URL(req.url);
    const projectId = url.searchParams.get("projectId") || "";
    const format = url.searchParams.get("format") === "md" ? "md" : "txt";
    const chapterId = url.searchParams.get("chapterId") || "";

    const project = getProject(projectId);
    if (!project) return fail("作品不存在。", 404);

    let body = "";
    let filename = project.title;

    if (chapterId) {
      const chapter = getChapter(chapterId);
      if (!chapter || chapter.project_id !== projectId) {
        return fail("章节不存在。", 404);
      }
      filename = `${project.title}-${chapter.title}`;
      body = `# ${chapter.title}\n\n${chapter.content || "（暂无正文）"}\n`;
    } else {
      const volumes = listVolumes(projectId);
      const chapters = listChapters(projectId);
      const parts: string[] = [];
      parts.push(`# ${project.title}`);
      const meta = [
        project.author && `作者：${project.author}`,
        project.genre && `类型：${project.genre}`,
      ]
        .filter(Boolean)
        .join("　");
      if (meta) parts.push(meta);
      if (project.synopsis) parts.push(`> ${project.synopsis}`);
      parts.push("");

      const volumeIds = new Set(volumes.map((v) => v.id));
      const grouped = new Map<string, typeof chapters>();
      for (const chapter of chapters) {
        const key = chapter.volume_id && volumeIds.has(chapter.volume_id)
          ? chapter.volume_id
          : "";
        const list = grouped.get(key) || [];
        list.push(chapter);
        grouped.set(key, list);
      }

      const renderChapters = (list: typeof chapters) => {
        for (const chapter of list) {
          const full = getChapter(chapter.id);
          parts.push(`## ${chapter.title}`);
          if (chapter.summary && !full?.content) {
            parts.push(`> ${chapter.summary}`);
          }
          parts.push("");
          parts.push(full?.content?.trim() || "（本章尚未动笔）");
          parts.push("");
        }
      };

      renderChapters(grouped.get("") || []);
      for (const volume of volumes) {
        const list = grouped.get(volume.id);
        if (!list?.length) continue;
        parts.push(`# ${volume.title}`);
        if (volume.summary) parts.push(`> ${volume.summary}`);
        parts.push("");
        renderChapters(list);
      }

      body = parts.join("\n");
      if (format === "txt") {
        body = body
          .split("\n")
          .map((line) =>
            line.startsWith("# ")
              ? `${line.slice(2)}\n${"=".repeat(24)}`
              : line.startsWith("## ")
                ? `\n${line.slice(3)}`
                : line.startsWith("> ")
                  ? line.slice(2)
                  : line
          )
          .join("\n")
          .replace(/\n{3,}/g, "\n\n");
      }
      filename += format === "md" ? ".md" : ".txt";
    }

    if (format === "md" && !filename.endsWith(".md")) filename += ".md";
    if (format === "txt" && !filename.endsWith(".txt")) filename += ".txt";

    const payload = format === "txt" ? `\uFEFF${body}` : body;
    return new Response(payload, {
      headers: {
        "Content-Type":
          format === "md"
            ? "text/markdown; charset=utf-8"
            : "text/plain; charset=utf-8",
        "Content-Disposition": `attachment; filename*=UTF-8''${encodeURIComponent(
          filename
        )}`,
      },
    });
  } catch (error) {
    return jsonError(error, "导出失败。");
  }
}
