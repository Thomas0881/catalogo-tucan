import assert from "node:assert/strict";
import { test } from "node:test";
import * as edit from "./edit.ts";
import { emptyCatalog } from "./normalize.ts";
import type { CatalogData, ImageBlock } from "./types.ts";

const firstPage = (data: CatalogData) => data.sections[0].pages[0];
const images = (data: CatalogData) => firstPage(data).blocks as ImageBlock[];

test("setLayout adds empty slots and drops only empty ones", () => {
  let data = emptyCatalog();
  const pageId = firstPage(data).id;
  data = edit.setLayout(data, pageId, "grid");
  assert.equal(images(data).length, 4);

  const filled = images(data)[3].id;
  data = edit.setImage(data, filled, "https://x/a.webp");
  const before = data;
  data = edit.setLayout(data, pageId, "single");
  assert.notEqual(data, before, "returns a new copy");
  assert.equal(images(data).length, 1);
  assert.equal(images(data)[0].items[0].src, "https://x/a.webp", "the uploaded image survives");
  assert.equal(firstPage(before).layout, "grid", "the old copy is untouched (undo)");
});

test("pages: add, swap and delete keep 1–2 pages per section", () => {
  let data = emptyCatalog();
  const section = data.sections[0];
  const original = section.pages[0].id;
  data = edit.addPage(data, section.id, "left", "columns");
  assert.equal(data.sections[0].pages.length, 2);
  assert.equal(data.sections[0].pages[1].id, original);
  assert.equal(edit.addPage(data, section.id, "right"), data, "no third page");

  data = edit.swapPages(data, section.id);
  assert.equal(data.sections[0].pages[0].id, original);

  data = edit.deletePage(data, original);
  assert.equal(data.sections[0].pages.length, 1);
  assert.equal(edit.deletePage(data, data.sections[0].pages[0].id), data, "the last page stays");
});

test("sections: add at a position, move, rename and delete", () => {
  let data = emptyCatalog();
  const cover = data.sections[0].id;
  const added = edit.addSection(data, 1, { pages: 2, layout: "feature-left" });
  data = added.data;
  assert.equal(data.sections[1].id, added.section.id);
  assert.equal(data.sections[1].pages.length, 2);
  assert.equal(data.sections[1].pages[0].blocks.length, 3);

  data = edit.moveSection(data, added.section.id, 0);
  assert.deepEqual(data.sections.map((s) => s.id), [added.section.id, cover]);

  data = edit.renameSection(data, cover, "Ofertas");
  assert.equal(data.sections[1].title, "Ofertas");
  assert.equal(edit.renameSection(data, cover, "Ofertas"), data);

  data = edit.deleteSection(data, cover);
  assert.equal(data.sections.length, 1);
  assert.equal(edit.sectionLabel(0), "Portada");
  assert.equal(edit.sectionLabel(2), "Sección 2");
});

test("swapImages trades pictures between slots, even across sections", () => {
  let data = edit.addSection(emptyCatalog(), 1, { pages: 1, layout: "single" }).data;
  const a = (data.sections[0].pages[0].blocks[0] as ImageBlock).id;
  const b = (data.sections[1].pages[0].blocks[0] as ImageBlock).id;
  data = edit.setImage(data, a, "https://x/a.webp");
  data = edit.setFit(data, a, "contain");
  data = edit.swapImages(data, a, b);
  const blockA = edit.findBlock(data, a)!.block as ImageBlock;
  const blockB = edit.findBlock(data, b)!.block as ImageBlock;
  assert.equal(blockA.items[0].src, "");
  assert.equal(blockB.items[0].src, "https://x/a.webp");
  assert.equal(blockB.fit, "contain");
});

test("setImage drops links only when the picture changes", () => {
  let data = emptyCatalog();
  const id = images(data)[0].id;
  data = edit.setImage(data, id, "https://x/a.webp");
  images(data)[0].items[0].hotspots.push({ id: "hs_1", x: 0, y: 0, w: 0.5, h: 0.5, label: "", url: "https://x" });
  assert.equal(images(edit.setFit(data, id, "contain"))[0].items[0].hotspots.length, 1);
  assert.equal(images(edit.setImage(data, id, "https://x/b.webp"))[0].items[0].hotspots.length, 0);
});

test("moveBlock reorders slots; products can be added, edited and moved", () => {
  let data = emptyCatalog();
  data = edit.setLayout(data, firstPage(data).id, "columns");
  const [left, right] = images(data).map((b) => b.id);
  data = edit.moveBlock(data, right, 0);
  assert.deepEqual(images(data).map((b) => b.id), [right, left]);

  firstPage(data).blocks.push({ id: "blk_p", type: "products", columns: 2, items: [] });
  const one = edit.addProduct(data, "blk_p");
  const two = edit.addProduct(one.data, "blk_p");
  data = edit.setProduct(two.data, "blk_p", one.product.id, { name: "Sérum", price: "$ 1.290" });
  data = edit.moveProduct(data, "blk_p", one.product.id, 1);
  const products = edit.findBlock(data, "blk_p")!.block;
  assert.equal(products.type, "products");
  assert.equal(products.items[1].id, one.product.id);
  assert.equal(edit.slotLabel("feature-left", 1), "Arriba der.");
});
