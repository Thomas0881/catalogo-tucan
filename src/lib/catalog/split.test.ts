import assert from "node:assert/strict";
import { test } from "node:test";
import { resetSplit, setLayout, setSplit, deleteBlock } from "./edit.ts";
import { normalize, newPage, newSection } from "./normalize.ts";
import { slotSizes } from "./render.ts";
import { borders, cleanTracks, MIN_TRACK, moveBorder, normalizeSplit, resolveSplit, trackCount } from "./split.ts";
import type { CatalogData, Layout } from "./types.ts";

const sum = (a: number[]) => a.reduce((s, v) => s + v, 0);

test("trackCount por layout", () => {
  const cases: Array<[Layout, number, number, number]> = [
    ["single", 1, 0, 0],
    ["stack", 3, 0, 3],
    ["columns", 2, 2, 0],
    ["grid", 4, 2, 2],
    ["grid", 2, 2, 0],
    ["feature-left", 3, 2, 2],
    ["feature-right", 2, 2, 0],
  ];
  for (const [layout, n, cols, rows] of cases) assert.deepEqual(trackCount(layout, n), { cols, rows }, `${layout} ${n}`);
});

test("cleanTracks normaliza, respeta el mínimo y rechaza basura", () => {
  assert.deepEqual(cleanTracks([2, 1, 1], 3), [0.5, 0.25, 0.25]);
  const lifted = cleanTracks([0.98, 0.01, 0.01], 3)!;
  assert.ok(lifted.every((f) => f >= MIN_TRACK - 1e-4));
  assert.ok(Math.abs(sum(lifted) - 1) < 1e-3);
  assert.equal(cleanTracks([1, 1], 3), null);
  assert.equal(cleanTracks([1, -1], 2), null);
  assert.equal(cleanTracks("x", 2), null);
  assert.equal(normalizeSplit({ cols: [1, "a"] }), undefined);
  assert.deepEqual(normalizeSplit({ cols: [3, 1], rows: null }), { cols: [0.75, 0.25] });
});

test("moveBorder y borders", () => {
  assert.deepEqual(moveBorder([0.5, 0.5], 0, 0.2), [0.7, 0.3]);
  assert.deepEqual(moveBorder([0.5, 0.5], 0, 0.9), [1 - MIN_TRACK, MIN_TRACK]);
  assert.deepEqual(moveBorder([0.25, 0.25, 0.5], 1, -0.5), [0.25, MIN_TRACK, 0.5 + 0.25 - MIN_TRACK]);
  assert.deepEqual(borders([0.25, 0.25, 0.5]), [0.25, 0.5]);
});

function catalogWith(layout: Layout): CatalogData {
  const section = newSection("S");
  section.pages = [newPage(layout)];
  return { version: 1, sections: [section] };
}

test("setSplit, resetSplit y slotSizes", () => {
  let data = catalogWith("columns");
  const page = () => data.sections[0].pages[0];
  assert.equal(resolveSplit(page()).custom, false);

  data = setSplit(data, page().id, "cols", [0.7, 0.3]);
  assert.deepEqual(page().split, { cols: [0.7, 0.3] });
  assert.equal(resolveSplit(page()).custom, true);
  const sizes = Object.values(slotSizes(page()));
  assert.deepEqual(sizes.map((s) => s.w), [Math.round(596 * 0.7 * 2), Math.round(596 * 0.3 * 2)]);

  // Wrong length for the layout: ignored.
  assert.equal(setSplit(data, page().id, "cols", [1, 1, 1]), data);
  // Survives a save and load.
  assert.deepEqual(normalize(JSON.parse(JSON.stringify(data))).sections[0].pages[0].split, { cols: [0.7, 0.3] });

  const before = data;
  data = resetSplit(data, page().id);
  assert.equal(page().split, undefined);
  assert.deepEqual(before.sections[0].pages[0].split, { cols: [0.7, 0.3] }, "the old copy is untouched (undo)");
  assert.equal(resetSplit(data, page().id), data);

  // A new layout or a removed slot starts over with equal shares.
  data = setSplit(data, page().id, "cols", [0.6, 0.4]);
  assert.equal(setLayout(data, page().id, "stack").sections[0].pages[0].split, undefined);
  assert.equal(deleteBlock(data, page().blocks[1].id).sections[0].pages[0].split, undefined);
});

test("feature y grid: el lado y las filas", () => {
  let data = catalogWith("feature-left");
  const id = data.sections[0].pages[0].id;
  data = setSplit(data, id, "cols", [0.6, 0.4]);
  data = setSplit(data, id, "rows", [0.25, 0.75]);
  const [main, a, b] = Object.values(slotSizes(data.sections[0].pages[0]));
  assert.deepEqual(main, { w: Math.round(596 * 0.6 * 2), h: 780 * 2 });
  assert.deepEqual(a, { w: Math.round(596 * 0.4 * 2), h: Math.round(780 * 0.25 * 2) });
  assert.deepEqual(b, { w: Math.round(596 * 0.4 * 2), h: Math.round(780 * 0.75 * 2) });
});
