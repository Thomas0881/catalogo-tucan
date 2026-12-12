import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { cache } from "react";
import { getRole, listParticipants } from "@/lib/catalog/members";
import { getCatalog, RepoError } from "@/lib/catalog/repo";
import { createClient } from "@/lib/supabase/server";
import { EditorView } from "./_components/EditorView";

// RLS only returns the catalog to its owner and participants; anyone else
// gets a 404. Viewers are sent to the preview.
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
  const { id } = await params;
  const db = await createClient();
  const [catalog, role, participants] = await Promise.all([load(id), getRole(db, id), listParticipants(db, id)]);
  if (!role) notFound();
  if (role === "viewer") redirect(`/vista/${id}`);
  const me = participants.find((p) => p.isMe);
  return <EditorView catalog={catalog} role={role} participants={participants} me={me ?? { id: "", name: "Tú", username: "", avatarUrl: null }} />;
}
