"use client";

import { LogOut, Search, UserPlus, Users, X } from "lucide-react";
import { useEffect, useState, useTransition } from "react";
import { Alert } from "@/components/ui/Alert";
import { Avatar } from "@/components/ui/Avatar";
import { Dialog } from "@/components/ui/Dialog";
import { addMemberAction, leaveCatalogAction, removeMemberAction, setMemberRoleAction } from "@/lib/catalog/actions";
import { findInvitees, ROLE_LABEL, type CatalogRole, type MemberRole, type Participant, type Person } from "@/lib/catalog/members";
import type { Db } from "@/lib/catalog/repo";
import styles from "./share.module.css";

type Props = {
  open: boolean;
  onClose: () => void;
  db: Db;
  catalogId: string;
  title: string;
  role: CatalogRole;
  participants: Participant[];
  onParticipants: (list: Participant[]) => void;
  /** After leaving the catalog. */
  onLeft: () => void;
};

const ROLE_HINT: Record<MemberRole, string> = { editor: "Edita y sube imágenes", viewer: "Solo ve la vista previa" };

/** «Compartir»: the owner invites people (with an account) as editors or
 * viewers; everyone sees who takes part, and a participant can leave. */
export function ShareDialog({ open, onClose, db, catalogId, title, role, participants, onParticipants, onLeft }: Props) {
  const owner = role === "owner";
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<{ term: string; people: Person[] } | null>(null);
  const [inviteRole, setInviteRole] = useState<MemberRole>("editor");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState<string | null>(null);
  const [, startTransition] = useTransition();
  const term = query.trim();

  // Debounced lookup of people to invite.
  useEffect(() => {
    if (!owner || term.length < 2) return;
    let stale = false;
    const timer = setTimeout(async () => {
      try {
        const people = await findInvitees(db, term);
        if (!stale) setResults({ term, people });
      } catch {
        if (!stale) setResults({ term, people: [] });
      }
    }, 200);
    return () => {
      stale = true;
      clearTimeout(timer);
    };
  }, [db, owner, term]);

  const run = (key: string, work: () => Promise<{ ok: true; value: Participant[] } | { ok: false; error: string }>, after?: () => void) => {
    setBusy(key);
    setError("");
    startTransition(async () => {
      const result = await work();
      setBusy(null);
      if (!result.ok) return setError(result.error);
      onParticipants(result.value);
      after?.();
    });
  };

  const invite = (person: Person) =>
    run(person.id, () => addMemberAction(catalogId, person.id, inviteRole), () => {
      setQuery("");
      setResults(null);
    });

  const leave = () => {
    setBusy("leave");
    setError("");
    startTransition(async () => {
      const result = await leaveCatalogAction(catalogId);
      setBusy(null);
      if (!result.ok) return setError(result.error);
      onLeft();
    });
  };

  const taken = new Set(participants.map((p) => p.id));
  const shown = term.length >= 2 && results?.term === term ? results.people : null;

  return (
    <Dialog
      open={open}
      onClose={onClose}
      title="Compartir catálogo"
      message={owner ? `Invita a personas con cuenta en TUCAN a «${title}».` : `Personas que participan en «${title}».`}
      icon={<Users size={24} />}
      confirmLabel="Listo"
      onConfirm={onClose}
      cancelLabel="Cerrar"
    >
      <div className={styles.body}>
        {error && <Alert tone="error">{error}</Alert>}

        {owner && (
          <div className={styles.invite}>
            <div className={styles.inviteRow}>
              <label className={styles.search}>
                <Search size={15} aria-hidden="true" />
                <span className="sr-only">Buscar personas</span>
                <input
                  type="search"
                  value={query}
                  onChange={(event) => setQuery(event.target.value)}
                  onKeyDown={(event) => event.key === "Enter" && event.preventDefault()}
                  placeholder="@usuario o correo exacto"
                  autoComplete="off"
                  maxLength={120}
                />
              </label>
              <select className={styles.select} value={inviteRole} onChange={(event) => setInviteRole(event.target.value as MemberRole)} aria-label="Rol de la invitación" title={ROLE_HINT[inviteRole]}>
                <option value="editor">Editor</option>
                <option value="viewer">Lector</option>
              </select>
            </div>
            {shown && (
              <ul className={styles.results} aria-label="Personas encontradas">
                {shown.map((person) => (
                  <li key={person.id} className={styles.person}>
                    <Avatar name={person.name} src={person.avatarUrl} size={32} />
                    <span className={styles.who}>
                      <strong>{person.name}</strong>
                      <span>@{person.username}</span>
                    </span>
                    {taken.has(person.id) ? (
                      <span className={styles.note}>Ya participa</span>
                    ) : (
                      <button type="button" className={styles.add} onClick={() => invite(person)} disabled={busy === person.id}>
                        <UserPlus size={14} aria-hidden="true" />
                        Invitar
                      </button>
                    )}
                  </li>
                ))}
                {!shown.length && <li className={styles.note}>Nadie coincide. Para un perfil oculto, escribe su correo completo o su @usuario exacto.</li>}
              </ul>
            )}
          </div>
        )}

        <ul className={styles.list} aria-label="Participantes">
          {participants.map((p) => (
            <li key={p.id} className={styles.person}>
              <Avatar name={p.name} src={p.avatarUrl} size={32} />
              <span className={styles.who}>
                <strong>
                  {p.name}
                  {p.isMe && " (tú)"}
                </strong>
                <span>@{p.username}</span>
              </span>
              {owner && p.role !== "owner" ? (
                <>
                  <select
                    className={styles.select}
                    value={p.role}
                    disabled={busy === p.id}
                    onChange={(event) => run(p.id, () => setMemberRoleAction(catalogId, p.id, event.target.value as MemberRole))}
                    aria-label={`Rol de ${p.name}`}
                  >
                    <option value="editor">Editor</option>
                    <option value="viewer">Lector</option>
                  </select>
                  <button type="button" className={styles.remove} onClick={() => run(p.id, () => removeMemberAction(catalogId, p.id))} disabled={busy === p.id} aria-label={`Quitar a ${p.name}`} title="Quitar">
                    <X size={14} />
                  </button>
                </>
              ) : (
                <span className={styles.role}>{ROLE_LABEL[p.role]}</span>
              )}
            </li>
          ))}
        </ul>

        {!owner && (
          <button type="button" className={styles.leave} onClick={leave} disabled={busy === "leave"}>
            <LogOut size={14} aria-hidden="true" />
            Salir del catálogo
          </button>
        )}
      </div>
    </Dialog>
  );
}
