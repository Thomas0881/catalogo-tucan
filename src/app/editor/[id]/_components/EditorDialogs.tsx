"use client";

import { ArrowLeft, ArrowLeftRight, ArrowRight, BookX, FileMinus, Layers, PenLine, Plus, Trash2, X } from "lucide-react";
import { useEffect, useState, type ReactNode } from "react";
import { LayoutThumb } from "@/components/catalog/LayoutThumb";
import { ChoiceDialog, type Choice } from "@/components/ui/ChoiceDialog";
import { Dialog } from "@/components/ui/Dialog";
import { TextField } from "@/components/ui/TextField";
import { cx } from "@/lib/cx";
import * as edit from "@/lib/catalog/edit";
import type { Slide } from "@/lib/catalog/render";
import type { CatalogData, Layout } from "@/lib/catalog/types";
import styles from "./editor.module.css";

export type DialogState =
  | null
  | { kind: "newSection"; index: number }
  | { kind: "section" }
  | { kind: "delete" }
  | { kind: "rename" }
  | { kind: "confirm"; title: string; message: string; label: string; run: () => void };

interface Props {
  dialog: DialogState;
  onClose: () => void;
  data: CatalogData;
  slide: Slide | undefined;
  catalogTitle: string;
  onRename: (title: string) => Promise<void>;
  update: (change: (data: CatalogData) => CatalogData, key?: string) => void;
  onCreated: (sectionId: string, pageId?: string) => void;
  onCleared: () => void;
}

const FIRST_LAYOUT: Record<number, Layout> = { 1: "single", 2: "columns", 3: "feature-left", 4: "grid" };

export function EditorDialogs({ dialog, onClose, data, slide, catalogTitle, onRename, update, onCreated, onCleared }: Props) {
  const [confirm, setConfirm] = useState<Extract<DialogState, { kind: "confirm" }> | null>(null);
  const section = slide?.section;
  const sectionIndex = slide?.sectionIndex ?? 0;
  const name = section ? edit.sectionLabel(sectionIndex) : "";

  const ask = (next: Extract<DialogState, { kind: "confirm" }>) => {
    onClose();
    setConfirm(next);
  };

  const deleteSection = () =>
    section &&
    ask({
      kind: "confirm",
      title: `¿Borrar ${name}?`,
      message: `Se eliminarán ${section.pages.length === 1 ? "su página" : "sus 2 páginas"} con sus imágenes. Puedes deshacerlo con ⌘Z.`,
      label: "Borrar sección",
      run: () => {
        update((d) => edit.deleteSection(d, section.id));
        onCleared();
      },
    });

  const deleteChoices: Choice[] = [
    ...(section && section.pages.length > 1
      ? section.pages.map((page, i) => ({
          title: `Borrar página ${i === 0 ? "izquierda" : "derecha"}`,
          detail: "La sección queda con una sola página.",
          icon: <FileMinus size={16} />,
          onSelect: () =>
            ask({
              kind: "confirm",
              title: `¿Borrar la página ${i === 0 ? "izquierda" : "derecha"}?`,
              message: "Se eliminará la página con sus imágenes. Puedes deshacerlo con ⌘Z.",
              label: "Borrar página",
              run: () => {
                update((d) => edit.deletePage(d, page.id));
                onCleared();
              },
            }),
        }))
      : []),
    ...(section
      ? [
          {
            title: "Borrar sección completa",
            detail: `Elimina ${section.pages.length === 1 ? "su página" : "sus 2 páginas"} y sus imágenes.`,
            icon: <Layers size={16} />,
            onSelect: deleteSection,
          },
        ]
      : []),
    {
      title: "Borrar todo el catálogo",
      detail: `Quita las ${data.sections.length} secciones para empezar de cero.`,
      icon: <BookX size={16} />,
      tone: "danger",
      onSelect: () =>
        ask({
          kind: "confirm",
          title: "¿Borrar todo el catálogo?",
          message: `Se quitarán las ${data.sections.length} secciones con sus páginas e imágenes. Puedes deshacerlo con ⌘Z mientras sigas aquí.`,
          label: "Borrar todo",
          run: () => {
            update(edit.clearCatalog);
            onCleared();
          },
        }),
    },
  ];

  return (
    <>
      {dialog?.kind === "newSection" && (
        <NewSectionPanel
          key={dialog.index}
          after={dialog.index > 0 ? edit.sectionLabel(dialog.index - 1) : null}
          onClose={onClose}
          onCreate={(pages, layout) => {
            const result = edit.addSection(data, dialog.index, { pages, layout });
            update(() => result.data);
            onCreated(result.section.id, result.section.pages[0].id);
            onClose();
          }}
        />
      )}

      {dialog?.kind === "section" && section && (
        <SidePanel eyebrow={name} title="Sección" onClose={onClose}>
          <label className={styles.field}>
            <span>Título</span>
            <input
              autoFocus
              value={section.title}
              placeholder="Ej. Cuidado de la piel"
              maxLength={120}
              onChange={(e) => update((d) => edit.renameSection(d, section.id, e.target.value), `section:${section.id}:title`)}
            />
          </label>
          <span className={styles.eyebrow}>Páginas · {section.pages.length} de 2</span>
          {section.pages.length < 2 ? (
            <div className={styles.twoButtons}>
              <button type="button" className={styles.softButton} onClick={() => update((d) => edit.addPage(d, section.id, "left"))}>
                <Plus size={14} /> A la izquierda
              </button>
              <button type="button" className={styles.softButton} onClick={() => update((d) => edit.addPage(d, section.id, "right"))}>
                <Plus size={14} /> A la derecha
              </button>
            </div>
          ) : (
            <button type="button" className={styles.softButton} onClick={() => update((d) => edit.swapPages(d, section.id))}>
              <ArrowLeftRight size={14} /> Intercambiar izquierda y derecha
            </button>
          )}
          <span className={styles.eyebrow}>Orden</span>
          <div className={styles.twoButtons}>
            <button type="button" className={styles.softButton} disabled={sectionIndex === 0} onClick={() => update((d) => edit.moveSection(d, section.id, sectionIndex - 1))}>
              <ArrowLeft size={14} /> Antes
            </button>
            <button
              type="button"
              className={styles.softButton}
              disabled={sectionIndex === data.sections.length - 1}
              onClick={() => update((d) => edit.moveSection(d, section.id, sectionIndex + 1))}
            >
              Después <ArrowRight size={14} />
            </button>
          </div>
          <button type="button" className={cx(styles.softButton, styles.dangerButton)} onClick={deleteSection}>
            <Trash2 size={14} /> Borrar sección
          </button>
        </SidePanel>
      )}

      <ChoiceDialog
        open={dialog?.kind === "delete"}
        onClose={onClose}
        eyebrow={section ? `${name}${section.title ? ` · ${section.title}` : ""}` : undefined}
        title="¿Qué quieres borrar?"
        choices={deleteChoices}
      />

      <Dialog
        open={Boolean(confirm)}
        onClose={() => setConfirm(null)}
        tone="danger"
        icon={<Trash2 size={22} />}
        title={confirm?.title ?? ""}
        message={confirm?.message}
        confirmLabel={confirm?.label ?? "Borrar"}
        confirmIcon={<Trash2 size={15} />}
        onConfirm={() => {
          confirm?.run();
          setConfirm(null);
        }}
      />

      <RenameDialog open={dialog?.kind === "rename"} title={catalogTitle} onClose={onClose} onRename={onRename} />
    </>
  );
}

function RenameDialog({ open, title, onClose, onRename }: { open: boolean; title: string; onClose: () => void; onRename: (title: string) => Promise<void> }) {
  const [value, setValue] = useState(title);
  const [saving, setSaving] = useState(false);
  useEffect(() => {
    if (open) setValue(title); // eslint-disable-line react-hooks/set-state-in-effect -- reset the field on open
  }, [open, title]);
  return (
    <Dialog
      open={open}
      onClose={onClose}
      icon={<PenLine size={22} />}
      title="Renombrar catálogo"
      confirmLabel="Guardar"
      loading={saving}
      onConfirm={async () => {
        if (!value.trim()) return;
        setSaving(true);
        await onRename(value.trim());
        setSaving(false);
      }}
    >
      <TextField label="Nombre" value={value} onChange={(e) => setValue(e.target.value)} maxLength={120} autoFocus required />
    </Dialog>
  );
}

function SidePanel({ eyebrow, title, onClose, children }: { eyebrow: string; title: string; onClose: () => void; children: ReactNode }) {
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => event.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);
  return (
    <aside className={cx(styles.sidePanel, styles.glass)} aria-label={title}>
      <div className={styles.sideHead}>
        <div>
          <span className={styles.eyebrow}>{eyebrow}</span>
          <h2 className={styles.panelTitle}>{title}</h2>
        </div>
        <button type="button" className={styles.closeSoft} onClick={onClose} aria-label="Cerrar">
          <X size={13} />
        </button>
      </div>
      {children}
    </aside>
  );
}

/** «Popover Nueva sección» of the .pen. */
function NewSectionPanel({ after, onClose, onCreate }: { after: string | null; onClose: () => void; onCreate: (pages: 1 | 2, layout: Layout) => void }) {
  const [pages, setPages] = useState<1 | 2>(2);
  const [count, setCount] = useState(1);
  const layout = FIRST_LAYOUT[count];
  return (
    <SidePanel eyebrow={after ? `Después de ${after}` : "Al principio"} title="Nueva sección" onClose={onClose}>
      <span className={styles.eyebrow}>Páginas</span>
      <div className={styles.choiceRow} role="radiogroup" aria-label="Páginas">
        {([1, 2] as const).map((n) => (
          <button key={n} type="button" role="radio" aria-checked={pages === n} className={cx(styles.variant, pages === n && styles.variantActive)} onClick={() => setPages(n)}>
            <span className={styles.miniRow}>
              {Array.from({ length: n }, (_, i) => (
                <LayoutThumb key={i} layout="single" className={styles.npMini} />
              ))}
            </span>
            <span className={styles.variantLabel}>{n === 1 ? "Una página" : "Doble página"}</span>
          </button>
        ))}
      </div>
      <span className={styles.eyebrow}>Imágenes por página</span>
      <div className={styles.choiceRow} role="radiogroup" aria-label="Imágenes por página">
        {[1, 2, 3, 4].map((n) => (
          <button key={n} type="button" role="radio" aria-checked={count === n} className={cx(styles.countChoice, count === n && styles.variantActive)} onClick={() => setCount(n)}>
            <LayoutThumb layout={FIRST_LAYOUT[n]} className={styles.countMini} />
            <span>{n}</span>
          </button>
        ))}
      </div>
      <p className={styles.note}>Podrás cambiar la distribución de cada página después.</p>
      <button type="button" className={styles.createButton} onClick={() => onCreate(pages, layout)}>
        <Plus size={14} /> Crear sección
      </button>
    </SidePanel>
  );
}
