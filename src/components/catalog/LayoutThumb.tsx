import type { Layout } from "@/lib/catalog/types";
import { cx } from "@/lib/cx";
import styles from "./LayoutThumb.module.css";

// The cells of each layout, as CSS grid areas (see LAYOUT_CELLS).
const AREAS: Record<Layout, string> = {
  single: `"a"`,
  stack: `"a" "b"`,
  columns: `"a b"`,
  grid: `"a b" "c d"`,
  "feature-left": `"a b" "a c"`,
  "feature-right": `"a c" "b c"`,
};

/** A blank page that shows a layout's image slots. Sized by its parent. */
export function LayoutThumb({ layout, className }: { layout: Layout; className?: string }) {
  const cells = AREAS[layout].replace(/"/g, " ").trim().split(/\s+/);
  return (
    <span className={cx(styles.page, className)} style={{ gridTemplateAreas: AREAS[layout] }} aria-hidden="true">
      {[...new Set(cells)].map((area) => (
        <span key={area} className={styles.cell} style={{ gridArea: area }} />
      ))}
    </span>
  );
}
