import assert from "node:assert/strict";
import { test } from "node:test";
import { createAutosave } from "./autosave.ts";

const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

test("only the last value is saved after the delay", async () => {
  const saved: number[] = [];
  const autosave = createAutosave(async (n: number) => void saved.push(n), 20);
  autosave.schedule(1);
  autosave.schedule(2);
  autosave.schedule(3);
  assert.deepEqual(saved, []);
  await wait(50);
  assert.deepEqual(saved, [3]);
  assert.equal(autosave.pending, false);
});

test("saves never overlap and a change made while saving is saved after", async () => {
  const saved: number[] = [];
  let active = 0;
  const autosave = createAutosave(async (n: number) => {
    active += 1;
    assert.equal(active, 1);
    await wait(30);
    saved.push(n);
    active -= 1;
  }, 5);
  autosave.schedule(1);
  await wait(15);
  autosave.schedule(2);
  await autosave.flush();
  assert.deepEqual(saved, [1, 2]);
});

test("flush saves now; cancel drops; a failed save does not stop the next", async () => {
  const saved: number[] = [];
  const autosave = createAutosave(async (n: number) => {
    if (n === 0) throw new Error("offline");
    saved.push(n);
  }, 1000);
  autosave.schedule(0);
  await autosave.flush();
  autosave.schedule(5);
  await autosave.flush();
  autosave.schedule(6);
  autosave.cancel();
  await wait(5);
  assert.deepEqual(saved, [5]);
});
