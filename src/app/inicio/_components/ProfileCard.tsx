import { LogOut } from "lucide-react";
import { signOut } from "@/app/(auth)/actions";
import { Avatar } from "@/components/ui/Avatar";
import { Button } from "@/components/ui/Button";
import { GlassPanel } from "@/components/ui/GlassPanel";
import type { CatalogSummary } from "@/lib/catalog/repo";
import type { HomeUser } from "./HomeView";
import styles from "./home.module.css";

export function ProfileCard({ user, catalogs }: { user: HomeUser; catalogs: CatalogSummary[] }) {
  const stats = [
    { label: "Catálogos", value: catalogs.length },
    {
      label: "Páginas",
      value: catalogs.reduce((sum, c) => sum + c.stats.pages, 0),
    },
    { label: "Publicados", value: catalogs.filter((c) => c.published).length },
  ];
  return (
    <GlassPanel as="section" strength="panel" radius={28} className={styles.profileCard} aria-label="Tu cuenta">
      <div className={styles.profileHead}>
        <Avatar name={user.name} src={user.avatarUrl} size={56} ring />
        <div className={styles.profileText}>
          <p className={styles.profileName}>{user.name}</p>
          <p className={styles.profileEmail}>{user.email}</p>
        </div>
      </div>
      <dl className={styles.profileStats}>
        {stats.map((stat) => (
          <div key={stat.label} className={styles.stat}>
            <dt className={styles.statLabel}>{stat.label}</dt>
            <dd className={styles.statValue}>{stat.value.toLocaleString("es")}</dd>
          </div>
        ))}
      </dl>
      <form action={signOut}>
        <Button type="submit" size="sm" variant="secondary" fullWidth iconLeft={<LogOut size={15} />}>
          Cerrar sesión
        </Button>
      </form>
    </GlassPanel>
  );
}
