import { BookOpen, Ellipsis, Eye, LogOut, PenLine } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { LayoutThumb } from "@/components/catalog/LayoutThumb";
import { Avatar } from "@/components/ui/Avatar";
import { Menu, type MenuItem } from "@/components/ui/Menu";
import { ROLE_LABEL, type SharedCatalog } from "@/lib/catalog/members";
import { readerHref } from "@/lib/catalog/render";
import { cx } from "@/lib/cx";
import { formatAgo } from "./format";
import styles from "./home.module.css";

type Props = {
  catalog: SharedCatalog;
  view: "grid" | "list";
  onLeave: (catalog: SharedCatalog) => void;
};

/** A catalog someone shared with the user: owner, role and last edit. Editors
 * open the editor; viewers the preview. */
export function SharedCatalogCard({ catalog, view, onLeave }: Props) {
  const router = useRouter();
  const cover = catalog.coverUrl || catalog.stats.images[0];
  const editor = catalog.role === "editor";
  const href = editor ? `/editor/${catalog.id}` : readerHref(catalog);
  const items: MenuItem[] = [
    ...(editor ? [{ label: "Editar", icon: <PenLine size={15} />, onSelect: () => router.push(href) }] : []),
    { label: catalog.published ? "Ver como lector" : "Vista previa", icon: <Eye size={15} />, onSelect: () => router.push(readerHref(catalog)) },
    { label: "Salir del catálogo", icon: <LogOut size={15} />, onSelect: () => onLeave(catalog), tone: "danger", separated: true },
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
          {ROLE_LABEL[catalog.role]}
        </span>
      </div>
      <div className={styles.info}>
        <div className={styles.infoText}>
          <h3 className={styles.catalogName}>
            <Link href={href} className={styles.cardLink}>
              {catalog.title}
            </Link>
          </h3>
          <p className={styles.meta} title={`Catálogo de ${catalog.owner.name}`}>
            <Avatar name={catalog.owner.name} src={catalog.owner.avatarUrl} size={16} />
            {catalog.owner.name.split(" ")[0]} · editado {formatAgo(catalog.updatedAt)}
          </p>
        </div>
        <Menu label={`Opciones de ${catalog.title}`} trigger={<Ellipsis size={16} />} items={items} className={styles.cardMenu} />
      </div>
    </article>
  );
}
