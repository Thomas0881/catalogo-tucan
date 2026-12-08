"use client";

import { Download, LayoutTemplate, Sparkles } from "lucide-react";
import { usePathname } from "next/navigation";
import { BrandMark } from "@/components/brand/BrandMark";
import { Pill } from "@/components/ui/Pill";
import styles from "./shell.module.css";

const TITLES: Record<string, string> = {
  "/registro": "Tus catálogos, vivos.",
};

export function AuthHero() {
  const title = TITLES[usePathname()] ?? "Edita. Enlaza. Publica.";
  return (
    <section className={styles.hero}>
      <BrandMark size="l" />
      <h2 className={styles.heroTitle}>{title}</h2>
      <p className={styles.heroSub}>
        Convierte cada página en una vitrina: sube imágenes, marca productos con IA y descarga un visor listo para compartir.
      </p>
      <div className={styles.pills}>
        <Pill icon={<LayoutTemplate size={14} />}>6 distribuciones</Pill>
        <Pill icon={<Sparkles size={14} />}>Detección con IA</Pill>
        <Pill icon={<Download size={14} />}>Exporta en ZIP</Pill>
      </div>
    </section>
  );
}
