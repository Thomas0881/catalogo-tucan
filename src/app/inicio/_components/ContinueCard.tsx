import { ArrowRight, Eye, Plus } from "lucide-react";
import { LayoutThumb } from "@/components/catalog/LayoutThumb";
import { Button, ButtonLink } from "@/components/ui/Button";
import { readerHref } from "@/lib/catalog/render";
import type { CatalogSummary } from "@/lib/catalog/repo";
import { formatAgo, plural } from "./format";
import styles from "./home.module.css";

// The dark hero card: the most recently edited catalog, or a first-catalog CTA.
export function ContinueCard({ catalog, onCreate, creating }: { catalog?: CatalogSummary; onCreate: () => void; creating: boolean }) {
  if (!catalog) {
    return (
      <section className={styles.continueCard} aria-labelledby="continue-title">
        <div className={styles.continueText}>
          <span className={styles.eyebrow}>
            <span className={styles.liveDot} />
            EMPIEZA AQUÍ
          </span>
          <div>
            <h2 id="continue-title" className={styles.continueTitle}>
              Crea tu primer catálogo
            </h2>
            <p className={styles.continueMeta}>Parte de cero o elige una plantilla de abajo.</p>
          </div>
          <div className={styles.continueActions}>
            <Button size="sm" className={styles.openButton} iconLeft={<Plus size={15} />} loading={creating} onClick={onCreate}>
              Nuevo catálogo
            </Button>
          </div>
        </div>
      </section>
    );
  }

  const { stats } = catalog;
  const percent = stats.pages ? Math.round((stats.filled / stats.pages) * 100) : 0;
  const pageCount = Math.max(1, Math.min(2, stats.pages));
  const spread = Array.from({ length: pageCount }, (_, i) => ({
    image: stats.images[i],
    layout: stats.layouts[i],
  }));

  return (
    <section className={styles.continueCard} aria-labelledby="continue-title">
      <div className={styles.spread} aria-hidden="true">
        {spread.map((page, i) =>
          page.image ? (
            // eslint-disable-next-line @next/next/no-img-element -- Storage URLs from any project
            <img key={i} src={page.image} alt="" className={styles.spreadPage} />
          ) : (
            <LayoutThumb key={i} layout={page.layout ?? "single"} className={styles.spreadPage} />
          ),
        )}
      </div>
      <div className={styles.continueText}>
        <span className={styles.eyebrow}>
          <span className={styles.liveDot} />
          CONTINUAR EDITANDO
        </span>
        <div>
          <h2 id="continue-title" className={styles.continueTitle}>
            {catalog.title}
          </h2>
          <p className={styles.continueMeta} suppressHydrationWarning>
            Editado {formatAgo(catalog.updatedAt)} · {plural(stats.sections, "sección", "secciones")} · {plural(stats.pages, "página", "páginas")}
          </p>
        </div>
        <div className={styles.progress}>
          <div className={styles.progressRow}>
            <span>
              {stats.filled} de {plural(stats.pages, "página", "páginas")} con imagen
            </span>
            <strong>{percent}%</strong>
          </div>
          <div className={styles.progressTrack} role="progressbar" aria-valuenow={percent} aria-valuemin={0} aria-valuemax={100} aria-label="Páginas con imagen">
            <span className={styles.progressFill} style={{ width: `${percent}%` }} />
          </div>
        </div>
        <div className={styles.continueActions}>
          <ButtonLink href={`/editor/${catalog.id}`} size="sm" className={styles.openButton} iconRight={<ArrowRight size={15} />}>
            Abrir editor
          </ButtonLink>
          <ButtonLink href={readerHref(catalog)} size="sm" className={styles.previewButton} iconLeft={<Eye size={15} />}>
            {catalog.published ? "Ver como lector" : "Vista previa"}
          </ButtonLink>
        </div>
      </div>
    </section>
  );
}
