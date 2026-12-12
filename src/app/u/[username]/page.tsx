import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { AppFrame } from "@/app/inicio/_components/AppFrame";
import { getShellData } from "@/lib/app/shell";
import { getProfile, listProfileCatalogs } from "@/lib/community/repo";
import { createClient } from "@/lib/supabase/server";
import { PublicProfileView } from "./_components/PublicProfileView";

type Props = PageProps<"/u/[username]">;

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { username } = await params;
  const profile = await getProfile(await createClient(), decodeURIComponent(username));
  return { title: profile ? `${profile.name} (@${profile.username}) · TUCAN` : "Perfil · TUCAN", robots: { index: false } };
}

// Perfil público · Escritorio (pen.dev): someone's profile and published catalogs.
export default async function PublicProfilePage({ params }: Props) {
  const username = decodeURIComponent((await params).username).toLowerCase();
  const db = await createClient();
  const [shell, profile, catalogs] = await Promise.all([getShellData(db), getProfile(db, username), listProfileCatalogs(db, username)]);
  if (!profile) notFound();

  return (
    <AppFrame {...shell} section="comunidad" phoneTitle="Perfil">
      <PublicProfileView profile={profile} catalogs={catalogs} />
    </AppFrame>
  );
}
