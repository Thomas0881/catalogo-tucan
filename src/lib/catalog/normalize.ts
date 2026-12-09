// Port of legacy `catalog-state.js` (normalize and factories). Turns any stored
// or imported value into a valid CatalogData, so the editor and the viewer
// never deal with missing fields.
import type {
  Block,
  CatalogData,
  CatalogMeta,
  Hotspot,
  ImageBlock,
  ImageFit,
  Layout,
  Page,
  ProductItem,
  Section,
} from "./types";
import { normalizeSplit } from "./split.ts";

export const VERSION = 1;
export const DEFAULT_TITLE = "Sin título";
export const DEFAULT_ACCENT = "#8c6d31";

export const LAYOUTS: readonly Layout[] = ["single", "stack", "columns", "grid", "feature-left", "feature-right"];
export const IMAGE_FITS: readonly ImageFit[] = ["cover", "contain"];

/** Image slots in each layout's template. */
export const LAYOUT_CELLS: Record<Layout, number> = {
  single: 1,
  stack: 2,
  columns: 2,
  grid: 4,
  "feature-left": 3,
  "feature-right": 3,
};

// Limits from the legacy editor.
const MAX_SECTIONS = 100;
const MAX_PAGES = 2;
const MAX_BLOCKS = 40;
const MAX_ITEMS = 60;
const MAX_HOTSPOTS = 60;

type Raw = Record<string, unknown>;

export type IdPrefix = "sec" | "pg" | "blk" | "it" | "pr" | "hs";

export const uid = (prefix: IdPrefix) =>
  `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;

const obj = (value: unknown): Raw => (value && typeof value === "object" && !Array.isArray(value) ? (value as Raw) : {});
const list = (value: unknown, max: number): unknown[] => (Array.isArray(value) ? value.slice(0, max) : []);
const str = (value: unknown, fallback = "") => (typeof value === "string" ? value : fallback);
const clamp = (n: number, min: number, max: number) => Math.min(max, Math.max(min, n));
const oneOf = <T extends string>(options: readonly T[], value: unknown): T | undefined =>
  options.includes(value as T) ? (value as T) : undefined;

export function imageBlock(src = "", alt = ""): ImageBlock {
  return { id: uid("blk"), type: "image", columns: 1, fit: "cover", items: [{ id: uid("it"), src, alt, hotspots: [] }] };
}

/**
 * A page with no images gets its layout's template: empty slots ready to fill.
 * Pages that already have images are left alone, so a slot removed on purpose
 * does not come back.
 */
function withTemplate(page: Page): Page {
  if (!page.blocks.some((block) => block.type === "image")) {
    for (let i = 0; i < LAYOUT_CELLS[page.layout]; i += 1) page.blocks.push(imageBlock());
  }
  return page;
}

export function newPage(layout: Layout = "single"): Page {
  return withTemplate({ id: uid("pg"), title: "", subtitle: "", layout, blocks: [] });
}

export function newSection(title = "Nueva sección"): Section {
  return { id: uid("sec"), title, pages: [newPage()] };
}

export function emptyCatalog(): CatalogData {
  return { version: VERSION, sections: [newSection("Portada")] };
}

function normalizeHotspots(raw: unknown): Hotspot[] {
  const unit = (n: unknown) => clamp(Number(n) || 0, 0, 1);
  return list(raw, MAX_HOTSPOTS).map((value) => {
    const spot = obj(value);
    const x = unit(spot.x);
    const y = unit(spot.y);
    return {
      id: str(spot.id) || uid("hs"),
      x,
      y,
      w: clamp(Number(spot.w) || 0, 0.01, Math.max(0.01, 1 - x)),
      h: clamp(Number(spot.h) || 0, 0.01, Math.max(0.01, 1 - y)),
      label: str(spot.label).slice(0, 120),
      url: str(spot.url).slice(0, 2000),
    };
  });
}

export function normalizeBlock(value: unknown): Block {
  const raw = obj(value);
  const type = oneOf(["products", "text", "image"] as const, raw.type) ?? "products";
  const id = str(raw.id) || uid("blk");
  const columns = clamp(Math.trunc(Number(raw.columns)) || 1, 1, 4);
  const items = list(raw.items, MAX_ITEMS).map(obj);
  const first = items[0] ?? {};

  if (type === "products") {
    return {
      id,
      type,
      columns,
      items: items.map(
        (item): ProductItem => ({
          id: str(item.id) || uid("pr"),
          name: str(item.name),
          description: str(item.description),
          price: str(item.price),
          oldPrice: str(item.oldPrice),
          badge: str(item.badge),
          image: str(item.image),
        }),
      ),
    };
  }
  if (type === "text") {
    return { id, type, columns, items: [{ id: str(first.id) || uid("it"), title: str(first.title), body: str(first.body) }] };
  }
  return {
    id,
    type,
    columns,
    fit: oneOf(IMAGE_FITS, raw.fit) ?? "cover",
    items: [{ id: str(first.id) || uid("it"), src: str(first.src), alt: str(first.alt), hotspots: normalizeHotspots(first.hotspots) }],
  };
}

export function normalizePage(value: unknown): Page {
  const raw = obj(value);
  const blocks = list(raw.blocks, MAX_BLOCKS);
  let layout = oneOf(LAYOUTS, raw.layout);
  if (!layout) {
    // Older saves stored left/right on each image: turn that into a page layout.
    const side = blocks.map(obj).find((b) => b.type === "image" && (b.align === "left" || b.align === "right"));
    layout = side ? (`feature-${side.align}` as Layout) : "stack";
  }
  // A single full-page image looks the same as "single"; name it that way so
  // the template does not ask for a second slot.
  if (layout === "stack" && blocks.length <= 1) layout = "single";
  const split = normalizeSplit(raw.split);
  return withTemplate({
    id: str(raw.id) || uid("pg"),
    title: str(raw.title),
    subtitle: str(raw.subtitle),
    layout,
    blocks: blocks.map(normalizeBlock),
    ...(split && { split }),
  });
}

export function normalizeSection(value: unknown): Section {
  const raw = obj(value);
  return {
    id: str(raw.id) || uid("sec"),
    title: str(raw.title, "Sin título"),
    pages: list(raw.pages, MAX_PAGES).map(normalizePage),
  };
}

/** Accepts `catalogs.data` or a legacy save (`{version, meta, sections}`). */
export function normalize(value: unknown): CatalogData {
  return { version: VERSION, sections: list(obj(value).sections, MAX_SECTIONS).map(normalizeSection) };
}

/** Title and accent, from the columns of `catalogs` or a legacy `meta`. */
export function normalizeMeta(value: unknown): CatalogMeta {
  const raw = obj(value);
  const accent = str(raw.accent);
  return {
    title: str(raw.title).trim().slice(0, 200) || DEFAULT_TITLE,
    accent: /^#[0-9a-f]{6}$/i.test(accent) ? accent.toLowerCase() : DEFAULT_ACCENT,
  };
}

/** Every image URL in the catalog (for cleanup and cover picking). */
export function imageSources(data: CatalogData): string[] {
  const sources = new Set<string>();
  for (const section of data.sections)
    for (const page of section.pages)
      for (const block of page.blocks) {
        if (block.type === "image" && block.items[0].src) sources.add(block.items[0].src);
        if (block.type === "products") block.items.forEach((item) => item.image && sources.add(item.image));
      }
  return [...sources];
}
