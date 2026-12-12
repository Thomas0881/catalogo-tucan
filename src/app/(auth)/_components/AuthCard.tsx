"use client";

import { usePathname } from "next/navigation";
import { BrandMark } from "@/components/brand/BrandMark";
import { GlassPanel } from "@/components/ui/GlassPanel";
import { SegmentedControl } from "@/components/ui/SegmentedControl";
import styles from "./shell.module.css";

const MODES = [
  { label: "Iniciar sesión", href: "/login" },
  { label: "Crear cuenta", href: "/registro" },
];

// The glass card. Lives in the layout, so the mode switch slides between
// /login and /registro instead of remounting.
export function AuthCard({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const mode = MODES.findIndex((m) => m.href === pathname);
  return (
    <GlassPanel as="section" strength="strong" radius={32} className={styles.card}>
      <BrandMark size="m" />
      {mode >= 0 && <SegmentedControl items={MODES} active={mode} label="Acceso" />}
      {children}
    </GlassPanel>
  );
}
