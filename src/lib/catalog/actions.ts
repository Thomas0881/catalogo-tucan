"use server";

// Server Actions over the catalog repo, for Client Components. Each one uses
// the session's client (RLS applies) and returns a result instead of throwing,
// so screens can show the message.
import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import * as members from "./members";
import * as repo from "./repo";

export type Result<T = undefined> = { ok: true; value: T } | { ok: false; error: string };

async function run<T>(work: (db: repo.Db) => Promise<T>): Promise<Result<T>> {
  try {
    const value = await work(await createClient());
    revalidatePath("/inicio");
    return { ok: true, value };
  } catch (error) {
    console.error(error);
    const message = error instanceof repo.RepoError && error.code !== "db" ? error.message : "Algo salió mal. Inténtalo de nuevo.";
    return { ok: false, error: message };
  }
}

export const createCatalogAction = async (title?: string) => run((db) => repo.createCatalog(db, { title }).then((c) => c.id));

/** Autosave: title, accent, cover and/or the whole tree. */
export const saveCatalogAction = async (id: string, input: repo.CatalogInput) => run((db) => repo.updateCatalog(db, id, input));

export const renameCatalogAction = async (id: string, title: string) => run((db) => repo.renameCatalog(db, id, title));

export const duplicateCatalogAction = async (id: string) => run((db) => repo.duplicateCatalog(db, id).then((c) => c.id));

export const deleteCatalogAction = async (id: string) => run((db) => repo.deleteCatalog(db, id));

export const createFromTemplateAction = async (templateId: string, title?: string) =>
  run((db) => repo.createFromTemplate(db, templateId, title).then((c) => c.id));

export const saveAsTemplateAction = async (id: string, category: string | null, title?: string) =>
  run((db) => repo.saveAsTemplate(db, id, category, title).then((c) => c.id));

export const publishCatalogAction = async (id: string) => run((db) => repo.publishCatalog(db, id));

export const unpublishCatalogAction = async (id: string) => run((db) => repo.unpublishCatalog(db, id));

// ── Sharing (catalog_members) ──

export const addMemberAction = async (catalogId: string, userId: string, role: members.MemberRole) =>
  run((db) => members.addMember(db, catalogId, userId, role).then(() => members.listParticipants(db, catalogId)));

export const setMemberRoleAction = async (catalogId: string, userId: string, role: members.MemberRole) =>
  run((db) => members.setMemberRole(db, catalogId, userId, role).then(() => members.listParticipants(db, catalogId)));

export const removeMemberAction = async (catalogId: string, userId: string) =>
  run((db) => members.removeMember(db, catalogId, userId).then(() => members.listParticipants(db, catalogId)));

export const leaveCatalogAction = async (catalogId: string) => run((db) => members.leaveCatalog(db, catalogId));
