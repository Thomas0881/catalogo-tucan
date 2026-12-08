import { cx } from "@/lib/cx";
import styles from "./PasswordStrength.module.css";

const LABELS = ["", "Contraseña débil", "Contraseña aceptable", "Contraseña buena", "Contraseña fuerte"];

// 0..4: one point each for 8+ chars, 12+ chars, mixed case, and digits or symbols.
export function passwordScore(value: string, minLength = 8): number {
  if (value.length < minLength) return value ? 1 : 0;
  let score = 1;
  if (value.length >= 12) score += 1;
  if (/[a-z]/.test(value) && /[A-Z]/.test(value)) score += 1;
  if (/[\d\W_]/.test(value)) score += 1;
  return Math.min(score, 4);
}

export function PasswordStrength({ value, minLength = 8 }: { value: string; minLength?: number }) {
  const score = passwordScore(value, minLength);
  const label = value.length < minLength ? "" : LABELS[score];
  return (
    <div className={styles.meter}>
      <div className={styles.bars} aria-hidden="true">
        {[1, 2, 3, 4].map((i) => (
          <span key={i} className={cx(styles.bar, i <= score && styles.on)} />
        ))}
      </div>
      <p className={styles.note} aria-live="polite">
        {label ? `${label} · mínimo` : "Mínimo"} {minLength} caracteres
      </p>
    </div>
  );
}
