// Pure helpers shared by the page renderer, the viewer and the editor.
// Ported from legacy/catalog-render.js and legacy/catalog-viewer.js.
import { resolveSplit } from "./split.ts";
import type { Block, CatalogData, Page, Section } from "./types.ts";

/** Only http(s), mail and phone links ever become clickable anchors. */
export function safeUrl(value: unknown): string {
  try {
    const url = new URL(String(value ?? ""));
    return ["http:", "https:", "mailto:", "tel:"].includes(url.protocol) ? url.href : "";
  } catch {
    return "";
  }
}

// Page template, in px. Slot sizes are doubled so images stay sharp on
// high-density screens.
export const PAGE_W = 596;
export const PAGE_H = 780;
const SHARPNESS = 2;

export interface SlotSize {
  w: number;
  h: number;
}

/** Ideal pixel size of every block on a page, keyed by block id. */
export function slotSizes(page: Page): Record<string, SlotSize> {
  const blocks = page.blocks;
  const n = blocks.length;
  const sizes: Record<string, SlotSize> = {};
  const put = (block: Block, w: number, h: number) => {
    sizes[block.id] = { w: Math.round(w * SHARPNESS), h: Math.round(h * SHARPNESS) };
  };
  if (!n) return sizes;
  // Shares of each column and row: equal unless the page has its own.
  const split = resolveSplit(page);
  const col = (i: number) => split.cols?.[i] ?? 1;
  const row = (i: number) => split.rows?.[i] ?? 1;

  switch (page.layout) {
    case "columns":
      blocks.forEach((block, i) => put(block, PAGE_W * col(i), PAGE_H));
      break;
    case "grid":
      blocks.forEach((block, i) => {
        const spansRow = i === n - 1 && n % 2 === 1; // a lone last cell takes the whole row
        put(block, spansRow ? PAGE_W : PAGE_W * col(i % 2), PAGE_H * row(Math.floor(i / 2)));
      });
      break;
    case "feature-left":
    case "feature-right":
      blocks.forEach((block, i) => {
        if (i === 0) put(block, n === 1 ? PAGE_W : PAGE_W * col(0), PAGE_H);
        else put(block, PAGE_W * col(1), PAGE_H * (n > 2 ? row(i - 1) : 1));
      });
      break;
    default: // single / stack: full width, height shared
      blocks.forEach((block, i) => put(block, PAGE_W, PAGE_H * row(i)));
  }
  return sizes;
}

export const formatSize = (size?: SlotSize) => (size ? `${size.w} × ${size.h} px` : "");

/** First image of a page (image block or product photo), for thumbnails. */
export function pageImage(page: Page): string {
  for (const block of page.blocks) {
    if (block.type === "image" && block.items[0].src) return block.items[0].src;
    if (block.type === "products") {
      const withImage = block.items.find((item) => item.image);
      if (withImage) return withImage.image;
    }
  }
  return "";
}

export const hasImages = (data: CatalogData) => data.sections.some((s) => s.pages.some((p) => pageImage(p)));

// ── Slides ──

export const MOBILE_QUERY = "(max-width: 768px)";

export interface Slide {
  /** `sectionId` (desktop) or `sectionId:pageId` (mobile). */
  key: string;
  section: Section;
  sectionIndex: number;
  pages: Page[];
  /** 0-based number of the slide's first page in the whole catalog. */
  firstPage: number;
}

/** Desktop: one slide per section (up to 2 pages). Mobile: one per page. */
export function buildSlides(data: CatalogData, mobile: boolean): Slide[] {
  const slides: Slide[] = [];
  let pageNo = 0;
  data.sections.forEach((section, sectionIndex) => {
    if (!section.pages.length) return;
    if (mobile) {
      for (const page of section.pages) {
        slides.push({ key: `${section.id}:${page.id}`, section, sectionIndex, pages: [page], firstPage: pageNo++ });
      }
    } else {
      const pages = section.pages.slice(0, 2);
      slides.push({ key: section.id, section, sectionIndex, pages, firstPage: pageNo });
      pageNo += section.pages.length;
    }
  });
  return slides;
}

/** Index of the slide matching `key`, else the first slide of its section. */
export function findSlide(slides: Slide[], key: string | null | undefined): number {
  if (!key) return -1;
  const exact = slides.findIndex((slide) => slide.key === key);
  if (exact >= 0) return exact;
  const sectionId = key.split(":")[0];
  return slides.findIndex((slide) => slide.section.id === sectionId);
}

export const countPages = (data: CatalogData) => data.sections.reduce((sum, s) => sum + s.pages.length, 0);

/** Where «Ver como lector» goes: the public viewer once published, the owner's private preview before. */
export const readerHref = (catalog: { id: string; published: boolean; slug: string | null }) =>
  catalog.published && catalog.slug ? `/c/${catalog.slug}` : `/vista/${catalog.id}`;
