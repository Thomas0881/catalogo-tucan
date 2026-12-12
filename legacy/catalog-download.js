(() => {
  'use strict';

  /*
   * «Descargar»: builds a ZIP of the finished catalog, ready to publish.
   * The download is view-only: no editor, just what a reader needs.
   *
   *   <Titulo-del-catalogo>/
   *     index.html                          → the viewer page (written here)
   *     index.css                           → styles, minified
   *     catalog-render.js, catalog-viewer.js
   *     catalog-data.js                     → the catalog, pointing at the folders below
   *     secciones/01-Portada/pagina-1.webp
   *     secciones/02-Seccion-1/pagina-1-izquierda.webp
   *     secciones/02-Seccion-1/pagina-2-derecha.webp
   *     …
   *
   * Unzipped, the folder opens as the finished catalog and can be dragged as is
   * onto Netlify Drop (or any static hosting). No server and no library: the
   * ZIP is written here (stored, no compression: the images already are).
   *
   * Files are read with fetch, so the page must be served over http(s)
   * (Live Server or the published site), not opened as a file.
   */

  // Copied as they are from the project.
  const SITE_FILES = ['catalog-render.js', 'catalog-viewer.js'];
  const CSS_FILE = 'index.css';

  const escapeHtml = (text) => String(text).replace(/[&<>"']/g, (c) => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
  })[c]);

  // The viewer page: the project's index.html without the editor.
  function viewerHtml(title) {
    return `<!DOCTYPE html>
<html lang="es" data-theme="light">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>${escapeHtml(title)}</title>
  <link rel="stylesheet" href="index.css">
</head>
<body class="viewer">
  <div class="magazine" id="magazine">
    <div class="slider" id="slider"></div>
    <button class="nav nav--prev" id="prevBtn" aria-label="Página anterior">
      <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><polyline points="15 18 9 12 15 6"/></svg>
    </button>
    <button class="nav nav--next" id="nextBtn" aria-label="Página siguiente">
      <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><polyline points="9 6 15 12 9 18"/></svg>
    </button>
    <div class="page-indicator" id="pageIndicator"></div>
  </div>
  <div class="view-empty" id="viewEmpty" role="status" hidden>
    <div class="view-empty__card">
      <p class="view-empty__title">Este catálogo todavía no tiene imágenes</p>
    </div>
  </div>
  <script src="catalog-data.js"></script>
  <script src="catalog-render.js"></script>
  <script src="catalog-viewer.js"></script>
</body>
</html>
`;
  }

  // Comments and extra whitespace out; rules untouched.
  function minifyCss(css) {
    return css
      .replace(/\/\*[\s\S]*?\*\//g, '')
      .replace(/\s+/g, ' ')
      .replace(/\s*([{};,])\s*/g, '$1')
      .replace(/;}/g, '}')
      .trim() + '\n';
  }

  const EXTENSIONS = { 'image/webp': 'webp', 'image/png': 'png', 'image/jpeg': 'jpg', 'image/gif': 'gif', 'image/avif': 'avif', 'image/svg+xml': 'svg' };

  /* ── ZIP writer ── */

  const CRC_TABLE = (() => {
    const table = new Uint32Array(256);
    for (let n = 0; n < 256; n += 1) {
      let c = n;
      for (let k = 0; k < 8; k += 1) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
      table[n] = c >>> 0;
    }
    return table;
  })();

  function crc32(bytes) {
    let crc = 0xffffffff;
    for (let i = 0; i < bytes.length; i += 1) crc = CRC_TABLE[(crc ^ bytes[i]) & 0xff] ^ (crc >>> 8);
    return (crc ^ 0xffffffff) >>> 0;
  }

  function dosDateTime(date) {
    return {
      time: (date.getHours() << 11) | (date.getMinutes() << 5) | Math.floor(date.getSeconds() / 2),
      date: ((date.getFullYear() - 1980) << 9) | ((date.getMonth() + 1) << 5) | date.getDate(),
    };
  }

  // entries: [{ path, data: Uint8Array }] → Blob (application/zip)
  function makeZip(entries) {
    const encoder = new TextEncoder();
    const { time, date } = dosDateTime(new Date());
    const parts = [];
    const central = [];
    let offset = 0;

    entries.forEach(({ path, data }) => {
      const name = encoder.encode(path);
      const crc = crc32(data);

      const local = new DataView(new ArrayBuffer(30));
      local.setUint32(0, 0x04034b50, true); // local file header
      local.setUint16(4, 20, true); // version needed
      local.setUint16(6, 0x0800, true); // names in UTF-8
      local.setUint16(8, 0, true); // stored
      local.setUint16(10, time, true);
      local.setUint16(12, date, true);
      local.setUint32(14, crc, true);
      local.setUint32(18, data.length, true);
      local.setUint32(22, data.length, true);
      local.setUint16(26, name.length, true);
      local.setUint16(28, 0, true);
      parts.push(local, name, data);

      const head = new DataView(new ArrayBuffer(46));
      head.setUint32(0, 0x02014b50, true); // central directory header
      head.setUint16(4, 20, true);
      head.setUint16(6, 20, true);
      head.setUint16(8, 0x0800, true);
      head.setUint16(10, 0, true);
      head.setUint16(12, time, true);
      head.setUint16(14, date, true);
      head.setUint32(16, crc, true);
      head.setUint32(20, data.length, true);
      head.setUint32(24, data.length, true);
      head.setUint16(28, name.length, true);
      head.setUint32(42, offset, true);
      central.push(head, name);

      offset += 30 + name.length + data.length;
    });

    const centralSize = central.reduce((sum, part) => sum + part.byteLength, 0);
    const end = new DataView(new ArrayBuffer(22));
    end.setUint32(0, 0x06054b50, true); // end of central directory
    end.setUint16(8, entries.length, true);
    end.setUint16(10, entries.length, true);
    end.setUint32(12, centralSize, true);
    end.setUint32(16, offset, true);

    return new Blob([...parts, ...central, end], { type: 'application/zip' });
  }

  /* ── Catalog → files ── */

  // A name that is safe as a folder or file name and inside a URL. Plain ASCII
  // («Sección» → «Seccion»): some unzip tools garble accented names.
  function cleanName(text, fallback) {
    const name = String(text || '')
      .normalize('NFD')
      .replace(/[̀-ͯ]/g, '')
      .replace(/[^A-Za-z0-9 ._-]+/g, ' ')
      .trim()
      .replace(/\s+/g, '-')
      .replace(/-{2,}/g, '-')
      .replace(/^[.-]+|[.-]+$/g, '')
      .slice(0, 60);
    return name || fallback;
  }

  async function fetchBlob(src) {
    const response = await fetch(src, { cache: 'no-store' });
    if (!response.ok) throw new Error(`${response.status} ${src}`);
    return response.blob();
  }

  const bytesOf = async (blob) => new Uint8Array(await blob.arrayBuffer());

  function extensionFor(blob, src) {
    if (EXTENSIONS[blob.type]) return EXTENSIONS[blob.type];
    const match = /\.([a-z0-9]{2,5})(?:[?#].*)?$/i.exec(src || '');
    return match ? match[1].toLowerCase() : 'jpg';
  }

  // Every image of a page, in order: [{ item, key }]
  function pageImages(page) {
    const found = [];
    (page.blocks || []).forEach((block) => (block.items || []).forEach((item) => {
      if (block.type === 'image' && item && item.src) found.push({ item, key: 'src' });
      if (block.type === 'products' && item && item.image) found.push({ item, key: 'image' });
    }));
    return found;
  }

  // Image slots left without a picture.
  function countEmptySlots(state) {
    let empty = 0;
    ((state && state.sections) || []).forEach((section) => section.pages.forEach((page) => page.blocks.forEach((block) => {
      if (block.type === 'image' && !(block.items[0] && block.items[0].src)) empty += 1;
    })));
    return empty;
  }

  function countImages(state) {
    return ((state && state.sections) || []).reduce((sum, section) => (
      sum + section.pages.reduce((n, page) => n + pageImages(page).length, 0)
    ), 0);
  }

  // Name of the ZIP (and of the folder inside it) for a name typed by the user,
  // or for the catalog's title when none is given.
  const folderName = (name, state) => cleanName(name || (state && state.meta && state.meta.title), 'Catalogo');

  // Resolves { blob, fileName, failed: [image sources that could not be read] }.
  // `name`: what the user typed as the download's name (optional).
  async function build(state, onProgress = () => {}, name = '') {
    const catalog = JSON.parse(JSON.stringify(state));
    const root = folderName(name, catalog);
    const entries = [];
    const failed = [];
    const copied = new Map(); // original src → path in the ZIP (an image used twice is stored once)
    const total = countImages(catalog) + SITE_FILES.length + 1;
    let done = 0;
    const step = () => onProgress(++done, total);

    const digits = Math.max(2, String(catalog.sections.length).length);

    for (const [s, section] of catalog.sections.entries()) {
      const folder = `secciones/${String(s + 1).padStart(digits, '0')}-${cleanName(section.title, 'Seccion')}`;
      for (const [p, page] of section.pages.entries()) {
        const side = section.pages.length === 2 ? (p === 0 ? '-izquierda' : '-derecha') : '';
        const base = `pagina-${p + 1}${side}`;
        const images = pageImages(page);
        for (const [i, { item, key }] of images.entries()) {
          const src = item[key];
          if (copied.has(src)) {
            item[key] = copied.get(src);
            step();
            continue;
          }
          try {
            const blob = await fetchBlob(src);
            const path = `${folder}/${base}${images.length > 1 ? `-${i + 1}` : ''}.${extensionFor(blob, src)}`;
            entries.push({ path: `${root}/${path}`, data: await bytesOf(blob) });
            item[key] = path;
            copied.set(src, path);
          } catch (e) {
            console.warn('[Tucan] no se pudo incluir la imagen en la descarga', src, e);
            failed.push(src);
          }
          step();
        }
      }
    }

    const encoder = new TextEncoder();
    for (const file of SITE_FILES) {
      entries.push({ path: `${root}/${file}`, data: await bytesOf(await fetchBlob(file)) });
      step();
    }
    const css = await (await fetchBlob(CSS_FILE)).text();
    entries.push({ path: `${root}/index.css`, data: encoder.encode(minifyCss(css)) });
    step();

    // The browser tab shows the name typed for the download, as typed
    // (with accents and spaces); without one, the catalog's title.
    const title = String(name || '').trim() || (catalog.meta && catalog.meta.title) || 'Catálogo';
    entries.push({ path: `${root}/index.html`, data: encoder.encode(viewerHtml(title)) });

    // Only what the viewer reads, on one line. The viewer also sets the tab
    // title from meta.title, so it carries the same name.
    const data = { meta: { ...catalog.meta, title }, sections: catalog.sections };
    const source = `// Catálogo exportado (solo lectura).\nwindow.TUCAN_CATALOG = ${JSON.stringify(data)};\n`;
    entries.push({ path: `${root}/catalog-data.js`, data: encoder.encode(source) });

    return { blob: makeZip(entries), fileName: `${root}.zip`, failed };
  }

  function save(blob, fileName) {
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = fileName;
    document.body.appendChild(link);
    link.click();
    link.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 60000);
  }

  async function download(state, onProgress, name) {
    const result = await build(state, onProgress, name);
    save(result.blob, result.fileName);
    return result;
  }

  window.TucanDownload = {
    // fetch cannot read files of a page opened directly from disk.
    available: () => location.protocol === 'http:' || location.protocol === 'https:',
    countEmptySlots,
    fileNameFor: (name, state) => `${folderName(name, state)}.zip`,
    build,
    download,
  };
})();
