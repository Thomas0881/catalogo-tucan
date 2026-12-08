"use client";

import { useId, type InputHTMLAttributes, type ReactNode } from "react";
import { cx } from "@/lib/cx";
import styles from "./TextField.module.css";

export type TextFieldProps = InputHTMLAttributes<HTMLInputElement> & {
  label: string;
  icon?: ReactNode;
  /** Content after the input, inside the box (e.g. a show-password button). */
  endAdornment?: ReactNode;
  hint?: ReactNode;
  error?: string;
  /** Rendered below the box (e.g. a strength meter). */
  footer?: ReactNode;
};

export function TextField({ label, icon, endAdornment, hint, error, footer, className, id, ...input }: TextFieldProps) {
  const autoId = useId();
  const inputId = id ?? autoId;
  const describedBy = error ? `${inputId}-error` : hint ? `${inputId}-hint` : undefined;

  return (
    <div className={cx(styles.field, className)}>
      <label className={styles.label} htmlFor={inputId}>
        {label}
      </label>
      <div className={cx(styles.control, error && styles.invalid)}>
        {icon && <span className={styles.icon} aria-hidden="true">{icon}</span>}
        <input id={inputId} className={styles.input} aria-invalid={error ? true : undefined} aria-describedby={describedBy} {...input} />
        {endAdornment && <span className={styles.adornment}>{endAdornment}</span>}
      </div>
      {footer}
      {error ? (
        <p id={`${inputId}-error`} className={styles.error}>{error}</p>
      ) : (
        hint && <p id={`${inputId}-hint`} className={styles.hint}>{hint}</p>
      )}
    </div>
  );
}
