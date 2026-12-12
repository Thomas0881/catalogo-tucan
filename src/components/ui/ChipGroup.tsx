"use client";

import { cx } from "@/lib/cx";
import styles from "./ChipGroup.module.css";

type Props<T extends string> = {
  /** Accessible name of the group. */
  label: string;
  items: { value: T; label: string }[];
  value: T;
  onChange: (value: T) => void;
  className?: string;
};

// Filter chips: one active at a time (the active one is filled with the accent).
export function ChipGroup<T extends string>({ label, items, value, onChange, className }: Props<T>) {
  return (
    <div role="group" aria-label={label} className={cx(styles.group, className)}>
      {items.map((item) => (
        <button
          key={item.value}
          type="button"
          aria-pressed={item.value === value}
          className={cx(styles.chip, item.value === value && styles.active)}
          onClick={() => onChange(item.value)}
        >
          {item.label}
        </button>
      ))}
    </div>
  );
}
