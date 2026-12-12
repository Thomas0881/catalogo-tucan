"use client";

import { ArrowLeftRight, ImagePlus, Link2, Loader2, Maximize, Minimize, PenLine, Replace, RotateCcw, Trash2 } from "lucide-react";
import { useLayoutEffect, useRef, useState, type CSSProperties, type PointerEvent as ReactPointerEvent, type RefObject } from "react";
import { CatalogPage } from "@/components/catalog/CatalogPage";
import { cx } from "@/lib/cx";
import * as edit from "@/lib/catalog/edit";
import { LAYOUT_CELLS } from "@/lib/catalog/normalize";
import { formatSize, slotSizes } from "@/lib/catalog/render";
import { resolveSplit } from "@/lib/catalog/split";
import type { Block, CatalogData, Page } from "@/lib/catalog/types";
import { DURATION, EASE, reducedMotion, useFlip } from "@/lib/useFlip";
import type { Selection } from "./EditorView";
import { SplitHandles } from "./SplitHandles";
import type { SaveStatus } from "./useEditorState";
import styles from "./editor.module.css";

interface Props {
  /** The slide on screen; a new one slides in from the side it comes from. */
  slideKey: string;
  position: number;
  pages: Page[];
  accent: string;
  pageNumbers: Map<string, number>;
  selection: Selection;
  uploading: ReadonlySet<string>;
  onSelect: (selection: Selection) => void;
  onPick: (target: { blockId: string }) => void;
  onDropFile: (blockId: string, file: File) => void;
  onSwapPages: () => void;
  onLinks: (blockId: string) => void;
  update: (change: (data: CatalogData) => CatalogData, key?: string) => void;
  /** Save state, shown under the page on a phone (the editbar has no room). */
  status: SaveStatus;
  /** Phone (one page per slide): both pages of the section, to switch and swap them. */
  sectionPages?: Page[];
  onShowPage?: (pageId: string) => void;
}

const STATUS_TEXT: Record<SaveStatus, string> = { saved: "Guardado", saving: "Guardando…", error: "Sin guardar", conflict: "Sin guardar · Conflicto" };

const DRAG_THRESHOLD = 6;

interface Drag {
  from: string;
  src: string;
  x: number;
  y: number;
  over: string | null;
}

/** The spread being edited: pages with an editing layer over each block. */
export function Canvas({ slideKey, position, pages, accent, pageNumbers, selection, uploading, onSelect, onPick, onDropFile, onSwapPages, onLinks, update, status, sectionPages, onShowPage }: Props) {
  const [drag, setDrag] = useState<Drag | null>(null);
  // A drag ends with a click on the slot it started from; that click is ignored.
  const swallowClick = useRef(false);

  // Direction of the last slide change: 1 forward, -1 back.
  const [lastPosition, setLastPosition] = useState(position);
  const [direction, setDirection] = useState(0);
  if (position !== lastPosition) {
    setLastPosition(position);
    setDirection(position > lastPosition ? 1 : -1);
  }

  // Pages that swap places and slots that move or resize glide to their new
  // place; a picture that changes (swap, upload) fades in.
  // While a border is dragged the slots follow the pointer: no animation.
  const [resizing, setResizing] = useState(false);
  const canvasRef = useRef<HTMLElement>(null);
  // Pages are measured within their spread, so the spread sliding in is not a move.
  useFlip(canvasRef, "data-flip-page", pages.map((p) => p.id).join(), { within: "[data-flip-spread]" });
  const slotsKey = pages
    .map((p) => `${p.id}:${p.layout}:${p.blocks.map((b) => b.id).join(",")}:${resizing ? "~" : JSON.stringify(p.split ?? null)}`)
    .join("|");
  useFlip(canvasRef, "data-block-id", slotsKey, { resize: true, enter: true, within: "[data-page-id]" });
  useImageFade(canvasRef, pages);

  // Press on a picture and drag it over another slot to swap them.
  function startDrag(event: ReactPointerEvent, block: Block) {
    if (event.button !== 0 || block.type !== "image" || !block.items[0].src) return;
    const start = { x: event.clientX, y: event.clientY };
    let current: Drag | null = null;

    const slotAt = (x: number, y: number) => {
      const target = document.elementFromPoint(x, y)?.closest<HTMLElement>("[data-image-slot]");
      return target?.dataset.imageSlot ?? null;
    };
    const move = (e: PointerEvent) => {
      if (!current && Math.hypot(e.clientX - start.x, e.clientY - start.y) < DRAG_THRESHOLD) return;
      current = { from: block.id, src: block.items[0].src, x: e.clientX, y: e.clientY, over: slotAt(e.clientX, e.clientY) };
      setDrag(current);
    };
    const end = () => {
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", end);
      window.removeEventListener("pointercancel", cancel);
      if (!current) return;
      swallowClick.current = true;
      setTimeout(() => (swallowClick.current = false), 0);
      const { from, over } = current;
      setDrag(null);
      if (over && over !== from) {
        update((d) => edit.swapImages(d, from, over));
        // The picture now lives in the target slot: select it there.
        onSelect({ pageId: pages.find((p) => p.blocks.some((b) => b.id === over))?.id, blockId: over });
      }
    };
    const cancel = () => {
      current = null;
      setDrag(null);
      end();
    };
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", end);
    window.addEventListener("pointercancel", cancel);
  }

  return (
    <section ref={canvasRef} className={styles.canvas} aria-label="Páginas" style={{ "--n": pages.length } as CSSProperties}>
      <div
        key={slideKey}
        data-flip-spread
        className={cx(styles.spread, pages.length > 1 && styles.pair, direction > 0 && styles.enterNext, direction < 0 && styles.enterPrev)}
      >
        {pages.map((page) => {
          const sizes = slotSizes(page);
          const summary = edit.pageSummary(page);
          const custom = resolveSplit(page).custom;
          return (
            <div key={page.id} className={styles.pageColumn} data-flip-page={page.id}>
              <CatalogPage
                page={page}
                accent={accent}
                className={cx(styles.page, selection.pageId === page.id && pages.length > 1 && styles.pageActive)}
                priority
                pageOverlay={<SplitHandles page={page} active={selection.pageId === page.id} update={update} onResizing={setResizing} />}
                renderBlockOverlay={(block) => (
                  <BlockLayer
                    block={block}
                    index={page.blocks.indexOf(block)}
                    page={page}
                    size={formatSize(sizes[block.id])}
                    selected={selection.blockId === block.id}
                    uploading={uploading.has(block.id)}
                    dropTarget={drag?.over === block.id && drag.from !== block.id}
                    dragSource={drag?.from === block.id}
                    onSelect={() => !swallowClick.current && onSelect({ pageId: page.id, blockId: block.id })}
                    onPointerDown={(event) => startDrag(event, block)}
                    onPick={() => onPick({ blockId: block.id })}
                    onDropFile={(file) => onDropFile(block.id, file)}
                    onLinks={() => onLinks(block.id)}
                    update={update}
                  />
                )}
              />
              {sectionPages && sectionPages.length > 1 && onShowPage && (
                <div className={styles.pageSwitch}>
                  <div className={cx(styles.pageSwitchGroup, styles.glass)} role="radiogroup" aria-label="Página de la sección">
                    {sectionPages.map((p, i) => (
                      <button
                        key={p.id}
                        type="button"
                        role="radio"
                        aria-checked={p.id === page.id}
                        className={cx(styles.pageSwitchItem, p.id === page.id && styles.pageSwitchActive)}
                        onClick={() => p.id !== page.id && onShowPage(p.id)}
                      >
                        {i === 0 ? "Izquierda" : "Derecha"} <span>· Pág. {pageNumbers.get(p.id)}</span>
                      </button>
                    ))}
                  </div>
                  <button type="button" className={cx(styles.pageSwitchSwap, styles.glass)} onClick={onSwapPages} aria-label="Intercambiar páginas" title="Intercambiar páginas">
                    <ArrowLeftRight size={15} />
                  </button>
                </div>
              )}
              <p className={styles.pageTag}>
                {pages.length > 1 ? (
                  // In a spread the label also picks the page the panel edits.
                  <button
                    type="button"
                    className={cx(styles.pageTagButton, selection.pageId === page.id && styles.pageTagActive)}
                    onClick={() => onSelect({ pageId: page.id })}
                    aria-pressed={selection.pageId === page.id}
                    title="Editar esta página en el panel"
                  >
                    Pág. {pageNumbers.get(page.id)} · {edit.layoutLabel(page.layout)}
                    {summary.slots > 1 && ` · ${summary.slots} espacios`}
                  </button>
                ) : (
                  <span>
                    Pág. {pageNumbers.get(page.id)} · {edit.layoutLabel(page.layout)}
                    {summary.slots > 1 && ` · ${summary.slots} espacios`}
                  </span>
                )}
                {custom && (
                  <button
                    type="button"
                    className={styles.resetSplit}
                    onClick={() => update((d) => edit.resetSplit(d, page.id))}
                    title="Volver a las proporciones de la distribución"
                  >
                    <RotateCcw size={11} /> Restablecer proporciones
                  </button>
                )}
                <span className={cx(styles.pageStatus, status === "saving" && styles.statusSaving, status === "error" && styles.statusError)}>
                  <span className={styles.statusDot} /> {STATUS_TEXT[status]}
                </span>
              </p>
            </div>
          );
        })}
        {pages.length > 1 && (
          <button type="button" className={cx(styles.swapPages, styles.glass)} onClick={onSwapPages} aria-label="Intercambiar páginas" title="Intercambiar páginas">
            <ArrowLeftRight size={15} />
          </button>
        )}
      </div>
      {drag && (
        // eslint-disable-next-line @next/next/no-img-element -- drag preview of a Storage image
        <img className={styles.dragGhost} src={drag.src} alt="" style={{ left: drag.x, top: drag.y }} />
      )}
    </section>
  );
}

/** Fades in the picture of a slot whose image changed since the last render. */
function useImageFade(container: RefObject<HTMLElement | null>, pages: Page[]) {
  const last = useRef<Map<string, string> | null>(null);
  useLayoutEffect(() => {
    const now = new Map<string, string>();
    for (const page of pages) for (const block of page.blocks) if (block.type === "image") now.set(block.id, block.items[0].src);
    const before = last.current;
    last.current = now;
    if (!before || reducedMotion() || !container.current) return;
    for (const [id, src] of now) {
      if (!src || !before.has(id) || before.get(id) === src) continue;
      container.current
        .querySelector<HTMLElement>(`[data-block-id="${CSS.escape(id)}"] img`)
        ?.animate([{ opacity: 0, transform: "scale(1.04)" }, { opacity: 1, transform: "none" }], { duration: DURATION + 80, easing: EASE });
    }
  }, [container, pages]);
}

interface LayerProps {
  block: Block;
  index: number;
  page: Page;
  size: string;
  selected: boolean;
  uploading: boolean;
  dropTarget: boolean;
  dragSource: boolean;
  onSelect: () => void;
  onPointerDown: (event: ReactPointerEvent) => void;
  onPick: () => void;
  onDropFile: (file: File) => void;
  onLinks: () => void;
  update: (change: (data: CatalogData) => CatalogData) => void;
}

/** Editing layer over one block: select, drop a file, upload, context bar. */
function BlockLayer({ block, index, page, size, selected, uploading, dropTarget, dragSource, onSelect, onPointerDown, onPick, onDropFile, onLinks, update }: LayerProps) {
  const [fileOver, setFileOver] = useState(false);
  const isImage = block.type === "image";
  const src = isImage ? block.items[0].src : "";
  const label = isImage ? edit.slotLabel(page.layout, index) : block.type === "text" ? "Texto" : "Productos";
  const imageCount = page.blocks.filter((b) => b.type === "image").length;
  // Extra slots beyond the layout's cells can be removed; the rest are the template.
  const removable = !isImage || (!src && imageCount > LAYOUT_CELLS[page.layout]);

  return (
    <div
      className={cx(styles.layer, selected && styles.layerSelected, (dropTarget || fileOver) && styles.layerDrop, dragSource && styles.layerSource)}
      data-image-slot={isImage ? block.id : undefined}
      onDragOver={(event) => {
        if (!isImage || !event.dataTransfer.types.includes("Files")) return;
        event.preventDefault();
        setFileOver(true);
      }}
      onDragLeave={() => setFileOver(false)}
      onDrop={(event) => {
        if (!isImage) return;
        event.preventDefault();
        setFileOver(false);
        const file = event.dataTransfer.files[0];
        if (file) onDropFile(file);
      }}
    >
      <button
        type="button"
        className={styles.layerHit}
        onClick={onSelect}
        onPointerDown={onPointerDown}
        aria-label={`${label}${isImage ? (src ? ", con imagen" : ", vacío") : ""}`}
        aria-pressed={selected}
      />

      {isImage && !src && !uploading && (
        <button type="button" className={styles.emptySlot} onClick={onPick}>
          <span className={styles.emptyCircle}>
            <ImagePlus size={18} />
          </span>
          <span className={styles.emptyLabel}>Subir imagen</span>
          <span className={styles.emptySub}>o arrastra un archivo</span>
          {size && <span className={styles.emptySize}>{size}</span>}
        </button>
      )}

      {uploading && (
        <span className={styles.uploading}>
          <Loader2 size={18} className={styles.spin} /> Subiendo…
        </span>
      )}

      {selected && (
        <div className={styles.contextBar} role="toolbar" aria-label={`Acciones de ${label}`}>
          {isImage ? (
            <>
              <button type="button" onClick={onPick}>
                <Replace size={14} /> {src ? "Reemplazar" : "Subir"}
              </button>
              {src && (
                <button type="button" onClick={onLinks} title="Enlaces de productos">
                  <Link2 size={14} /> Enlaces
                  {block.items[0].hotspots.length > 0 && <span className={styles.contextCount}>{block.items[0].hotspots.length}</span>}
                </button>
              )}
              {src && (
                <button
                  type="button"
                  onClick={() => update((d) => edit.setFit(d, block.id, block.fit === "cover" ? "contain" : "cover"))}
                  title={block.fit === "cover" ? "Mostrar la imagen completa" : "Rellenar el espacio"}
                >
                  {block.fit === "cover" ? <Minimize size={14} /> : <Maximize size={14} />} {block.fit === "cover" ? "Completa" : "Rellenar"}
                </button>
              )}
              {src && (
                <button type="button" className={styles.danger} onClick={() => update((d) => edit.clearImage(d, block.id))} aria-label="Quitar imagen" title="Quitar imagen (⌫)">
                  <Trash2 size={14} />
                </button>
              )}
            </>
          ) : (
            <span className={styles.contextNote}>
              <PenLine size={14} /> Edita el {block.type === "text" ? "texto" : "bloque"} en el panel
            </span>
          )}
          {removable && (!isImage || !src) && (
            <button type="button" className={styles.danger} onClick={() => update((d) => edit.deleteBlock(d, block.id))} aria-label="Eliminar este espacio" title="Eliminar este espacio">
              <Trash2 size={14} />
            </button>
          )}
        </div>
      )}
    </div>
  );
}
