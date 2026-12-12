// Catalog repo against the LOCAL Supabase stack (`npm run db:start`).
// Usage: npm run test:repo
import assert from "node:assert/strict";
import { execSync } from "node:child_process";
import { after, test } from "node:test";
import { createClient } from "@supabase/supabase-js";
import type { Database } from "../src/lib/supabase/database.types.ts";
import * as repo from "../src/lib/catalog/repo.ts";
import { normalize } from "../src/lib/catalog/normalize.ts";

const status = JSON.parse(execSync("npx supabase status -o json", { encoding: "utf8" }));
const client = (key: string) => createClient<Database>(status.API_URL, key, { auth: { persistSession: false } });
const admin = client(status.SECRET_KEY);
const anon = client(status.PUBLISHABLE_KEY);

async function signIn(email: string) {
  const password = "test-password-123";
  const created = await admin.auth.admin.createUser({ email, password, email_confirm: true });
  if (created.error) throw created.error;
  const db = client(status.PUBLISHABLE_KEY);
  const { error } = await db.auth.signInWithPassword({ email, password });
  if (error) throw error;
  return { db, id: created.data.user.id };
}

const stamp = Date.now();
const a = await signIn(`repo-a${stamp}@test.local`);
const b = await signIn(`repo-b${stamp}@test.local`);
const png = new Blob([Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==", "base64")], { type: "image/png" });
const folder = (owner: string, id: string) => admin.storage.from(repo.IMAGE_BUCKET).list(`${owner}/${id}`).then((r) => r.data ?? []);

after(async () => {
  await admin.auth.admin.deleteUser(a.id);
  await admin.auth.admin.deleteUser(b.id);
});

test("create, list, get, update and rename", async () => {
  const created = await repo.createCatalog(a.db, { title: "  Primavera  " });
  assert.equal(created.title, "Primavera");
  assert.equal(created.data.sections[0].title, "Portada");
  assert.ok((await repo.listCatalogs(a.db)).some((c) => c.id === created.id));
  assert.ok(!(await repo.listCatalogs(b.db)).some((c) => c.id === created.id));

  await repo.updateCatalog(a.db, created.id, { accent: "#ABCDEF", data: { sections: [{ title: "S", pages: [{ layout: "grid" }] }], junk: 1 } });
  const got = await repo.getCatalog(a.db, created.id);
  assert.equal(got.accent, "#abcdef");
  assert.equal(got.data.sections[0].pages[0].blocks.length, 4);
  assert.equal((await repo.renameCatalog(a.db, created.id, "Verano")).title, "Verano");

  await assert.rejects(repo.getCatalog(b.db, created.id), { code: "not_found" });
  await assert.rejects(repo.updateCatalog(b.db, created.id, { title: "x" }), { code: "not_found" });
});

test("upload, duplicate with its images, delete cleans storage", async () => {
  const original = await repo.createCatalog(a.db, { title: "Con fotos" });
  const url = await repo.uploadImage(a.db, png, a.id, original.id);
  assert.ok(repo.storagePath(a.db, url)?.startsWith(`${a.id}/${original.id}/`));
  assert.equal((await fetch(url)).status, 200);
  await assert.rejects(repo.uploadImage(b.db, png, b.id, original.id), { code: "storage" });
  await assert.rejects(repo.uploadImage(a.db, new Blob(["x"], { type: "image/gif" }), a.id, original.id), { code: "invalid" });

  const data = normalize({ sections: [{ pages: [{ blocks: [{ type: "image", items: [{ src: url }] }, { type: "image", items: [{ src: "https://example.com/x.webp" }] }] }] }] });
  await repo.updateCatalog(a.db, original.id, { data, coverUrl: url });

  const copy = await repo.duplicateCatalog(a.db, original.id);
  assert.equal(copy.title, "Con fotos (copia)");
  const [first, second] = copy.data.sections[0].pages[0].blocks;
  assert.ok(first.type === "image" && repo.storagePath(a.db, first.items[0].src)?.startsWith(`${a.id}/${copy.id}/`));
  assert.ok(second.type === "image" && second.items[0].src === "https://example.com/x.webp");
  assert.equal(copy.coverUrl, first.type === "image" ? first.items[0].src : "");
  assert.equal((await folder(a.id, copy.id)).length, 1);
  const listed = (await repo.listCatalogs(a.db)).find((c) => c.id === copy.id);
  assert.deepEqual(listed?.stats, { sections: 1, pages: 1, filled: 1, images: [first.type === "image" ? first.items[0].src : "", "https://example.com/x.webp"], layouts: ["stack"] });

  await repo.deleteCatalog(a.db, original.id);
  assert.equal((await folder(a.id, original.id)).length, 0);
  assert.equal((await folder(a.id, copy.id)).length, 1, "the copy keeps its images");
  await assert.rejects(repo.deleteCatalog(b.db, copy.id), { code: "not_found" });
  await repo.deleteCatalog(a.db, copy.id);
  assert.equal((await folder(a.id, copy.id)).length, 0);
});

test("templates: system template to catalog, save as template", async () => {
  const system = await admin
    .from("catalogs")
    .insert({ title: `Plantilla ${stamp}`, owner_id: null, is_template: true, template_category: `cat${stamp}`, data: { sections: [{ title: "Moda", pages: [{}] }] } })
    .select("id")
    .single();
  assert.ifError(system.error);
  assert.deepEqual((await repo.listTemplates(b.db, `cat${stamp}`)).map((t) => t.id), [system.data.id]);

  const fromTemplate = await repo.createFromTemplate(b.db, system.data.id, "Mi tienda");
  assert.equal(fromTemplate.ownerId, b.id);
  assert.equal(fromTemplate.isTemplate, false);
  assert.equal(fromTemplate.data.sections[0].title, "Moda");

  const mine = await repo.saveAsTemplate(b.db, fromTemplate.id, "propias");
  assert.ok(mine.isTemplate && mine.templateCategory === "propias");
  assert.ok(!(await repo.listCatalogs(b.db)).some((c) => c.id === mine.id), "templates are not listed as catalogs");
  assert.ok(!(await repo.listTemplates(a.db)).some((t) => t.id === mine.id), "user templates are private");
  await admin.from("catalogs").delete().eq("id", system.data.id);
});

test("system templates are seeded with their stats", async () => {
  const seeded = (await repo.listTemplates(a.db)).filter((t) => t.ownerId === null);
  assert.ok(seeded.length >= 4);
  assert.ok(seeded.every((t) => t.stats.pages > 0 && t.stats.layouts.length === 2 && t.templateCategory));
});

test("publish keeps one slug; the viewer reads it without a session", async () => {
  const catalog = await repo.createCatalog(a.db, { title: "Separata Economía ¡Diciembre!" });
  const published = await repo.publishCatalog(a.db, catalog.id);
  assert.match(published.slug ?? "", /^separata-economia-diciembre-[a-z0-9]{1,5}$/);
  assert.equal((await repo.getPublishedCatalog(anon, published.slug!))?.id, catalog.id);

  await repo.unpublishCatalog(a.db, catalog.id);
  assert.equal(await repo.getPublishedCatalog(anon, published.slug!), null);
  assert.equal((await repo.publishCatalog(a.db, catalog.id)).slug, published.slug);
  assert.equal(repo.slugify("¡!"), "catalogo");
});
