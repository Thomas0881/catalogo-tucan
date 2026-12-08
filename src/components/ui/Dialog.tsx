"use client";

import { useEffect, useId, useRef, type FormEvent, type ReactNode } from "react";
import { cx } from "@/lib/cx";
import { Button } from "./Button";
import styles from "./Dialog.module.css";

type Props = {
  open: boolean;
  onClose: () => void;
  title: string;
  message?: ReactNode;
  /** Shown in the rounded square on top. */
  icon?: ReactNode;
  tone?: "accent" | "danger";
  /** Extra content between the message and the buttons (fields, notes). */
  children?: ReactNode;
  confirmLabel: string;
  confirmIcon?: ReactNode;
  /** The dialog is a form: Enter submits. Close it from here when done. */
  onConfirm: () => void;
  loading?: boolean;
  cancelLabel?: string;
};

// Modal of the pen.dev "Diálogos" board, on the native <dialog> element
// (focus trap, Escape and top layer for free).
export function Dialog({
  open,
  onClose,
  title,
  message,
  icon,
  tone = "accent",
  children,
  confirmLabel,
  confirmIcon,
  onConfirm,
  loading,
  cancelLabel = "Cancelar",
}: Props) {
  const ref = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  const messageId = useId();

  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    if (open && !dialog.open) dialog.showModal();
    if (!open && dialog.open) dialog.close();
  }, [open]);

  function submit(event: FormEvent) {
    event.preventDefault();
    if (!loading) onConfirm();
  }

  return (
    <dialog
      ref={ref}
      className={styles.dialog}
      aria-labelledby={titleId}
      aria-describedby={message ? messageId : undefined}
      onCancel={(event) => {
        event.preventDefault();
        if (!loading) onClose();
      }}
      onClick={(event) => {
        if (event.target === event.currentTarget && !loading) onClose();
      }}
    >
      <form className={styles.panel} onSubmit={submit}>
        {icon && <span className={cx(styles.icon, styles[tone])} aria-hidden="true">{icon}</span>}
        <h2 id={titleId} className={styles.title}>{title}</h2>
        {message && <p id={messageId} className={styles.message}>{message}</p>}
        {children && <div className={styles.body}>{children}</div>}
        <div className={styles.buttons}>
          <Button type="submit" size="sm" fullWidth loading={loading} iconLeft={confirmIcon} className={tone === "danger" ? styles.danger : undefined}>
            {confirmLabel}
          </Button>
          <Button size="sm" variant="ghost" fullWidth className={styles.cancel} onClick={onClose} disabled={loading}>
            {cancelLabel}
          </Button>
        </div>
      </form>
    </dialog>
  );
}
