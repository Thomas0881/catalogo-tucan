// Data access for catalogs, templates and their images. Every function takes a
// Supabase client, so the same code runs in Server Actions (server client),
// in the browser (browser client, used for uploads) and in scripts/tests.
// RLS does the access control; this layer keeps the data valid.
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database, Json } from "@/lib/supabase/database.types";
import { emptyCatalog, imageSources, LAYOUTS, normalize, normalizeMeta } from "./normalize.ts";
import type { CatalogData, Layout } from "./types";

export type Db = SupabaseClient<Database>;
type Row = Database["public"]["Tables"]["catalogs"]["Row"];

export const IMAGE_BUCKET = "catalog-images";
export const IMAGE_TYPES: Record<string, string> = {
  "image/webp": "webp",
  "image/png": "png",
  "image/jpeg": "jpg",
  "image/avif": "avif",
};
export const MAX_IMAGE_BYTES = 10 * 1024 * 1024;

/** Kept by Postgres from `data` (generated column `stats`). */
export interface CatalogStats {
  sections: number;
  pages: number;
  /** Pages with at least one image. */
  filled: number;
  /** First two image URLs. */
  images: string[];
  /** Layouts of the first two pages. */
  layouts: Layout[];
}

export interface CatalogSummary {
  id: string;
  ownerId: string | null;
  title: string;
  accent: string;
  coverUrl: string | null;
  isTemplate: boolean;
  templateCategory: string | null;
  published: boolean;
  slug: string | null;
  createdAt: string;
  updatedAt: string;
  stats: CatalogStats;
  /** Goes up each time `data` changes (trigger), for edit conflicts. */
  dataVersion: number;
  /** Who saved last. */
  updatedBy: string | null;
}

export interface Catalog extends CatalogSummary {
  data: CatalogData;
}

export type RepoErrorCode = "not_found" | "invalid" | "storage" | "db" | "conflict";

export class RepoError extends Error {
  readonly code: RepoErrorCode;

  constructor(code: RepoErrorCode, message: string) {
    super(message);
    this.name = "RepoError";
    this.code = code;
  }
}

const SUMMARY_COLUMNS =
  "id, owner_id, title, accent, cover_url, is_template, template_category, published, slug, created_at, updated_at, stats, data_version, updated_by";

export function toStats(value: Json): CatalogStats {
  const raw = (value && typeof value === "object" && !Array.isArray(value) ? value : {}) as Record<string, unknown>;
  const count = (n: unknown) => (typeof n === "number" ? n : 0);
  const strings = (list: unknown) => (Array.isArray(list) ? list.filter((x): x is string => typeof x === "string") : []);
  return {
    sections: count(raw.sections),
    pages: count(raw.pages),
    filled: count(raw.filled),
    images: strings(raw.images),
    layouts: strings(raw.layouts).filter((l): l is Layout => (LAYOUTS as readonly string[]).includes(l)),
  };
}

function toSummary(row: Omit<Row, "data" | "published_at">): CatalogSummary {
  return {
    id: row.id,
    ownerId: row.owner_id,
    title: row.title,
    accent: row.accent,
    coverUrl: row.cover_url,
    isTemplate: row.is_template,
    templateCategory: row.template_category,
    published: row.published,
    slug: row.slug,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    stats: toStats(row.stats),
    dataVersion: row.data_version,
    updatedBy: row.updated_by,
  };
}

const toCatalog = (row: Row): Catalog => ({ ...toSummary(row), data: normalize(row.data) });
const asJson = (data: CatalogData) => data as unknown as NonNullable<Json>;

function fail(error: { message: string } | null, what: string): never {
  throw new RepoError("db", `${what}: ${error?.message ?? "sin respuesta"}`);
}

// ── Reading ──

/** The id of the signed-in user (null without a session). */
export async function currentUserId(db: Db): Promise<string | null> {
  const { data } = await db.auth.getClaims();
  return typeof data?.claims.sub === "string" ? data.claims.sub : null;
}

/** The user's own catalogs (templates and shared ones excluded), most recently edited first. */
export async function listCatalogs(db: Db): Promise<CatalogSummary[]> {
  const me = await currentUserId(db);
  if (!me) return [];
  const { data, error } = await db
    .from("catalogs")
    .select(SUMMARY_COLUMNS)
    .eq("is_template", false)
    .eq("owner_id", me)
    .order("updated_at", { ascending: false });
  if (error) fail(error, "No se pudieron listar los catálogos");
  return data.map(toSummary);
}

/** System templates and the user's own, optionally from one category. */
export async function listTemplates(db: Db, category?: string): Promise<CatalogSummary[]> {
  let query = db.from("catalogs").select(SUMMARY_COLUMNS).eq("is_template", true);
  if (category) query = query.eq("template_category", category);
  const { data, error } = await query.order("title");
  if (error) fail(error, "No se pudieron listar las plantillas");
  return data.map(toSummary);
}

export async function getCatalog(db: Db, id: string): Promise<Catalog> {
  const { data, error } = await db.from("catalogs").select("*").eq("id", id).maybeSingle();
  if (error) fail(error, "No se pudo abrir el catálogo");
  if (!data) throw new RepoError("not_found", "El catálogo no existe o no tienes acceso.");
  return toCatalog(data);
}

/** Public viewer: a published catalog by its slug, or null. Works without a session. */
export async function getPublishedCatalog(db: Db, slug: string) {
  const { data, error } = await db.rpc("get_published_catalog", { p_slug: slug }).maybeSingle();
  if (error) fail(error, "No se pudo abrir el catálogo publicado");
  return data ? { ...data, data: normalize(data.data) } : null;
}

// ── Writing ──

export interface CatalogInput {
  title?: string;
  accent?: string;
  coverUrl?: string | null;
  data?: unknown;
}

function toColumns(input: CatalogInput) {
  const columns: Database["public"]["Tables"]["catalogs"]["Update"] = {};
  if (input.title !== undefined) columns.title = normalizeMeta({ title: input.title }).title;
  if (input.accent !== undefined) columns.accent = normalizeMeta({ accent: input.accent }).accent;
  if (input.coverUrl !== undefined) columns.cover_url = input.coverUrl?.slice(0, 2000) || null;
  if (input.data !== undefined) columns.data = asJson(normalize(input.data));
  return columns;
}

export async function createCatalog(db: Db, input: CatalogInput = {}): Promise<Catalog> {
  const { data, error } = await db
    .from("catalogs")
    .insert({ ...toColumns({ title: "Sin título", data: emptyCatalog(), ...input }) })
    .select("*")
    .single();
  if (error) fail(error, "No se pudo crear el catálogo");
  return toCatalog(data);
}

/**
 * Saves the fields given; `data` is normalized first. Used by autosave. With
 * `expectedVersion` it only saves if nobody else saved the content since that
 * version, and throws a "conflict" RepoError otherwise.
 */
export async function updateCatalog(db: Db, id: string, input: CatalogInput, expectedVersion?: number): Promise<CatalogSummary> {
  let query = db.from("catalogs").update(toColumns(input)).eq("id", id);
  if (expectedVersion !== undefined) query = query.eq("data_version", expectedVersion);
  const { data, error } = await query.select(SUMMARY_COLUMNS).maybeSingle();
  if (error?.code === "42501") throw new RepoError("invalid", "No tienes permiso para cambiar este catálogo.");
  if (error) fail(error, "No se pudo guardar el catálogo");
  if (!data) {
    if (expectedVersion !== undefined) {
      const { data: row } = await db.from("catalogs").select("id").eq("id", id).maybeSingle();
      if (row) throw new RepoError("conflict", "Otra persona guardó cambios en este catálogo.");
    }
    throw new RepoError("not_found", "El catálogo no existe o no tienes acceso.");
  }
  return toSummary(data);
}

export const renameCatalog = (db: Db, id: string, title: string) => updateCatalog(db, id, { title });

/** Deletes the catalog and the images stored in its folder. */
export async function deleteCatalog(db: Db, id: string): Promise<void> {
  const { data: row, error } = await db.from("catalogs").select("owner_id").eq("id", id).maybeSingle();
  if (error) fail(error, "No se pudo borrar el catálogo");
  if (!row?.owner_id) throw new RepoError("not_found", "El catálogo no existe o no tienes acceso.");
  // Images first: the storage policy needs the catalog row to still exist.
  await removeFolder(db, `${row.owner_id}/${id}`);
  const { error: deleteError } = await db.from("catalogs").delete().eq("id", id);
  if (deleteError) fail(deleteError, "No se pudo borrar el catálogo");
}

// ── Copies: duplicate, use a template, save as template ──

interface CopyOptions {
  /** New title, or a function of the source title. */
  title?: string | ((source: string) => string);
  isTemplate?: boolean;
  templateCategory?: string | null;
}

/**
 * Copies a catalog (one of the user's or a template) as a new catalog of the
 * user. Images in the source catalog's own folder are copied too, so deleting
 * one copy never breaks the other; any other URL is kept as is.
 */
async function copyCatalog(db: Db, sourceId: string, options: CopyOptions): Promise<Catalog> {
  const source = await getCatalog(db, sourceId);
  const { data: created, error } = await db
    .from("catalogs")
    .insert({
      title: normalizeMeta({
        title: typeof options.title === "function" ? options.title(source.title) : (options.title ?? source.title),
      }).title,
      accent: source.accent,
      data: asJson(emptyCatalog()),
      is_template: options.isTemplate ?? false,
      template_category: options.isTemplate ? (options.templateCategory?.slice(0, 60) ?? null) : null,
    })
    .select("*")
    .single();
  if (error) fail(error, "No se pudo copiar el catálogo");

  const copy = toCatalog(created);
  const from = source.ownerId ? `${source.ownerId}/${source.id}/` : null;
  const to = `${copy.ownerId}/${copy.id}/`;
  const moved = new Map<string, string>();
  const swap = (url: string | null) => (url ? (moved.get(url) ?? url) : url);

  if (from) {
    const urls = new Set([source.coverUrl, ...imageSources(source.data)].filter((u): u is string => !!u));
    for (const url of urls) {
      const path = storagePath(db, url);
      if (!path?.startsWith(from)) continue;
      const target = to + path.slice(from.length);
      const { error: copyError } = await db.storage.from(IMAGE_BUCKET).copy(path, target);
      if (copyError) {
        await deleteCatalog(db, copy.id).catch(() => undefined);
        throw new RepoError("storage", `No se pudieron copiar las imágenes: ${copyError.message}`);
      }
      moved.set(url, publicUrl(db, target));
    }
  }

  const data = JSON.parse(JSON.stringify(source.data), (key, value) =>
    (key === "src" || key === "image") && typeof value === "string" ? swap(value) : value,
  ) as CatalogData;
  const { error: saveError } = await db
    .from("catalogs")
    .update({ data: asJson(data), cover_url: swap(source.coverUrl) })
    .eq("id", copy.id);
  if (saveError) fail(saveError, "No se pudo copiar el catálogo");
  return { ...copy, data, coverUrl: swap(source.coverUrl) };
}

export const duplicateCatalog = (db: Db, id: string, title?: string) =>
  copyCatalog(db, id, { title: title ?? ((source) => `${source} (copia)`) });

/** "Usar plantilla": the template becomes a new catalog of the user. */
export const createFromTemplate = (db: Db, templateId: string, title?: string) => copyCatalog(db, templateId, { title });

/** "Guardar como plantilla": a template of the user, copied from a catalog. */
export const saveAsTemplate = (db: Db, id: string, category: string | null, title?: string) =>
  copyCatalog(db, id, { title, isTemplate: true, templateCategory: category });

// ── Publishing ──

export function slugify(text: string): string {
  const base = text
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 60)
    .replace(/-+$/, "");
  return base.length >= 3 ? base : `catalogo${base ? `-${base}` : ""}`;
}

/**
 * Publishes the catalog at /c/{slug}. The slug is made once from the title
 * (with a short random suffix) and kept afterwards, so the link stays stable
 * across unpublish/publish.
 */
export async function publishCatalog(db: Db, id: string): Promise<CatalogSummary> {
  const current = await getCatalog(db, id);
  if (current.slug) return updatePublished(db, id, { published: true });
  for (let attempt = 0; attempt < 5; attempt += 1) {
    const slug = `${slugify(current.title)}-${Math.random().toString(36).slice(2, 7)}`;
    const { data, error } = await db
      .from("catalogs")
      .update({ published: true, slug })
      .eq("id", id)
      .select(SUMMARY_COLUMNS)
      .maybeSingle();
    if (!error && data) return toSummary(data);
    if (error?.code !== "23505") fail(error, "No se pudo publicar el catálogo");
  }
  throw new RepoError("db", "No se pudo generar un enlace único. Inténtalo de nuevo.");
}

export const unpublishCatalog = (db: Db, id: string) => updatePublished(db, id, { published: false });

async function updatePublished(db: Db, id: string, columns: { published: boolean }) {
  const { data, error } = await db.from("catalogs").update(columns).eq("id", id).select(SUMMARY_COLUMNS).maybeSingle();
  if (error) fail(error, "No se pudo cambiar la publicación");
  if (!data) throw new RepoError("not_found", "El catálogo no existe o no tienes acceso.");
  return toSummary(data);
}

// ── Images ──

const PUBLIC_MARKER = `/storage/v1/object/public/${IMAGE_BUCKET}/`;

export function publicUrl(db: Db, path: string): string {
  return db.storage.from(IMAGE_BUCKET).getPublicUrl(path).data.publicUrl;
}

/** The storage path of one of our public image URLs, or null for any other URL. */
export function storagePath(db: Db, url: string): string | null {
  const base = publicUrl(db, "");
  if (!url.startsWith(base) || !base.endsWith(PUBLIC_MARKER)) return null;
  const path = decodeURIComponent(url.slice(base.length).split("?")[0]);
  return path || null;
}

/** Checks type and size before uploading; returns a Spanish message or null. */
export function validateImage(file: Blob): string | null {
  if (!IMAGE_TYPES[file.type]) return "Formato no admitido. Usa WebP, PNG, JPEG o AVIF.";
  if (file.size > MAX_IMAGE_BYTES) return "La imagen pesa más de 10 MB.";
  return null;
}

/** Uploads an image to the catalog's folder and returns its public URL. */
export async function uploadImage(db: Db, file: Blob, ownerId: string, catalogId: string): Promise<string> {
  const invalid = validateImage(file);
  if (invalid) throw new RepoError("invalid", invalid);
  const path = `${ownerId}/${catalogId}/${crypto.randomUUID()}.${IMAGE_TYPES[file.type]}`;
  const { error } = await db.storage.from(IMAGE_BUCKET).upload(path, file, { contentType: file.type, cacheControl: "31536000" });
  if (error) throw new RepoError("storage", `No se pudo subir la imagen: ${error.message}`);
  return publicUrl(db, path);
}

/** Deletes one uploaded image. URLs outside the bucket are ignored. */
export async function removeImage(db: Db, url: string): Promise<void> {
  const path = storagePath(db, url);
  if (!path) return;
  const { error } = await db.storage.from(IMAGE_BUCKET).remove([path]);
  if (error) throw new RepoError("storage", `No se pudo borrar la imagen: ${error.message}`);
}

async function removeFolder(db: Db, folder: string): Promise<void> {
  const bucket = db.storage.from(IMAGE_BUCKET);
  for (;;) {
    const { data, error } = await bucket.list(folder, { limit: 1000 });
    if (error) throw new RepoError("storage", `No se pudieron borrar las imágenes: ${error.message}`);
    const paths = data.filter((item) => item.id).map((item) => `${folder}/${item.name}`);
    if (!paths.length) return;
    const { error: removeError } = await bucket.remove(paths);
    if (removeError) throw new RepoError("storage", `No se pudieron borrar las imágenes: ${removeError.message}`);
  }
}
