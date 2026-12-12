import { BookOpen, Calendar, Globe, Lock } from "lucide-react";
import Link from "next/link";
import { LayoutThumb } from "@/components/catalog/LayoutThumb";
import { cx } from "@/lib/cx";
import type { CatalogStats } from "@/lib/catalog/repo";
import styles from "./community.module.css";

type Props = {
  title: string;
  href: string;
  coverUrl: string | null;
  stats: CatalogStats;
  /** "Publicado 12 nov · 24 págs" */
  meta: string;
  draft?: boolean;
};

/** Catalog card of the profiles: cover, Público/Borrador badge, title and date. */
export function ProfileCatalogCard({ title, href, coverUrl, stats, meta, draft }: Props) {
  const image = coverUrl || stats.images[0];
  return (
    <article className={cx(styles.glass, styles.catalogCard)}>
      <div className={styles.cover}>
        {image ? (
          // eslint-disable-next-line @next/next/no-img-element -- Storage URLs from any project
          <img src={image} alt="" className={styles.coverImage} loading="lazy" />
        ) : (
          <div className={styles.coverEmpty}>{stats.layouts.length ? <LayoutThumb layout={stats.layouts[0]} className={styles.coverThumb} /> : <BookOpen size={28} />}</div>
        )}
        <span className={styles.badgeTop}>
          <span className={cx(styles.dot, !draft && styles.dotLive)} aria-hidden="true" />
          {draft ? "Borrador" : "Público"}
        </span>
        <span className={styles.badgeBottom}>
          {draft ? <Lock size={12} /> : <Globe size={12} />}
          {draft ? "Solo tú" : "Para todos"}
        </span>
      </div>
      <div className={styles.catalogInfo}>
        <h3 className={styles.catalogName}>
          <Link href={href} className={styles.cardLink}>
            {title}
          </Link>
        </h3>
        <p className={styles.catalogMeta}>
          <Calendar size={12} aria-hidden="true" />
          {meta}
        </p>
      </div>
    </article>
  );
}
