import type { Db } from "@/lib/catalog/repo";

// What the app frame (sidebar, phone header) needs on pages other than Inicio:
// the user and the counts of the sidebar badges.
export async function getShellData(db: Db) {
  const { data: auth } = await db.auth.getClaims();
  const email = typeof auth?.claims.email === "string" ? auth.claims.email : "";
  const me = auth?.claims.sub ?? "";
  const [profile, catalogs, templates, shared] = await Promise.all([
    db.from("profiles").select("name, avatar_url, username").maybeSingle(),
    db.from("catalogs").select("id", { count: "exact", head: true }).eq("is_template", false).eq("owner_id", me),
    db.from("catalogs").select("id", { count: "exact", head: true }).eq("is_template", true),
    db.from("catalog_members").select("catalog_id", { count: "exact", head: true }).eq("user_id", me),
  ]);
  return {
    user: {
      id: auth?.claims.sub ?? "",
      name: profile.data?.name || email.split("@")[0] || "Hola",
      email,
      avatarUrl: profile.data?.avatar_url ?? null,
      username: profile.data?.username ?? "",
    },
    catalogCount: catalogs.count ?? 0,
    templateCount: templates.count ?? 0,
    sharedCount: shared.count ?? 0,
  };
}
