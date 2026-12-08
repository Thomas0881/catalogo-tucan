import { Check } from "lucide-react";
import type { InputHTMLAttributes, ReactNode } from "react";
import { cx } from "@/lib/cx";
import styles from "./Checkbox.module.css";

type Props = Omit<InputHTMLAttributes<HTMLInputElement>, "type"> & { label: ReactNode };

// Native checkbox (keeps forms and keyboard working) with the design's 18px box.
export function Checkbox({ label, className, ...input }: Props) {
  return (
    <label className={cx(styles.check, className)}>
      <input type="checkbox" className={styles.input} {...input} />
      <span className={styles.box} aria-hidden="true">
        <Check size={12} strokeWidth={3} />
      </span>
      {label}
    </label>
  );
}
