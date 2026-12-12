// Sharing a catalog: participants (editors and viewers), invitations and the
// catalogs shared with the user. Same rules as repo.ts: each function takes a
// Supabase client and RLS (plus the security definer RPCs of the
// catalog_members migration) does the access control.
import { currentUserId, RepoError, toStats, type CatalogStats, type Db } from "./repo.ts";

export type MemberRole = "editor" | "viewer";
export type CatalogRole = "owner" | MemberRole;

export const ROLE_LABEL: Record<CatalogRole, string> = { owner: "Dueño", editor: "Editor", viewer: "Lector" };

export interface Person {
  id: string;
  name: string;
  username: string;
  avatarUrl: string | null;
}

export interface Participant extends Person {
  role: CatalogRole;
  isMe: boolean;
}

export interface SharedCatalog {
  id: string;
  title: string;
  accent: string;
  coverUrl: string | null;
  published: boolean;
  slug: string | null;
  createdAt: string;
  updatedAt: string;
  stats: CatalogStats;
  role: MemberRole;
  owner: Person;
}

function fail(error: { message: string } | null, what: string): never {
  throw new RepoError("db", `${what}: ${error?.message ?? "sin respuesta"}`);
}

const person = (id: string, name: string, username: string, avatarUrl: string | null): Person => ({
  id,
  name: name || `@${username}`,
  username,
  avatarUrl,
});

const isRole = (value: unknown): value is CatalogRole => value === "owner" || value === "editor" || value === "viewer";

/** The user's role in a catalog, or null when it cannot open it. */
export async function getRole(db: Db, catalogId: string): Promise<CatalogRole | null> {
  const { data, error } = await db.rpc("catalog_role", { p_catalog: catalogId });
  if (error) fail(error, "No se pudo leer tu acceso");
  return isRole(data) ? data : null;
}

/** Owner first, then editors and viewers by name. */
export async function listParticipants(db: Db, catalogId: string): Promise<Participant[]> {
  const { data, error } = await db.rpc("catalog_participants", { p_catalog: catalogId });
  if (error) fail(error, "No se pudieron cargar los participantes");
  const order: Record<CatalogRole, number> = { owner: 0, editor: 1, viewer: 2 };
  return data
    .filter((row) => isRole(row.role))
    .map((row) => ({ ...person(row.user_id, row.name, row.username, row.avatar_url), role: row.role as CatalogRole, isMe: row.is_me }))
    .sort((a, b) => order[a.role] - order[b.role] || a.name.localeCompare(b.name, "es"));
}

/** People to invite: an exact email, or @username / name among public profiles. */
export async function findInvitees(db: Db, query: string): Promise<Person[]> {
  if (query.trim().length < 2) return [];
  const { data, error } = await db.rpc("find_invitees", { p_query: query.trim().slice(0, 120) });
  if (error) fail(error, "No se pudo buscar");
  return data.map((row) => person(row.user_id, row.name, row.username, row.avatar_url));
}

export async function addMember(db: Db, catalogId: string, userId: string, role: MemberRole): Promise<void> {
  const { error } = await db.from("catalog_members").insert({ catalog_id: catalogId, user_id: userId, role });
  if (error?.code === "23505") throw new RepoError("invalid", "Esa persona ya participa en el catálogo.");
  if (error?.code === "42501") throw new RepoError("invalid", "Solo el dueño puede invitar, y no a plantillas.");
  if (error) fail(error, "No se pudo invitar");
}

export async function setMemberRole(db: Db, catalogId: string, userId: string, role: MemberRole): Promise<void> {
  const { data, error } = await db.from("catalog_members").update({ role }).eq("catalog_id", catalogId).eq("user_id", userId).select("user_id");
  if (error) fail(error, "No se pudo cambiar el rol");
  if (!data.length) throw new RepoError("invalid", "Solo el dueño puede cambiar los roles.");
}

/** The owner removes someone, or (with the user's own id) a participant leaves. */
export async function removeMember(db: Db, catalogId: string, userId: string): Promise<void> {
  const { data, error } = await db.from("catalog_members").delete().eq("catalog_id", catalogId).eq("user_id", userId).select("user_id");
  if (error) fail(error, "No se pudo quitar a la persona");
  if (!data.length) throw new RepoError("invalid", "No puedes quitar a esta persona.");
}

export async function leaveCatalog(db: Db, catalogId: string): Promise<void> {
  const me = await currentUserId(db);
  if (!me) throw new RepoError("invalid", "Inicia sesión para continuar.");
  return removeMember(db, catalogId, me);
}

/** Catalogs where the user is an editor or a viewer, most recently edited first. */
export async function listSharedCatalogs(db: Db): Promise<SharedCatalog[]> {
  const { data, error } = await db.rpc("shared_catalogs");
  if (error) fail(error, "No se pudieron cargar los catálogos compartidos");
  return data.map((row) => ({
    id: row.id,
    title: row.title,
    accent: row.accent,
    coverUrl: row.cover_url,
    published: row.published,
    slug: row.slug,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    stats: toStats(row.stats),
    role: row.role === "viewer" ? "viewer" : "editor",
    owner: person(row.owner_id, row.owner_name, row.owner_username, row.owner_avatar_url),
  }));
}
