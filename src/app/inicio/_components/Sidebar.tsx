import { BookOpen, House, LayoutTemplate, Plus, Share2, Users } from "lucide-react";
import Link from "next/link";
import { BrandMark } from "@/components/brand/BrandMark";
import { ThemeToggle } from "@/components/theme/ThemeToggle";
import { Avatar } from "@/components/ui/Avatar";
import { Button } from "@/components/ui/Button";
import { GlassPanel } from "@/components/ui/GlassPanel";
import { cx } from "@/lib/cx";
import type { HomeUser } from "./HomeView";
import styles from "./home.module.css";
import { SectionLink, type HomeSection } from "./sections";

/** Where the user is: a section of Inicio or another app page. */
export type AppSection = HomeSection | "comunidad" | "perfil";

type Props = {
  user: HomeUser;
  catalogCount: number;
  templateCount: number;
  sharedCount: number;
  onCreate: () => void;
  creating: boolean;
  section: AppSection;
};

export function Sidebar({ user, catalogCount, templateCount, sharedCount, onCreate, creating, section }: Props) {
  const nav: {
    id: HomeSection;
    label: string;
    icon: React.ReactNode;
    badge?: number;
  }[] = [
    { id: "inicio", label: "Inicio", icon: <House size={17} /> },
    {
      id: "catalogos",
      label: "Mis catálogos",
      icon: <BookOpen size={17} />,
      badge: catalogCount,
    },
    {
      id: "plantillas",
      label: "Plantillas",
      icon: <LayoutTemplate size={17} />,
      badge: templateCount,
    },
    {
      id: "compartidos",
      label: "Compartidos",
      icon: <Share2 size={17} />,
      badge: sharedCount,
    },
  ];
  const current = (id: AppSection) => (section === id ? "page" : undefined);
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
          <SectionLink key={item.id} section={item.id} className={cx(styles.navItem, section === item.id && styles.navActive)} aria-current={current(item.id)}>
            {item.icon}
            <span className={styles.navLabel}>{item.label}</span>
            {item.badge !== undefined && <span className={styles.navBadge}>{item.badge}</span>}
          </SectionLink>
        ))}
        <Link href="/comunidad" className={cx(styles.navItem, section === "comunidad" && styles.navActive)} aria-current={current("comunidad")}>
          <Users size={17} />
          <span className={styles.navLabel}>Comunidad</span>
        </Link>
      </nav>
      <div className={cx(styles.userChip, section === "perfil" && styles.userChipActive)}>
        <Link href="/perfil" className={styles.userLink} aria-current={current("perfil")} title="Mi perfil">
          <Avatar name={user.name} src={user.avatarUrl} />
          <span className={styles.userText}>
            <span className={styles.userName}>{user.name}</span>
            <span className={styles.userEmail}>{user.username ? `@${user.username}` : user.email}</span>
          </span>
        </Link>
        <ThemeToggle size={32} />
      </div>
    </GlassPanel>
  );
}
