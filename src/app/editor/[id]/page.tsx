import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { cache } from "react";
import { getCatalog, RepoError } from "@/lib/catalog/repo";
import { createClient } from "@/lib/supabase/server";
import { EditorView } from "./_components/EditorView";

// RLS only returns the catalog to its owner; anyone else gets a 404.
const load = cache(async (id: string) =>
  getCatalog(await createClient(), id).catch((error) => {
    if (error instanceof RepoError && error.code === "not_found") notFound();
    throw error;
  }),
);

export async function generateMetadata({ params }: PageProps<"/editor/[id]">): Promise<Metadata> {
  const catalog = await load((await params).id);
  return { title: `${catalog.title} · Editor` };
}

export default async function EditorPage({ params }: PageProps<"/editor/[id]">) {
  const catalog = await load((await params).id);
  return <EditorView catalog={catalog} />;
}
