import Link from "next/link";
import type { ButtonHTMLAttributes, ComponentProps, ReactNode } from "react";
import { cx } from "@/lib/cx";
import styles from "./Button.module.css";

type Look = {
  variant?: "primary" | "secondary" | "ghost";
  size?: "md" | "sm";
  fullWidth?: boolean;
  iconLeft?: ReactNode;
  iconRight?: ReactNode;
};

const classes = ({ variant = "primary", size = "md", fullWidth }: Look, className?: string) =>
  cx(styles.button, styles[variant], styles[size], fullWidth && styles.full, className);

type ButtonProps = Look & ButtonHTMLAttributes<HTMLButtonElement> & { loading?: boolean };

export function Button({ variant, size, fullWidth, iconLeft, iconRight, loading, className, children, disabled, type = "button", ...rest }: ButtonProps) {
  return (
    <button
      type={type}
      className={classes({ variant, size, fullWidth }, className)}
      disabled={disabled || loading}
      aria-busy={loading || undefined}
      {...rest}
    >
      {loading ? <span className={styles.spinner} aria-hidden="true" /> : iconLeft}
      {children}
      {!loading && iconRight}
    </button>
  );
}

type LinkProps = Look & ComponentProps<typeof Link>;

// Same look as Button, for navigation.
export function ButtonLink({ variant, size, fullWidth, iconLeft, iconRight, className, children, ...rest }: LinkProps) {
  return (
    <Link className={classes({ variant, size, fullWidth }, className)} {...rest}>
      {iconLeft}
      {children}
      {iconRight}
    </Link>
  );
}
