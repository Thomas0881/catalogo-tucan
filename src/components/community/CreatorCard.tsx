"use client";

import { ArrowRight, Mail, MapPin } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { Avatar } from "@/components/ui/Avatar";
import { cx } from "@/lib/cx";
import { formatCount } from "@/lib/community/profile";
import type { Creator } from "@/lib/community/repo";
import { FollowButton } from "./FollowButton";
import styles from "./community.module.css";

/** «Creator» card of Comunidad: avatar, @user, contact, counts and actions. */
export function CreatorCard({ creator, isMe, onError }: { creator: Creator; isMe: boolean; onError: (message: string) => void }) {
  const [followers, setFollowers] = useState(creator.followers);
  const contact = creator.email ? { icon: <Mail size={12} />, text: creator.email } : creator.location ? { icon: <MapPin size={12} />, text: creator.location } : null;

  return (
    <article className={cx(styles.glass, styles.creatorCard)}>
      <Avatar name={creator.name} src={creator.avatarUrl} size={64} />
      <div className={styles.creatorIdentity}>
        <h3 className={styles.creatorName}>{creator.name}</h3>
        <p className={styles.creatorHandle}>
          @{creator.username}
          {creator.headline && ` · ${creator.headline}`}
        </p>
      </div>
      {contact && (
        <p className={styles.pill}>
          {contact.icon}
          <span>{contact.text}</span>
        </p>
      )}
      <div className={styles.creatorStats}>
        <div className={styles.miniStat}>
          <span className={styles.miniValue}>{formatCount(creator.published)}</span>
          <span className={styles.miniLabel}>{creator.published === 1 ? "catálogo" : "catálogos"}</span>
        </div>
        <span className={styles.divider} aria-hidden="true" />
        <div className={styles.miniStat}>
          <span className={styles.miniValue}>{formatCount(followers)}</span>
          <span className={styles.miniLabel}>{followers === 1 ? "seguidor" : "seguidores"}</span>
        </div>
      </div>
      <div className={styles.cardActions}>
        <Link href={`/u/${creator.username}`} className={styles.cardLink}>
          {isMe ? "Tu perfil" : "Ver perfil"}
          <ArrowRight size={14} />
        </Link>
        {!isMe && (
          <FollowButton
            look="icon"
            userId={creator.id}
            name={creator.name}
            following={creator.isFollowing}
            onChange={(now) => setFollowers((n) => Math.max(0, n + (now ? 1 : -1)))}
            onError={onError}
          />
        )}
      </div>
    </article>
  );
}
