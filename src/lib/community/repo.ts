// Data access for the community: creators, profiles and follows. Other users'
// profiles are read through security definer RPCs (see the community
// migration); the user's own profile and follows go through RLS.
import { RepoError, toStats, type CatalogStats, type Db } from "../catalog/repo.ts";
import type { ProfileInput } from "./profile.ts";

export type CreatorFilter = "todos" | "siguiendo" | "populares" | "nuevos";
export type CreatorSort = "publicados" | "seguidores" | "recientes" | "nombre";

export const CREATOR_FILTERS: CreatorFilter[] = ["todos", "siguiendo", "populares", "nuevos"];
export const CREATOR_SORTS: CreatorSort[] = ["publicados", "seguidores", "recientes", "nombre"];
export const PAGE_SIZE = 24;

export interface Creator {
  id: string;
  username: string;
  name: string;
  avatarUrl: string | null;
  headline: string;
  location: string;
  /** Only when its owner shows it. */
  email: string | null;
  published: number;
  followers: number;
  isFollowing: boolean;
  createdAt: string;
}

export interface CreatorPage {
  creators: Creator[];
  total: number;
}

export interface CommunityStats {
  creators: number;
  publicCatalogs: number;
  newThisWeek: number;
  follows: number;
}

export interface PublicProfile extends Creator {
  bio: string;
  website: string;
  isPublic: boolean;
  following: number;
  isMe: boolean;
}

export interface PublicCatalog {
  id: string;
  title: string;
  slug: string;
  coverUrl: string | null;
  stats: CatalogStats;
  publishedAt: string | null;
}

/** The signed-in user's own profile row. */
export interface OwnProfile extends ProfileInput {
  id: string;
  avatarUrl: string | null;
}

function fail(error: { message: string } | null, what: string): never {
  throw new RepoError("db", `${what}: ${error?.message ?? "sin respuesta"}`);
}

type CreatorRow = {
  id: string;
  username: string;
  name: string;
  avatar_url: string | null;
  headline: string;
  location: string;
  email: string | null;
  published: number;
  followers: number;
  is_following: boolean;
  created_at: string;
};

const toCreator = (row: CreatorRow): Creator => ({
  id: row.id,
  username: row.username,
  name: row.name || `@${row.username}`,
  avatarUrl: row.avatar_url,
  headline: row.headline,
  location: row.location,
  email: row.email,
  published: row.published,
  followers: row.followers,
  isFollowing: row.is_following,
  createdAt: row.created_at,
});

export async function listCreators(
  db: Db,
  { query = "", filter = "todos", sort = "publicados", limit = PAGE_SIZE, offset = 0 }: { query?: string; filter?: CreatorFilter; sort?: CreatorSort; limit?: number; offset?: number } = {},
): Promise<CreatorPage> {
  const { data, error } = await db.rpc("community_creators", { p_query: query, p_filter: filter, p_sort: sort, p_limit: limit, p_offset: offset });
  if (error) fail(error, "No se pudo cargar la comunidad");
  return { creators: data.map(toCreator), total: data[0]?.total ?? 0 };
}

export async function getCommunityStats(db: Db): Promise<CommunityStats> {
  const { data, error } = await db.rpc("community_stats").single();
  if (error) fail(error, "No se pudieron cargar las cifras");
  return { creators: data.creators, publicCatalogs: data.public_catalogs, newThisWeek: data.new_this_week, follows: data.follows };
}

/** A public profile (or the user's own), or null when it does not exist or is hidden. */
export async function getProfile(db: Db, username: string): Promise<PublicProfile | null> {
  const { data, error } = await db.rpc("community_profile", { p_username: username }).maybeSingle();
  if (error) fail(error, "No se pudo abrir el perfil");
  if (!data) return null;
  return {
    ...toCreator(data),
    bio: data.bio,
    website: data.website,
    isPublic: data.is_public,
    following: data.following,
    isMe: data.is_me,
  };
}

export async function listProfileCatalogs(db: Db, username: string): Promise<PublicCatalog[]> {
  const { data, error } = await db.rpc("community_catalogs", { p_username: username });
  if (error) fail(error, "No se pudieron cargar los catálogos");
  return data.map((row) => ({
    id: row.id,
    title: row.title,
    slug: row.slug,
    coverUrl: row.cover_url,
    stats: toStats(row.stats),
    publishedAt: row.published_at,
  }));
}

export async function getOwnProfile(db: Db): Promise<OwnProfile | null> {
  const { data, error } = await db
    .from("profiles")
    .select("id, name, avatar_url, username, headline, bio, location, website, show_email, is_public")
    .maybeSingle();
  if (error) fail(error, "No se pudo leer tu perfil");
  if (!data) return null;
  return {
    id: data.id,
    name: data.name,
    avatarUrl: data.avatar_url,
    username: data.username,
    headline: data.headline,
    bio: data.bio,
    location: data.location,
    website: data.website,
    showEmail: data.show_email,
    isPublic: data.is_public,
  };
}

/** Saves an already validated profile (see validateProfile). */
export async function updateProfile(db: Db, id: string, input: ProfileInput): Promise<void> {
  const { error } = await db
    .from("profiles")
    .update({
      name: input.name,
      username: input.username,
      headline: input.headline,
      bio: input.bio,
      location: input.location,
      website: input.website,
      show_email: input.showEmail,
      is_public: input.isPublic,
    })
    .eq("id", id);
  if (error?.code === "23505") throw new RepoError("invalid", "Ese usuario ya está en uso. Prueba con otro.");
  if (error) fail(error, "No se pudo guardar tu perfil");
}

export async function follow(db: Db, userId: string): Promise<void> {
  const { error } = await db.from("follows").insert({ following_id: userId });
  // Already following: nothing to do.
  if (error && error.code !== "23505") {
    if (error.code === "42501" || error.code === "23514") throw new RepoError("invalid", "No puedes seguir a esta persona.");
    fail(error, "No se pudo seguir");
  }
}

export async function unfollow(db: Db, userId: string): Promise<void> {
  const { data: auth } = await db.auth.getClaims();
  const me = auth?.claims.sub;
  if (!me) throw new RepoError("invalid", "Inicia sesión para continuar.");
  const { error } = await db.from("follows").delete().eq("follower_id", me).eq("following_id", userId);
  if (error) fail(error, "No se pudo dejar de seguir");
}
