"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition, type ReactNode } from "react";
import { LiquidBackground } from "@/components/backgrounds/LiquidBackground";
import { createCatalogAction } from "@/lib/catalog/actions";
import type { HomeUser } from "./HomeView";
import { PhoneHeader, PhoneTabBar } from "./PhoneHome";
import { Sidebar, type AppSection } from "./Sidebar";
import styles from "./home.module.css";

export type ShellData = { user: HomeUser; catalogCount: number; templateCount: number; sharedCount: number };

type Props = ShellData & {
  section: AppSection;
  /** Large title of the phone header. */
  phoneTitle: string;
  children: ReactNode;
};

// The app screen around pages other than Inicio (Comunidad, perfiles): the
// background, the sidebar and, on a phone, the header and tab bar.
export function AppFrame({ user, catalogCount, templateCount, sharedCount, section, phoneTitle, children }: Props) {
  const router = useRouter();
  const [creating, setCreating] = useState(false);
  const [, startTransition] = useTransition();

  const create = () => {
    setCreating(true);
    startTransition(async () => {
      const result = await createCatalogAction();
      setCreating(false);
      if (result.ok) router.push(`/editor/${result.value}`);
    });
  };

  // «Buscar» in the tab bar goes to the page's search box, if it has one.
  const focusSearch = () => {
    const input = document.querySelector<HTMLInputElement>("[data-app-search]");
    if (!input) return router.push("/comunidad");
    window.scrollTo({ top: 0, behavior: "smooth" });
    input.focus({ preventScroll: true });
  };

  return (
    <div className={styles.screen}>
      <LiquidBackground veil={0.55} />
      <Sidebar user={user} catalogCount={catalogCount} templateCount={templateCount} sharedCount={sharedCount} onCreate={create} creating={creating} section={section} />
      <main className={styles.main}>
        <PhoneHeader user={user} title={phoneTitle} />
        {children}
      </main>
      <PhoneTabBar active={null} onCreate={create} creating={creating} onSearch={focusSearch} />
    </div>
  );
}
