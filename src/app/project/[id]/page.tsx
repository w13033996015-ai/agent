import { Workspace } from "@/components/workspace/workspace";
import { getAIConfig, getProject, getWorkspace } from "@/lib/db";
import type { Metadata } from "next";
import { notFound } from "next/navigation";

export const dynamic = "force-dynamic";

type Props = {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ tab?: string }>;
};

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { id } = await params;
  const project = getProject(id);
  return { title: project ? `${project.title} · Noval Studio` : "作品" };
}

export default async function ProjectPage({ params, searchParams }: Props) {
  const { id } = await params;
  const { tab } = await searchParams;
  const data = getWorkspace(id);
  if (!data) notFound();
  const config = getAIConfig();

  return (
    <Workspace
      data={data}
      hasKey={Boolean(config.apiKey)}
      model={config.model}
      initialTab={tab}
    />
  );
}
