"use client";

import { RotateCw } from "lucide-react";
import { LiquidBackground } from "@/components/backgrounds/LiquidBackground";
import { Button } from "@/components/ui/Button";
import { GlassPanel } from "@/components/ui/GlassPanel";
import styles from "./_components/home.module.css";

export default function HomeError({ reset }: { error: Error; reset: () => void }) {
  return (
    <main className={styles.errorScreen}>
      <LiquidBackground veil={0.55} />
      <GlassPanel strength="panel" radius={28} className={styles.empty}>
        <h1 className={styles.emptyTitle}>No pudimos cargar tus catálogos</h1>
        <p className={styles.emptyText}>Revisa tu conexión e inténtalo de nuevo.</p>
        <Button size="sm" iconLeft={<RotateCw size={15} />} onClick={reset}>
          Reintentar
        </Button>
      </GlassPanel>
    </main>
  );
}
