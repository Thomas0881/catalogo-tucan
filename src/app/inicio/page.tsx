import { listCatalogs, listTemplates } from "@/lib/catalog/repo";
import { createClient } from "@/lib/supabase/server";
import { HomeView } from "./_components/HomeView";

// Inicio · Escritorio (pen.dev): the user's catalogs and the templates.
export default async function HomePage() {
  const db = await createClient();
  const { data: auth } = await db.auth.getClaims();
  const email = typeof auth?.claims.email === "string" ? auth.claims.email : "";
  const [profile, catalogs, templates] = await Promise.all([
    db.from("profiles").select("name, avatar_url").maybeSingle(),
    listCatalogs(db),
    listTemplates(db),
  ]);

  return (
    <HomeView
      user={{
        id: auth?.claims.sub ?? "",
        name: profile.data?.name || email.split("@")[0] || "Hola",
        email,
        avatarUrl: profile.data?.avatar_url ?? null,
      }}
      catalogs={catalogs}
      templates={templates}
    />
  );
}
