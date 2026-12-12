"use client";

import { usePathname, useRouter, useSearchParams } from "next/navigation";
import type { ComponentProps, MouseEvent } from "react";

// Inicio shows one of four views, kept in `?ver=` so it survives a reload and
// the back button works. Switching only pushes history: no server round trip.

export type HomeSection = "inicio" | "catalogos" | "plantillas" | "compartidos";

const SECTIONS: HomeSection[] = ["inicio", "catalogos", "plantillas", "compartidos"];

export const sectionHref = (section: HomeSection) => (section === "inicio" ? "/inicio" : `/inicio?ver=${section}`);

export function useHomeSection(): HomeSection {
  const value = useSearchParams().get("ver");
  return SECTIONS.find((s) => s === value) ?? "inicio";
}

export function goToSection(section: HomeSection) {
  window.history.pushState(null, "", sectionHref(section));
  window.scrollTo({ top: 0 });
}

/** A link to a section of Inicio; a modified click still opens a new tab. From
 * another page (Comunidad, Perfil) it navigates there as a normal link. */
export function SectionLink({ section, onClick, ...props }: { section: HomeSection } & Omit<ComponentProps<"a">, "href">) {
  const router = useRouter();
  const onHome = usePathname() === "/inicio";
  const handle = (event: MouseEvent<HTMLAnchorElement>) => {
    onClick?.(event);
    if (event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    event.preventDefault();
    if (onHome) goToSection(section);
    else router.push(sectionHref(section));
  };
  return <a href={sectionHref(section)} onClick={handle} {...props} />;
}
