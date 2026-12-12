"use client";

import { Download, Eye, Globe, GlobeLock, Hand, Home, Layers, LayoutGrid, Moon, PenLine, Redo2, Sun, Trash2, Users } from "lucide-react";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { LiquidBackground } from "@/components/backgrounds/LiquidBackground";
import { useSlides } from "@/components/catalog/useSlides";
import { useTheme } from "@/components/theme/ThemeToggle";
import { Alert } from "@/components/ui/Alert";
import type { MenuItem } from "@/components/ui/Menu";
import type { CatalogRole, Participant, Person } from "@/lib/catalog/members";
import { publishCatalogAction, unpublishCatalogAction } from "@/lib/catalog/actions";
import { compressImage } from "@/lib/catalog/compress";
import * as edit from "@/lib/catalog/edit";
import { readerHref } from "@/lib/catalog/render";
import { renameCatalog, uploadImage, type Catalog } from "@/lib/catalog/repo";
import { cx } from "@/lib/cx";
import { useMediaQuery } from "@/lib/useMediaQuery";
import { Canvas } from "./Canvas";
import { DownloadDialog } from "./DownloadDialog";
import { EditBar } from "./EditBar";
import { EditorDialogs, type DialogState } from "./EditorDialogs";
import { Filmstrip } from "./Filmstrip";
import { HotspotStudio, type StudioTarget } from "./HotspotStudio";
import { LayoutPanel } from "./LayoutPanel";
import { ShareDialog } from "./ShareDialog";
import { useCatalogChannel } from "./useCatalogChannel";
import { useEditorState } from "./useEditorState";
import styles from "./editor.module.css";
import share from "./share.module.css";

export interface Selection {
  pageId?: string;
  blockId?: string;
}

/** Where a picked file goes: an image slot or a product photo. */
type UploadTarget = { blockId: string; productId?: string };

const isTyping = (target: EventTarget | null) =>
  target instanceof HTMLElement && Boolean(target.closest("input, textarea, select, [contenteditable]"));

type Props = {
  catalog: Catalog;
  /** owner or editor (viewers never get here). */
  role: CatalogRole;
  me: Person;
  participants: Participant[];
};

export function EditorView({ catalog, role, me, participants: initialParticipants }: Props) {
  const router = useRouter();
  const owner = role === "owner";
  // Each save is announced to the others in the editor (see useCatalogChannel).
  const announce = useRef<(version: number) => void>(() => {});
  const state = useEditorState(catalog.id, catalog.data, { version: catalog.dataVersion, onSaved: (version) => announce.current(version) });
  const [participants, setParticipants] = useState(initialParticipants);
  const [sharing, setSharing] = useState(false);
  const [remoteName, setRemoteName] = useState<string | null>(null);
  const { syncRemote } = state;
  // Their name goes in the conflict banner only when their save caused it.
  const channel = useCatalogChannel(state.db, catalog.id, me, (message) => {
    void syncRemote(message.version).then((outcome) => setRemoteName(outcome === "conflict" ? message.name : null));
  });
  useEffect(() => {
    announce.current = channel.announceSaved;
  }, [channel.announceSaved]);
  const { data, update } = state;
  const view = useSlides(catalog.id, data);
  const [selection, setSelection] = useState<Selection>({});
  const [uploading, setUploading] = useState<ReadonlySet<string>>(new Set());
  const [dialog, setDialog] = useState<DialogState>(null);
  const [error, setError] = useState<string | null>(null);
  const [meta, setMeta] = useState({ title: catalog.title, published: catalog.published, slug: catalog.slug });
  // Layout panel: always on screen on a wide desktop; elsewhere it opens on
  // demand, and on a phone as a bottom sheet showing everything or the slots.
  const [panel, setPanel] = useState<null | "layout" | "slots">(null);
  const mobile = useMediaQuery("(max-width: 768px)");
  const theme = useTheme();
  const [studio, setStudio] = useState<StudioTarget | null>(null);
  const [downloading, setDownloading] = useState(false);

  const slide = view.slide;

  // The page the side panel edits: the selected one if it is on screen,
  // otherwise the first page of the current slide.
  const page = useMemo(() => {
    if (!slide) return null;
    return slide.pages.find((p) => p.id === selection.pageId) ?? slide.pages[0];
  }, [slide, selection.pageId]);
  const block = useMemo(() => {
    if (!page || !selection.blockId) return null;
    return page.blocks.find((b) => b.id === selection.blockId) ?? null;
  }, [page, selection.blockId]);

  // Page numbers across the whole catalog, for labels.
  const pageNumbers = useMemo(() => {
    const numbers = new Map<string, number>();
    data.sections.flatMap((s) => s.pages).forEach((p, i) => numbers.set(p.id, i + 1));
    return numbers;
  }, [data]);

  // Jumping to a section that was just created: its slide only exists after
  // the next render, so the jump waits for it.
  const [focus, setFocus] = useState<{ sectionId: string; pageId?: string } | null>(null);
  const { slides, go } = view;
  useEffect(() => {
    if (!focus) return;
    const target = slides.findIndex((s) => s.section.id === focus.sectionId && (!focus.pageId || s.pages.some((p) => p.id === focus.pageId)));
    if (target < 0) return;
    go(target);
    setFocus(null); // eslint-disable-line react-hooks/set-state-in-effect -- one-shot jump
  }, [focus, slides, go]);

  const goToSection = useCallback((sectionId: string, pageId?: string) => {
    setFocus({ sectionId, pageId });
    setSelection(pageId ? { pageId } : {});
  }, []);

  // ── Uploads ──

  const fileInput = useRef<HTMLInputElement>(null);
  const uploadTarget = useRef<UploadTarget | null>(null);

  const upload = useCallback(
    async (target: UploadTarget, file: File) => {
      const key = target.productId ?? target.blockId;
      setUploading((set) => new Set(set).add(key));
      setError(null);
      try {
        const blob = await compressImage(file);
        if (!catalog.ownerId) throw new Error("Este catálogo no tiene dueño: no se pueden subir imágenes.");
        const url = await uploadImage(state.db, blob, catalog.ownerId, catalog.id);
        update((d) =>
          target.productId ? edit.setProduct(d, target.blockId, target.productId, { image: url }) : edit.setImage(d, target.blockId, url, ""),
        );
      } catch (cause) {
        setError(cause instanceof Error ? cause.message : "No se pudo subir la imagen.");
      } finally {
        setUploading((set) => {
          const next = new Set(set);
          next.delete(key);
          return next;
        });
      }
    },
    [catalog.id, catalog.ownerId, state.db, update],
  );

  const pickFile = useCallback((target: UploadTarget) => {
    uploadTarget.current = target;
    fileInput.current?.click();
  }, []);

  // ── Product links ──

  const openLinks = useCallback(
    (blockId: string) => {
      const found = edit.findBlock(data, blockId);
      if (found?.block.type !== "image" || !found.block.items[0].src) return;
      const sectionIndex = data.sections.findIndex((s) => s.pages.some((p) => p.id === found.page.id));
      const slot = found.page.blocks.filter((b) => b.type === "image").indexOf(found.block) + 1;
      const item = found.block.items[0];
      setStudio({
        blockId,
        src: item.src,
        hotspots: item.hotspots,
        context: `${edit.sectionLabel(sectionIndex)} · Pág. ${pageNumbers.get(found.page.id) ?? 1} · Imagen ${slot}`,
      });
    },
    [data, pageNumbers],
  );

  // ── Leaving ──

  // Saves first, then goes to `href` in the same tab.
  const leave = useCallback(
    async (href = "/inicio") => {
      await state.flush();
      router.push(href);
      router.refresh();
    },
    [router, state],
  );

  // ── Keyboard ──

  useEffect(() => {
    function onKey(event: KeyboardEvent) {
      if (studio || downloading || sharing) return; // the studio and the dialogs handle their own keys
      if (event.defaultPrevented) return; // already handled (e.g. a slot border moved with the arrows)
      const mod = event.metaKey || event.ctrlKey;
      const key = event.key.toLowerCase();
      if (mod && key === "e") {
        event.preventDefault();
        void leave();
        return;
      }
      if (dialog || isTyping(event.target)) return;
      if (mod && key === "z") {
        event.preventDefault();
        if (event.shiftKey) state.redo();
        else state.undo();
      } else if (mod && key === "y") {
        event.preventDefault();
        state.redo();
      } else if (mod || event.altKey) {
        return;
      } else if (event.key === "ArrowRight") {
        event.preventDefault();
        view.next();
        setSelection({});
      } else if (event.key === "ArrowLeft") {
        event.preventDefault();
        view.prev();
        setSelection({});
      } else if ((event.key === "Backspace" || event.key === "Delete") && block?.type === "image" && block.items[0].src) {
        event.preventDefault();
        update((d) => edit.clearImage(d, block.id));
      } else if (event.key === "Escape") {
        if (panel) return setPanel(null);
        setSelection((s) => ({ pageId: s.pageId }));
      }
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [block, dialog, downloading, leave, panel, sharing, state, studio, update, view]);

  // ── Catalog-level actions ──

  async function togglePublished() {
    const result = meta.published ? await unpublishCatalogAction(catalog.id) : await publishCatalogAction(catalog.id);
    if (!result.ok) return setError(result.error);
    setMeta((m) => ({ ...m, published: result.value.published, slug: result.value.slug }));
  }

  async function rename(title: string) {
    try {
      const saved = await renameCatalog(state.db, catalog.id, title);
      setMeta((m) => ({ ...m, title: saved.title }));
      setDialog(null);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "No se pudo renombrar.");
    }
  }

  const moreItems: MenuItem[] = [
    // On a phone the editbar only has undo and the theme toggle is hidden.
    ...(mobile && state.canRedo ? [{ label: "Rehacer", icon: <Redo2 size={15} />, onSelect: state.redo }] : []),
    ...(mobile
      ? [{ label: theme.theme === "dark" ? "Tema claro" : "Tema oscuro", icon: theme.theme === "dark" ? <Sun size={15} /> : <Moon size={15} />, onSelect: theme.toggle }]
      : []),
    { label: "Renombrar catálogo", icon: <PenLine size={15} />, onSelect: () => setDialog({ kind: "rename" }) },
    {
      label: meta.published ? "Ver como lector" : "Vista previa",
      icon: <Eye size={15} />,
      onSelect: () => void leave(readerHref({ id: catalog.id, published: meta.published, slug: meta.slug })),
    },
    // Only the owner publishes and deletes (also enforced by RLS).
    ...(owner
      ? [
          meta.published && meta.slug
            ? { label: "Despublicar", icon: <GlobeLock size={15} />, onSelect: () => void togglePublished() }
            : { label: "Publicar", icon: <Globe size={15} />, onSelect: () => void togglePublished() },
          { label: "Borrar…", icon: <Trash2 size={15} />, onSelect: () => setDialog({ kind: "delete" }), tone: "danger" as const, separated: true },
        ]
      : []),
    { label: "Compartir…", icon: <Users size={15} />, onSelect: () => setSharing(true), separated: !owner },
    { label: "Volver a Inicio", icon: <Home size={15} />, onSelect: () => void leave(), separated: true },
  ];

  const sectionIndex = slide?.sectionIndex ?? -1;

  return (
    <main className={styles.editor}>
      <LiquidBackground veil={0.55} />
      <h1 className="sr-only">Editando «{meta.title}»</h1>

      <EditBar
        sectionLabel={slide ? edit.sectionLabel(sectionIndex) : "Sin secciones"}
        sectionTitle={slide?.section.title ?? ""}
        onSection={slide ? () => setDialog({ kind: "section" }) : undefined}
        status={state.status}
        savedAt={state.savedAt}
        onRetry={state.retry}
        canUndo={state.canUndo}
        canRedo={state.canRedo}
        onUndo={state.undo}
        onRedo={state.redo}
        onDone={() => void leave()}
        onDownload={() => setDownloading(true)}
        moreItems={moreItems}
        panelOpen={panel !== null}
        onTogglePanel={() => setPanel((open) => (open ? null : "layout"))}
        online={channel.online}
        sharedWith={participants.filter((p) => p.role !== "owner").length}
        onShare={() => setSharing(true)}
      />

      {state.status === "conflict" && (
        <div className={share.conflict} role="alert">
          <span>{remoteName ? `${remoteName} guardó cambios mientras editabas.` : "Otra persona guardó cambios mientras editabas."}</span>
          <button type="button" className={share.primary} onClick={() => void state.reload().then((ok) => (ok ? setRemoteName(null) : setError("No se pudo recargar.")))}>
            Ver sus cambios
          </button>
          <button type="button" onClick={() => void state.overwrite().then(() => setRemoteName(null))} title="Reemplaza lo guardado por tu versión">
            Guardar la mía
          </button>
        </div>
      )}

      {error && (
        <div className={styles.toast}>
          <Alert tone="error">{error}</Alert>
          <button type="button" className={styles.toastClose} onClick={() => setError(null)} aria-label="Cerrar aviso">
            ×
          </button>
        </div>
      )}

      {slide && page ? (
        <>
          <LayoutPanel
            className={panel ? styles.panelOpen : undefined}
            mode={mobile && panel === "slots" ? "slots" : "all"}
            onClose={() => setPanel(null)}
            page={page}
            pageNumber={pageNumbers.get(page.id) ?? 1}
            side={slide.pages.length > 1 ? (slide.pages[0].id === page.id ? "izquierda" : "derecha") : null}
            spread={slide.pages}
            pageNumbers={pageNumbers}
            onSelectPage={(pageId) => setSelection({ pageId })}
            selectedBlockId={block?.id}
            uploading={uploading}
            onSelectBlock={(blockId) => setSelection({ pageId: page.id, blockId })}
            onPick={pickFile}
            update={update}
          />
          <Canvas
            slideKey={slide.key}
            position={view.index}
            pages={slide.pages}
            accent={catalog.accent}
            pageNumbers={pageNumbers}
            selection={{ pageId: page.id, blockId: block?.id }}
            uploading={uploading}
            onSelect={setSelection}
            onPick={pickFile}
            onDropFile={(blockId, file) => void upload({ blockId }, file)}
            onSwapPages={() => update((d) => edit.swapPages(d, slide.section.id))}
            onLinks={openLinks}
            update={update}
            status={state.status}
            sectionPages={view.mobile ? slide.section.pages : undefined}
            onShowPage={(pageId) => goToSection(slide.section.id, pageId)}
          />
          {panel && <div className={styles.scrim} onClick={() => setPanel(null)} aria-hidden="true" />}
        </>
      ) : (
        <div className={styles.emptyCanvas}>
          <p>El catálogo está vacío.</p>
          <button type="button" className={styles.primaryPill} onClick={() => setDialog({ kind: "newSection", index: 0 })}>
            Crear la primera sección
          </button>
        </div>
      )}

      <Filmstrip
        sections={data.sections}
        currentSectionId={slide?.section.id}
        onOpen={(sectionId) => goToSection(sectionId)}
        onInsert={(index) => setDialog({ kind: "newSection", index })}
        onMove={(sectionId, to) => update((d) => edit.moveSection(d, sectionId, to))}
      />

      {/* Phone: «Action Pill» of «Editor · Móvil». */}
      <nav className={cx(styles.actionPill, styles.glass)} aria-label="Acciones">
        <button
          type="button"
          className={cx(styles.action, panel !== "slots" && styles.actionActive)}
          onClick={() => setPanel((open) => (open === "layout" ? null : "layout"))}
          aria-expanded={panel === "layout"}
          disabled={!page}
        >
          <LayoutGrid size={15} /> Distribución
        </button>
        <button
          type="button"
          className={cx(styles.action, panel === "slots" && styles.actionActive)}
          onClick={() => setPanel((open) => (open === "slots" ? null : "slots"))}
          aria-expanded={panel === "slots"}
          disabled={!page}
        >
          <Layers size={15} /> Espacios
        </button>
        <button type="button" className={styles.action} onClick={() => setDownloading(true)}>
          <Download size={15} /> Descargar
        </button>
      </nav>
      <p className={styles.mobileHint}>
        <Hand size={13} /> Mantén pulsada una miniatura para reordenar
      </p>

      <div className={styles.hints} aria-hidden="true">
        <span>
          <kbd>⌘E</kbd> Salir
        </span>
        <span>
          <kbd>⌘Z</kbd> Deshacer
        </span>
        <span>
          <kbd>← →</kbd> Navegar
        </span>
        <span>
          <kbd>⌫</kbd> Quitar imagen
        </span>
      </div>

      <input
        ref={fileInput}
        type="file"
        accept="image/webp,image/png,image/jpeg,image/avif"
        hidden
        onChange={(event) => {
          const file = event.target.files?.[0];
          event.target.value = "";
          if (file && uploadTarget.current) void upload(uploadTarget.current, file);
        }}
      />

      {studio && (
        <HotspotStudio
          key={studio.blockId}
          target={studio}
          onClose={() => setStudio(null)}
          onSave={(hotspots) => {
            update((d) => edit.setHotspots(d, studio.blockId, hotspots));
            setStudio(null);
          }}
        />
      )}

      <ShareDialog
        open={sharing}
        onClose={() => setSharing(false)}
        db={state.db}
        catalogId={catalog.id}
        title={meta.title}
        role={role}
        participants={participants}
        onParticipants={setParticipants}
        onLeft={() => {
          setSharing(false);
          router.push("/inicio?ver=compartidos");
          router.refresh();
        }}
      />
      {downloading && <DownloadDialog title={meta.title} accent={catalog.accent} data={data} onClose={() => setDownloading(false)} />}

      <EditorDialogs
        dialog={dialog}
        onClose={() => setDialog(null)}
        data={data}
        slide={slide}
        catalogTitle={meta.title}
        onRename={rename}
        update={update}
        onCreated={goToSection}
        onCleared={() => setSelection({})}
      />
    </main>
  );
}
