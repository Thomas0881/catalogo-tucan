"use client";

import { ArrowUpRight, BookOpen, Eye, House, LayoutTemplate, Loader2, LogOut, Moon, Plus, Search, Sun } from "lucide-react";
import Link from "next/link";
import { useEffect, useState } from "react";
import { signOut } from "@/app/(auth)/actions";
import { BrandMark } from "@/components/brand/BrandMark";
import { LayoutThumb } from "@/components/catalog/LayoutThumb";
import { useTheme } from "@/components/theme/ThemeToggle";
import { Avatar } from "@/components/ui/Avatar";
import { Menu } from "@/components/ui/Menu";
import { readerHref } from "@/lib/catalog/render";
import type { CatalogSummary } from "@/lib/catalog/repo";
import { cx } from "@/lib/cx";
import { formatShortDay } from "./format";
import type { HomeUser } from "./HomeView";
import styles from "./home.module.css";

// «Inicio · Compartido Phone» (ohebs) of the .pen. These pieces only show on a
// phone (≤768px); the catalog and template sections below are shared with desktop.

const cover = (catalog: CatalogSummary) => catalog.coverUrl || catalog.stats.images[0];

/** App header (brand and account menu) and large title. */
export function PhoneHeader({ user }: { user: HomeUser }) {
  const { theme, toggle } = useTheme();
  return (
    <div className={styles.phoneTop}>
      <div className={styles.phoneHeader}>
        <BrandMark size="s" />
        <Menu
          label={`Cuenta de ${user.name}`}
          trigger={<Avatar name={user.name} src={user.avatarUrl} size={36} />}
          className={styles.accountMenu}
          header={
            <span className={styles.accountInfo}>
              <Avatar name={user.name} src={user.avatarUrl} size={32} />
              <span>
                <strong>{user.name}</strong>
                {user.email && <span>{user.email}</span>}
              </span>
            </span>
          }
          items={[
            { label: theme === "dark" ? "Tema claro" : "Tema oscuro", icon: theme === "dark" ? <Sun size={15} /> : <Moon size={15} />, onSelect: toggle },
            { label: "Cerrar sesión", icon: <LogOut size={15} />, onSelect: () => void signOut(), tone: "danger", separated: true },
          ]}
        />
      </div>
      <p className={styles.largeTitle} aria-hidden="true">
        Catálogos
      </p>
    </div>
  );
}

/** «Continue Card»: the last edited catalog over its cover. */
export function PhoneContinue({ catalog, onCreate, creating, onPick }: { catalog?: CatalogSummary; onCreate: () => void; creating: boolean; onPick: (catalog: CatalogSummary) => void }) {
  if (!catalog) {
    return (
      <section className={cx(styles.phoneContinue, styles.phoneContinueEmpty)} aria-label="Empieza aquí">
        <span className={styles.phoneTag}>Empieza aquí</span>
        <div className={styles.phoneContinueBottom}>
          <div className={styles.phoneContinueText}>
            <h2 className={styles.phoneContinueTitle}>Crea tu primer catálogo</h2>
          </div>
          <button type="button" className={styles.phoneOpen} onClick={onCreate} aria-label="Nuevo catálogo" disabled={creating}>
            {creating ? <Loader2 size={18} className={styles.spin} /> : <Plus size={18} />}
          </button>
        </div>
      </section>
    );
  }

  const image = cover(catalog);
  const { filled, pages } = catalog.stats;
  const percent = pages ? Math.round((filled / pages) * 100) : 0;

  return (
    <section className={styles.phoneContinue} aria-label="Continuar editando">
      {image ? (
        // eslint-disable-next-line @next/next/no-img-element -- Storage URLs from any project
        <img src={image} alt="" className={styles.phoneContinueImage} />
      ) : (
        <span className={styles.phoneContinueBlank}>
          <LayoutThumb layout={catalog.stats.layouts[0] ?? "single"} className={styles.phoneContinueThumb} />
        </span>
      )}
      {/* Tapping the card asks what to do; the arrow still opens the editor directly. */}
      <button type="button" className={styles.phoneCardButton} onClick={() => onPick(catalog)} aria-label={`Opciones de «${catalog.title}»`} />
      <span className={styles.phoneTag}>Continuar</span>
      <Link href={readerHref(catalog)} className={styles.phoneRead}>
        <Eye size={14} /> {catalog.published ? "Ver como lector" : "Vista previa"}
      </Link>
      <div className={styles.phoneContinueBottom}>
        <div className={styles.phoneContinueText}>
          <h2 className={styles.phoneContinueTitle}>{catalog.title}</h2>
          <div className={styles.phoneProgress}>
            <span className={styles.phoneTrack} role="progressbar" aria-valuenow={percent} aria-valuemin={0} aria-valuemax={100} aria-label="Páginas con imagen">
              <span style={{ width: `${percent}%` }} />
            </span>
            <span>
              {filled}/{pages}
            </span>
          </div>
        </div>
        <Link href={`/editor/${catalog.id}`} className={styles.phoneOpen} aria-label={`Abrir «${catalog.title}» en el editor`}>
          <ArrowUpRight size={18} />
        </Link>
      </div>
    </section>
  );
}

/** «Recientes»: the next catalogs, side by side. */
export function PhoneRecents({ catalogs, onPick }: { catalogs: CatalogSummary[]; onPick: (catalog: CatalogSummary) => void }) {
  if (!catalogs.length) return null;
  return (
    <section className={styles.recents} aria-labelledby="recientes">
      <div className={styles.recentsHead}>
        <h2 id="recientes">Recientes</h2>
        <a href="#catalogos">Ver todo</a>
      </div>
      <div className={styles.recentRow}>
        {catalogs.map((catalog) => {
          const image = cover(catalog);
          return (
            <button key={catalog.id} type="button" className={styles.recent} onClick={() => onPick(catalog)} aria-haspopup="dialog">
              {image ? (
                // eslint-disable-next-line @next/next/no-img-element -- Storage URLs from any project
                <img src={image} alt="" className={styles.recentCover} loading="lazy" />
              ) : (
                <span className={cx(styles.recentCover, styles.recentBlank)}>
                  {catalog.stats.layouts.length ? <LayoutThumb layout={catalog.stats.layouts[0]} className={styles.coverThumb} /> : <BookOpen size={24} />}
                </span>
              )}
              <span className={styles.recentName}>{catalog.title}</span>
              <span className={styles.recentDate}>{formatShortDay(catalog.updatedAt)}</span>
            </button>
          );
        })}
      </div>
    </section>
  );
}

type Tab = "inicio" | "catalogos" | "plantillas";

/** «Tab Bar»: sections, new catalog in the middle and search. */
export function PhoneTabBar({ onCreate, creating, onSearch }: { onCreate: () => void; creating: boolean; onSearch: () => void }) {
  const active = useActiveSection();
  const tabs: { id: Tab; label: string; icon: React.ReactNode }[] = [
    { id: "inicio", label: "Inicio", icon: <House size={21} /> },
    { id: "catalogos", label: "Catálogos", icon: <BookOpen size={21} /> },
    { id: "plantillas", label: "Plantillas", icon: <LayoutTemplate size={21} /> },
  ];
  const tab = (t: (typeof tabs)[number]) => (
    <a key={t.id} href={`#${t.id}`} className={cx(styles.tab, active === t.id && styles.tabActive)} aria-current={active === t.id ? "location" : undefined}>
      {t.icon}
      <span>{t.label}</span>
    </a>
  );

  return (
    <nav className={styles.tabBar} aria-label="Navegación">
      {tab(tabs[0])}
      {tab(tabs[1])}
      <button type="button" className={styles.tabNew} onClick={onCreate} disabled={creating} aria-label="Nuevo catálogo">
        {creating ? <Loader2 size={22} className={styles.spin} /> : <Plus size={22} />}
      </button>
      {tab(tabs[2])}
      <button type="button" className={styles.tab} onClick={onSearch}>
        <Search size={21} />
        <span>Buscar</span>
      </button>
    </nav>
  );
}

/** The section under the top third of the screen, for the active tab. */
function useActiveSection(): Tab {
  const [active, setActive] = useState<Tab>("inicio");
  useEffect(() => {
    const update = () => {
      const line = window.innerHeight / 3;
      let current: Tab = "inicio";
      for (const id of ["catalogos", "plantillas"] as const) {
        const el = document.getElementById(id);
        if (el && el.getBoundingClientRect().top < line) current = id;
      }
      setActive(current);
    };
    update();
    window.addEventListener("scroll", update, { passive: true });
    return () => window.removeEventListener("scroll", update);
  }, []);
  return active;
}
