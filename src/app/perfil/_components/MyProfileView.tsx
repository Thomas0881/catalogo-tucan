"use client";

import { ArrowRight, Eye, EyeOff, Globe, PenLine, Sparkles } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import styles from "@/components/community/community.module.css";
import { EditProfileDialog } from "@/components/community/EditProfileDialog";
import { catalogDate, pages } from "@/components/community/format";
import { CrumbBar, OrderMenu, orderBy, ProfileTabs, ShareProfileButton, type CatalogOrder } from "@/components/community/ProfileBits";
import { ProfileCatalogCard } from "@/components/community/ProfileCatalogCard";
import { ProfileHero } from "@/components/community/ProfileHero";
import { Button } from "@/components/ui/Button";
import type { CatalogSummary } from "@/lib/catalog/repo";
import { cx } from "@/lib/cx";
import { formatAgo } from "@/app/inicio/_components/format";
import { listJoin, profileCompletion } from "@/lib/community/profile";
import type { OwnProfile, PublicCatalog, PublicProfile } from "@/lib/community/repo";

type TabValue = "publicados" | "borradores";

type Props = {
  profile: PublicProfile;
  own: OwnProfile;
  published: PublicCatalog[];
  drafts: CatalogSummary[];
};

export function MyProfileView({ profile, own, published, drafts }: Props) {
  const router = useRouter();
  const [tab, setTab] = useState<TabValue>("publicados");
  const [order, setOrder] = useState<CatalogOrder>("recientes");
  const [editing, setEditing] = useState(false);
  const completion = profileCompletion(own);

  const onSaved = (username: string) => {
    setEditing(false);
    if (username !== own.username) router.replace("/perfil");
    router.refresh();
  };

  const empty = (title: string, text: string) => (
    <div className={cx(styles.glass, styles.empty)}>
      <p className={styles.emptyTitle}>{title}</p>
      <p className={styles.emptyText}>{text}</p>
    </div>
  );

  return (
    <>
      <CrumbBar back="/inicio" label="Inicio" trail="Mi perfil">
        <Link href={`/u/${profile.username}`} className={cx(styles.glass, styles.chip)}>
          <Eye size={14} aria-hidden="true" />
          Ver como visitante
        </Link>
        <ShareProfileButton username={profile.username} name={profile.name} />
      </CrumbBar>

      <ProfileHero
        profile={profile}
        leadingChips={
          <button type="button" className={cx(styles.profileChip, styles.chipStrong)} onClick={() => setEditing(true)} title="Cambiar en Editar perfil">
            {profile.isPublic ? <Globe size={13} aria-hidden="true" /> : <EyeOff size={13} aria-hidden="true" />}
            <span>{profile.isPublic ? "Perfil público" : "Perfil oculto"}</span>
          </button>
        }
        actions={
          <Button size="sm" iconLeft={<PenLine size={15} />} onClick={() => setEditing(true)}>
            Editar perfil
          </Button>
        }
      />

      {completion.percent < 100 && (
        <section className={cx(styles.glass, styles.banner)} aria-label="Completa tu perfil">
          <span className={styles.bannerIcon} aria-hidden="true">
            <Sparkles size={18} />
          </span>
          <div className={styles.bannerText}>
            <p className={styles.bannerTitle}>Tu perfil está al {completion.percent}%</p>
            <p className={styles.bannerSub}>Añade {listJoin(completion.missing.map((m) => m.label))} para que te encuentren más fácil en la comunidad.</p>
          </div>
          <div className={styles.progress} role="progressbar" aria-valuenow={completion.percent} aria-valuemin={0} aria-valuemax={100} aria-label="Perfil completo">
            <div className={styles.progressFill} style={{ width: `${completion.percent}%` }} />
          </div>
          <Button size="sm" variant="secondary" iconRight={<ArrowRight size={14} />} onClick={() => setEditing(true)}>
            Completar perfil
          </Button>
        </section>
      )}

      <div className={styles.tabsBar}>
        <ProfileTabs
          label="Mis catálogos"
          value={tab}
          onChange={setTab}
          tabs={[
            { value: "publicados", label: `Publicados · ${published.length}` },
            { value: "borradores", label: `Borradores · ${drafts.length}` },
          ]}
        />
        <div className={styles.tabsTools}>
          <span>{tab === "publicados" ? "Visibles para todo el mundo" : "Los borradores solo son visibles para ti"}</span>
          <OrderMenu value={order} onChange={setOrder} />
        </div>
      </div>

      {tab === "publicados" &&
        (published.length ? (
          <div className={styles.catalogGrid}>
            {orderBy(published, order).map((catalog) => (
              <ProfileCatalogCard
                key={catalog.id}
                title={catalog.title}
                href={`/c/${catalog.slug}`}
                coverUrl={catalog.coverUrl}
                stats={catalog.stats}
                meta={[catalog.publishedAt && `Publicado ${catalogDate(catalog.publishedAt)}`, pages(catalog.stats.pages)].filter(Boolean).join(" · ")}
              />
            ))}
          </div>
        ) : (
          empty("Aún no publicaste catálogos", "Publica uno desde Inicio o el editor y aparecerá en tu perfil.")
        ))}

      {tab === "borradores" &&
        (drafts.length ? (
          <div className={styles.catalogGrid}>
            {orderBy(drafts, order).map((catalog) => (
              <ProfileCatalogCard
                key={catalog.id}
                draft
                title={catalog.title}
                href={`/editor/${catalog.id}`}
                coverUrl={catalog.coverUrl}
                stats={catalog.stats}
                meta={`Editado ${formatAgo(catalog.updatedAt)} · ${pages(catalog.stats.pages)}`}
              />
            ))}
          </div>
        ) : (
          empty("No tienes borradores", "Todo lo que creaste ya está publicado.")
        ))}

      <EditProfileDialog open={editing} onClose={() => setEditing(false)} profile={own} onSaved={onSaved} />
    </>
  );
}
