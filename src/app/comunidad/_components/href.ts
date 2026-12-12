/** /comunidad with its filters, leaving out the defaults. */
export function communityHref({ q, filtro, orden }: { q?: string; filtro?: string; orden?: string }) {
  const params = new URLSearchParams();
  if (q?.trim()) params.set("q", q.trim());
  if (filtro && filtro !== "todos") params.set("filtro", filtro);
  if (orden && orden !== "publicados") params.set("orden", orden);
  const search = params.toString();
  return search ? `/comunidad?${search}` : "/comunidad";
}
