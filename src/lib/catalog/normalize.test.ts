import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { emptyCatalog, imageSources, LAYOUT_CELLS, newPage, normalize, normalizeBlock, normalizeMeta, normalizePage } from "./normalize.ts";

test("garbage becomes an empty catalog", () => {
  for (const value of [null, undefined, 42, "x", [], { sections: "no" }]) {
    assert.deepEqual(normalize(value), { version: 1, sections: [] });
  }
});

test("normalize is idempotent and keeps ids", () => {
  const once = normalize({ sections: [{ id: "sec_a", title: "A", pages: [{ id: "pg_a", layout: "grid", blocks: [] }] }] });
  assert.deepEqual(normalize(JSON.parse(JSON.stringify(once))), once);
  assert.equal(once.sections[0].pages[0].id, "pg_a");
});

test("an empty page gets its layout's template", () => {
  for (const layout of Object.keys(LAYOUT_CELLS) as (keyof typeof LAYOUT_CELLS)[]) {
    const page = newPage(layout);
    assert.equal(page.blocks.length, LAYOUT_CELLS[layout]);
    assert.ok(page.blocks.every((b) => b.type === "image" && b.items[0].src === ""));
  }
});

test("layouts: unknown → stack, single stack → single, legacy align → feature", () => {
  assert.equal(normalizePage({ layout: "nope", blocks: [{ type: "text" }, { type: "text" }] }).layout, "stack");
  assert.equal(normalizePage({ layout: "stack", blocks: [{ type: "image" }] }).layout, "single");
  assert.equal(normalizePage({ blocks: [{ type: "image", align: "right" }] }).layout, "feature-right");
});

test("sections keep at most two pages", () => {
  const data = normalize({ sections: [{ pages: [{}, {}, {}] }] });
  assert.equal(data.sections[0].pages.length, 2);
  assert.equal(data.sections[0].title, "Sin título");
});

test("blocks: type, columns and fit are sanitized", () => {
  const block = normalizeBlock({ type: "image", columns: 9, fit: "stretch", items: [{ src: "a.webp", alt: 3 }] });
  assert.equal(block.type, "image");
  assert.equal(block.columns, 4);
  if (block.type !== "image") throw new Error();
  assert.equal(block.fit, "cover");
  assert.equal(block.items[0].alt, "");
  assert.equal(normalizeBlock({ type: "video" }).type, "products");
});

test("hotspots are clamped inside the image", () => {
  const block = normalizeBlock({
    type: "image",
    items: [{ hotspots: [{ x: 0.9, y: -1, w: 5, h: 0, label: "x".repeat(200), url: 7 }, { x: 1, y: 1, w: 1, h: 1 }] }],
  });
  if (block.type !== "image") throw new Error();
  const [a, b] = block.items[0].hotspots;
  assert.ok(Math.abs(a.x + a.w - 1) < 1e-9);
  assert.equal(a.y, 0);
  assert.equal(a.h, 0.01);
  assert.equal(a.label.length, 120);
  assert.equal(a.url, "");
  assert.equal(b.w, 0.01);
  assert.ok(a.id.startsWith("hs_"));
});

test("meta: title fallback and accent format", () => {
  assert.deepEqual(normalizeMeta({ title: "  ", accent: "red" }), { title: "Sin título", accent: "#8c6d31" });
  assert.deepEqual(normalizeMeta({ title: "Hola", accent: "#ABCDEF" }), { title: "Hola", accent: "#abcdef" });
});

test("the legacy catalog loads unchanged", () => {
  const source = readFileSync(new URL("../../../legacy/public/catalog-data.js", import.meta.url), "utf8");
  const legacy = JSON.parse(source.slice(source.indexOf("{"), source.lastIndexOf("}") + 1));
  const data = normalize(legacy);
  assert.equal(data.sections.length, legacy.sections.length);
  assert.deepEqual(
    data.sections.map((s) => s.pages.map((p) => p.id)),
    legacy.sections.map((s: { pages: { id: string }[] }) => s.pages.map((p) => p.id)),
  );
  assert.equal(imageSources(data).length, 15);
  assert.equal(normalizeMeta(legacy.meta).title, legacy.meta.title);
});

test("emptyCatalog has a cover with one empty slot", () => {
  const data = emptyCatalog();
  assert.equal(data.sections[0].title, "Portada");
  assert.equal(imageSources(data).length, 0);
});
