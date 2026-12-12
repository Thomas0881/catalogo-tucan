import type { ButtonHTMLAttributes, ReactNode } from "react";
import { cx } from "@/lib/cx";
import glass from "./glass.module.css";
import styles from "./IconButton.module.css";

type Props = ButtonHTMLAttributes<HTMLButtonElement> & {
  /** Accessible name: the button only shows an icon. */
  label: string;
  children: ReactNode;
  size?: number;
  variant?: "glass" | "plain";
};

// Round icon-only button (bell, theme, settings).
export function IconButton({ label, children, size = 44, variant = "glass", className, type = "button", style, ...rest }: Props) {
  return (
    <button
      type={type}
      aria-label={label}
      title={label}
      className={cx(styles.button, variant === "glass" ? glass.panel : styles.plain, className)}
      style={{ width: size, height: size, ...style }}
      {...rest}
    >
      {children}
    </button>
  );
}
