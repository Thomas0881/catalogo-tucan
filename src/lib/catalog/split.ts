// Custom proportions of a page's slots. A page may store `split`: the share of
// each column (`cols`) and row (`rows`) of its layout, as fractions. Without
// it (or when it no longer fits the page) every track is equal: the default.
//
//   stack / single  rows: one per block                (top → bottom)
//   columns         cols: one per block                (left → right)
//   grid            cols: [left, right], rows: one per row of two
//   feature-*       cols: [main, side], rows: one per side block
//
// Only pages made of image blocks can be resized: text and product blocks
// take the height of their content.
import type { Layout, Page, PageSplit } from "./types.ts";

/** Smallest share a track can get. */
export const MIN_TRACK = 0.12;

export interface Tracks {
  cols: number;
  rows: number;
}

/** How many resizable columns and rows a layout has with `n` blocks (0 = none). */
export function trackCount(layout: Layout, n: number): Tracks {
  if (n < 2) return { cols: 0, rows: 0 };
  switch (layout) {
    case "columns":
      return { cols: n, rows: 0 };
    case "grid":
      return { cols: 2, rows: Math.ceil(n / 2) > 1 ? Math.ceil(n / 2) : 0 };
    case "feature-left":
    case "feature-right":
      return { cols: 2, rows: n - 1 > 1 ? n - 1 : 0 };
    default:
      return { cols: 0, rows: n };
  }
}

export const canResize = (page: Page) => page.blocks.length > 1 && page.blocks.every((b) => b.type === "image");

const equal = (n: number) => Array.from({ length: n }, () => 1 / n);

/** Fractions that sum to 1, each at least MIN_TRACK; null if `values` is unusable. */
export function cleanTracks(values: unknown, length: number): number[] | null {
  if (!Array.isArray(values) || values.length !== length || length < 2) return null;
  if (!values.every((v) => typeof v === "number" && Number.isFinite(v) && v > 0)) return null;
  const total = values.reduce((sum: number, v: number) => sum + v, 0);
  let fracs = values.map((v: number) => v / total);
  // Lift tracks under the minimum, taking the difference from the others.
  for (let pass = 0; pass < length && fracs.some((f) => f < MIN_TRACK - 1e-9); pass += 1) {
    const low = fracs.map((f) => f < MIN_TRACK);
    const lifted = low.filter(Boolean).length * MIN_TRACK;
    const rest = fracs.reduce((sum, f, i) => (low[i] ? sum : sum + f), 0);
    fracs = fracs.map((f, i) => (low[i] ? MIN_TRACK : (f / rest) * (1 - lifted)));
  }
  return fracs.map((f) => Math.round(f * 10000) / 10000);
}

/** Stored split, cleaned; undefined when there is nothing valid to keep. */
export function normalizeSplit(value: unknown): PageSplit | undefined {
  if (!value || typeof value !== "object" || Array.isArray(value)) return undefined;
  const raw = value as Record<string, unknown>;
  const split: PageSplit = {};
  for (const axis of ["cols", "rows"] as const) {
    const length = Array.isArray(raw[axis]) ? (raw[axis] as unknown[]).length : 0;
    const tracks = cleanTracks(raw[axis], Math.min(length, 40));
    if (tracks) split[axis] = tracks;
  }
  return split.cols || split.rows ? split : undefined;
}

export interface ResolvedSplit {
  cols: number[] | null;
  rows: number[] | null;
  /** The page has its own proportions (not the default). */
  custom: boolean;
}

/** The proportions a page is drawn with. */
export function resolveSplit(page: Page): ResolvedSplit {
  const { cols, rows } = trackCount(page.layout, page.blocks.length);
  const resizable = canResize(page);
  const pick = (axis: "cols" | "rows", n: number) => {
    if (!n) return { tracks: null, custom: false };
    const stored = resizable ? cleanTracks(page.split?.[axis], n) : null;
    return { tracks: stored ?? equal(n), custom: Boolean(stored) && stored!.some((f) => Math.abs(f - 1 / n) > 0.001) };
  };
  const c = pick("cols", cols);
  const r = pick("rows", rows);
  return { cols: c.tracks, rows: r.tracks, custom: c.custom || r.custom };
}

/** Moves the border after track `index` by `delta` (a fraction of the page), keeping the minimum. */
export function moveBorder(tracks: number[], index: number, delta: number): number[] {
  const next = [...tracks];
  const pair = next[index] + next[index + 1];
  const a = Math.min(pair - MIN_TRACK, Math.max(MIN_TRACK, next[index] + delta));
  next[index] = Math.round(a * 10000) / 10000;
  next[index + 1] = Math.round((pair - a) * 10000) / 10000;
  return next;
}

/** Where each inner border sits, from 0 to 1 (cumulative fractions). */
export const borders = (tracks: number[]) => tracks.slice(0, -1).map((_, i) => tracks.slice(0, i + 1).reduce((s, f) => s + f, 0));
