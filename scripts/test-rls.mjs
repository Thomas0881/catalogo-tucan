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

// Community: usernames, directory, follows and hidden profiles.
const uA = (await a.sb.from("profiles").select("username").single()).data?.username;
const uB = (await b.sb.from("profiles").select("username").single()).data?.username;
check("sign-up gives a username from the email", uA === `a${stamp}` && uB === `b${stamp}`);
check("A cannot take B's username", !!(await a.sb.from("profiles").update({ username: uB }).eq("id", a.id)).error);
check("website must be http(s)", !!(await a.sb.from("profiles").update({ website: "javascript:alert(1)" }).eq("id", a.id)).error);
const found = (await a.sb.rpc("community_creators", { p_query: uB })).data ?? [];
check("A finds B in the directory, without B's email", found.length === 1 && found[0].id === b.id && found[0].email === null);
await b.sb.from("profiles").update({ name: "Bea" }).eq("id", b.id); // sign-up named it after the email
check("B's hidden email is not searchable", ((await a.sb.rpc("community_creators", { p_query: `b${stamp}@test` })).data ?? []).length === 0);
await b.sb.from("profiles").update({ show_email: true }).eq("id", b.id);
check("B's email shows once B allows it", ((await a.sb.rpc("community_creators", { p_query: `b${stamp}@test` })).data ?? [])[0]?.email === `b${stamp}@test.local`);
check("anon cannot list creators", !!(await anon.rpc("community_creators", {})).error);

check("A follows B", !(await a.sb.from("follows").insert({ following_id: b.id })).error);
check("A cannot follow on B's behalf", !!(await a.sb.from("follows").insert({ follower_id: b.id, following_id: a.id })).error);
check("A cannot follow itself", !!(await a.sb.from("follows").insert({ following_id: a.id })).error);
const profB = (await a.sb.rpc("community_profile", { p_username: uB }).single()).data;
check("B's profile counts A as follower", profB?.followers === 1 && profB?.is_following === true && profB?.is_me === false);
check("'siguiendo' lists B for A", ((await a.sb.rpc("community_creators", { p_filter: "siguiendo" })).data ?? []).some((c) => c.id === b.id));
check("B sees who follows it", ((await b.sb.from("follows").select("*")).data ?? []).length === 1);

await b.sb.from("profiles").update({ is_public: false }).eq("id", b.id);
check("hidden B leaves the directory", ((await a.sb.rpc("community_creators", { p_query: uB })).data ?? []).length === 0);
check("hidden B's profile is not readable by A", !(await a.sb.rpc("community_profile", { p_username: uB }).maybeSingle()).data);
check("B still reads its own hidden profile", (await b.sb.rpc("community_profile", { p_username: uB }).maybeSingle()).data?.is_me === true);
await a.sb.from("follows").delete().eq("following_id", b.id);
check("A cannot re-follow hidden B", !!(await a.sb.from("follows").insert({ following_id: b.id })).error);

// ── Collaboration (catalog_members) ──
const c = await user(`c${stamp}@test.local`);
const shared = (await a.sb.from("catalogs").insert({ title: "Compartido de A" }).select().single()).data;
check("B cannot invite itself to A's catalog", !!(await b.sb.from("catalog_members").insert({ catalog_id: shared.id, user_id: b.id })).error);
check("find_invitees finds hidden B by exact email", ((await a.sb.rpc("find_invitees", { p_query: `b${stamp}@test.local` })).data ?? []).some((p) => p.user_id === b.id));
check("find_invitees never returns the caller", !((await a.sb.rpc("find_invitees", { p_query: `a${stamp}` })).data ?? []).some((p) => p.user_id === a.id));
check("A invites B as editor", !(await a.sb.from("catalog_members").insert({ catalog_id: shared.id, user_id: b.id, role: "editor" })).error);
check("A invites C as viewer", !(await a.sb.from("catalog_members").insert({ catalog_id: shared.id, user_id: c.id, role: "viewer" })).error);
check("A cannot add itself as member", !!(await a.sb.from("catalog_members").insert({ catalog_id: shared.id, user_id: a.id })).error);
check("editor B reads the shared catalog", (await b.sb.from("catalogs").select("id").eq("id", shared.id)).data?.length === 1);
check("viewer C reads the shared catalog", (await c.sb.from("catalogs").select("id").eq("id", shared.id)).data?.length === 1);
check("roles via catalog_role", (await b.sb.rpc("catalog_role", { p_catalog: shared.id })).data === "editor" && (await c.sb.rpc("catalog_role", { p_catalog: shared.id })).data === "viewer");
const v0 = (await a.sb.from("catalogs").select("data_version").eq("id", shared.id).single()).data.data_version;
const edited = await b.sb.from("catalogs").update({ data: { sections: [] , x: 1 } }).eq("id", shared.id).eq("data_version", v0).select("data_version, updated_by");
check("editor B saves content (version +1, updated_by B)", edited.data?.[0]?.data_version === v0 + 1 && edited.data[0].updated_by === b.id);
const stale = await a.sb.from("catalogs").update({ data: { sections: [] } }).eq("id", shared.id).eq("data_version", v0).select("id");
check("a save from a stale version touches nothing", stale.data?.length === 0);
const renamed = await a.sb.from("catalogs").update({ title: "Renombrado" }).eq("id", shared.id).select("data_version");
check("renaming does not bump data_version", renamed.data?.[0]?.data_version === v0 + 1);
check("editor B cannot publish", !!(await b.sb.from("catalogs").update({ published: true, slug: `s-${stamp}` }).eq("id", shared.id)).error);
await b.sb.from("catalogs").delete().eq("id", shared.id);
check("editor B cannot delete", (await a.sb.from("catalogs").select("id").eq("id", shared.id)).data?.length === 1);
check("viewer C cannot edit", (await c.sb.from("catalogs").update({ title: "hack" }).eq("id", shared.id).select()).data?.length === 0);
check("editor B cannot invite", !!(await b.sb.from("catalog_members").insert({ catalog_id: shared.id, user_id: c.id, role: "editor" })).error);
const promote = await b.sb.from("catalog_members").update({ role: "editor" }).eq("catalog_id", shared.id).eq("user_id", c.id).select();
check("editor B cannot change roles", promote.data?.length === 0);
check("participants list has owner + 2", ((await c.sb.rpc("catalog_participants", { p_catalog: shared.id })).data ?? []).length === 3);
check("outsiders see no participants", ((await anon.rpc("catalog_participants", { p_catalog: shared.id })).data ?? []).length === 0);
const sharedB = (await b.sb.rpc("shared_catalogs")).data ?? [];
check("shared_catalogs lists it for B with owner", sharedB.length === 1 && sharedB[0].role === "editor" && sharedB[0].owner_id === a.id);
const imgPath = `${a.id}/${shared.id}/de-b.png`;
check("editor B uploads into the owner's folder", !(await b.sb.storage.from(BUCKET).upload(imgPath, png, { contentType: "image/png" })).error);
check("viewer C cannot upload", !!(await c.sb.storage.from(BUCKET).upload(`${a.id}/${shared.id}/de-c.png`, png, { contentType: "image/png" })).error);
check("editor B cannot upload into its own folder for A's catalog", !!(await b.sb.storage.from(BUCKET).upload(`${b.id}/${shared.id}/x.png`, png, { contentType: "image/png" })).error);
await a.sb.storage.from(BUCKET).remove([imgPath]);
check("viewer C leaves", ((await c.sb.from("catalog_members").delete().eq("catalog_id", shared.id).eq("user_id", c.id).select()).data ?? []).length === 1);
check("C no longer reads it", (await c.sb.from("catalogs").select("id").eq("id", shared.id)).data?.length === 0);
check("A removes B", ((await a.sb.from("catalog_members").delete().eq("catalog_id", shared.id).eq("user_id", b.id).select()).data ?? []).length === 1);
check("templates cannot be shared", !!(await a.sb.from("catalog_members").insert({ catalog_id: tpl.data.id, user_id: b.id })).error);

await admin.from("catalogs").delete().eq("id", tpl.data.id);
console.log(failed ?`\n${failed} check(s) failed` : "\nAll RLS checks passed");
process.exit(failed ? 1 : 0);
