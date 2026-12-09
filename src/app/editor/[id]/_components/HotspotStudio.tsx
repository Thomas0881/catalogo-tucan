"use client";

import {
  AlertTriangle,
  Check,
  FileImage,
  Link2,
  Loader2,
  Minus,
  MousePointer2,
  Move,
  Plus,
  ScanSearch,
  Sparkles,
  SquareDashed,
  Trash2,
  X,
} from "lucide-react";
import { useEffect, useLayoutEffect, useRef, useState, type KeyboardEvent as ReactKeyboardEvent, type PointerEvent as ReactPointerEvent } from "react";
import { Dialog } from "@/components/ui/Dialog";
import { cx } from "@/lib/cx";
import * as hs from "@/lib/catalog/hotspots";
import { uid } from "@/lib/catalog/normalize";
import type { Hotspot } from "@/lib/catalog/types";
import styles from "./studio.module.css";

export interface StudioTarget {
  blockId: string;
  src: string;
  hotspots: Hotspot[];
  /** "Sección 2 · Pág. 5 · Imagen 1" */
  context: string;
}

interface Props {
  target: StudioTarget;
  onSave: (hotspots: Hotspot[]) => void;
  onClose: () => void;
}

type Tool = "move" | "draw";
type Status =
  | { tone: "idle" }
  | { tone: "busy"; first: boolean }
  | { tone: "ok" | "warn" | "error"; title: string; text: string };

interface Gesture {
  type: "move" | "resize" | "draw";
  id: string;
  start: { x: number; y: number };
  origin: Hotspot;
  added: boolean;
}

const ZOOMS = [0.5, 0.75, 1, 1.5, 2, 3];
const NUDGE = 0.01;

const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

const DETECT_ERRORS = {
  network: "No se pudo descargar el reconocimiento de objetos. Revisa tu conexión e inténtalo de nuevo.",
  blocked: "El navegador bloqueó el análisis de esta imagen. Vuelve a subirla e inténtalo de nuevo.",
  failed: "No se pudo analizar la imagen. Puedes marcar los productos a mano.",
} as const;

/** "Enlaces de productos": mark zones on a picture and give each one a link. */
export function HotspotStudio({ target, onSave, onClose }: Props) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const viewportRef = useRef<HTMLDivElement>(null);
  const stageRef = useRef<HTMLDivElement>(null);
  const listRef = useRef<HTMLDivElement>(null);
  const gesture = useRef<Gesture | null>(null);
  const panelRef = useRef<HTMLDivElement>(null);

  const [initial] = useState(() => structuredClone(target.hotspots));
  const [spots, setSpots] = useState<Hotspot[]>(() => structuredClone(target.hotspots));
  const [selected, setSelected] = useState<string | null>(null);
  const [tool, setTool] = useState<Tool>("move");
  const [zoom, setZoom] = useState(1);
  const [natural, setNatural] = useState<{ w: number; h: number } | null>(null);
  const [fit, setFit] = useState<{ w: number; h: number } | null>(null);
  const [status, setStatus] = useState<Status>({ tone: "idle" });
  const [confirmDiscard, setConfirmDiscard] = useState(false);
  const [focusUrl, setFocusUrl] = useState<string | null>(null);

  // Latest zones, for async work (detection) that outlives a render.
  const spotsRef = useRef(spots);
  useEffect(() => {
    spotsRef.current = spots;
  }, [spots]);

  const dirty = !hs.sameSpots(hs.cleanSpots(spots), hs.cleanSpots(initial));
  const linked = spots.filter((spot) => hs.linkState(spot.url) === "ok").length;

  useEffect(() => {
    const dialog = dialogRef.current;
    if (dialog && !dialog.open) dialog.showModal();
    panelRef.current?.focus();
  }, []);

  // Fit the picture in the viewport (contain); zoom scales from there.
  useLayoutEffect(() => {
    const viewport = viewportRef.current;
    if (!viewport || !natural) return;
    const measure = () => {
      const css = getComputedStyle(viewport);
      const w = Math.max(80, viewport.clientWidth - parseFloat(css.paddingLeft) - parseFloat(css.paddingRight));
      const h = Math.max(80, viewport.clientHeight - parseFloat(css.paddingTop) - parseFloat(css.paddingBottom));
      const scale = Math.min(w / natural.w, h / natural.h);
      setFit({ w: Math.round(natural.w * scale), h: Math.round(natural.h * scale) });
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(viewport);
    return () => observer.disconnect();
  }, [natural]);

  // Keep the selected card in view (after drawing or clicking a zone).
  useEffect(() => {
    if (!selected) return;
    listRef.current?.querySelector(`[data-spot="${selected}"]`)?.scrollIntoView({ block: "nearest", behavior: "smooth" });
  }, [selected]);

  // A freshly drawn zone asks for its link right away.
  useEffect(() => {
    if (!focusUrl) return;
    listRef.current?.querySelector<HTMLInputElement>(`[data-spot="${focusUrl}"] input[data-field="url"]`)?.focus();
    setFocusUrl(null); // eslint-disable-line react-hooks/set-state-in-effect -- one-shot focus
  }, [focusUrl]);

  function requestClose() {
    if (dirty) setConfirmDiscard(true);
    else onClose();
  }

  function save() {
    if (dirty) onSave(hs.cleanSpots(spots));
    else onClose();
  }

  const patch = (id: string, change: Partial<Hotspot>) => setSpots((list) => list.map((spot) => (spot.id === id ? { ...spot, ...change } : spot)));

  function remove(id: string) {
    setSpots((list) => list.filter((spot) => spot.id !== id));
    setSelected((current) => (current === id ? null : current));
  }

  // ── Pointer: move, resize, draw ──

  function pointAt(event: { clientX: number; clientY: number }) {
    const rect = stageRef.current!.getBoundingClientRect();
    return {
      x: Math.min(1, Math.max(0, (event.clientX - rect.left) / rect.width)),
      y: Math.min(1, Math.max(0, (event.clientY - rect.top) / rect.height)),
    };
  }

  function onPointerDown(event: ReactPointerEvent<HTMLDivElement>) {
    if (event.button !== 0) return;
    // preventDefault below stops the browser from moving focus: do it here
    // (this also commits a link being typed) so Delete and arrows work.
    panelRef.current?.focus();
    const p = pointAt(event);
    const el = event.target as HTMLElement;
    const boxId = tool === "move" ? el.closest<HTMLElement>("[data-zone]")?.dataset.zone : undefined;
    const spot = boxId ? spots.find((s) => s.id === boxId) : undefined;

    if (spot) {
      setSelected(spot.id);
      gesture.current = { type: el.dataset.role === "resize" ? "resize" : "move", id: spot.id, start: p, origin: spot, added: false };
    } else {
      // Dragging on the empty picture (or anywhere while drawing) marks a new
      // zone; a plain click only deselects.
      setSelected(null);
      const fresh: Hotspot = { id: uid("hs"), x: p.x, y: p.y, w: 0, h: 0, label: "", url: "" };
      gesture.current = { type: "draw", id: fresh.id, start: p, origin: fresh, added: false };
    }
    event.currentTarget.setPointerCapture(event.pointerId);
    event.preventDefault();
  }

  function onPointerMove(event: ReactPointerEvent<HTMLDivElement>) {
    const g = gesture.current;
    if (!g) return;
    const p = pointAt(event);
    const dx = p.x - g.start.x;
    const dy = p.y - g.start.y;
    if (g.type === "move") patch(g.id, hs.moveBox(g.origin, dx, dy));
    else if (g.type === "resize") patch(g.id, hs.resizeBox(g.origin, dx, dy));
    else {
      const box = hs.boxFrom(g.start, p);
      if (g.added) patch(g.id, box);
      else if (box.w > 0.01 && box.h > 0.01) {
        g.added = true;
        setSpots((list) => [...list, { ...g.origin, ...box }]);
        setSelected(g.id);
      }
    }
  }

  function onPointerUp() {
    const g = gesture.current;
    gesture.current = null;
    if (g?.type !== "draw" || !g.added) return;
    setSpots((list) => {
      const drawn = list.find((s) => s.id === g.id);
      return drawn && !hs.bigEnough(drawn) ? list.filter((s) => s.id !== g.id) : list;
    });
    setFocusUrl(g.id);
  }

  // ── Detection ──

  async function detect() {
    const { detectObjects, modelReady, DetectFailure } = await import("@/lib/catalog/detect");
    setStatus({ tone: "busy", first: !modelReady() });
    try {
      const found = await detectObjects(target.src);
      const added = hs.freshZones(spotsRef.current, found).length;
      setSpots((list) => [...list, ...hs.freshZones(list, found)]);
      if (added) setStatus({ tone: "ok", title: `Se ${added === 1 ? "encontró" : "encontraron"} ${plural(added, "objeto", "objetos")}`, text: "Revisa los nombres y agrega un link a cada uno." });
      else if (found.length) setStatus({ tone: "ok", title: "Nada nuevo", text: "Los objetos detectados ya estaban marcados." });
      else setStatus({ tone: "warn", title: "No se reconocieron objetos", text: "Márcalos a mano arrastrando sobre la imagen." });
    } catch (error) {
      const kind = error instanceof DetectFailure ? error.kind : "failed";
      setStatus({ tone: "error", title: "No se pudo detectar", text: DETECT_ERRORS[kind] });
    }
  }

  // ── Keyboard ──

  function onKeyDown(event: ReactKeyboardEvent) {
    // Keys from the discard confirmation belong to it.
    if (confirmDiscard) return;
    const typing = (event.target as HTMLElement).matches("input, textarea");
    if (event.key === "Escape") {
      event.preventDefault();
      if (typing) leaveField(event.target as HTMLElement);
      else if (tool === "draw") setTool("move");
      else if (selected) setSelected(null);
      else requestClose();
      return;
    }
    if (typing) return;
    const spot = spots.find((s) => s.id === selected);
    if ((event.key === "Backspace" || event.key === "Delete") && spot) {
      event.preventDefault();
      remove(spot.id);
    } else if (spot && event.key.startsWith("Arrow")) {
      // Arrows nudge the zone; with Alt they resize it. Shift for bigger steps.
      event.preventDefault();
      const step = event.shiftKey ? NUDGE * 5 : NUDGE;
      const dx = event.key === "ArrowLeft" ? -step : event.key === "ArrowRight" ? step : 0;
      const dy = event.key === "ArrowUp" ? -step : event.key === "ArrowDown" ? step : 0;
      patch(spot.id, event.altKey ? hs.resizeBox(spot, dx, dy) : hs.moveBox(spot, dx, dy));
    } else if (event.key === "+" || event.key === "=") {
      setZoom((z) => ZOOMS[Math.min(ZOOMS.length - 1, ZOOMS.indexOf(z) + 1)]);
    } else if (event.key === "-") {
      setZoom((z) => ZOOMS[Math.max(0, ZOOMS.indexOf(z) - 1)]);
    } else if (event.key.toLowerCase() === "d") {
      setTool((t) => (t === "draw" ? "move" : "draw"));
    }
  }

  const busy = status.tone === "busy";
  const zoomIndex = ZOOMS.indexOf(zoom);

  return (
    <dialog
      ref={dialogRef}
      className={styles.studio}
      aria-labelledby="studio-title"
      onCancel={(event) => {
        // Escape is handled in onKeyDown (it first leaves draw mode, etc.).
        event.preventDefault();
      }}
      onKeyDown={onKeyDown}
    >
      {/* Focusable, so clicks on the picture keep the keyboard in the studio. */}
      <div ref={panelRef} className={styles.panel} tabIndex={-1}>
        <header className={styles.header}>
          <span className={styles.headerIcon} aria-hidden="true">
            <ScanSearch size={19} />
          </span>
          <div className={styles.titles}>
            <h2 id="studio-title" className={styles.title}>
              Enlaces de productos
            </h2>
            <p className={styles.subtitle}>Marca los productos de la imagen y asígnales un link. En la revista, el lector podrá hacer clic sobre ellos.</p>
          </div>
          <span className={styles.context}>
            <FileImage size={13} aria-hidden="true" /> {target.context}
          </span>
          <button type="button" className={styles.close} onClick={requestClose} aria-label="Cerrar">
            <X size={16} />
          </button>
        </header>

        <div className={styles.main}>
          <div className={styles.canvas}>
            <div className={styles.toolbar} role="toolbar" aria-label="Herramientas">
              <button type="button" className={cx(styles.tool, tool === "move" && styles.toolOn)} aria-pressed={tool === "move"} onClick={() => setTool("move")}>
                <MousePointer2 size={15} /> <span className={styles.toolLabel}>Mover</span>
              </button>
              <button
                type="button"
                className={cx(styles.tool, tool === "draw" && styles.toolOn)}
                aria-pressed={tool === "draw"}
                onClick={() => setTool((t) => (t === "draw" ? "move" : "draw"))}
                title="Dibujar zona (D)"
              >
                <SquareDashed size={15} /> <span className={styles.toolLabel}>Dibujar zona</span>
              </button>
              <span className={styles.sep} aria-hidden="true" />
              <button type="button" className={cx(styles.tool, styles.toolAccent)} onClick={() => void detect()} disabled={busy}>
                {busy ? <Loader2 size={15} className={styles.spin} /> : <Sparkles size={15} />} <span className={styles.toolLabel}>Detectar con IA</span>
              </button>
              <span className={styles.sep} aria-hidden="true" />
              <button type="button" className={styles.tool} onClick={() => setZoom(ZOOMS[zoomIndex - 1])} disabled={zoomIndex <= 0} aria-label="Alejar">
                <Minus size={15} />
              </button>
              <button type="button" className={styles.zoom} onClick={() => setZoom(1)} title="Ajustar a la ventana">
                {Math.round(zoom * 100)}%
              </button>
              <button type="button" className={styles.tool} onClick={() => setZoom(ZOOMS[zoomIndex + 1])} disabled={zoomIndex >= ZOOMS.length - 1} aria-label="Acercar">
                <Plus size={15} />
              </button>
            </div>

            <div ref={viewportRef} className={styles.viewport}>
              <div
                ref={stageRef}
                className={cx(styles.stage, tool === "draw" && styles.drawing)}
                style={fit ? { width: fit.w * zoom, height: fit.h * zoom } : undefined}
                onPointerDown={onPointerDown}
                onPointerMove={onPointerMove}
                onPointerUp={onPointerUp}
                onPointerCancel={onPointerUp}
              >
                {/* eslint-disable-next-line @next/next/no-img-element -- user upload of unknown size, drawn at its own ratio */}
                <img
                  src={target.src}
                  alt=""
                  draggable={false}
                  className={styles.photo}
                  onLoad={(event) => setNatural({ w: event.currentTarget.naturalWidth, h: event.currentTarget.naturalHeight })}
                />
                {spots.map((spot, index) => (
                  <div
                    key={spot.id}
                    data-zone={spot.id}
                    className={cx(styles.zone, spot.id === selected && styles.zoneOn, hs.linkState(spot.url) !== "ok" && styles.zoneMissing)}
                    style={{ left: `${spot.x * 100}%`, top: `${spot.y * 100}%`, width: `${spot.w * 100}%`, height: `${spot.h * 100}%` }}
                  >
                    <span className={styles.badge}>
                      <span className={styles.badgeNum}>{index + 1}</span>
                      <span className={styles.badgeName}>{spot.label || `Zona ${index + 1}`}</span>
                    </span>
                    <span className={styles.handle} data-role="resize" aria-hidden="true" />
                  </div>
                ))}
              </div>
            </div>

            <p className={styles.hint}>
              {tool === "draw" ? <SquareDashed size={13} /> : <Move size={13} />}
              {tool === "draw"
                ? "Arrastra sobre la imagen para marcar un producto · Esc para terminar"
                : "Arrastra una zona para moverla · usa la esquina para cambiar su tamaño"}
            </p>
          </div>

          <aside className={styles.sidebar} aria-label="Productos marcados">
            <StatusCard status={status} />
            <div className={styles.listHeader}>
              <h3>Productos marcados</h3>
              <span className={styles.count}>{spots.length}</span>
            </div>
            <div ref={listRef} className={styles.list}>
              {spots.length === 0 ? (
                <div className={styles.empty}>
                  <p className={styles.emptyTitle}>Aún no hay productos marcados</p>
                  <p>Usa «Detectar con IA» para que los busque, o arrastra sobre la imagen para marcarlos a mano.</p>
                </div>
              ) : (
                spots.map((spot, index) => (
                  <ZoneCard
                    key={spot.id}
                    spot={spot}
                    index={index}
                    selected={spot.id === selected}
                    onSelect={() => setSelected(spot.id)}
                    onChange={(change) => patch(spot.id, change)}
                    onRemove={() => remove(spot.id)}
                  />
                ))
              )}
            </div>
          </aside>
        </div>

        <footer className={styles.footer}>
          <div className={styles.progress}>
            <span className={styles.progressText}>{spots.length ? `${plural(spots.length, "zona", "zonas")} · ${linked} con link` : "Sin zonas"}</span>
            <span className={styles.track}>
              <span className={styles.trackFill} style={{ width: `${spots.length ? (linked / spots.length) * 100 : 0}%` }} />
            </span>
          </div>
          <span className={styles.keys} aria-hidden="true">
            <kbd>⌫</kbd> Borrar zona
          </span>
          <button type="button" className={styles.cancel} onClick={requestClose}>
            Cancelar
          </button>
          <button type="button" className={styles.save} onClick={save}>
            <Check size={14} /> Guardar cambios
          </button>
        </footer>
      </div>

      <Dialog
        open={confirmDiscard}
        onClose={() => setConfirmDiscard(false)}
        title="¿Descartar los cambios?"
        message="Hay zonas o links sin guardar en esta imagen."
        icon={<AlertTriangle size={20} />}
        tone="danger"
        confirmLabel="Descartar"
        cancelLabel="Seguir editando"
        onConfirm={onClose}
      />
    </dialog>
  );
}

function StatusCard({ status }: { status: Status }) {
  const content =
    status.tone === "idle"
      ? { title: "Detecta productos con IA", text: "Busca objetos en la imagen. Después revisa los nombres y agrega un link a cada uno." }
      : status.tone === "busy"
        ? { title: status.first ? "Cargando el reconocimiento…" : "Analizando la imagen…", text: status.first ? "Solo la primera vez: descarga unos 25 MB." : "Esto tarda unos segundos." }
        : status;
  return (
    <div className={cx(styles.status, styles[`status_${status.tone}`])} role="status">
      <span className={styles.statusIcon} aria-hidden="true">
        {status.tone === "busy" ? <Loader2 size={15} className={styles.spin} /> : status.tone === "error" || status.tone === "warn" ? <AlertTriangle size={15} /> : <Sparkles size={15} />}
      </span>
      <span className={styles.statusText}>
        <strong>{content.title}</strong>
        <span>{content.text}</span>
      </span>
    </div>
  );
}

interface CardProps {
  spot: Hotspot;
  index: number;
  selected: boolean;
  onSelect: () => void;
  onChange: (change: Partial<Hotspot>) => void;
  onRemove: () => void;
}

/** Enter in a field: commit it and hand the keyboard back to the studio. */
const leaveField = (input: HTMLElement) => input.closest<HTMLElement>("[tabindex=\"-1\"]")?.focus();

const VALIDATION = {
  ok: "Se abre en una pestaña nueva",
  missing: "Sin link: no será clicable en la revista",
  invalid: "Link no válido: revisa la dirección",
} as const;

function ZoneCard({ spot, index, selected, onSelect, onChange, onRemove }: CardProps) {
  // While typing the URL is kept as written; on blur it is normalized
  // (https:// added) and shown without the scheme.
  const [draft, setDraft] = useState<string | null>(null);
  const state = hs.linkState(spot.url);
  const shown = draft ?? (state === "ok" ? hs.shortUrl(spot.url) : spot.url);
  const note = state === "ok" && /^(mailto|tel):/i.test(spot.url) ? (spot.url.startsWith("tel") ? "Inicia una llamada" : "Abre el correo del lector") : VALIDATION[state];

  return (
    <div className={cx(styles.card, selected && styles.cardOn)} data-spot={spot.id} onFocus={onSelect} onClick={onSelect}>
      <div className={styles.cardRow}>
        <span className={cx(styles.cardNum, state === "ok" && styles.cardNumOn)}>{index + 1}</span>
        <input
          className={styles.nameInput}
          value={spot.label}
          placeholder={`Zona ${index + 1}`}
          aria-label={`Nombre del producto ${index + 1}`}
          maxLength={120}
          onChange={(event) => onChange({ label: event.target.value })}
          onKeyDown={(event) => event.key === "Enter" && leaveField(event.currentTarget)}
        />
        <button
          type="button"
          className={styles.cardDelete}
          onClick={(event) => {
            event.stopPropagation();
            onRemove();
          }}
          aria-label={`Quitar zona ${index + 1}`}
          title="Quitar zona"
        >
          <Trash2 size={14} />
        </button>
      </div>
      <label className={cx(styles.urlField, state === "ok" && styles.urlOk)}>
        <Link2 size={14} aria-hidden="true" />
        <input
          data-field="url"
          type="text"
          inputMode="url"
          autoComplete="off"
          spellCheck={false}
          value={shown}
          placeholder="Pega el link del producto"
          aria-label={`Link del producto ${index + 1}`}
          aria-invalid={state === "invalid"}
          onFocus={() => setDraft(spot.url)}
          onChange={(event) => {
            setDraft(event.target.value);
            onChange({ url: event.target.value });
          }}
          onBlur={() => {
            const check = hs.checkUrl(draft ?? spot.url);
            onChange({ url: check.ok ? check.url : (draft ?? spot.url) });
            setDraft(null);
          }}
          onKeyDown={(event) => event.key === "Enter" && leaveField(event.currentTarget)}
        />
      </label>
      <p className={cx(styles.validation, state !== "ok" && styles.validationBad)}>
        <span className={styles.dot} aria-hidden="true" /> {note}
      </p>
    </div>
  );
}
