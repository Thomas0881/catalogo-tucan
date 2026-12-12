"use client";

import { useState, type KeyboardEvent, type PointerEvent as ReactPointerEvent } from "react";
import { cx } from "@/lib/cx";
import * as edit from "@/lib/catalog/edit";
import { borders, canResize, moveBorder, resolveSplit } from "@/lib/catalog/split";
import type { CatalogData, Page } from "@/lib/catalog/types";
import styles from "./editor.module.css";

interface Props {
  page: Page;
  /** The page is selected: handles stay visible (touch screens have no hover). */
  active: boolean;
  update: (change: (data: CatalogData) => CatalogData, key?: string) => void;
  onResizing: (resizing: boolean) => void;
}

/** A border between two tracks that can be dragged. Positions are 0..1 of the page. */
interface Handle {
  axis: "cols" | "rows";
  index: number;
  /** Vertical line (moves left/right) or horizontal (moves up/down). */
  vertical: boolean;
  at: number;
  from: number;
  to: number;
  /** Dragging right shrinks the first track (feature-right: the main slot is on the right). */
  invert: boolean;
}

const pct = (f: number) => `${Math.round(f * 100)}%`;

function handlesFor(page: Page): Handle[] {
  const { cols, rows } = resolveSplit(page);
  const n = page.blocks.length;
  const out: Handle[] = [];
  const vertical = (tracks: number[], from = 0, to = 1, invert = false) =>
    borders(tracks).forEach((at, index) => out.push({ axis: "cols", index, vertical: true, at: invert ? 1 - at : at, from, to, invert }));
  const horizontal = (tracks: number[], from = 0, to = 1) =>
    borders(tracks).forEach((at, index) => out.push({ axis: "rows", index, vertical: false, at, from, to, invert: false }));

  switch (page.layout) {
    case "columns":
      if (cols) vertical(cols);
      break;
    case "grid":
      // The column border stops above a lone last cell, which spans the row.
      if (cols) vertical(cols, 0, n % 2 === 1 && rows ? 1 - rows[rows.length - 1] : 1);
      if (rows) horizontal(rows);
      break;
    case "feature-left":
      if (cols) vertical(cols);
      if (rows && cols) horizontal(rows, cols[0], 1);
      break;
    case "feature-right":
      if (cols) vertical(cols, 0, 1, true);
      if (rows && cols) horizontal(rows, 0, cols[1]);
      break;
    default:
      if (rows) horizontal(rows);
  }
  return out;
}

const STEP = 0.02;

/** Lines between the slots of a page: drag them (or use the arrows) to change the proportions. */
export function SplitHandles({ page, active, update, onResizing }: Props) {
  const [dragging, setDragging] = useState<string | null>(null);
  if (!canResize(page)) return null;
  const split = resolveSplit(page);
  const handles = handlesFor(page);

  const apply = (handle: Handle, start: number[], delta: number) => {
    const next = moveBorder(start, handle.index, handle.invert ? -delta : delta);
    update((d) => edit.setSplit(d, page.id, handle.axis, next), `split:${page.id}:${handle.axis}`);
  };

  function startDrag(event: ReactPointerEvent<HTMLElement>, handle: Handle, key: string) {
    if (event.button !== 0) return;
    event.preventDefault();
    event.stopPropagation();
    const target = event.currentTarget;
    const box = target.closest("[data-page-id]")!.getBoundingClientRect();
    const start = split[handle.axis]!;
    const origin = handle.vertical ? event.clientX : event.clientY;
    const size = handle.vertical ? box.width : box.height;
    target.setPointerCapture(event.pointerId);
    setDragging(key);
    onResizing(true);

    const move = (e: PointerEvent) => apply(handle, start, ((handle.vertical ? e.clientX : e.clientY) - origin) / size);
    const end = () => {
      target.removeEventListener("pointermove", move);
      target.removeEventListener("pointerup", end);
      target.removeEventListener("pointercancel", end);
      setDragging(null);
      onResizing(false);
    };
    target.addEventListener("pointermove", move);
    target.addEventListener("pointerup", end);
    target.addEventListener("pointercancel", end);
  }

  function onKey(event: KeyboardEvent, handle: Handle) {
    const keys = handle.vertical ? { ArrowLeft: -1, ArrowRight: 1 } : { ArrowUp: -1, ArrowDown: 1 };
    const dir = keys[event.key as keyof typeof keys];
    if (!dir) return;
    // Handled here: the editor's own arrows (change section) must not run.
    event.preventDefault();
    apply(handle, split[handle.axis]!, dir * (event.shiftKey ? STEP * 5 : STEP));
  }

  return (
    <div className={cx(styles.splitLayer, active && styles.splitActive, dragging && styles.splitDragging)}>
      {handles.map((handle) => {
        const key = `${handle.axis}${handle.index}`;
        const tracks = split[handle.axis]!;
        const first = tracks[handle.index];
        const second = tracks[handle.index + 1];
        const [a, b] = handle.invert ? [second, first] : [first, second];
        const label = handle.vertical ? "Ancho de los espacios" : "Alto de los espacios";
        return (
          <div
            key={key}
            role="separator"
            tabIndex={0}
            aria-orientation={handle.vertical ? "vertical" : "horizontal"}
            aria-label={label}
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={Math.round(handle.at * 100)}
            aria-valuetext={`${pct(a)} y ${pct(b)}`}
            title={`${label} · arrastra o usa las flechas · doble clic para igualar`}
            className={cx(styles.splitHandle, handle.vertical ? styles.splitVertical : styles.splitHorizontal, dragging === key && styles.splitHandleActive)}
            style={
              handle.vertical
                ? { left: pct(handle.at), top: pct(handle.from), height: pct(handle.to - handle.from) }
                : { top: pct(handle.at), left: pct(handle.from), width: pct(handle.to - handle.from) }
            }
            onPointerDown={(event) => startDrag(event, handle, key)}
            onClick={(event) => event.stopPropagation()}
            onDoubleClick={() => {
              // Even out the two tracks around this border.
              const half = (first + second) / 2;
              const next = [...tracks];
              next[handle.index] = half;
              next[handle.index + 1] = half;
              update((d) => edit.setSplit(d, page.id, handle.axis, next));
            }}
            onKeyDown={(event) => onKey(event, handle)}
          >
            <span className={styles.splitGrip} aria-hidden="true" />
            {dragging === key && (
              <span className={styles.splitReadout} aria-hidden="true">
                {pct(a)} · {pct(b)}
              </span>
            )}
          </div>
        );
      })}
    </div>
  );
}
