"use client";

import { Download, FileArchive, Package, TriangleAlert } from "lucide-react";
import { useId, useState } from "react";
import { Dialog } from "@/components/ui/Dialog";
import type { CatalogData } from "@/lib/catalog/types";
import { buildExport, countEmptySlots, defaultZipName, zipFolder } from "@/lib/export/build";
import styles from "./download.module.css";

interface Props {
  title: string;
  accent: string;
  data: CatalogData;
  onClose: () => void;
}

type Phase =
  | { kind: "idle" }
  | { kind: "building"; done: number; total: number }
  | { kind: "error"; message: string }
  | { kind: "partial"; failed: number; fileName: string };

async function fetchText(path: string) {
  const response = await fetch(path, { cache: "no-cache" });
  if (!response.ok) throw new Error(`${response.status} ${path}`);
  return response.text();
}

async function fetchImage(src: string) {
  const response = await fetch(src, { mode: "cors", cache: "no-store" });
  if (!response.ok) throw new Error(`${response.status} ${src}`);
  return { bytes: new Uint8Array(await response.arrayBuffer()), type: response.headers.get("content-type") ?? "" };
}

function save(bytes: Uint8Array<ArrayBuffer>, fileName: string) {
  const url = URL.createObjectURL(new Blob([bytes], { type: "application/zip" }));
  const link = document.createElement("a");
  link.href = url;
  link.download = fileName;
  document.body.append(link);
  link.click();
  link.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 60_000);
}

/** «Nombre de la descarga» of the .pen: names the ZIP, builds it in the browser and saves it. */
export function DownloadDialog({ title, accent, data, onClose }: Props) {
  const [name, setName] = useState(() => defaultZipName(title));
  const [phase, setPhase] = useState<Phase>({ kind: "idle" });
  const inputId = useId();
  const fileName = `${zipFolder(name, title)}.zip`;
  const empty = countEmptySlots(data);
  const building = phase.kind === "building";

  async function download() {
    if (phase.kind === "partial") {
      onClose();
      return;
    }
    setPhase({ kind: "building", done: 0, total: 0 });
    try {
      const [js, css] = await Promise.all([fetchText("/export/viewer.js"), fetchText("/export/viewer.css")]);
      const result = await buildExport(
        { data, title, accent, name },
        { fetchImage, assets: { js, css }, onProgress: (done, total) => setPhase({ kind: "building", done, total }) },
      );
      save(result.bytes as Uint8Array<ArrayBuffer>, result.fileName);
      if (result.failed.length) setPhase({ kind: "partial", failed: result.failed.length, fileName: result.fileName });
      else onClose();
    } catch {
      setPhase({ kind: "error", message: "No se pudo preparar la descarga. Revisa tu conexión e inténtalo de nuevo." });
    }
  }

  const percent = building && phase.total ? Math.round((phase.done / phase.total) * 100) : 0;

  return (
    <Dialog
      open
      onClose={onClose}
      title="Nombre de la descarga"
      message="Se generará un visor de solo lectura listo para subir a Netlify Drop."
      icon={<Package size={24} />}
      confirmLabel={phase.kind === "partial" ? "Listo" : building ? "Preparando…" : "Descargar"}
      confirmIcon={phase.kind === "partial" ? undefined : <Download size={15} />}
      onConfirm={() => void download()}
      loading={building}
    >
      <div className={styles.field}>
        <label htmlFor={inputId} className="sr-only">
          Nombre del archivo
        </label>
        <div className={styles.input}>
          <input
            id={inputId}
            value={name}
            onChange={(event) => {
              setName(event.target.value);
              if (phase.kind !== "idle") setPhase({ kind: "idle" });
            }}
            disabled={building}
            autoComplete="off"
            spellCheck={false}
            maxLength={80}
            autoFocus
          />
          <span className={styles.ext}>.zip</span>
        </div>
        <p className={styles.preview}>
          <FileArchive size={12} aria-hidden="true" /> Se descargará como «{fileName}»
        </p>
      </div>

      {building && (
        <div className={styles.progress} role="status">
          <span className={styles.track}>
            <span className={styles.fill} style={{ width: `${percent}%` }} />
          </span>
          <span>{phase.total ? `Copiando imágenes · ${phase.done} de ${phase.total}` : "Preparando el visor…"}</span>
        </div>
      )}

      {phase.kind === "error" && (
        <p className={styles.error} role="alert">
          {phase.message}
        </p>
      )}

      {phase.kind === "partial" ? (
        <p className={styles.note} role="status">
          <TriangleAlert size={13} aria-hidden="true" />
          Se descargó «{phase.fileName}», pero {phase.failed === 1 ? "1 imagen no se pudo incluir" : `${phase.failed} imágenes no se pudieron incluir`}: se
          verán como espacios vacíos.
        </p>
      ) : (
        !building &&
        empty > 0 && (
          <p className={styles.note}>
            <TriangleAlert size={13} aria-hidden="true" />
            {empty === 1 ? "Queda 1 espacio sin imagen" : `Quedan ${empty} espacios sin imagen`}: en la descarga se verán vacíos.
          </p>
        )
      )}
    </Dialog>
  );
}
