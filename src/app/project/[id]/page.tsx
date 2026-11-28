import { Workspace } from "@/components/workspace/workspace";
import { getAIConfig, getProject, getWorkspace } from "@/lib/db";
import { PROVIDER_PRESETS } from "@/lib/types";
import type { Metadata } from "next";
import { notFound } from "next/navigation";

export const dynamic = "force-dynamic";

type Props = {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ tab?: string | string[]; chapter?: string | string[] }>;
};

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { id } = await params;
  const project = getProject(id);
  return { title: project ? `${project.title} · Noval Studio` : "作品" };
}

export default async function ProjectPage({ params, searchParams }: Props) {
  const { id } = await params;
  const { tab, chapter } = await searchParams;
  const initialTab = Array.isArray(tab) ? tab[0] : tab;
  const initialChapterId = Array.isArray(chapter) ? chapter[0] : chapter;
  const data = getWorkspace(id);
  if (!data) notFound();
  const config = getAIConfig();
  const preset = PROVIDER_PRESETS.find(
    (item) => item.id === config.provider
  );
  const modelOptions = preset ? [...preset.models] : [];

  return (
    <Workspace
      data={data}
      hasKey={Boolean(config.apiKey)}
      model={config.model}
      reviewModel={config.reviewModel || config.model}
      reviewThinking={config.reviewThinking}
      modelOptions={modelOptions}
      initialTab={initialTab}
      initialChapterId={initialChapterId}
    />
  );
}
