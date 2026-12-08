// RLS and Storage checks against the LOCAL Supabase stack (`npx supabase start`).
// Usage: node scripts/test-rls.mjs   (needs `npx supabase db reset` first for a clean run)
import { execSync } from "node:child_process";
import { createClient } from "@supabase/supabase-js";

const status = JSON.parse(execSync("npx supabase status -o json", { encoding: "utf8" }));
const URL = status.API_URL;
const KEY = status.PUBLISHABLE_KEY;
const SECRET = status.SECRET_KEY;

let failed = 0;
function check(name, ok) {
  console.log(`${ok ? "✓" : "✗"} ${name}`);
  if (!ok) failed += 1;
}

const anon = createClient(URL, KEY, { auth: { persistSession: false } });
const admin = createClient(URL, SECRET, { auth: { persistSession: false } });

// Email confirmation is on, so test users are created already confirmed.
async function user(email) {
  const password = "test-password-123";
  const created = await admin.auth.admin.createUser({ email, password, email_confirm: true, user_metadata: { name: email } });
  if (created.error) throw created.error;
  const sb = createClient(URL, KEY, { auth: { persistSession: false } });
  const { error } = await sb.auth.signInWithPassword({ email, password });
  if (error) throw error;
  return { sb, id: created.data.user.id };
}

const stamp = Date.now();
const a = await user(`a${stamp}@test.local`);
const b = await user(`b${stamp}@test.local`);

// Profiles come from the sign-up trigger.
const profA = await a.sb.from("profiles").select("*");
check("trigger creates the profile, named from sign-up", profA.data?.length === 1 && profA.data[0].name === `a${stamp}@test.local`);
const profBfromA = await a.sb.from("profiles").select("*").eq("id", b.id);
check("A cannot read B's profile", profBfromA.data?.length === 0);

// Catalogs.
const created = await a.sb.from("catalogs").insert({ title: "Catálogo de A" }).select().single();
check("A creates a catalog (owner defaults to A)", !created.error && created.data.owner_id === a.id);
const catA = created.data;

check("B cannot read A's catalog", (await b.sb.from("catalogs").select("id").eq("id", catA.id)).data?.length === 0);
await b.sb.from("catalogs").update({ title: "hack" }).eq("id", catA.id);
await b.sb.from("catalogs").delete().eq("id", catA.id);
const still = await a.sb.from("catalogs").select("title").eq("id", catA.id).single();
check("B cannot update or delete A's catalog", still.data?.title === "Catálogo de A");
const forged = await b.sb.from("catalogs").insert({ title: "x", owner_id: a.id });
check("B cannot insert a catalog owned by A", !!forged.error);
const steal = await a.sb.from("catalogs").update({ owner_id: b.id }).eq("id", catA.id).select();
check("A cannot hand a catalog to B", !!steal.error || steal.data?.length === 0);
check("anon cannot read catalogs", (await anon.from("catalogs").select("id")).data?.length === 0);

// System templates (no owner): only the service role can create them; any signed-in user reads them.
const tpl = await admin.from("catalogs").insert({ title: "Plantilla sistema", owner_id: null, is_template: true, template_category: "moda" }).select().single();
check("service role creates a system template", !tpl.error);
check("B reads system templates", (await b.sb.from("catalogs").select("id").eq("id", tpl.data.id)).data?.length === 1);
await b.sb.from("catalogs").update({ title: "hack" }).eq("id", tpl.data.id);
check("B cannot edit a system template", (await admin.from("catalogs").select("title").eq("id", tpl.data.id).single()).data?.title === "Plantilla sistema");
check("anon cannot read system templates", (await anon.from("catalogs").select("id").eq("id", tpl.data.id)).data?.length === 0);
const noOwner = await a.sb.from("catalogs").insert({ title: "x", owner_id: null, is_template: true });
check("users cannot create ownerless templates", !!noOwner.error);

// Publishing.
const slug = `cat-${stamp}`;
const badPub = await a.sb.from("catalogs").update({ published: true }).eq("id", catA.id).select();
check("publishing without a slug is rejected", !!badPub.error);
await a.sb.from("catalogs").update({ published: true, slug }).eq("id", catA.id);
const pub = await anon.rpc("get_published_catalog", { p_slug: slug });
check("anon opens the published catalog by slug", pub.data?.length === 1 && pub.data[0].title === "Catálogo de A");
check("anon still cannot list catalogs", (await anon.from("catalogs").select("id")).data?.length === 0);
await a.sb.from("catalogs").update({ published: false }).eq("id", catA.id);
check("unpublished catalog is no longer served", (await anon.rpc("get_published_catalog", { p_slug: slug })).data?.length === 0);

// Constraints.
check("invalid accent is rejected", !!(await a.sb.from("catalogs").insert({ title: "x", accent: "red" })).error);
check("data must be a JSON object", !!(await a.sb.from("catalogs").insert({ title: "x", data: [] })).error);

// Storage: catalog-images/{owner_id}/{catalog_id}/{file}.
const BUCKET = "catalog-images";
const png = new Blob([Uint8Array.from(atob("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg=="), (c) => c.charCodeAt(0))], { type: "image/png" });
const catB = (await b.sb.from("catalogs").insert({ title: "Catálogo de B" }).select().single()).data;
const pathA = `${a.id}/${catA.id}/foto.png`;

const up = await a.sb.storage.from(BUCKET).upload(pathA, png, { contentType: "image/png" });
check("A uploads into own catalog folder", !up.error);
const publicUrl = a.sb.storage.from(BUCKET).getPublicUrl(pathA).data.publicUrl;
check("image is served by public URL", (await fetch(publicUrl)).status === 200);
check("B cannot upload into A's folder", !!(await b.sb.storage.from(BUCKET).upload(`${a.id}/${catA.id}/x.png`, png, { contentType: "image/png" })).error);
check("A cannot upload under B's catalog", !!(await a.sb.storage.from(BUCKET).upload(`${a.id}/${catB.id}/x.png`, png, { contentType: "image/png" })).error);
check("A cannot upload outside a catalog folder", !!(await a.sb.storage.from(BUCKET).upload(`${a.id}/x.png`, png, { contentType: "image/png" })).error);
check("non-image files are rejected", !!(await a.sb.storage.from(BUCKET).upload(`${a.id}/${catA.id}/x.txt`, new Blob(["hi"], { type: "text/plain" }), { contentType: "text/plain" })).error);
check("B cannot list A's folder", ((await b.sb.storage.from(BUCKET).list(`${a.id}/${catA.id}`)).data ?? []).length === 0);
check("anon cannot list A's folder", ((await anon.storage.from(BUCKET).list(`${a.id}/${catA.id}`)).data ?? []).length === 0);
check("A lists own folder", ((await a.sb.storage.from(BUCKET).list(`${a.id}/${catA.id}`)).data ?? []).length === 1);
await b.sb.storage.from(BUCKET).remove([pathA]);
check("B cannot delete A's image", (await fetch(publicUrl)).status === 200);
const del = await a.sb.storage.from(BUCKET).remove([pathA]);
check("A deletes own image", !del.error && del.data?.length === 1);

await admin.from("catalogs").delete().eq("id", tpl.data.id);
console.log(failed ?`\n${failed} check(s) failed` : "\nAll RLS checks passed");
process.exit(failed ? 1 : 0);
