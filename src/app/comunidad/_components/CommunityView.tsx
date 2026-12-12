"use client";

import { ArrowUpDown, BookOpen, Sparkles, UserCheck, Users } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { CreatorCard } from "@/components/community/CreatorCard";
import styles from "@/components/community/community.module.css";
import { Alert } from "@/components/ui/Alert";
import { Button } from "@/components/ui/Button";
import { Menu } from "@/components/ui/Menu";
import { cx } from "@/lib/cx";
import { listCreatorsAction } from "@/lib/community/actions";
import { formatNumber } from "@/lib/community/profile";
import type { CommunityStats, Creator, CreatorFilter, CreatorPage, CreatorSort } from "@/lib/community/repo";
import { CreatorSearch } from "./CreatorSearch";
import { communityHref } from "./href";

type Props = {
  meId: string;
  stats: CommunityStats;
  initial: CreatorPage;
  query: string;
  filter: CreatorFilter;
  sort: CreatorSort;
};

const FILTERS: { value: CreatorFilter; label: string }[] = [
  { value: "todos", label: "Todos" },
  { value: "siguiendo", label: "Siguiendo" },
  { value: "populares", label: "Populares" },
  { value: "nuevos", label: "Nuevos" },
];

const SORTS: { value: CreatorSort; label: string; sub: string }[] = [
  { value: "publicados", label: "Más publicados", sub: "ordenados por catálogos publicados" },
  { value: "seguidores", label: "Más seguidores", sub: "ordenados por seguidores" },
  { value: "recientes", label: "Recién llegados", sub: "los últimos en unirse primero" },
  { value: "nombre", label: "Nombre (A–Z)", sub: "por nombre" },
];

const TITLES: Record<CreatorFilter, string> = {
  todos: "Todos los creadores",
  siguiendo: "A quién sigues",
  populares: "Populares",
  nuevos: "Nuevos este mes",
};

const EMPTY: Record<CreatorFilter, [string, string]> = {
  todos: ["Todavía no hay creadores", "Cuando alguien active su perfil público aparecerá aquí."],
  siguiendo: ["Aún no sigues a nadie", "Sigue a otros creadores para verlos aquí."],
  populares: ["Nadie tiene seguidores todavía", "Sé el primero en seguir a alguien."],
  nuevos: ["Nadie se unió este mes", "Vuelve pronto."],
};

export function CommunityView({ meId, stats, initial, query, filter, sort }: Props) {
  const router = useRouter();
  const [creators, setCreators] = useState<Creator[]>(initial.creators);
  const [error, setError] = useState("");
  const [loading, startLoading] = useTransition();
  const sortInfo = SORTS.find((s) => s.value === sort) ?? SORTS[0];
  const people = (n: number) => `${formatNumber(n)} ${n === 1 ? "persona" : "personas"}`;

  const loadMore = () =>
    startLoading(async () => {
      const result = await listCreatorsAction({ query, filter, sort, offset: creators.length });
      if (!result.ok) return setError(result.error);
      setCreators((list) => [...list, ...result.value.creators.filter((c) => !list.some((x) => x.id === c.id))]);
    });

  const statCards = [
    { icon: <Users size={17} />, value: stats.creators, label: "Creadores activos" },
    { icon: <BookOpen size={17} />, value: stats.publicCatalogs, label: "Catálogos públicos" },
    { icon: <Sparkles size={17} />, value: stats.newThisWeek, label: "Nuevos esta semana" },
    { icon: <UserCheck size={17} />, value: stats.follows, label: "Seguimientos" },
  ];

  const [emptyTitle, emptyText] = query ? [`Nadie coincide con «${query}»`, "Prueba con otro nombre o @usuario."] : EMPTY[filter];

  return (
    <>
      <header className={styles.topBar}>
        <div className={styles.heading}>
          <p className={styles.eyebrow}>Descubre quién publica con TUCAN</p>
          <h1 className={styles.title}>Comunidad</h1>
        </div>
        <CreatorSearch initialQuery={query} onSubmit={(q) => router.push(communityHref({ q, filtro: filter, orden: sort }))} />
      </header>

      {error && <Alert tone="error">{error}</Alert>}

      <section className={styles.stats} aria-label="La comunidad en cifras">
        {statCards.map((stat) => (
          <div key={stat.label} className={cx(styles.glass, styles.statCard)}>
            <span className={styles.statIcon} aria-hidden="true">
              {stat.icon}
            </span>
            <div>
              <p className={styles.statValue}>{formatNumber(stat.value)}</p>
              <p className={styles.statLabel}>{stat.label}</p>
            </div>
          </div>
        ))}
      </section>

      <section aria-labelledby="creadores" className={styles.group}>
        <div className={styles.sectionHead}>
          <div>
            <h2 id="creadores" className={styles.sectionTitle}>
              {query ? `Resultados para «${query}»` : TITLES[filter]}
            </h2>
            <p className={styles.sectionSub}>
              {people(initial.total)} · {sortInfo.sub}
              {query && (
                <>
                  {" · "}
                  <Link href={communityHref({ filtro: filter, orden: sort })} scroll={false} className={styles.muted} style={{ textDecoration: "underline" }}>
                    Quitar búsqueda
                  </Link>
                </>
              )}
            </p>
          </div>
          <nav className={styles.chips} aria-label="Filtrar creadores">
            {FILTERS.map((f) => (
              <Link
                key={f.value}
                href={communityHref({ q: query, filtro: f.value, orden: sort })}
                scroll={false}
                replace
                className={cx(styles.glass, styles.chip, filter === f.value && styles.chipActive)}
                aria-current={filter === f.value ? "page" : undefined}
              >
                {f.label}
              </Link>
            ))}
            <Menu
              label="Ordenar creadores"
              triggerClassName={cx(styles.glass, styles.chip, styles.sortTrigger)}
              trigger={
                <>
                  <ArrowUpDown size={14} className={styles.sortIcon} aria-hidden="true" />
                  {sortInfo.label}
                </>
              }
              items={SORTS.map((s) => ({
                label: s.label,
                onSelect: () => router.replace(communityHref({ q: query, filtro: filter, orden: s.value }), { scroll: false }),
              }))}
            />
          </nav>
        </div>

        {creators.length ? (
          <div className={styles.creatorGrid}>
            {creators.map((creator) => (
              <CreatorCard key={creator.id} creator={creator} isMe={creator.id === meId} onError={setError} />
            ))}
          </div>
        ) : (
          <div className={cx(styles.glass, styles.empty)}>
            <p className={styles.emptyTitle}>{emptyTitle}</p>
            <p className={styles.emptyText}>{emptyText}</p>
            {filter !== "todos" && !query && (
              <Link href="/comunidad" className={styles.muted} style={{ textDecoration: "underline" }}>
                Ver todos los creadores
              </Link>
            )}
          </div>
        )}

        {creators.length < initial.total && (
          <div className={styles.more}>
            <Button variant="secondary" size="sm" loading={loading} onClick={loadMore}>
              Cargar más
            </Button>
          </div>
        )}
      </section>
    </>
  );
}
