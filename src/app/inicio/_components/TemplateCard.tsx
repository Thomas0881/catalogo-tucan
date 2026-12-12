import { Ellipsis, PenLine, Plus, Trash2 } from "lucide-react";
import { LayoutThumb } from "@/components/catalog/LayoutThumb";
import { Menu } from "@/components/ui/Menu";
import type { CatalogSummary } from "@/lib/catalog/repo";
import { cx } from "@/lib/cx";
import type { CatalogCommand } from "./CatalogCard";
import { formatDay, plural } from "./format";
import styles from "./home.module.css";

type Props = {
  template: CatalogSummary;
  mine: boolean;
  busy: boolean;
  onUse: (template: CatalogSummary) => void;
  onCommand: (command: CatalogCommand, template: CatalogSummary) => void;
};

export function TemplateCard({ template, mine, busy, onUse, onCommand }: Props) {
  const { images, layouts } = template.stats;
  const pages = Math.max(1, Math.min(2, layouts.length || images.length));
  return (
    <article className={styles.templateCard} aria-busy={busy || undefined}>
      <button type="button" className={styles.templateUse} onClick={() => onUse(template)} disabled={busy} aria-label={`Usar la plantilla ${template.title}`}>
        <span className={styles.preview}>
          <span className={styles.miniSpread}>
            {Array.from({ length: pages }, (_, i) =>
              images[i] ? (
                // eslint-disable-next-line @next/next/no-img-element -- Storage URLs from any project
                <img key={i} src={images[i]} alt="" className={styles.miniPage} loading="lazy" />
              ) : (
                <LayoutThumb key={i} layout={layouts[i] ?? "single"} className={styles.miniPage} />
              ),
            )}
          </span>
        </span>
      </button>
      <div className={styles.templateInfo}>
        <div className={styles.templateRow}>
          <h3 className={styles.templateName}>{template.title}</h3>
          {mine && <span className={styles.mineBadge}>Mía</span>}
          {mine && (
            <Menu
              label={`Opciones de ${template.title}`}
              trigger={<Ellipsis size={15} />}
              items={[
                {
                  label: "Renombrar",
                  icon: <PenLine size={15} />,
                  onSelect: () => onCommand("rename", template),
                },
                {
                  label: "Eliminar",
                  icon: <Trash2 size={15} />,
                  onSelect: () => onCommand("delete", template),
                  tone: "danger",
                  separated: true,
                },
              ]}
              className={styles.templateMenu}
            />
          )}
        </div>
        <p className={styles.templateMeta}>{mine ? `Mía · ${formatDay(template.createdAt)}` : `${template.templateCategory ?? "General"} · ${plural(template.stats.pages, "pág.", "págs.")}`}</p>
      </div>
    </article>
  );
}

export function BlankTemplateCard({ onCreate, busy }: { onCreate: () => void; busy: boolean }) {
  return (
    <article className={cx(styles.templateCard, styles.blankCard)}>
      <button type="button" className={styles.templateUse} onClick={onCreate} disabled={busy} aria-label="Nuevo catálogo en blanco">
        <span className={cx(styles.preview, styles.blankPreview)}>
          <span className={styles.plusCircle}>
            <Plus size={20} />
          </span>
        </span>
      </button>
      <div className={styles.templateInfo}>
        <h3 className={styles.templateName}>Nuevo en blanco</h3>
        <p className={styles.templateMeta}>Desde cero</p>
      </div>
    </article>
  );
}
