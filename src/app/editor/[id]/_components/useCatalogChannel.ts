"use client";

import type { RealtimeChannel } from "@supabase/supabase-js";
import { useCallback, useEffect, useRef, useState } from "react";
import type { Person } from "@/lib/catalog/members";
import type { Db } from "@/lib/catalog/repo";

type Presence = Person & { at: number };
type SavedMessage = { version: number; by: string; name: string };

/**
 * Private Realtime channel «catalog:{id}» (RLS: only its participants):
 * presence shows who else has the editor open, and a «saved» broadcast tells
 * the others that the content changed so they can load it.
 */
export function useCatalogChannel(db: Db, catalogId: string, me: Person, onSaved: (message: SavedMessage) => void) {
  const [online, setOnline] = useState<Person[]>([]);
  const channel = useRef<RealtimeChannel | null>(null);
  const onSavedRef = useRef(onSaved);
  useEffect(() => {
    onSavedRef.current = onSaved;
  }, [onSaved]);

  const { id, name, username, avatarUrl } = me;
  useEffect(() => {
    let closed = false;
    let current: RealtimeChannel | null = null;
    (async () => {
      await db.realtime.setAuth();
      if (closed) return;
      current = db.channel(`catalog:${catalogId}`, { config: { private: true, presence: { key: id } } });
      channel.current = current;
      current
        .on("presence", { event: "sync" }, () => {
          const state = current?.presenceState<Presence>() ?? {};
          const people = new Map<string, Person>();
          for (const entries of Object.values(state)) {
            for (const p of entries) if (p.id !== id && !people.has(p.id)) people.set(p.id, { id: p.id, name: p.name, username: p.username, avatarUrl: p.avatarUrl });
          }
          setOnline([...people.values()]);
        })
        .on("broadcast", { event: "saved" }, ({ payload }) => {
          const message = payload as SavedMessage;
          if (message.by !== id) onSavedRef.current(message);
        })
        .subscribe(async (status) => {
          if (status === "SUBSCRIBED") await current?.track({ id, name, username, avatarUrl, at: Date.now() } satisfies Presence);
        });
    })().catch((error) => console.warn("[editor] realtime unavailable", error));
    return () => {
      closed = true;
      channel.current = null;
      if (current) void db.removeChannel(current);
    };
  }, [db, catalogId, id, name, username, avatarUrl]);

  /** Tells the others that `version` is saved. */
  const announceSaved = useCallback(
    (version: number) => {
      void channel.current?.send({ type: "broadcast", event: "saved", payload: { version, by: id, name } satisfies SavedMessage });
    },
    [id, name],
  );

  return { online, announceSaved };
}
