import { ChapterEditor } from "@/components/editor/chapter-editor";
import {
  getAIConfig,
  getChapter,
  getProject,
  listChapters,
  listCharacters,
  listEntries,
  listVolumes,
} from "@/lib/db";
import { notFound } from "next/navigation";
import type { Metadata } from "next";

export const dynamic = "force-dynamic";

type Props = {
  params: Promise<{ id: string; chapterId: string }>;
};

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { id, chapterId } = await params;
  const chapter = getChapter(chapterId);
  const project = getProject(id);
  if (!chapter || !project) return { title: "章节 · Noval Studio" };
  return { title: `${chapter.title} · ${project.title}` };
}

export default async function ChapterPage({ params }: Props) {
  const { id, chapterId } = await params;
  const project = getProject(id);
  const chapter = getChapter(chapterId);
  if (!project || !chapter || chapter.project_id !== project.id) {
    notFound();
  }

  const chapters = listChapters(id);
  const volumes = listVolumes(id);
  const config = getAIConfig();

  return (
    <ChapterEditor
      project={project}
      chapter={chapter}
      chapters={chapters}
      volumes={volumes}
      hasKey={Boolean(config.apiKey)}
      model={config.model}
      entryCount={listEntries(id).length}
      characterCount={listCharacters(id).length}
      recapCount={chapters.filter((item) => item.recap).length}
    />
  );
}
