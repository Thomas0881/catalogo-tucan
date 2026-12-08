import type { ReactNode } from "react";
import { cx } from "@/lib/cx";
import { GlassPanel } from "./GlassPanel";
import styles from "./Pill.module.css";

export function Pill({ icon, children, className }: { icon?: ReactNode; children: ReactNode; className?: string }) {
  return (
    <GlassPanel radius={999} className={cx(styles.pill, className)}>
      {icon && <span className={styles.icon} aria-hidden="true">{icon}</span>}
      {children}
    </GlassPanel>
  );
}
