import Link from "next/link";
import { cx } from "@/lib/cx";
import styles from "./SegmentedControl.module.css";

export type Segment = { label: string; href?: string; value?: string };

type Props = {
  items: Segment[];
  /** Index of the selected item. */
  active: number;
  /** For value items (not links). */
  onSelect?: (value: string, index: number) => void;
  label?: string;
  className?: string;
};

// Pill tabs with a sliding indicator. Items are links (route tabs) or buttons.
export function SegmentedControl({ items, active, onSelect, label, className }: Props) {
  const width = `calc((100% - 8px) / ${items.length})`;
  return (
    <nav className={cx(styles.track, className)} aria-label={label}>
      <span className={styles.indicator} style={{ width, transform: `translateX(${active * 100}%)` }} aria-hidden="true" />
      {items.map((item, i) => {
        const cls = cx(styles.item, i === active && styles.active);
        return item.href ? (
          <Link key={item.href} href={item.href} className={cls} aria-current={i === active ? "page" : undefined} replace>
            {item.label}
          </Link>
        ) : (
          <button key={item.value ?? i} type="button" className={cls} aria-pressed={i === active} onClick={() => onSelect?.(item.value ?? "", i)}>
            {item.label}
          </button>
        );
      })}
    </nav>
  );
}
