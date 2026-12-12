// Editor operations on the catalog tree. Each one takes the current data and
// returns a new copy (the editor keeps old copies for undo), or the same object
// when nothing changed.
import { imageBlock, LAYOUT_CELLS, newPage, uid } from "./normalize.ts";
import { cleanTracks, trackCount } from "./split.ts";
import type { Block, CatalogData, Hotspot, ImageBlock, ImageFit, Layout, Page, ProductItem, Section } from "./types.ts";

// ── Labels ──

export interface LayoutOption {
  id: Layout;
  label: string;
  cells: number;
}

/** Layouts grouped by how many images they hold (the «¿Cuántas imágenes?» picker). */
export const LAYOUT_OPTIONS: readonly LayoutOption[] = [
  { id: "single", label: "Completa", cells: 1 },
  { id: "stack", label: "Apiladas", cells: 2 },
  { id: "columns", label: "Lado a lado", cells: 2 },
  { id: "feature-left", label: "Grande izq.", cells: 3 },
  { id: "feature-right", label: "Grande der.", cells: 3 },
  { id: "grid", label: "Cuadrícula", cells: 4 },
];

export const layoutLabel = (layout: Layout) => LAYOUT_OPTIONS.find((o) => o.id === layout)?.label ?? layout;

/** The cover is the first section; the rest are numbered from 1. */
export const sectionLabel = (index: number) => (index === 0 ? "Portada" : `Sección ${index}`);

/** Name of a slot on a page, e.g. «Grande», «Arriba der.», «Imagen 2». */
export function slotLabel(layout: Layout, index: number): string {
  const side = layout === "feature-left" ? "der." : "izq.";
  if (layout === "feature-left" || layout === "feature-right") {
    if (index === 0) return "Grande";
    if (index === 1) return `Arriba ${side}`;
    if (index === 2) return `Abajo ${side}`;
    return `${side === "der." ? "Derecha" : "Izquierda"} ${index}`;
  }
  if (layout === "stack") return ["Arriba", "Abajo"][index] ?? `Imagen ${index + 1}`;
  if (layout === "columns") return ["Izquierda", "Derecha"][index] ?? `Imagen ${index + 1}`;
  if (layout === "single" && index === 0) return "Completa";
  return `Imagen ${index + 1}`;
}

// ── Lookup ──

export interface BlockLocation {
  section: Section;
  sectionIndex: number;
  page: Page;
  pageIndex: number;
  block: Block;
  blockIndex: number;
}

export function findPage(data: CatalogData, pageId: string) {
  for (const [sectionIndex, section] of data.sections.entries()) {
    const pageIndex = section.pages.findIndex((p) => p.id === pageId);
    if (pageIndex >= 0) return { section, sectionIndex, page: section.pages[pageIndex], pageIndex };
  }
  return null;
}

export function findBlock(data: CatalogData, blockId: string): BlockLocation | null {
  for (const [sectionIndex, section] of data.sections.entries()) {
    for (const [pageIndex, page] of section.pages.entries()) {
      const blockIndex = page.blocks.findIndex((b) => b.id === blockId);
      if (blockIndex >= 0) return { section, sectionIndex, page, pageIndex, block: page.blocks[blockIndex], blockIndex };
    }
  }
  return null;
}

// ── Copy-on-write helpers ──

const clone = (data: CatalogData): CatalogData => structuredClone(data);

/** Runs `change` on a copy of the page; unchanged data if the page is missing. */
function withPage(data: CatalogData, pageId: string, change: (page: Page, section: Section) => void): CatalogData {
  if (!findPage(data, pageId)) return data;
  const next = clone(data);
  const found = findPage(next, pageId)!;
  change(found.page, found.section);
  return next;
}

function withBlock(data: CatalogData, blockId: string, change: (block: Block, page: Page) => void): CatalogData {
  if (!findBlock(data, blockId)) return data;
  const next = clone(data);
  const found = findBlock(next, blockId)!;
  change(found.block, found.page);
  return next;
}

function withSection(data: CatalogData, sectionId: string, change: (section: Section, sections: Section[]) => void): CatalogData {
  if (!data.sections.some((s) => s.id === sectionId)) return data;
  const next = clone(data);
  change(next.sections.find((s) => s.id === sectionId)!, next.sections);
  return next;
}

const isEmptyImage = (block: Block) => block.type === "image" && !block.items[0].src;

// ── Pages and layouts ──

/**
 * Choosing a layout also builds its template: empty image slots up to the
 * layout's cell count. A smaller layout drops only EMPTY slots, from the end:
 * an uploaded image is never lost.
 */
export function setLayout(data: CatalogData, pageId: string, layout: Layout): CatalogData {
  return withPage(data, pageId, (page) => {
    page.layout = layout;
    delete page.split; // a new layout starts with equal slots
    const cells = LAYOUT_CELLS[layout];
    let images = page.blocks.filter((b) => b.type === "image").length;
    for (; images < cells; images += 1) page.blocks.push(imageBlock());
    for (let i = page.blocks.length - 1; i >= 0 && images > cells; i -= 1) {
      if (isEmptyImage(page.blocks[i])) {
        page.blocks.splice(i, 1);
        images -= 1;
      }
    }
  });
}

/** Adds a page to a one-page section, on the left or the right. */
export function addPage(data: CatalogData, sectionId: string, side: "left" | "right", layout: Layout = "single"): CatalogData {
  const section = data.sections.find((s) => s.id === sectionId);
  if (!section || section.pages.length >= 2) return data;
  return withSection(data, sectionId, (s) => {
    const page = newPage(layout);
    if (side === "left") s.pages.unshift(page);
    else s.pages.push(page);
  });
}

/** Removes a page; a section never ends up empty (delete the section instead). */
export function deletePage(data: CatalogData, pageId: string): CatalogData {
  const found = findPage(data, pageId);
  if (!found || found.section.pages.length < 2) return data;
  return withSection(data, found.section.id, (s) => {
    s.pages = s.pages.filter((p) => p.id !== pageId);
  });
}

/** Left page becomes right and vice versa; layouts and images travel along. */
export function swapPages(data: CatalogData, sectionId: string): CatalogData {
  const section = data.sections.find((s) => s.id === sectionId);
  if (!section || section.pages.length < 2) return data;
  return withSection(data, sectionId, (s) => s.pages.reverse());
}

// ── Sections ──

export interface NewSectionOptions {
  pages: 1 | 2;
  layout: Layout;
  title?: string;
}

/** Inserts a section at `index` (0 = before everything). Returns its id too. */
export function addSection(data: CatalogData, index: number, { pages, layout, title = "" }: NewSectionOptions) {
  const section: Section = { id: uid("sec"), title, pages: Array.from({ length: pages }, () => newPage(layout)) };
  const next = clone(data);
  next.sections.splice(Math.max(0, Math.min(index, next.sections.length)), 0, section);
  return { data: next, section };
}

export function deleteSection(data: CatalogData, sectionId: string): CatalogData {
  if (!data.sections.some((s) => s.id === sectionId)) return data;
  return { ...data, sections: data.sections.filter((s) => s.id !== sectionId) };
}

/** Moves a section to position `to` (after removing it from where it was). */
export function moveSection(data: CatalogData, sectionId: string, to: number): CatalogData {
  const from = data.sections.findIndex((s) => s.id === sectionId);
  const target = Math.max(0, Math.min(to, data.sections.length - 1));
  if (from < 0 || from === target) return data;
  const sections = [...data.sections];
  const [moved] = sections.splice(from, 1);
  sections.splice(target, 0, moved);
  return { ...data, sections };
}

export function renameSection(data: CatalogData, sectionId: string, title: string): CatalogData {
  const clean = title.slice(0, 120);
  const section = data.sections.find((s) => s.id === sectionId);
  if (!section || section.title === clean) return data;
  return withSection(data, sectionId, (s) => {
    s.title = clean;
  });
}

export const clearCatalog = (data: CatalogData): CatalogData => ({ ...data, sections: [] });

// ── Blocks ──

export function setImage(data: CatalogData, blockId: string, src: string, alt = ""): CatalogData {
  return withBlock(data, blockId, (block) => {
    if (block.type !== "image") return;
    // A new picture makes the old product links meaningless.
    Object.assign(block.items[0], { src, alt, hotspots: block.items[0].src === src ? block.items[0].hotspots : [] });
  });
}

export const clearImage = (data: CatalogData, blockId: string) => setImage(data, blockId, "");

/** Replaces the product links of an image slot. */
export function setHotspots(data: CatalogData, blockId: string, hotspots: Hotspot[]): CatalogData {
  return withBlock(data, blockId, (block) => {
    if (block.type === "image") block.items[0].hotspots = structuredClone(hotspots);
  });
}

export function setFit(data: CatalogData, blockId: string, fit: ImageFit): CatalogData {
  const found = findBlock(data, blockId);
  if (found?.block.type !== "image" || found.block.fit === fit) return data;
  return withBlock(data, blockId, (block) => {
    (block as ImageBlock).fit = fit;
  });
}

/**
 * Swaps what two image slots show (picture, fit and links); the slots stay in
 * place, so each page keeps its layout. Works across pages and sections.
 */
export function swapImages(data: CatalogData, a: string, b: string): CatalogData {
  if (a === b) return data;
  const first = findBlock(data, a);
  const second = findBlock(data, b);
  if (first?.block.type !== "image" || second?.block.type !== "image") return data;
  const next = clone(data);
  const x = findBlock(next, a)!.block as ImageBlock;
  const y = findBlock(next, b)!.block as ImageBlock;
  [x.items, y.items] = [y.items, x.items];
  [x.fit, y.fit] = [y.fit, x.fit];
  return next;
}

/** Moves a block to another position on its page (slot order = layout cells). */
export function moveBlock(data: CatalogData, blockId: string, to: number): CatalogData {
  const found = findBlock(data, blockId);
  if (!found) return data;
  const target = Math.max(0, Math.min(to, found.page.blocks.length - 1));
  if (target === found.blockIndex) return data;
  return withPage(data, found.page.id, (page) => {
    const [moved] = page.blocks.splice(found.blockIndex, 1);
    page.blocks.splice(target, 0, moved);
  });
}

export function deleteBlock(data: CatalogData, blockId: string): CatalogData {
  const found = findBlock(data, blockId);
  if (!found) return data;
  return withPage(data, found.page.id, (page) => {
    page.blocks = page.blocks.filter((b) => b.id !== blockId);
    delete page.split;
  });
}

// ── Proportions ──

/** Sets the share of each column or row of a page (see split.ts). */
export function setSplit(data: CatalogData, pageId: string, axis: "cols" | "rows", tracks: number[]): CatalogData {
  const found = findPage(data, pageId);
  if (!found) return data;
  const clean = cleanTracks(tracks, trackCount(found.page.layout, found.page.blocks.length)[axis]);
  if (!clean) return data;
  return withPage(data, pageId, (page) => {
    page.split = { ...page.split, [axis]: clean };
  });
}

/** Back to the layout's default: every slot gets an equal share. */
export function resetSplit(data: CatalogData, pageId: string): CatalogData {
  const found = findPage(data, pageId);
  if (!found?.page.split) return data;
  return withPage(data, pageId, (page) => {
    delete page.split;
  });
}

export function setText(data: CatalogData, blockId: string, fields: { title?: string; body?: string }): CatalogData {
  return withBlock(data, blockId, (block) => {
    if (block.type === "text") Object.assign(block.items[0], fields);
  });
}

export function setColumns(data: CatalogData, blockId: string, columns: number): CatalogData {
  return withBlock(data, blockId, (block) => {
    block.columns = Math.max(1, Math.min(4, Math.round(columns)));
  });
}

export function addProduct(data: CatalogData, blockId: string) {
  const product: ProductItem = { id: uid("pr"), name: "", description: "", price: "", oldPrice: "", badge: "", image: "" };
  const next = withBlock(data, blockId, (block) => {
    if (block.type === "products") block.items.push(product);
  });
  return { data: next, product };
}

export function setProduct(data: CatalogData, blockId: string, productId: string, fields: Partial<Omit<ProductItem, "id">>): CatalogData {
  return withBlock(data, blockId, (block) => {
    if (block.type !== "products") return;
    const item = block.items.find((p) => p.id === productId);
    if (item) Object.assign(item, fields);
  });
}

export function deleteProduct(data: CatalogData, blockId: string, productId: string): CatalogData {
  return withBlock(data, blockId, (block) => {
    if (block.type === "products") block.items = block.items.filter((p) => p.id !== productId);
  });
}

export function moveProduct(data: CatalogData, blockId: string, productId: string, direction: -1 | 1): CatalogData {
  return withBlock(data, blockId, (block) => {
    if (block.type !== "products") return;
    const from = block.items.findIndex((p) => p.id === productId);
    const to = from + direction;
    if (from < 0 || to < 0 || to >= block.items.length) return;
    [block.items[from], block.items[to]] = [block.items[to], block.items[from]];
  });
}

// ── Stats for the editor chrome ──

export function pageSummary(page: Page) {
  const images = page.blocks.filter((b): b is ImageBlock => b.type === "image");
  return { slots: images.length, filled: images.filter((b) => b.items[0].src).length };
}
