"use client";

import { Info, PenLine } from "lucide-react";
import { useState, type ReactNode } from "react";
import styles from "@/components/community/community.module.css";
import { FollowButton } from "@/components/community/FollowButton";
import { catalogDate, pages } from "@/components/community/format";
import { CrumbBar, OrderMenu, orderBy, ProfileTabs, ShareProfileButton, type CatalogOrder } from "@/components/community/ProfileBits";
import { ProfileCatalogCard } from "@/components/community/ProfileCatalogCard";
import { ProfileHero } from "@/components/community/ProfileHero";
import { Alert } from "@/components/ui/Alert";
import { ButtonLink } from "@/components/ui/Button";
import { cx } from "@/lib/cx";
import { joinedLabel, websiteLabel } from "@/lib/community/profile";
import type { PublicCatalog, PublicProfile } from "@/lib/community/repo";

type TabValue = "publicados" | "acerca";

export function PublicProfileView({ profile, catalogs }: { profile: PublicProfile; catalogs: PublicCatalog[] }) {
  const [tab, setTab] = useState<TabValue>("publicados");
  const [order, setOrder] = useState<CatalogOrder>("recientes");
  const [followers, setFollowers] = useState(profile.followers);
  const [error, setError] = useState("");

  type Row = { label: string; value: ReactNode };
  const about = ([
    profile.headline && { label: "A qué se dedica", value: profile.headline },
    profile.location && { label: "Ubicación", value: profile.location },
    profile.website && {
      label: "Sitio web",
      value: (
        <a href={profile.website} target="_blank" rel="noopener noreferrer nofollow">
          {websiteLabel(profile.website)}
        </a>
      ),
    },
    profile.email && { label: "Correo", value: <a href={`mailto:${profile.email}`}>{profile.email}</a> },
    profile.bio && { label: "Bio", value: profile.bio },
    { label: "En TUCAN", value: joinedLabel(profile.createdAt) },
  ] as (Row | false | "" | null)[]).filter((row): row is Row => !!row);

  return (
    <>
      <CrumbBar back="/comunidad" label="Comunidad" trail={profile.isMe ? "Así ven tu perfil" : `Perfil público de ${profile.name}`}>
        <ShareProfileButton username={profile.username} name={profile.name} />
      </CrumbBar>

      {profile.isMe && (
        <Alert tone="success">
          Estás viendo tu perfil como lo ven los demás.{!profile.isPublic && " Está oculto: solo tú puedes abrirlo."}
        </Alert>
      )}
      {error && <Alert tone="error">{error}</Alert>}

      <ProfileHero
        profile={{ ...profile, followers }}
        actions={
          profile.isMe ? (
            <ButtonLink href="/perfil" size="sm" iconLeft={<PenLine size={15} />}>
              Editar perfil
            </ButtonLink>
          ) : (
            <FollowButton
              userId={profile.id}
              name={profile.name}
              following={profile.isFollowing}
              onChange={(now) => setFollowers((n) => Math.max(0, n + (now ? 1 : -1)))}
              onError={setError}
            />
          )
        }
      />

      <div className={styles.tabsBar}>
        <ProfileTabs
          label="Secciones del perfil"
          value={tab}
          onChange={setTab}
          tabs={[
            { value: "publicados", label: `Publicados · ${catalogs.length}` },
            { value: "acerca", label: "Acerca de" },
          ]}
        />
        {tab === "publicados" && catalogs.length > 1 && (
          <div className={styles.tabsTools}>
            <span>Solo se muestran los catálogos publicados para todo el mundo</span>
            <OrderMenu value={order} onChange={setOrder} />
          </div>
        )}
      </div>

      {tab === "publicados" &&
        (catalogs.length ? (
          <div className={styles.catalogGrid}>
            {orderBy(catalogs, order).map((catalog) => (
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
          <div className={cx(styles.glass, styles.empty)}>
            <p className={styles.emptyTitle}>{profile.isMe ? "Aún no publicaste catálogos" : "Todavía no hay catálogos publicados"}</p>
            <p className={styles.emptyText}>{profile.isMe ? "Publica uno desde Inicio o el editor para que aparezca aquí." : "Síguelo para enterarte cuando publique."}</p>
          </div>
        ))}

      {tab === "acerca" && (
        <dl className={cx(styles.glass, styles.about)}>
          {about.map((row) => (
            <div key={row.label} className={styles.aboutRow}>
              <dt>{row.label}</dt>
              <dd>{row.value}</dd>
            </div>
          ))}
          {!profile.headline && !profile.bio && !profile.location && !profile.website && (
            <p className={styles.emptyText}>
              <Info size={13} aria-hidden="true" style={{ verticalAlign: "-2px", marginRight: 6 }} />
              {profile.isMe ? "Completa tu perfil para que otros sepan a qué te dedicas." : "Todavía no contó nada sobre sí."}
            </p>
          )}
        </dl>
      )}
    </>
  );
}
