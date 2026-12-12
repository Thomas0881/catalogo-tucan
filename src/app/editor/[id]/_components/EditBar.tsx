"use client";

import { Check, Download, Ellipsis, PanelLeft, PencilLine, Redo2, Undo2, Users } from "lucide-react";
import { ThemeToggle } from "@/components/theme/ThemeToggle";
import { Avatar } from "@/components/ui/Avatar";
import type { Person } from "@/lib/catalog/members";
import { Menu, type MenuItem } from "@/components/ui/Menu";
import { cx } from "@/lib/cx";
import type { SaveStatus } from "./useEditorState";
import styles from "./editor.module.css";
import share from "./share.module.css";

const STATUS_TEXT: Record<SaveStatus, string> = { saved: "Guardado", saving: "Guardando…", error: "Sin guardar · Reintentar", conflict: "Sin guardar · Conflicto" };
const MAX_FACES = 3;

interface Props {
  sectionLabel: string;
  sectionTitle: string;
  onSection?: () => void;
  status: SaveStatus;
  savedAt: Date | null;
  onRetry: () => void;
  canUndo: boolean;
  canRedo: boolean;
  onUndo: () => void;
  onRedo: () => void;
  onDone: () => void;
  onDownload: () => void;
  moreItems: MenuItem[];
  panelOpen: boolean;
  onTogglePanel: () => void;
  /** Other people with the editor open right now. */
  online: Person[];
  /** Participants besides the owner (for the button's count). */
  sharedWith: number;
  onShare: () => void;
}

/** «Editbar» of the .pen: done, section, save state, undo/redo and more. */
export function EditBar(props: Props) {
  const { status, savedAt } = props;
  const savedTitle = savedAt ? `Guardado a las ${savedAt.toLocaleTimeString("es", { hour: "2-digit", minute: "2-digit" })}` : "Todo guardado";

  return (
    <header className={cx(styles.editbar, styles.glass)}>
      <button type="button" className={cx(styles.barButton, styles.done)} onClick={props.onDone} title="Guardar y salir (⌘E)">
        <Check size={14} /> <span className={styles.barLabel}>Listo</span>
      </button>
      <button
        type="button"
        className={cx(styles.barButton, styles.panelToggle)}
        onClick={props.onTogglePanel}
        aria-expanded={props.panelOpen}
        aria-label="Distribución de la página"
      >
        <PanelLeft size={15} />
      </button>
      <button type="button" className={cx(styles.barButton, styles.sectionPill)} onClick={props.onSection} disabled={!props.onSection} title="Editar sección">
        <strong>{props.sectionLabel}</strong>
        {props.sectionTitle && props.sectionTitle !== props.sectionLabel && <span className={styles.sectionName}>{props.sectionTitle}</span>}
        <PencilLine size={13} className={styles.muted} />
      </button>
      {status === "error" ? (
        <button type="button" className={cx(styles.barButton, styles.status, styles.statusError)} onClick={props.onRetry}>
          <span className={styles.statusDot} /> {STATUS_TEXT.error}
        </button>
      ) : status === "conflict" ? (
        <span className={cx(styles.barButton, styles.status, styles.statusError)} role="status">
          <span className={styles.statusDot} /> {STATUS_TEXT.conflict}
        </span>
      ) : (
        <span className={cx(styles.barButton, styles.status, status === "saving" && styles.statusSaving)} role="status" title={status === "saved" ? savedTitle : undefined}>
          <span className={styles.statusDot} /> {STATUS_TEXT[status]}
        </span>
      )}
      <button type="button" className={cx(styles.barButton, styles.iconOnly)} onClick={props.onUndo} disabled={!props.canUndo} aria-label="Deshacer" title="Deshacer (⌘Z)">
        <Undo2 size={15} />
      </button>
      <button type="button" className={cx(styles.barButton, styles.iconOnly, styles.notOnPhone)} onClick={props.onRedo} disabled={!props.canRedo} aria-label="Rehacer" title="Rehacer (⌘⇧Z)">
        <Redo2 size={15} />
      </button>
      {props.online.length > 0 && (
        <span className={share.people} aria-label={`También editando: ${props.online.map((p) => p.name).join(", ")}`} role="status">
          {props.online.slice(0, MAX_FACES).map((p) => (
            <span key={p.id} title={`${p.name} está editando`} className={share.face}>
              <Avatar name={p.name} src={p.avatarUrl} size={28} />
            </span>
          ))}
          {props.online.length > MAX_FACES && <span className={share.more}>+{props.online.length - MAX_FACES}</span>}
        </span>
      )}
      <button type="button" className={styles.barButton} onClick={props.onShare} aria-label="Compartir" title="Invitar participantes">
        <Users size={15} /> <span className={styles.barLabel}>Compartir{props.sharedWith ? ` · ${props.sharedWith}` : ""}</span>
      </button>
      <button type="button" className={cx(styles.barButton, styles.notOnPhone)} onClick={props.onDownload} aria-label="Descargar" title="Descargar el visor en un ZIP">
        <Download size={15} /> <span className={styles.barLabel}>Descargar</span>
      </button>
      <ThemeToggle size={32} className={styles.notOnPhone} />
      <Menu label="Más opciones" trigger={<Ellipsis size={15} />} items={props.moreItems} className={styles.more} />
    </header>
  );
}
