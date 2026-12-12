"use client";

import { ArrowUpRight, ShoppingBag } from "lucide-react";
import { useLayoutEffect, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { cx } from "@/lib/cx";
import { formatSize, safeUrl, slotSizes, type SlotSize } from "@/lib/catalog/render";
import { canResize, resolveSplit } from "@/lib/catalog/split";
import type { Block, Hotspot, ImageBlock, Page, ProductItem, ProductsBlock, TextBlock } from "@/lib/catalog/types";
import styles from "./CatalogPage.module.css";

export interface CatalogPageProps {
  page: Page;
  /** Catalog accent (#rrggbb), used for product badges and prices. */
  accent?: string;
  /** Show empty slots with their ideal size (the editor). Readers see them blank. */
  showEmpty?: boolean;
  className?: string;
  /** Eager-load images (the slide on screen). */
  priority?: boolean;
  /** Editor overlay per block, e.g. selection outline or drop target. */
  renderBlockOverlay?: (block: Block) => ReactNode;
  /** Editor overlay over the whole page, e.g. the handles that resize slots. */
  pageOverlay?: ReactNode;
}

const fr = (tracks: number[]) => tracks.map((f) => `minmax(0, ${f}fr)`).join(" ");

/** One catalog page at the 596 × 780 template ratio; text scales with its width. */
export function CatalogPage({ page, accent, showEmpty = false, className, priority = false, renderBlockOverlay, pageOverlay }: CatalogPageProps) {
  const sizes = slotSizes(page);
  const feature = page.layout === "feature-left" || page.layout === "feature-right";
  // Custom proportions (only on pages made of images; see split.ts).
  const split = page.split && canResize(page) ? resolveSplit(page) : null;
  const grow = (i: number) => {
    if (!split?.rows) return undefined;
    if (feature) return i > 0 ? split.rows[i - 1] : undefined;
    return page.layout === "stack" || page.layout === "single" ? split.rows[i] : undefined;
  };
  const render = (block: Block) => {
    const i = page.blocks.indexOf(block);
    return (
      <BlockView key={block.id} block={block} size={sizes[block.id]} grow={grow(i)} showEmpty={showEmpty} priority={priority} overlay={renderBlockOverlay?.(block)} />
    );
  };
  const style = accent ? ({ "--catalog-accent": accent } as CSSProperties) : undefined;
  const tracks: CSSProperties | undefined =
    split && (page.layout === "columns" || page.layout === "grid")
      ? { gridTemplateColumns: split.cols ? fr(split.cols) : undefined, gridTemplateRows: split.rows ? fr(split.rows) : undefined }
      : undefined;

  return (
    <article className={cx(styles.page, className)} data-page-id={page.id} style={style}>
      <div className={cx(styles.blocks, styles[page.layout])} style={tracks}>
        {feature ? (
          <>
            <div className={styles.featureMain} style={split?.cols ? { flexGrow: split.cols[0] } : undefined}>
              {page.blocks.slice(0, 1).map(render)}
            </div>
            {page.blocks.length > 1 && (
              <div className={styles.featureSide} style={split?.cols ? { flexGrow: split.cols[1] } : undefined}>
                {page.blocks.slice(1).map(render)}
              </div>
            )}
          </>
        ) : (
          page.blocks.map(render)
        )}
      </div>
      {pageOverlay}
    </article>
  );
}

interface BlockViewProps {
  block: Block;
  size?: SlotSize;
  /** Share of the page's height (flex-grow) when the page has custom proportions. */
  grow?: number;
  showEmpty: boolean;
  priority: boolean;
  overlay?: ReactNode;
}

function BlockView({ block, size, grow, showEmpty, priority, overlay }: BlockViewProps) {
  if (block.type === "products") return <ProductsView block={block} overlay={overlay} />;
  if (block.type === "text") return <TextView block={block} overlay={overlay} />;
  return <ImageView block={block} size={size} grow={grow} showEmpty={showEmpty} priority={priority} overlay={overlay} />;
}

function TextView({ block, overlay }: { block: TextBlock; overlay?: ReactNode }) {
  const { title, body } = block.items[0];
  const lines = body
    .split(/\n+/)
    .map((line) => line.trim())
    .filter(Boolean);
  return (
    <div className={cx(styles.block, styles.text)} data-block-id={block.id}>
      {title && <h3 className={styles.textTitle}>{title}</h3>}
      {lines.map((line, i) => (
        <p key={i} className={styles.textBody}>
          {line}
        </p>
      ))}
      {overlay}
    </div>
  );
}

function ProductsView({ block, overlay }: { block: ProductsBlock; overlay?: ReactNode }) {
  return (
    <div className={cx(styles.block, styles.products)} data-block-id={block.id}>
      {block.items.length ? (
        <div className={styles.productGrid} style={{ "--cols": block.columns } as CSSProperties}>
          {block.items.map((item) => (
            <ProductCard key={item.id} item={item} />
          ))}
        </div>
      ) : (
        <p className={styles.empty}>Bloque de productos sin contenido</p>
      )}
      {overlay}
    </div>
  );
}

function ProductCard({ item }: { item: ProductItem }) {
  const [broken, setBroken] = useState(false);
  const initial = item.name.trim().charAt(0).toUpperCase() || "·";
  return (
    <div className={styles.product}>
      {item.image && !broken ? (
        // eslint-disable-next-line @next/next/no-img-element -- user images from Storage, any size
        <img className={styles.productImage} src={item.image} alt={item.name || "Producto"} loading="lazy" draggable={false} onError={() => setBroken(true)} />
      ) : (
        <div className={styles.productPlaceholder}>{initial}</div>
      )}
      {item.badge && <span className={styles.productBadge}>{item.badge}</span>}
      <div className={styles.productBody}>
        {item.name && <h4 className={styles.productName}>{item.name}</h4>}
        {item.description && <p className={styles.productDesc}>{item.description}</p>}
        {(item.price || item.oldPrice) && (
          <div className={styles.productPrice}>
            {item.price && <strong>{item.price}</strong>}
            {item.oldPrice && <s>{item.oldPrice}</s>}
          </div>
        )}
      </div>
    </div>
  );
}

function ImageView({
  block,
  size,
  grow,
  showEmpty,
  priority,
  overlay,
}: {
  block: ImageBlock;
  size?: SlotSize;
  grow?: number;
  showEmpty: boolean;
  priority: boolean;
  overlay?: ReactNode;
}) {
  const item = block.items[0];
  const spots = item.hotspots.filter((spot) => safeUrl(spot.url));
  const wrapRef = useRef<HTMLDivElement>(null);
  const imgRef = useRef<HTMLImageElement>(null);
  const layerRef = useRef<HTMLDivElement>(null);
  const contain = block.fit === "contain";

  // Place the hotspot layer exactly over the visible image, honouring
  // object-fit (cover crops, contain letterboxes).
  useLayoutEffect(() => {
    const wrap = wrapRef.current;
    const img = imgRef.current;
    const layer = layerRef.current;
    if (!wrap || !img || !layer) return;
    const fit = () => {
      const W = wrap.clientWidth;
      const H = wrap.clientHeight;
      if (!img.naturalWidth || !W || !H) return;
      const scale = (contain ? Math.min : Math.max)(W / img.naturalWidth, H / img.naturalHeight);
      const w = img.naturalWidth * scale;
      const h = img.naturalHeight * scale;
      Object.assign(layer.style, { left: `${(W - w) / 2}px`, top: `${(H - h) / 2}px`, width: `${w}px`, height: `${h}px` });
    };
    fit();
    img.addEventListener("load", fit);
    const observer = new ResizeObserver(fit);
    observer.observe(wrap);
    return () => {
      img.removeEventListener("load", fit);
      observer.disconnect();
    };
  }, [contain, item.src, spots.length]);

  return (
    <div ref={wrapRef} className={cx(styles.block, styles.image)} data-block-id={block.id} style={grow ? { flexGrow: grow } : undefined}>
      {item.src ? (
        <>
          {/* eslint-disable-next-line @next/next/no-img-element -- user images from Storage, any size */}
          <img
            ref={imgRef}
            className={cx(styles.img, contain && styles.contain)}
            src={item.src}
            alt={item.alt}
            draggable={false}
            loading={priority ? "eager" : "lazy"}
          />
          {spots.length > 0 && (
            <div ref={layerRef} className={styles.hotspots}>
              {spots.map((spot) => (
                <HotspotLink key={spot.id} spot={spot} />
              ))}
            </div>
          )}
        </>
      ) : (
        <div className={cx(styles.emptySlot, showEmpty && styles.emptyVisible)}>
          {showEmpty && (
            <>
              <span className={styles.emptyIcon}>＋</span>
              <span>Subir imagen</span>
              {size && <span className={styles.emptySize}>{formatSize(size)}</span>}
            </>
          )}
        </div>
      )}
      {overlay}
    </div>
  );
}

function HotspotLink({ spot }: { spot: Hotspot }) {
  const name = spot.label || "Ver producto";
  // Near the right edge the tag opens to the left so it stays on the page.
  const flip = spot.x + spot.w / 2 > 0.62;
  return (
    <a
      className={styles.hotspot}
      href={safeUrl(spot.url)}
      target="_blank"
      rel="noopener noreferrer"
      draggable={false}
      aria-label={`${name} (se abre en una pestaña nueva)`}
      style={{ left: `${spot.x * 100}%`, top: `${spot.y * 100}%`, width: `${spot.w * 100}%`, height: `${spot.h * 100}%` }}
    >
      <span className={cx(styles.hotspotPin, flip && styles.flip)} aria-hidden="true">
        <span className={styles.hotspotDot}>
          <ShoppingBag size={14} />
        </span>
        <span className={styles.hotspotTag}>
          <span className={styles.hotspotName}>{name}</span>
          <span className={styles.hotspotGo}>
            <ArrowUpRight size={13} />
          </span>
        </span>
      </span>
    </a>
  );
}
