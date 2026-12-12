// The catalog tree stored in `catalogs.data` (jsonb). Same shape the legacy
// editor saved, minus `meta`: title and accent are columns of `catalogs`.

export type Layout = "single" | "stack" | "columns" | "grid" | "feature-left" | "feature-right";

export type ImageFit = "cover" | "contain";

/** Clickable product zone. Coordinates are fractions (0..1) of the image. */
export interface Hotspot {
  id: string;
  x: number;
  y: number;
  w: number;
  h: number;
  label: string;
  url: string;
}

export interface ImageItem {
  id: string;
  src: string;
  alt: string;
  hotspots: Hotspot[];
}

export interface ProductItem {
  id: string;
  name: string;
  description: string;
  price: string;
  oldPrice: string;
  badge: string;
  image: string;
}

export interface TextItem {
  id: string;
  title: string;
  body: string;
}

interface BlockBase {
  id: string;
  /** 1..4 */
  columns: number;
}

export interface ImageBlock extends BlockBase {
  type: "image";
  fit: ImageFit;
  /** Always exactly one item. */
  items: [ImageItem];
}

export interface ProductsBlock extends BlockBase {
  type: "products";
  items: ProductItem[];
}

export interface TextBlock extends BlockBase {
  type: "text";
  /** Always exactly one item. */
  items: [TextItem];
}

export type Block = ImageBlock | ProductsBlock | TextBlock;

/** Custom proportions of the layout's tracks, as fractions (see split.ts). */
export interface PageSplit {
  cols?: number[];
  rows?: number[];
}

export interface Page {
  id: string;
  title: string;
  subtitle: string;
  layout: Layout;
  blocks: Block[];
  /** Absent: every slot of the layout gets an equal share. */
  split?: PageSplit;
}

export interface Section {
  id: string;
  title: string;
  /** One or two pages: a desktop spread. */
  pages: Page[];
}

export interface CatalogData {
  version: 1;
  sections: Section[];
}

export interface CatalogMeta {
  title: string;
  /** #rrggbb */
  accent: string;
}
