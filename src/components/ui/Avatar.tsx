import { cx } from "@/lib/cx";
import styles from "./Avatar.module.css";

/** Two letters from a name or email: "Gabriela Thompson" → "GT". */
export function initials(name: string) {
  const words = name.replace(/@.*/, "").split(/[\s._-]+/).filter(Boolean);
  return ((words[0]?.[0] ?? "") + (words[1]?.[0] ?? words[0]?.[1] ?? "")).toUpperCase() || "?";
}

// Round avatar: the photo when there is one, else the initials.
export function Avatar({ name, src, size = 36, ring, className }: { name: string; src?: string | null; size?: number; ring?: boolean; className?: string }) {
  return (
    <span
      className={cx(styles.avatar, ring && styles.ring, className)}
      style={{ width: size, height: size, fontSize: Math.round(size * 0.36) }}
      aria-hidden="true"
    >
      {/* eslint-disable-next-line @next/next/no-img-element -- avatars come from any host */}
      {src ? <img src={src} alt="" className={styles.image} /> : initials(name)}
    </span>
  );
}
