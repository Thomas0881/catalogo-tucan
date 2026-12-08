import { cx } from "@/lib/cx";
import { Logo } from "./Logo";
import styles from "./BrandMark.module.css";

// Logo + "TUCAN | EDIT" wordmark. s: sidebars; m: cards and headers; l: hero.
export function BrandMark({ size = "m", className }: { size?: "s" | "m" | "l"; className?: string }) {
  return (
    <span className={cx(styles.mark, styles[size], className)}>
      <Logo size={size} />
      TUCAN | EDIT
    </span>
  );
}
