"use client";

import { ArrowDown, ArrowUp, GripVertical, ImagePlus, Loader2, Plus, RotateCcw, Trash2, X } from "lucide-react";
import { useRef, useState, type ReactNode } from "react";
import { LayoutThumb } from "@/components/catalog/LayoutThumb";
import { cx } from "@/lib/cx";
import * as edit from "@/lib/catalog/edit";
import { LAYOUT_CELLS } from "@/lib/catalog/normalize";
import { formatSize, pageImage, slotSizes } from "@/lib/catalog/render";
import { canResize, resolveSplit } from "@/lib/catalog/split";
import type { Block, CatalogData, Page, ProductsBlock, TextBlock } from "@/lib/catalog/types";
import { useFlip } from "@/lib/useFlip";
import styles from "./editor.module.css";

type Update = (change: (data: CatalogData) => CatalogData, key?: string) => void;

interface Props {
  className?: string;
  page: Page;
  pageNumber: number;
  side: "izquierda" | "derecha" | null;
  /** Pages of the spread on screen: with two, the panel lets you pick which one to edit. */
  spread: Page[];
  pageNumbers: Map<string, number>;
  onSelectPage: (pageId: string) => void;
  selectedBlockId?: string;
  uploading: ReadonlySet<string>;
  onSelectBlock: (blockId: string) => void;
  onPick: (target: { blockId: string; productId?: string }) => void;
  update: Update;
  /** "slots" shows only the slot list (the «Espacios» sheet on a phone). */
  mode?: "all" | "slots";
  onClose?: () => void;
}

const COUNTS = [1, 2, 3, 4] as const;

/** «Layout Panel» of the .pen: image count, layout variant and the page's slots. */
export function LayoutPanel({ className, page, pageNumber, side, spread, pageNumbers, onSelectPage, selectedBlockId, uploading, onSelectBlock, onPick, update, mode = "all", onClose }: Props) {
  const count = LAYOUT_CELLS[page.layout];
  const variants = edit.LAYOUT_OPTIONS.filter((o) => o.cells === count);
  const sizes = slotSizes(page);
  const summary = edit.pageSummary(page);
  const selected = page.blocks.find((b) => b.id === selectedBlockId);
  const [dragging, setDragging] = useState<string | null>(null);

  const setLayout = (layout: Page["layout"]) => update((d) => edit.setLayout(d, page.id, layout));

  // Ideal sizes of a layout's slots, e.g. «596×1560 · 596×780».
  const variantSizes = (layout: Page["layout"]) => {
    const preview: Page = { ...page, split: undefined, layout, blocks: Array.from({ length: LAYOUT_CELLS[layout] }, (_, i) => ({ ...page.blocks[0], id: `p${i}` }) as Block) };
    return [...new Set(Object.values(slotSizes(preview)).map((s) => `${s.w}×${s.h}`))].join(" · ");
  };

  return (
    <aside className={cx(styles.layoutPanel, styles.glass, className)} aria-label={mode === "slots" ? "Espacios de la página" : "Distribución de la página"}>
      <span className={styles.sheetGrabber} aria-hidden="true" />
      <div className={styles.panelHeader}>
        <div className={styles.panelTitles}>
          <span className={styles.eyebrow}>
            Página {pageNumber}
            {side && ` · ${side}`}
          </span>
          <h2 className={styles.panelTitle}>{mode === "slots" ? "Espacios" : "¿Cuántas imágenes?"}</h2>
        </div>
        {onClose && (
          <button type="button" className={styles.panelClose} onClick={onClose} aria-label="Cerrar">
            <X size={14} />
          </button>
        )}
      </div>
      {mode === "all" && (
        <>
          {spread.length > 1 && <PagePicker pages={spread} current={page.id} pageNumbers={pageNumbers} onSelect={onSelectPage} />}

          <div className={styles.segmented} role="radiogroup" aria-label="Cantidad de imágenes">
            {COUNTS.map((n) => (
              <button
                key={n}
                type="button"
                role="radio"
                aria-checked={n === count}
                className={cx(styles.segment, n === count && styles.segmentActive)}
                onClick={() => n !== count && setLayout(edit.LAYOUT_OPTIONS.find((o) => o.cells === n)!.id)}
              >
                {n}
              </button>
            ))}
          </div>

          {variants.length > 1 && (
            <>
              <span className={styles.eyebrow}>
                Distribución para {count} {count === 1 ? "imagen" : "imágenes"}
              </span>
              <div className={styles.variants} role="radiogroup" aria-label="Distribución">
                {variants.map((option) => (
                  <button
                    key={option.id}
                    type="button"
                    role="radio"
                    aria-checked={option.id === page.layout}
                    className={cx(styles.variant, option.id === page.layout && styles.variantActive)}
                    onClick={() => option.id !== page.layout && setLayout(option.id)}
                  >
                    <LayoutThumb layout={option.id} className={styles.variantThumb} />
                    <span className={styles.variantLabel}>{option.label}</span>
                    <span className={styles.variantSize}>{variantSizes(option.id)}</span>
                  </button>
                ))}
              </div>
        </>
      )}

      {canResize(page) && <SplitRow page={page} update={update} />}

      <hr className={styles.panelSep} />
        </>
      )}

      <div className={styles.slotsHeader}>
        <span className={styles.eyebrow}>Espacios</span>
        <span className={styles.slotsCount}>
          {summary.filled} de {summary.slots} con imagen
        </span>
      </div>

      <SlotList page={page}>
        {page.blocks.map((block, index) => {
          const isImage = block.type === "image";
          const src = isImage ? block.items[0].src : "";
          const links = isImage ? block.items[0].hotspots.length : 0;
          const name = isImage ? edit.slotLabel(page.layout, index) : block.type === "text" ? "Texto" : "Productos";
          const sub = isImage
            ? `${formatSize(sizes[block.id])} · ${src ? (links ? `${links} ${links === 1 ? "enlace" : "enlaces"}` : "Sin enlaces") : "Vacío"}`
            : block.type === "text"
              ? block.items[0].title || "Bloque de texto"
              : `${block.items.length} ${block.items.length === 1 ? "producto" : "productos"}`;
          return (
            <li
              key={block.id}
              data-flip-slot={block.id}
              draggable
              onDragStart={(event) => {
                setDragging(block.id);
                event.dataTransfer.effectAllowed = "move";
                event.dataTransfer.setData("text/x-tucan-block", block.id);
              }}
              onDragEnd={() => setDragging(null)}
              onDragOver={(event) => dragging && event.preventDefault()}
              onDrop={(event) => {
                event.preventDefault();
                const id = event.dataTransfer.getData("text/x-tucan-block");
                if (id) update((d) => edit.moveBlock(d, id, index));
                setDragging(null);
              }}
              className={cx(styles.slotRow, block.id === selectedBlockId && styles.slotActive, dragging === block.id && styles.slotDragging)}
            >
              <button
                type="button"
                className={cx(styles.slotThumb, !src && styles.slotThumbEmpty)}
                onClick={() => (isImage ? onPick({ blockId: block.id }) : onSelectBlock(block.id))}
                aria-label={isImage ? (src ? `Reemplazar imagen de ${name}` : `Subir imagen a ${name}`) : `Editar ${name}`}
              >
                {uploading.has(block.id) ? (
                  <Loader2 size={14} className={styles.spin} />
                ) : src ? (
                  // eslint-disable-next-line @next/next/no-img-element -- Storage image
                  <img src={src} alt="" />
                ) : isImage ? (
                  <Plus size={14} />
                ) : (
                  <span>{block.type === "text" ? "T" : "P"}</span>
                )}
              </button>
              <button
                type="button"
                className={styles.slotText}
                onClick={() => onSelectBlock(block.id)}
                onKeyDown={(event) => {
                  // Alt + ↑/↓ moves the slot (keyboard alternative to dragging).
                  if (!event.altKey || (event.key !== "ArrowUp" && event.key !== "ArrowDown")) return;
                  event.preventDefault();
                  update((d) => edit.moveBlock(d, block.id, index + (event.key === "ArrowUp" ? -1 : 1)));
                }}
                title="Seleccionar · Alt+↑/↓ para mover"
              >
                <span className={styles.slotName}>
                  {index + 1}. {name}
                </span>
                <span className={styles.slotSub}>{sub}</span>
              </button>
              <GripVertical size={14} className={styles.grip} aria-hidden="true" />
            </li>
          );
        })}
      </SlotList>

      {selected?.type === "text" && <TextEditor block={selected} update={update} />}
      {selected?.type === "products" && <ProductsEditor block={selected} uploading={uploading} onPick={onPick} update={update} />}
    </aside>
  );
}

function Field({ label, value, onChange, multiline }: { label: string; value: string; onChange: (value: string) => void; multiline?: boolean }) {
  return (
    <label className={styles.field}>
      <span>{label}</span>
      {multiline ? <textarea rows={4} value={value} onChange={(e) => onChange(e.target.value)} /> : <input value={value} onChange={(e) => onChange(e.target.value)} />}
    </label>
  );
}

function TextEditor({ block, update }: { block: TextBlock; update: Update }) {
  const { title, body } = block.items[0];
  return (
    <section className={styles.blockEditor} aria-label="Bloque de texto">
      <span className={styles.eyebrow}>Texto</span>
      <Field label="Título" value={title} onChange={(v) => update((d) => edit.setText(d, block.id, { title: v }), `text:${block.id}:title`)} />
      <Field label="Texto (una línea por párrafo)" value={body} multiline onChange={(v) => update((d) => edit.setText(d, block.id, { body: v }), `text:${block.id}:body`)} />
    </section>
  );
}

function ProductsEditor({ block, uploading, onPick, update }: { block: ProductsBlock; uploading: ReadonlySet<string>; onPick: Props["onPick"]; update: Update }) {
  return (
    <section className={styles.blockEditor} aria-label="Bloque de productos">
      <span className={styles.eyebrow}>Columnas</span>
      <div className={styles.segmented}>
        {COUNTS.map((n) => (
          <button key={n} type="button" className={cx(styles.segment, n === block.columns && styles.segmentActive)} onClick={() => update((d) => edit.setColumns(d, block.id, n))}>
            {n}
          </button>
        ))}
      </div>
      {block.items.map((item, i) => {
        const set = (field: string) => (value: string) => update((d) => edit.setProduct(d, block.id, item.id, { [field]: value }), `product:${item.id}:${field}`);
        return (
          <details key={item.id} className={styles.product} open={!item.name}>
            <summary>
              <span>{item.name || `Producto ${i + 1}`}</span>
              <span className={styles.productTools}>
                <button type="button" onClick={() => update((d) => edit.moveProduct(d, block.id, item.id, -1))} disabled={i === 0} aria-label="Subir">
                  <ArrowUp size={13} />
                </button>
                <button type="button" onClick={() => update((d) => edit.moveProduct(d, block.id, item.id, 1))} disabled={i === block.items.length - 1} aria-label="Bajar">
                  <ArrowDown size={13} />
                </button>
                <button type="button" className={styles.danger} onClick={() => update((d) => edit.deleteProduct(d, block.id, item.id))} aria-label="Eliminar producto">
                  <Trash2 size={13} />
                </button>
              </span>
            </summary>
            <button type="button" className={styles.productPhoto} onClick={() => onPick({ blockId: block.id, productId: item.id })}>
              {uploading.has(item.id) ? (
                <Loader2 size={14} className={styles.spin} />
              ) : item.image ? (
                // eslint-disable-next-line @next/next/no-img-element -- Storage image
                <img src={item.image} alt="" />
              ) : (
                <ImagePlus size={16} />
              )}
              <span>{item.image ? "Cambiar foto" : "Subir foto"}</span>
            </button>
            <Field label="Nombre" value={item.name} onChange={set("name")} />
            <Field label="Descripción" value={item.description} onChange={set("description")} multiline />
            <div className={styles.fieldRow}>
              <Field label="Precio" value={item.price} onChange={set("price")} />
              <Field label="Antes" value={item.oldPrice} onChange={set("oldPrice")} />
            </div>
            <Field label="Etiqueta" value={item.badge} onChange={set("badge")} />
          </details>
        );
      })}
      <button type="button" className={styles.addProduct} onClick={() => update((d) => edit.addProduct(d, block.id).data)}>
        <Plus size={14} /> Agregar producto
      </button>
    </section>
  );
}

/** The page's slots; reordered ones glide to their new place. */
function SlotList({ page, children }: { page: Page; children: ReactNode }) {
  const ref = useRef<HTMLOListElement>(null);
  useFlip(ref, "data-flip-slot", page.blocks.map((b) => b.id).join(), { enter: true });
  return (
    <ol ref={ref} className={styles.slots}>
      {children}
    </ol>
  );
}

/** Custom proportions of the slots, with a way back to the default. */
function SplitRow({ page, update }: { page: Page; update: Update }) {
  const custom = resolveSplit(page).custom;
  return (
    <div className={styles.splitRow}>
      <div className={styles.splitText}>
        <span className={styles.eyebrow}>Proporciones</span>
        <span className={styles.splitState}>{custom ? "Personalizadas" : "Iguales"}</span>
        <span className={styles.splitHint}>Arrastra las líneas entre los espacios para cambiarlas.</span>
      </div>
      <button
        type="button"
        className={styles.splitReset}
        onClick={() => update((d) => edit.resetSplit(d, page.id))}
        disabled={!custom}
        title="Volver a las proporciones de la distribución"
      >
        <RotateCcw size={13} /> Restablecer
      </button>
    </div>
  );
}

/** Which page of the spread the panel edits: left or right. */
function PagePicker({ pages, current, pageNumbers, onSelect }: { pages: Page[]; current: string; pageNumbers: Map<string, number>; onSelect: (pageId: string) => void }) {
  return (
    <div className={styles.pagePicker} role="radiogroup" aria-label="Página que editas">
      {pages.map((p, i) => {
        const image = pageImage(p);
        const active = p.id === current;
        return (
          <button key={p.id} type="button" role="radio" aria-checked={active} className={cx(styles.pagePick, active && styles.pagePickActive)} onClick={() => !active && onSelect(p.id)}>
            {image ? (
              // eslint-disable-next-line @next/next/no-img-element -- Storage image
              <img src={image} alt="" className={styles.pagePickThumb} />
            ) : (
              <LayoutThumb layout={p.layout} className={styles.pagePickThumb} />
            )}
            <span className={styles.pagePickText}>
              <strong>{i === 0 ? "Izquierda" : "Derecha"}</strong>
              <span>Pág. {pageNumbers.get(p.id)}</span>
            </span>
          </button>
        );
      })}
    </div>
  );
}
