import type { ReactNode } from "react";
import { cx } from "@/lib/cx";
import styles from "./Alert.module.css";

export function Alert({ tone = "error", children, className }: { tone?: "error" | "success"; children: ReactNode; className?: string }) {
  return (
    <p className={cx(styles.alert, styles[tone], className)} role={tone === "error" ? "alert" : "status"}>
      {children}
    </p>
  );
}
