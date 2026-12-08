import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { cache } from "react";
import { getCatalog, getPublishedCatalog } from "@/lib/catalog/repo";
import { countPages, pageImage } from "@/lib/catalog/render";
import { createClient } from "@/lib/supabase/server";
import { Viewer } from "./_components/Viewer";

// Public reader of a published catalog. Anyone can open it: the RPC
// `get_published_catalog` is the only way in, with or without a session.
const load = cache(async (slug: string) => getPublishedCatalog(await createClient(), slug));

export async function generateMetadata({ params }: PageProps<"/c/[slug]">): Promise<Metadata> {
  const catalog = await load((await params).slug);
  if (!catalog) return { title: "Catálogo no disponible" };
  const pages = countPages(catalog.data);
  const cover = catalog.cover_url || catalog.data.sections.flatMap((s) => s.pages).map(pageImage).find(Boolean);
  const description = `Catálogo de ${pages} ${pages === 1 ? "página" : "páginas"}. Hecho con Tucan Edit.`;
  return {
    title: catalog.title,
    description,
    openGraph: { title: catalog.title, description, type: "article", images: cover ? [{ url: cover }] : undefined },
    twitter: { card: cover ? "summary_large_image" : "summary", title: catalog.title, description },
  };
}

export default async function PublicCatalogPage({ params }: PageProps<"/c/[slug]">) {
  const { slug } = await params;
  const catalog = await load(slug);
  if (!catalog) notFound();

  // The owner gets an «Editar» shortcut. RLS only returns the row to its owner.
  const db = await createClient();
  const { data: claims } = await db.auth.getClaims();
  const canEdit = claims?.claims ? await getCatalog(db, catalog.id).then(() => true, () => false) : false;

  return <Viewer id={catalog.id} title={catalog.title} accent={catalog.accent} data={catalog.data} canEdit={canEdit} />;
}
