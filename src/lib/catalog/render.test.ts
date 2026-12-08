import assert from "node:assert/strict";
import { test } from "node:test";
import { newPage, newSection, normalize } from "./normalize.ts";
import { buildSlides, findSlide, pageImage, safeUrl, slotSizes } from "./render.ts";

test("safeUrl keeps only http(s), mailto and tel", () => {
  assert.equal(safeUrl("https://tucan.com/x"), "https://tucan.com/x");
  assert.equal(safeUrl("mailto:a@b.co"), "mailto:a@b.co");
  assert.equal(safeUrl("tel:+5491100"), "tel:+5491100");
  assert.equal(safeUrl("javascript:alert(1)"), "");
  assert.equal(safeUrl("data:text/html,x"), "");
  assert.equal(safeUrl("not a url"), "");
  assert.equal(safeUrl(undefined), "");
});

test("slotSizes follows each layout", () => {
  const grid = { ...newPage("grid") };
  const sizes = slotSizes(grid);
  const ids = grid.blocks.map((b) => b.id);
  assert.equal(ids.length, 4);
  assert.deepEqual(sizes[ids[0]], { w: 596, h: 780 });

  const feature = newPage("feature-left");
  const f = slotSizes(feature);
  assert.deepEqual(f[feature.blocks[0].id], { w: 596, h: 1560 });
  assert.deepEqual(f[feature.blocks[1].id], { w: 596, h: 780 });
});

test("buildSlides: a slide per section on desktop, per page on mobile", () => {
  const a = newSection("A");
  a.pages.push(newPage("single"));
  const b = newSection("B");
  b.pages.splice(1);
  const data = normalize({ sections: [a, b, { ...newSection("Vacía"), pages: [] }] });

  const desktop = buildSlides(data, false);
  assert.equal(desktop.length, 2);
  assert.equal(desktop[0].pages.length, 2);
  assert.equal(desktop[1].firstPage, data.sections[0].pages.length);

  const mobile = buildSlides(data, true);
  assert.equal(mobile.length, data.sections[0].pages.length + data.sections[1].pages.length);
  assert.equal(mobile[2].firstPage, 2);

  // A desktop key finds the section's first mobile page, and back.
  assert.equal(findSlide(mobile, desktop[1].key), data.sections[0].pages.length);
  assert.equal(findSlide(desktop, mobile[1].key), 0);
  assert.equal(findSlide(desktop, "nope"), -1);
});

test("pageImage finds image blocks first, then product photos", () => {
  const page = newPage("single");
  assert.equal(pageImage(page), "");
  const withImage = normalize({
    sections: [{ title: "S", pages: [{ layout: "single", blocks: [{ type: "products", items: [{ name: "P", image: "https://x/p.webp" }] }] }] }],
  });
  assert.equal(pageImage(withImage.sections[0].pages[0]), "https://x/p.webp");
});
