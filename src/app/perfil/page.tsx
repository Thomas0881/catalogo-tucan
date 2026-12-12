import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { AppFrame } from "@/app/inicio/_components/AppFrame";
import { getShellData } from "@/lib/app/shell";
import { listCatalogs } from "@/lib/catalog/repo";
import { getOwnProfile, getProfile, listProfileCatalogs } from "@/lib/community/repo";
import { createClient } from "@/lib/supabase/server";
import { MyProfileView } from "./_components/MyProfileView";

export const metadata: Metadata = { title: "Mi perfil · TUCAN" };

// Mi perfil · Escritorio (pen.dev): the user's public profile, with its
// drafts and the tools to edit it.
export default async function MyProfilePage() {
  const db = await createClient();
  const [shell, own] = await Promise.all([getShellData(db), getOwnProfile(db)]);
  if (!own) redirect("/login");
  const [profile, published, catalogs] = await Promise.all([getProfile(db, own.username), listProfileCatalogs(db, own.username), listCatalogs(db)]);
  if (!profile) redirect("/inicio");

  return (
    <AppFrame {...shell} section="perfil" phoneTitle="Mi perfil">
      <MyProfileView profile={profile} own={own} published={published} drafts={catalogs.filter((c) => !c.published)} />
    </AppFrame>
  );
}
