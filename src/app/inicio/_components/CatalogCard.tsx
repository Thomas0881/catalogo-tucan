import { BookOpen, Calendar, Copy, Ellipsis, Eye, Globe, GlobeLock, LayoutTemplate, PenLine, Trash2 } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { LayoutThumb } from "@/components/catalog/LayoutThumb";
import { Menu, type MenuItem } from "@/components/ui/Menu";
import { readerHref } from "@/lib/catalog/render";
import type { CatalogSummary } from "@/lib/catalog/repo";
import { cx } from "@/lib/cx";
import { formatDay, plural } from "./format";
import styles from "./home.module.css";

export type CatalogCommand = "rename" | "duplicate" | "publish" | "unpublish" | "template" | "delete";

type Props = {
  catalog: CatalogSummary;
  view: "grid" | "list";
  onCommand: (command: CatalogCommand, catalog: CatalogSummary) => void;
};

export function CatalogCard({ catalog, view, onCommand }: Props) {
  const cover = catalog.coverUrl || catalog.stats.images[0];
  const router = useRouter();
  const run = (command: CatalogCommand) => () => onCommand(command, catalog);
  const items: MenuItem[] = [
    {
      label: "Renombrar",
      icon: <PenLine size={15} />,
      onSelect: run("rename"),
    },
    { label: "Duplicar", icon: <Copy size={15} />, onSelect: run("duplicate") },
    catalog.published
      ? {
          label: "Despublicar",
          icon: <GlobeLock size={15} />,
          onSelect: run("unpublish"),
        }
      : {
          label: "Publicar",
          icon: <Globe size={15} />,
          onSelect: run("publish"),
        },
    {
      label: catalog.published ? "Ver como lector" : "Vista previa",
      icon: <Eye size={15} />,
      onSelect: () => router.push(readerHref(catalog)),
    },
    {
      label: "Guardar como plantilla",
      icon: <LayoutTemplate size={15} />,
      onSelect: run("template"),
    },
    {
      label: "Eliminar",
      icon: <Trash2 size={15} />,
      onSelect: run("delete"),
      tone: "danger",
      separated: true,
    },
  ];

  return (
    <article className={cx(styles.catalogCard, view === "list" && styles.catalogRow)}>
      <div className={styles.cover}>
        {cover ? (
          // eslint-disable-next-line @next/next/no-img-element -- Storage URLs from any project
          <img src={cover} alt="" className={styles.coverImage} loading="lazy" />
        ) : (
          <span className={styles.coverEmpty}>{catalog.stats.layouts.length ? <LayoutThumb layout={catalog.stats.layouts[0]} className={styles.coverThumb} /> : <BookOpen size={28} />}</span>
        )}
        <span className={cx(styles.status, catalog.published && styles.statusLive)}>
          <span className={styles.statusDot} />
          {catalog.published ? "Publicado" : "Borrador"}
        </span>
      </div>
      <div className={styles.info}>
        <div className={styles.infoText}>
          <h3 className={styles.catalogName}>
            <Link href={`/editor/${catalog.id}`} className={styles.cardLink}>
              {catalog.title}
            </Link>
          </h3>
          <p className={styles.meta}>
            <Calendar size={12} aria-hidden="true" />
            Creado {formatDay(catalog.createdAt)} · {plural(catalog.stats.pages, "pág.", "págs.")}
          </p>
        </div>
        <Menu label={`Opciones de ${catalog.title}`} trigger={<Ellipsis size={16} />} items={items} className={styles.cardMenu} />
      </div>
    </article>
  );
}
