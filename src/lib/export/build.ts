// «Descargar»: a ZIP with a read-only viewer of the catalog, ready for Netlify
// Drop or any static hosting. Ported from legacy/catalog-download.js.
//
//   <nombre>/
//     index.html, viewer.css, viewer.js    → the viewer (public/export/)
//     catalog-data.js                      → the catalog, pointing at the images below
//     secciones/01-Portada/pagina-1.webp
//     secciones/02-Belleza/pagina-1-izquierda.webp …
//
// The images are fetched from Storage (public URLs, CORS allowed). Everything
// here is pure but `deps`, so it runs in tests too.
import { sectionLabel } from "../catalog/edit.ts";
import { safeUrl } from "../catalog/render.ts";
import type { Block, CatalogData } from "../catalog/types.ts";
import { makeZip, type ZipEntry } from "./zip.ts";

/** A name safe as a folder or file name and inside a URL. Plain ASCII: some unzip tools garble accents. */
export function cleanName(text: string, fallback: string): string {
  const name = String(text || "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^A-Za-z0-9 ._-]+/g, " ")
    .trim()
    .replace(/\s+/g, "-")
    .replace(/-{2,}/g, "-")
    .replace(/^[.-]+|[.-]+$/g, "")
    .slice(0, 60);
  return name || fallback;
}

/** What the name field starts with: the title as a lowercase slug. */
export const defaultZipName = (title: string) => cleanName(title, "catalogo").toLowerCase();

/** Name of the folder inside the ZIP (and of the ZIP, plus `.zip`). */
export const zipFolder = (name: string, title: string) => cleanName(name.replace(/\.zip$/i, ""), "") || defaultZipName(title);

const EXTENSIONS: Record<string, string> = {
  "image/webp": "webp",
  "image/png": "png",
  "image/jpeg": "jpg",
  "image/gif": "gif",
  "image/avif": "avif",
};

export function extensionFor(type: string, src: string): string {
  const known = EXTENSIONS[type.split(";")[0].trim().toLowerCase()];
  if (known) return known;
  const match = /\.([a-z0-9]{2,5})(?:[?#].*)?$/i.exec(src);
  return match ? match[1].toLowerCase() : "jpg";
}

/** Image slots left without a picture: worth a warning before downloading. */
export const countEmptySlots = (data: CatalogData) =>
  data.sections.reduce(
    (sum, s) => sum + s.pages.reduce((n, p) => n + p.blocks.filter((b) => b.type === "image" && !b.items[0].src).length, 0),
    0,
  );

interface ImageRef {
  /** Where the image goes, without the extension. */
  base: string;
  set: (path: string) => void;
}

/**
 * The catalog as the viewer reads it, plus every image to copy: each source
 * once, named after the first place it appears. Unsafe links are dropped.
 */
export function planExport(source: CatalogData) {
  const data: CatalogData = structuredClone(source);
  const images = new Map<string, ImageRef[]>();
  const digits = Math.max(2, String(data.sections.length).length);
  const add = (src: string, base: string, set: (path: string) => void) => {
    if (!src) return;
    const refs = images.get(src) ?? [];
    refs.push({ base: refs[0]?.base ?? base, set });
    images.set(src, refs);
  };

  data.sections.forEach((section, s) => {
    const folder = `secciones/${String(s + 1).padStart(digits, "0")}-${cleanName(section.title || sectionLabel(s), "Seccion")}`;
    section.pages.forEach((page, p) => {
      const side = section.pages.length === 2 ? (p === 0 ? "-izquierda" : "-derecha") : "";
      const sources = page.blocks.flatMap((block: Block) =>
        block.type === "image" ? [block.items[0].src] : block.type === "products" ? block.items.map((i) => i.image) : [],
      );
      const count = sources.filter(Boolean).length;
      let n = 0;
      for (const block of page.blocks) {
        const base = () => `${folder}/pagina-${p + 1}${side}${count > 1 ? `-${++n}` : ""}`;
        if (block.type === "image") {
          const item = block.items[0];
          item.hotspots = item.hotspots.filter((h) => safeUrl(h.url)).map((h) => ({ ...h, url: safeUrl(h.url) }));
          if (item.src) add(item.src, base(), (path) => (item.src = path));
        } else if (block.type === "products") {
          for (const product of block.items) if (product.image) add(product.image, base(), (path) => (product.image = path));
        }
      }
    });
  });
  return { data, images };
}

export interface ExportInput {
  data: CatalogData;
  title: string;
  accent: string;
  /** What the user typed as the download's name. */
  name: string;
}

export interface ExportDeps {
  fetchImage: (src: string) => Promise<{ bytes: Uint8Array; type: string }>;
  /** public/export/viewer.js and viewer.css */
  assets: { js: string; css: string };
  onProgress?: (done: number, total: number) => void;
  now?: Date;
}

export interface ExportResult {
  bytes: Uint8Array;
  fileName: string;
  /** Sources that could not be read: they show as empty slots. */
  failed: string[];
}

const escapeHtml = (text: string) =>
  text.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c] as string);

export function viewerHtml(title: string): string {
  return `<!DOCTYPE html>
<html lang="es">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<meta name="color-scheme" content="light dark">
<title>${escapeHtml(title)}</title>
<link rel="stylesheet" href="viewer.css">
</head>
<body>
<noscript>Activa JavaScript para ver el catálogo.</noscript>
<script src="catalog-data.js"></script>
<script src="viewer.js"></script>
</body>
</html>
`;
}

/** Comments and extra whitespace out; rules untouched. */
export function minifyCss(css: string): string {
  return (
    css
      .replace(/\/\*[\s\S]*?\*\//g, "")
      .replace(/\s+/g, " ")
      .replace(/\s*([{};,])\s*/g, "$1")
      .replace(/: /g, ":")
      .replace(/;}/g, "}")
      .trim() + "\n"
  );
}

/** `catalog-data.js`: a global the viewer reads (a script works from file:// too). */
export function dataScript(payload: unknown): string {
  // `<` escaped so no text can close the <script> it ends up in.
  return `// Catálogo exportado (solo lectura).\nwindow.TUCAN_CATALOG = ${JSON.stringify(payload).replace(/</g, "\\u003c")};\n`;
}

const PARALLEL = 4;

export async function buildExport(input: ExportInput, deps: ExportDeps): Promise<ExportResult> {
  const { data, images } = planExport(input.data);
  const root = zipFolder(input.name, input.title);
  const encoder = new TextEncoder();
  const sources = [...images.keys()];
  const files: ZipEntry[] = [];
  const failed: string[] = [];
  let done = 0;
  deps.onProgress?.(0, sources.length);

  // A few at a time: fast, without flooding the connection.
  let next = 0;
  async function worker() {
    while (next < sources.length) {
      const src = sources[next++];
      const refs = images.get(src)!;
      try {
        const { bytes, type } = await deps.fetchImage(src);
        const path = `${refs[0].base}.${extensionFor(type, src)}`;
        files.push({ path: `${root}/${path}`, data: bytes });
        refs.forEach((ref) => ref.set(path));
      } catch {
        failed.push(src);
        refs.forEach((ref) => ref.set(""));
      }
      deps.onProgress?.(++done, sources.length);
    }
  }
  await Promise.all(Array.from({ length: Math.min(PARALLEL, sources.length) }, worker));
  files.sort((a, b) => a.path.localeCompare(b.path));

  const payload = {
    title: input.title,
    accent: /^#[0-9a-f]{6}$/i.test(input.accent) ? input.accent : "",
    exportedAt: (deps.now ?? new Date()).toISOString(),
    sections: data.sections
      .map((section, i) => ({ ...section, label: sectionLabel(i) }))
      .filter((section) => section.pages.length > 0),
  };

  const entries: ZipEntry[] = [
    { path: `${root}/index.html`, data: encoder.encode(viewerHtml(input.title || "Catálogo")) },
    { path: `${root}/viewer.css`, data: encoder.encode(minifyCss(deps.assets.css)) },
    { path: `${root}/viewer.js`, data: encoder.encode(deps.assets.js) },
    { path: `${root}/catalog-data.js`, data: encoder.encode(dataScript(payload)) },
    ...files,
  ];
  return { bytes: makeZip(entries, deps.now), fileName: `${root}.zip`, failed };
}
