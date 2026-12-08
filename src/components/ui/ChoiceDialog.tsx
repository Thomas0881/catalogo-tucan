"use client";

import { ChevronRight, X } from "lucide-react";
import { useEffect, useId, useRef, type ReactNode } from "react";
import { cx } from "@/lib/cx";
import styles from "./ChoiceDialog.module.css";

export interface Choice {
  title: string;
  detail?: string;
  icon: ReactNode;
  tone?: "danger";
  onSelect: () => void;
}

interface Props {
  open: boolean;
  onClose: () => void;
  eyebrow?: string;
  title: string;
  choices: Choice[];
}

// «¿Qué quieres borrar?» of the pen.dev «Diálogos» board: a list of options,
// each a row with an icon, a title and a detail. On the native <dialog>.
export function ChoiceDialog({ open, onClose, eyebrow, title, choices }: Props) {
  const ref = useRef<HTMLDialogElement>(null);
  const titleId = useId();

  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    if (open && !dialog.open) dialog.showModal();
    if (!open && dialog.open) dialog.close();
  }, [open]);

  return (
    <dialog
      ref={ref}
      className={styles.dialog}
      aria-labelledby={titleId}
      onCancel={(event) => {
        event.preventDefault();
        onClose();
      }}
      onClick={(event) => event.target === event.currentTarget && onClose()}
    >
      <div className={styles.panel}>
        <div className={styles.head}>
          <div>
            {eyebrow && <span className={styles.eyebrow}>{eyebrow}</span>}
            <h2 id={titleId} className={styles.title}>
              {title}
            </h2>
          </div>
          <button type="button" className={styles.close} onClick={onClose} aria-label="Cerrar">
            <X size={13} />
          </button>
        </div>
        <ul className={styles.list}>
          {choices.map((choice) => (
            <li key={choice.title}>
              <button type="button" className={cx(styles.choice, choice.tone === "danger" && styles.danger)} onClick={choice.onSelect}>
                <span className={styles.icon} aria-hidden="true">
                  {choice.icon}
                </span>
                <span className={styles.text}>
                  <span className={styles.choiceTitle}>{choice.title}</span>
                  {choice.detail && <span className={styles.detail}>{choice.detail}</span>}
                </span>
                <ChevronRight size={15} className={styles.chevron} aria-hidden="true" />
              </button>
            </li>
          ))}
        </ul>
      </div>
    </dialog>
  );
}
