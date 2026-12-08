import Image from "next/image";
import type { CSSProperties } from "react";
import { cx } from "@/lib/cx";
import { GlassPanel } from "@/components/ui/GlassPanel";
import styles from "./FloatingCard.module.css";

type Props = {
  src: string;
  alt?: string;
  width: number;
  height: number;
  /** Degrees, clockwise. */
  rotate?: number;
  /** Absolute position inside the nearest positioned ancestor. */
  position: Pick<CSSProperties, "top" | "left" | "right" | "bottom">;
  className?: string;
};

// Decorative tilted "page" in a glass frame.
export function FloatingCard({ src, alt = "", width, height, rotate = 0, position, className }: Props) {
  return (
    <GlassPanel
      radius={18}
      className={cx(styles.card, className)}
      style={{ width, height, transform: `rotate(${rotate}deg)`, ...position }}
      aria-hidden={alt ? undefined : true}
    >
      <div className={styles.image}>
        <Image src={src} alt={alt} fill sizes={`${width * 2}px`} />
      </div>
    </GlassPanel>
  );
}
