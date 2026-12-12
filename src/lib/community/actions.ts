"use server";

// Server Actions over the community repo, for Client Components. Same shape as
// the catalog actions: a result instead of a throw.
import { revalidatePath } from "next/cache";
import type { Result } from "@/lib/catalog/actions";
import { RepoError, type Db } from "@/lib/catalog/repo";
import { createClient } from "@/lib/supabase/server";
import { validateProfile, type ProfileInput } from "./profile";
import * as repo from "./repo";

async function run<T>(work: (db: Db) => Promise<T>, revalidate = true): Promise<Result<T>> {
  try {
    const value = await work(await createClient());
    if (revalidate) {
      revalidatePath("/comunidad");
      revalidatePath("/perfil");
      revalidatePath("/u/[username]", "page");
    }
    return { ok: true, value };
  } catch (error) {
    console.error(error);
    const message = error instanceof RepoError && error.code !== "db" ? error.message : "Algo salió mal. Inténtalo de nuevo.";
    return { ok: false, error: message };
  }
}

export const followAction = async (userId: string) => run((db) => repo.follow(db, userId));

export const unfollowAction = async (userId: string) => run((db) => repo.unfollow(db, userId));

export async function listCreatorsAction(params: { query?: string; filter?: repo.CreatorFilter; sort?: repo.CreatorSort; offset?: number }) {
  return run((db) => repo.listCreators(db, params), false);
}

/** Saves the profile form; returns the (maybe new) username. */
export async function updateProfileAction(input: ProfileInput): Promise<Result<string>> {
  const checked = validateProfile(input);
  if (!checked.ok) return { ok: false, error: checked.error };
  return run(async (db) => {
    const { data } = await db.auth.getClaims();
    if (!data?.claims.sub) throw new RepoError("invalid", "Inicia sesión para continuar.");
    await repo.updateProfile(db, data.claims.sub, checked.value);
    revalidatePath("/inicio");
    return checked.value.username;
  });
}
