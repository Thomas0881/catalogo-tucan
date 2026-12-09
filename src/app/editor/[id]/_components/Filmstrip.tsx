"use client";

import { Plus } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { LayoutThumb } from "@/components/catalog/LayoutThumb";
import { cx } from "@/lib/cx";
import { sectionLabel } from "@/lib/catalog/edit";
import { pageImage } from "@/lib/catalog/render";
import type { Section } from "@/lib/catalog/types";
import { useFlip } from "@/lib/useFlip";
import styles from "./editor.module.css";

interface Props {
  sections: Section[];
  currentSectionId?: string;
  onOpen: (sectionId: string) => void;
  /** Opens «Nueva sección» to insert at this position. */
  onInsert: (index: number) => void;
  onMove: (sectionId: string, to: number) => void;
}

const shortLabel = (index: number) => (index === 0 ? "Portada" : `S${index}`);

/** How long a finger rests on a thumbnail before it can be dragged. */
const LONG_PRESS = 400;

interface Press {
  id: string;
  x: number;
  y: number;
  timer: number;
  active: boolean;
}

/** «Filmstrip» of the .pen: every section, with insert gaps between them. Drag to reorder. */
export function Filmstrip({ sections, currentSectionId, onOpen, onInsert, onMove }: Props) {
  const [dragging, setDragging] = useState<string | null>(null);
  const [over, setOver] = useState<number | null>(null);
  const strip = useRef<HTMLDivElement>(null);
  // Reordered sections glide to their new place; new ones fade in.
  useFlip(strip, "data-flip-section", sections.map((s) => s.id).join(), { enter: true });

  // Touch: a long press picks a thumbnail up (HTML drag and drop is mouse only).
  const press = useRef<Press | null>(null);
  const overRef = useRef<number | null>(null);
  const swallowClick = useRef(false);

  useEffect(() => {
    const el = strip.current;
    if (!el) return;
    // Once a thumbnail is picked up, the finger drags it instead of scrolling.
    const block = (event: TouchEvent) => press.current?.active && event.preventDefault();
    el.addEventListener("touchmove", block, { passive: false });
    return () => el.removeEventListener("touchmove", block);
  }, []);

  function cancelPress() {
    if (press.current) window.clearTimeout(press.current.timer);
    press.current = null;
    overRef.current = null;
    setDragging(null);
    setOver(null);
  }

  function onPressStart(event: React.PointerEvent, sectionId: string, index: number) {
    if (event.pointerType === "mouse") return;
    const timer = window.setTimeout(() => {
      if (!press.current) return;
      press.current.active = true;
      overRef.current = index;
      setDragging(sectionId);
      setOver(index);
      navigator.vibrate?.(10);
    }, LONG_PRESS);
    press.current = { id: sectionId, x: event.clientX, y: event.clientY, timer, active: false };
  }

  function onPressMove(event: React.PointerEvent) {
    const p = press.current;
    if (!p) return;
    if (!p.active) {
      // Moving before the long press ends is a scroll, not a drag.
      if (Math.hypot(event.clientX - p.x, event.clientY - p.y) > 8) cancelPress();
      return;
    }
    const target = document.elementFromPoint(event.clientX, event.clientY)?.closest<HTMLElement>("[data-flip-section]");
    const index = target ? sections.findIndex((s) => s.id === target.dataset.flipSection) : -1;
    if (index >= 0 && index !== overRef.current) {
      overRef.current = index;
      setOver(index);
    }
  }

  function onPressEnd() {
    const p = press.current;
    if (p?.active) {
      swallowClick.current = true;
      if (overRef.current !== null) onMove(p.id, overRef.current);
    }
    cancelPress();
  }

  useEffect(() => {
    strip.current?.querySelector("[aria-current]")?.scrollIntoView({ block: "nearest", inline: "center", behavior: "smooth" });
  }, [currentSectionId]);

  return (
    <nav className={cx(styles.filmstrip, styles.glass)} aria-label="Secciones">
      <div ref={strip} className={styles.filmScroll}>
        {sections.map((section, index) => (
          <div key={section.id} className={styles.filmItem} data-flip-section={section.id}>
            {index > 0 && <InsertGap label={`Insertar sección antes de ${sectionLabel(index)}`} onClick={() => onInsert(index)} />}
            <button
              type="button"
              className={cx(
                styles.spreadThumb,
                section.id === currentSectionId && styles.spreadActive,
                over === index && styles.spreadOver,
                dragging === section.id && styles.spreadLifted,
              )}
              aria-current={section.id === currentSectionId ? "true" : undefined}
              aria-label={`${sectionLabel(index)}${section.title ? `: ${section.title}` : ""}`}
              title={section.title || sectionLabel(index)}
              onClick={() => {
                if (swallowClick.current) {
                  swallowClick.current = false;
                  return;
                }
                onOpen(section.id);
              }}
              onPointerDown={(event) => onPressStart(event, section.id, index)}
              onPointerMove={onPressMove}
              onPointerUp={onPressEnd}
              onPointerCancel={cancelPress}
              onContextMenu={(event) => press.current && event.preventDefault()} // no menu on a long press
              draggable
              onDragStart={(event) => {
                setDragging(section.id);
                event.dataTransfer.effectAllowed = "move";
                event.dataTransfer.setData("text/x-tucan-section", section.id);
              }}
              onDragEnd={() => {
                setDragging(null);
                setOver(null);
              }}
              onDragOver={(event) => {
                if (!dragging) return;
                event.preventDefault();
                setOver(index);
              }}
              onDragLeave={() => setOver((o) => (o === index ? null : o))}
              onDrop={(event) => {
                event.preventDefault();
                const id = event.dataTransfer.getData("text/x-tucan-section");
                if (id) onMove(id, index);
                setDragging(null);
                setOver(null);
              }}
            >
              <span className={styles.spreadPages}>
                {section.pages.map((page) => {
                  const image = pageImage(page);
                  return image ? (
                    // eslint-disable-next-line @next/next/no-img-element -- Storage image
                    <img key={page.id} src={image} alt="" className={styles.miniPage} loading="lazy" />
                  ) : (
                    <LayoutThumb key={page.id} layout={page.layout} className={styles.miniPage} />
                  );
                })}
              </span>
              <span className={styles.spreadLabel}>{shortLabel(index)}</span>
            </button>
          </div>
        ))}
      </div>
      <button type="button" className={styles.newSection} onClick={() => onInsert(sections.length)}>
        <span className={styles.newSectionBox}>
          <Plus size={18} />
        </span>
        <span className={styles.spreadLabel}>Sección</span>
      </button>
    </nav>
  );
}

function InsertGap({ label, onClick }: { label: string; onClick: () => void }) {
  return (
    <button type="button" className={styles.insertGap} onClick={onClick} aria-label={label} title={label}>
      <span>
        <Plus size={11} />
      </span>
    </button>
  );
}
