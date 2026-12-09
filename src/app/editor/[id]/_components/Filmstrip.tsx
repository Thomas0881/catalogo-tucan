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

/** «Filmstrip» of the .pen: every section, with insert gaps between them. Drag to reorder. */
export function Filmstrip({ sections, currentSectionId, onOpen, onInsert, onMove }: Props) {
  const [dragging, setDragging] = useState<string | null>(null);
  const [over, setOver] = useState<number | null>(null);
  const strip = useRef<HTMLDivElement>(null);
  // Reordered sections glide to their new place; new ones fade in.
  useFlip(strip, "data-flip-section", sections.map((s) => s.id).join(), { enter: true });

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
              className={cx(styles.spreadThumb, section.id === currentSectionId && styles.spreadActive, over === index && styles.spreadOver)}
              aria-current={section.id === currentSectionId ? "true" : undefined}
              aria-label={`${sectionLabel(index)}${section.title ? `: ${section.title}` : ""}`}
              title={section.title || sectionLabel(index)}
              onClick={() => onOpen(section.id)}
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
