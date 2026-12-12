"use client";

import { BookOpen, ChevronLeft, ChevronRight, Hand, LayoutGrid, Pencil, X, EyeOff } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, type CSSProperties } from "react";
import { LiquidBackground } from "@/components/backgrounds/LiquidBackground";
import { Logo } from "@/components/brand/Logo";
import { CatalogPage } from "@/components/catalog/CatalogPage";
import { LayoutThumb } from "@/components/catalog/LayoutThumb";
import { useSlides } from "@/components/catalog/useSlides";
import { ThemeToggle } from "@/components/theme/ThemeToggle";
import { GlassPanel } from "@/components/ui/GlassPanel";
import { IconButton } from "@/components/ui/IconButton";
import { cx } from "@/lib/cx";
import { sectionLabel } from "@/lib/catalog/edit";
import { countPages, pageImage, type Slide } from "@/lib/catalog/render";
import type { CatalogData, Page, Section } from "@/lib/catalog/types";
import styles from "./viewer.module.css";

interface ViewerProps {
  id: string;
  title: string;
  accent: string;
  data: CatalogData;
  /** The reader owns the catalog: show «Editar» and ⌘E. */
  canEdit: boolean;
  /** Owner's preview of an unpublished catalog: says it is not public yet. */
  preview?: boolean;
}

const sectionName = (section: Section, index: number) => section.title.trim() || sectionLabel(index);

function pagesLabel(slide: Slide, total: number) {
  const first = slide.firstPage + 1;
  return slide.pages.length > 1 ? `Págs. ${first}–${first + 1} de ${total}` : `Pág. ${first} de ${total}`;
}

export function Viewer({ id, title, accent, data, canEdit, preview = false }: ViewerProps) {
  const router = useRouter();
  const { slides, slide, index, mobile, ready, go, next, prev, hasNext, hasPrev } = useSlides(id, data);
  const [indexOpen, setIndexOpen] = useState(false);
  const total = countPages(data);
  const editHref = `/editor/${id}`;

  // Keyboard: ← → and Space move, Home/End jump, ⌘E/Ctrl+E opens the editor.
  useEffect(() => {
    function onKey(event: KeyboardEvent) {
      if (event.defaultPrevented || (event.target as HTMLElement).closest("input, textarea, [contenteditable]")) return;
      if (canEdit && (event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "e") {
        event.preventDefault();
        router.push(editHref);
        return;
      }
      if (event.metaKey || event.ctrlKey || event.altKey || indexOpen) return;
      const moves: Record<string, () => void> = {
        ArrowRight: next,
        " ": next,
        PageDown: next,
        ArrowLeft: prev,
        PageUp: prev,
        Home: () => go(0),
        End: () => go(slides.length - 1),
      };
      const move = moves[event.key];
      if (!move || (event.key === " " && (event.target as HTMLElement).closest("button, a"))) return;
      event.preventDefault();
      move();
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [canEdit, editHref, go, indexOpen, next, prev, router, slides.length]);

  // Horizontal swipe on touch screens.
  const touch = useRef<{ x: number; y: number } | null>(null);
  const onTouchStart = (event: React.TouchEvent) => {
    touch.current = { x: event.touches[0].clientX, y: event.touches[0].clientY };
  };
  const onTouchEnd = (event: React.TouchEvent) => {
    const start = touch.current;
    touch.current = null;
    if (!start) return;
    const dx = event.changedTouches[0].clientX - start.x;
    const dy = event.changedTouches[0].clientY - start.y;
    if (Math.abs(dx) < 40 || Math.abs(dy) > Math.abs(dx)) return;
    if (dx < 0) next();
    else prev();
  };

  if (!slide) {
    return (
      <main className={styles.message}>
        <LiquidBackground veil={0.55} />
        <GlassPanel strength="panel" radius={28} className={styles.messageCard}>
          <BookOpen size={28} className={styles.messageIcon} />
          <h1>{title}</h1>
          <p>Este catálogo todavía no tiene páginas.</p>
          {canEdit && (
            <Link href={editHref} className={styles.editButton}>
              <Pencil size={14} /> Editar
            </Link>
          )}
        </GlassPanel>
      </main>
    );
  }

  const progress = Math.round(((slide.firstPage + slide.pages.length) / Math.max(1, total)) * 100);
  const currentSection = sectionName(slide.section, slide.sectionIndex);

  return (
    <main className={styles.viewer} style={{ "--count": slides.length } as CSSProperties}>
      <LiquidBackground veil={0.55} />
      <h1 className="sr-only">{title}</h1>

      <header className={styles.top}>
        <Link href="/" className={cx(styles.brand, styles.glass)} aria-label="Tucan Edit">
          <Logo size="s" />
          <span className={styles.brandText}>
            <span className={styles.brandName}>TUCAN | EDIT</span>
            <span className={styles.brandSub}>{title}</span>
          </span>
        </Link>
        {preview && (
          <span className={cx(styles.previewBadge, styles.glass)} title="Solo tú puedes ver esta vista previa">
            <EyeOff size={13} /> No publicado · Vista previa
          </span>
        )}
        <div className={cx(styles.actions, styles.glass)}>
          <button type="button" className={styles.action} onClick={() => setIndexOpen((open) => !open)} aria-expanded={indexOpen} aria-label="Índice">
            <LayoutGrid size={15} />
            <span className={styles.actionLabel}>Índice</span>
          </button>
          <ThemeToggle size={32} />
          {canEdit && (
            <Link href={editHref} className={styles.editButton} aria-label="Editar">
              <Pencil size={14} />
              <span className={styles.actionLabel}>Editar</span>
            </Link>
          )}
        </div>
      </header>

      <section className={styles.stage} aria-roledescription="carrusel" aria-label={title} onTouchStart={onTouchStart} onTouchEnd={onTouchEnd}>
        <div className={cx(styles.track, ready && styles.animated)} style={{ translate: `${-index * 100}% 0` }}>
          {slides.map((s, i) => (
            <div
              key={s.key}
              className={styles.slide}
              aria-roledescription="diapositiva"
              aria-label={`${sectionName(s.section, s.sectionIndex)}, ${pagesLabel(s, total)}`}
              aria-hidden={i !== index}
              inert={i !== index}
            >
              <div className={cx(styles.spread, s.pages.length > 1 && styles.pair)}>
                {/* Only nearby slides are rendered: catalogs can be long. */}
                {Math.abs(i - index) <= 1 &&
                  s.pages.map((page) => <CatalogPage key={page.id} page={page} accent={accent} className={styles.page} priority={i === index} />)}
              </div>
            </div>
          ))}
        </div>
        {!mobile && (
          <>
            <IconButton label="Anterior" size={52} className={cx(styles.arrow, styles.arrowPrev)} onClick={prev} disabled={!hasPrev}>
              <ChevronLeft size={20} />
            </IconButton>
            <IconButton label="Siguiente" size={52} className={cx(styles.arrow, styles.arrowNext)} onClick={next} disabled={!hasNext}>
              <ChevronRight size={20} />
            </IconButton>
          </>
        )}
      </section>

      {mobile ? (
        <footer className={styles.mobileBottom}>
          <p className={styles.swipeHint}>
            <Hand size={13} /> Desliza para pasar de página
          </p>
          <nav className={cx(styles.mobileNav, styles.glass)} aria-label="Páginas">
            <div className={styles.mobileTop}>
              <button type="button" className={styles.roundSoft} onClick={prev} disabled={!hasPrev} aria-label="Anterior">
                <ChevronLeft size={18} />
              </button>
              <div className={styles.mobileCurrent} aria-live="polite">
                <span className={styles.eyebrow}>
                  {sectionLabel(slide.sectionIndex)} · Pág. {slide.firstPage + 1} de {total}
                </span>
                <span className={styles.currentTitle}>{currentSection}</span>
              </div>
              <button type="button" className={styles.roundSoft} onClick={next} disabled={!hasNext} aria-label="Siguiente">
                <ChevronRight size={18} />
              </button>
            </div>
            <Strip active={index} count={slides.length}>
              {slides.map((s, i) => (
                <button
                  key={s.key}
                  type="button"
                  className={cx(styles.mobileThumb, i === index && styles.thumbActive)}
                  onClick={() => go(i)}
                  aria-label={`Página ${s.firstPage + 1}`}
                  aria-current={i === index ? "page" : undefined}
                >
                  <PageThumb page={s.pages[0]} />
                </button>
              ))}
            </Strip>
            <Progress value={progress} />
          </nav>
        </footer>
      ) : (
        <footer className={styles.bottom}>
          <nav className={cx(styles.navigator, styles.glass)} aria-label="Secciones">
            <div className={styles.current} aria-live="polite">
              <span className={styles.eyebrow}>{sectionLabel(slide.sectionIndex)}</span>
              <span className={styles.currentTitle}>{currentSection}</span>
              <span className={styles.currentPages}>{pagesLabel(slide, total)}</span>
            </div>
            <span className={styles.sep} />
            <Strip active={index} count={slides.length}>
              {slides.map((s, i) => (
                <button
                  key={s.key}
                  type="button"
                  className={cx(styles.thumb, i === index && styles.thumbActive)}
                  onClick={() => go(i)}
                  aria-label={sectionName(s.section, s.sectionIndex)}
                  aria-current={i === index ? "page" : undefined}
                  title={sectionName(s.section, s.sectionIndex)}
                >
                  <span className={styles.thumbPages}>
                    {s.pages.map((page) => (
                      <PageThumb key={page.id} page={page} />
                    ))}
                  </span>
                  <span className={styles.thumbLabel}>{s.sectionIndex === 0 ? "Portada" : `S${s.sectionIndex}`}</span>
                </button>
              ))}
            </Strip>
            <span className={styles.sep} />
            <div className={styles.progressBox}>
              <span className={styles.progressValue}>{progress}%</span>
              <Progress value={progress} />
              <span className={styles.currentPages}>del catálogo</span>
            </div>
          </nav>
          <div className={styles.hints} aria-hidden="true">
            <span>
              <kbd>← →</kbd> Navegar
            </span>
            <span>
              <kbd>Espacio</kbd> Siguiente
            </span>
            {canEdit && (
              <span>
                <kbd>⌘E</kbd> Editar
              </span>
            )}
          </div>
        </footer>
      )}

      {indexOpen && (
        <IndexPanel
          sections={data.sections}
          slides={slides}
          current={index}
          onPick={(i) => {
            go(i);
            setIndexOpen(false);
          }}
          onClose={() => setIndexOpen(false)}
        />
      )}
    </main>
  );
}

/** A tiny page: its first image, or the blank layout. */
function PageThumb({ page }: { page: Page }) {
  const image = pageImage(page);
  return image ? (
    // eslint-disable-next-line @next/next/no-img-element -- user images from Storage
    <img src={image} alt="" className={styles.pageThumb} loading="lazy" />
  ) : (
    <LayoutThumb layout={page.layout} className={styles.pageThumb} />
  );
}

/** A horizontally scrolling strip that keeps the active item in view. */
function Strip({ active, count, children }: { active: number; count: number; children: React.ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const item = ref.current?.children[active] as HTMLElement | undefined;
    item?.scrollIntoView({ block: "nearest", inline: "center", behavior: "smooth" });
  }, [active, count]);
  return (
    <div ref={ref} className={styles.strip}>
      {children}
    </div>
  );
}

function Progress({ value }: { value: number }) {
  return (
    <span className={styles.progressTrack} role="progressbar" aria-valuenow={value} aria-valuemin={0} aria-valuemax={100} aria-label="Avance">
      <span className={styles.progressFill} style={{ width: `${value}%` }} />
    </span>
  );
}

interface IndexPanelProps {
  sections: Section[];
  slides: Slide[];
  current: number;
  onPick: (slide: number) => void;
  onClose: () => void;
}

/** Table of contents: every section with its pages. */
function IndexPanel({ sections, slides, current, onPick, onClose }: IndexPanelProps) {
  const panelRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    panelRef.current?.querySelector<HTMLElement>("[aria-current]")?.focus();
    const onKey = (event: KeyboardEvent) => event.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  const currentSectionId = slides[current]?.section.id;
  // Number of the first page of each section.
  const starts = sections.reduce<number[]>((acc, section, i) => [...acc, i ? acc[i - 1] + sections[i - 1].pages.length : 1], []);

  return (
    <div className={styles.indexBackdrop} onClick={onClose}>
      <div
        ref={panelRef}
        role="dialog"
        aria-modal="true"
        aria-label="Índice"
        className={cx(styles.indexPanel, styles.glass)}
        onClick={(event) => event.stopPropagation()}
      >
        <div className={styles.indexHead}>
          <h2>Índice</h2>
          <IconButton label="Cerrar" size={32} variant="plain" onClick={onClose}>
            <X size={16} />
          </IconButton>
        </div>
        <ol className={styles.indexList}>
          {sections.map((section, i) => {
            if (!section.pages.length) return null;
            const first = starts[i];
            const last = first + section.pages.length - 1;
            const target = slides.findIndex((s) => s.section.id === section.id);
            const active = section.id === currentSectionId;
            return (
              <li key={section.id}>
                <button type="button" className={cx(styles.indexItem, active && styles.indexActive)} onClick={() => onPick(target)} aria-current={active ? "true" : undefined}>
                  <span className={styles.thumbPages}>
                    {section.pages.slice(0, 2).map((page) => (
                      <PageThumb key={page.id} page={page} />
                    ))}
                  </span>
                  <span className={styles.indexText}>
                    <span className={styles.eyebrow}>{sectionLabel(i)}</span>
                    <span className={styles.indexTitle}>{sectionName(section, i)}</span>
                    <span className={styles.currentPages}>
                      {section.pages.length > 1 ? `Págs. ${first}–${last}` : `Pág. ${first}`}
                    </span>
                  </span>
                </button>
              </li>
            );
          })}
        </ol>
      </div>
    </div>
  );
}
