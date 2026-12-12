"use client";

import { Calendar, Check, Copy, EyeOff, Globe, Mail } from "lucide-react";
import { useState, type ReactNode } from "react";
import { Avatar } from "@/components/ui/Avatar";
import { cx } from "@/lib/cx";
import { formatCount, joinedLabel, websiteLabel } from "@/lib/community/profile";
import type { PublicProfile } from "@/lib/community/repo";
import styles from "./community.module.css";

type Props = {
  profile: PublicProfile;
  /** Buttons under the stats (Seguir, Editar perfil…). */
  actions: ReactNode;
  /** Extra chips before the others (e.g. «Perfil público» on Mi perfil). */
  leadingChips?: ReactNode;
};

/** «Profile Hero» of Perfil público and Mi perfil. */
export function ProfileHero({ profile, actions, leadingChips }: Props) {
  const [copied, setCopied] = useState(false);
  const role = [`@${profile.username}`, profile.headline, profile.location].filter(Boolean).join(" · ");

  const copyEmail = async () => {
    if (!profile.email) return;
    try {
      await navigator.clipboard.writeText(profile.email);
      setCopied(true);
      setTimeout(() => setCopied(false), 1600);
    } catch {
      window.location.href = `mailto:${profile.email}`;
    }
  };

  const stats = [
    { label: "Publicados", value: profile.published },
    { label: profile.followers === 1 ? "Seguidor" : "Seguidores", value: profile.followers },
    { label: "Siguiendo", value: profile.following },
  ];

  return (
    <section className={cx(styles.glass, styles.hero)} aria-label={`Perfil de ${profile.name}`}>
      <Avatar name={profile.name} src={profile.avatarUrl} size={108} ring className={styles.heroAvatar} />
      <div className={styles.identity}>
        <div className={styles.nameRow}>
          <h1 className={styles.profileName}>{profile.name}</h1>
          {!profile.isPublic && (
            <span className={styles.badge}>
              <EyeOff size={10} aria-hidden="true" /> Oculto
            </span>
          )}
        </div>
        <p className={styles.role}>{role}</p>
        <div className={styles.profileChips}>
          {leadingChips}
          {profile.email && (
            <button type="button" className={cx(styles.profileChip, styles.chipStrong)} onClick={copyEmail} title="Copiar correo">
              <Mail size={13} aria-hidden="true" />
              <span>{profile.email}</span>
              {copied ? <Check size={13} aria-label="Copiado" /> : <Copy size={13} aria-hidden="true" />}
            </button>
          )}
          <span className={styles.profileChip}>
            <Calendar size={13} aria-hidden="true" />
            <span>{joinedLabel(profile.createdAt)}</span>
          </span>
          {profile.website && (
            <a href={profile.website} target="_blank" rel="noopener noreferrer nofollow" className={styles.profileChip}>
              <Globe size={13} aria-hidden="true" />
              <span>{websiteLabel(profile.website)}</span>
            </a>
          )}
        </div>
        {profile.bio && <p className={styles.bio}>{profile.bio}</p>}
      </div>
      <div className={styles.side}>
        <dl className={styles.profileStats}>
          {stats.map((stat) => (
            <div key={stat.label} className={styles.profileStat}>
              <dt className={styles.profileStatLabel}>{stat.label}</dt>
              <dd className={styles.profileStatValue}>{formatCount(stat.value)}</dd>
            </div>
          ))}
        </dl>
        <div className={styles.heroActions}>{actions}</div>
      </div>
    </section>
  );
}
