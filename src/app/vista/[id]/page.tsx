import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { cache } from "react";
import { Viewer } from "@/app/c/[slug]/_components/Viewer";
import { getRole } from "@/lib/catalog/members";
import { getCatalog, RepoError } from "@/lib/catalog/repo";
import { createClient } from "@/lib/supabase/server";

// Private preview: the reader view of a catalog, published or not, for its
// owner and participants (RLS returns the row to no one else). Never indexed.
const load = cache(async (id: string) =>
  getCatalog(await createClient(), id).catch((error) => {
    if (error instanceof RepoError && error.code === "not_found") notFound();
    throw error;
  }),
);

export async function generateMetadata({ params }: PageProps<"/vista/[id]">): Promise<Metadata> {
  const catalog = await load((await params).id);
  return { title: `${catalog.title} · Vista previa`, robots: { index: false, follow: false } };
}

export default async function PreviewPage({ params }: PageProps<"/vista/[id]">) {
  const { id } = await params;
  const [catalog, role] = await Promise.all([load(id), getRole(await createClient(), id)]);
  return <Viewer id={catalog.id} title={catalog.title} accent={catalog.accent} data={catalog.data} canEdit={role === "owner" || role === "editor"} preview={!catalog.published} />;
}
