import type { Metadata } from "next";
import { AppFrame } from "@/app/inicio/_components/AppFrame";
import { getShellData } from "@/lib/app/shell";
import { CREATOR_FILTERS, CREATOR_SORTS, getCommunityStats, listCreators, type CreatorFilter, type CreatorSort } from "@/lib/community/repo";
import { createClient } from "@/lib/supabase/server";
import { CommunityView } from "./_components/CommunityView";

export const metadata: Metadata = { title: "Comunidad · TUCAN" };

const pick = <T extends string>(value: unknown, options: T[], fallback: T): T => (options.find((o) => o === value) ?? fallback);

// Comunidad · Escritorio (pen.dev): who publishes with TUCAN. Filters live in
// the URL (?q, ?filtro, ?orden) so a search can be shared and reloaded.
export default async function CommunityPage({ searchParams }: PageProps<"/comunidad">) {
  const params = await searchParams;
  const query = typeof params.q === "string" ? params.q.trim().slice(0, 80) : "";
  const filter = pick<CreatorFilter>(params.filtro, CREATOR_FILTERS, "todos");
  const sort = pick<CreatorSort>(params.orden, CREATOR_SORTS, "publicados");

  const db = await createClient();
  const [shell, stats, page] = await Promise.all([getShellData(db), getCommunityStats(db), listCreators(db, { query, filter, sort })]);

  return (
    <AppFrame {...shell} section="comunidad" phoneTitle="Comunidad">
      <CommunityView key={`${query}|${filter}|${sort}`} meId={shell.user.id} stats={stats} initial={page} query={query} filter={filter} sort={sort} />
    </AppFrame>
  );
}
