"use client";

import { ArrowLeft, ArrowUpDown, Check, Share2 } from "lucide-react";
import Link from "next/link";
import { useState, type ReactNode } from "react";
import { Menu } from "@/components/ui/Menu";
import { cx } from "@/lib/cx";
import styles from "./community.module.css";

/** «Breadcrumb Bar»: back button, trail and actions on the right. */
export function CrumbBar({ back, label, trail, children }: { back: string; label: string; trail: string; children?: ReactNode }) {
  return (
    <div className={styles.crumbBar}>
      <nav className={styles.crumbTrail} aria-label="Ruta">
        <Link href={back} className={cx(styles.glass, styles.backButton)}>
          <ArrowLeft size={15} aria-hidden="true" />
          {label}
        </Link>
        <span>/ {trail}</span>
      </nav>
      {children && <div className={styles.crumbActions}>{children}</div>}
    </div>
  );
}

/** Shares /u/[username] (native sheet on phones, else copies the link). */
export function ShareProfileButton({ username, name }: { username: string; name: string }) {
  const [copied, setCopied] = useState(false);
  const share = async () => {
    const url = `${window.location.origin}/u/${username}`;
    try {
      if (navigator.share && matchMedia("(pointer: coarse)").matches) {
        await navigator.share({ title: `${name} en TUCAN`, url });
        return;
      }
      await navigator.clipboard.writeText(url);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      // Share sheet closed or clipboard refused: nothing to do.
    }
  };
  return (
    <button type="button" className={cx(styles.glass, styles.chip)} onClick={share}>
      {copied ? <Check size={14} aria-hidden="true" /> : <Share2 size={14} aria-hidden="true" />}
      {copied ? "Enlace copiado" : "Compartir perfil"}
    </button>
  );
}

export type Tab<T extends string> = { value: T; label: string };

/** Pill tabs of the profiles («Publicados · 31», «Acerca de»…). */
export function ProfileTabs<T extends string>({ tabs, value, onChange, label }: { tabs: Tab<T>[]; value: T; onChange: (value: T) => void; label: string }) {
  return (
    <div className={cx(styles.glass, styles.tabs)} role="tablist" aria-label={label}>
      {tabs.map((tab) => (
        <button
          key={tab.value}
          type="button"
          role="tab"
          aria-selected={value === tab.value}
          className={cx(styles.tab, value === tab.value && styles.tabActive)}
          onClick={() => onChange(tab.value)}
        >
          {tab.label}
        </button>
      ))}
    </div>
  );
}

export type CatalogOrder = "recientes" | "nombre";

/** «Sort» chip: Recientes / A–Z. */
export function OrderMenu({ value, onChange }: { value: CatalogOrder; onChange: (value: CatalogOrder) => void }) {
  return (
    <div className={styles.chips}>
      <Menu
        label="Ordenar catálogos"
        triggerClassName={cx(styles.glass, styles.chip, styles.sortTrigger)}
        trigger={
          <>
            <ArrowUpDown size={14} className={styles.sortIcon} aria-hidden="true" />
            {value === "recientes" ? "Recientes" : "Nombre (A–Z)"}
          </>
        }
        items={[
          { label: "Recientes", onSelect: () => onChange("recientes") },
          { label: "Nombre (A–Z)", onSelect: () => onChange("nombre") },
        ]}
      />
    </div>
  );
}

/** Sorts by title or leaves the (already newest-first) order. */
export const orderBy = <T extends { title: string }>(list: T[], order: CatalogOrder) =>
  order === "nombre" ? [...list].sort((a, b) => a.title.localeCompare(b.title, "es")) : list;
