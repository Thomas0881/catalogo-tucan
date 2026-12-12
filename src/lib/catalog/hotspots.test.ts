import assert from "node:assert/strict";
import { test } from "node:test";
import * as edit from "./edit.ts";
import * as hs from "./hotspots.ts";
import { emptyCatalog } from "./normalize.ts";
import type { ImageBlock } from "./types.ts";

test("checkUrl adds https, keeps mailto/tel and rejects unsafe or bare words", () => {
  assert.deepEqual(hs.checkUrl("tienda.com/x"), { url: "https://tienda.com/x", ok: true });
  assert.deepEqual(hs.checkUrl("  "), { url: "", ok: true });
  assert.equal(hs.checkUrl("mailto:a@b.co").ok, true);
  assert.equal(hs.checkUrl("tel:+573001234567").ok, true);
  assert.equal(hs.checkUrl("javascript:alert(1)").ok, false);
  assert.equal(hs.checkUrl("hola").ok, false);
  assert.equal(hs.linkState(""), "missing");
  assert.equal(hs.linkState("hola"), "invalid");
  assert.equal(hs.shortUrl("https://tienda.com/omega/"), "tienda.com/omega");
});

test("geometry stays inside the image", () => {
  const box = { x: 0.8, y: 0.8, w: 0.1, h: 0.1 };
  assert.deepEqual(hs.moveBox(box, 0.5, -1), { x: 0.9, y: 0, w: 0.1, h: 0.1 });
  const r = hs.resizeBox(box, 1, -1);
  assert.ok(Math.abs(r.w - 0.2) < 1e-9);
  assert.equal(r.h, hs.MIN_SIZE);
  assert.deepEqual(hs.boxFrom({ x: 0.5, y: 0.5 }, { x: 0.2, y: 1.4 }), { x: 0.2, y: 0.5, w: 0.3, h: 0.5 });
});

test("detections become zones once, without people", () => {
  const found = hs.toDetections(
    [
      { bbox: [100, 100, 200, 400], class: "bottle", score: 0.9 },
      { bbox: [0, 0, 500, 900], class: "person", score: 0.99 },
      { bbox: [105, 100, 200, 400], class: "bottle", score: 0.6 },
    ],
    1000,
    1000,
  );
  assert.equal(found.length, 2);
  assert.equal(found[0].label, "Botella");
  const zones = hs.freshZones([], found);
  assert.equal(zones.length, 1, "the overlapping duplicate is skipped");
  assert.equal(hs.freshZones(zones, found).length, 0, "already marked");
});

test("cleanSpots drops tiny zones and bad links; setHotspots copies", () => {
  const spots = [
    { id: "a", x: 0, y: 0, w: 0.3, h: 0.3, label: " Omega ", url: "tienda.com/o" },
    { id: "b", x: 0, y: 0, w: 0.001, h: 0.3, label: "", url: "" },
    { id: "c", x: 0.5, y: 0.5, w: 0.2, h: 0.2, label: "x", url: "hola" },
  ];
  const clean = hs.cleanSpots(spots);
  assert.deepEqual(clean.map((s) => [s.id, s.label, s.url]), [["a", "Omega", "https://tienda.com/o"], ["c", "x", ""]]);

  let data = emptyCatalog();
  const block = data.sections[0].pages[0].blocks[0] as ImageBlock;
  data = edit.setImage(data, block.id, "https://x/a.webp");
  const next = edit.setHotspots(data, block.id, clean);
  clean[0].label = "changed";
  const saved = (next.sections[0].pages[0].blocks[0] as ImageBlock).items[0].hotspots;
  assert.equal(saved[0].label, "Omega");
  assert.equal((data.sections[0].pages[0].blocks[0] as ImageBlock).items[0].hotspots.length, 0);
});
