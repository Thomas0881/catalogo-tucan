import { BookOpen, House, LayoutTemplate, Plus } from "lucide-react";
import { BrandMark } from "@/components/brand/BrandMark";
import { ThemeToggle } from "@/components/theme/ThemeToggle";
import { Avatar } from "@/components/ui/Avatar";
import { Button } from "@/components/ui/Button";
import { GlassPanel } from "@/components/ui/GlassPanel";
import { cx } from "@/lib/cx";
import type { HomeUser } from "./HomeView";
import styles from "./home.module.css";

type Props = {
  user: HomeUser;
  catalogCount: number;
  templateCount: number;
  onCreate: () => void;
  creating: boolean;
};

export function Sidebar({ user, catalogCount, templateCount, onCreate, creating }: Props) {
  const nav = [
    { href: "#inicio", label: "Inicio", icon: <House size={17} />, active: true },
    { href: "#catalogos", label: "Mis catálogos", icon: <BookOpen size={17} />, badge: catalogCount },
    { href: "#plantillas", label: "Plantillas", icon: <LayoutTemplate size={17} />, badge: templateCount },
  ];
  return (
    <GlassPanel as="aside" strength="panel" radius={28} className={styles.sidebar}>
      <div className={styles.sbBrand}>
        <BrandMark size="s" />
      </div>
      <Button size="sm" fullWidth iconLeft={<Plus size={16} />} loading={creating} onClick={onCreate} className={styles.newButton}>
        Nuevo catálogo
      </Button>
      <nav aria-label="Secciones" className={styles.nav}>
        {nav.map((item) => (
          <a key={item.href} href={item.href} className={cx(styles.navItem, item.active && styles.navActive)} aria-current={item.active ? "page" : undefined}>
            {item.icon}
            <span className={styles.navLabel}>{item.label}</span>
            {item.badge !== undefined && <span className={styles.navBadge}>{item.badge}</span>}
          </a>
        ))}
      </nav>
      <div className={styles.userChip}>
        <Avatar name={user.name} src={user.avatarUrl} />
        <span className={styles.userText}>
          <span className={styles.userName}>{user.name}</span>
          <span className={styles.userEmail}>{user.email}</span>
        </span>
        <ThemeToggle size={32} />
      </div>
    </GlassPanel>
  );
}
