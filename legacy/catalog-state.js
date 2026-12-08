(() => {
  'use strict';

  // The catalog being edited lives in this browser (IndexedDB: room for many
  // images, kept as data URLs). Each copy of the page keeps its own key, named
  // after its path, so two copies on the same site or disk do not mix.
  const LEGACY_KEY = 'tucan-catalog-v1';
  const STORAGE_KEY = `${LEGACY_KEY}:${location.pathname}`;
  // Keys used by older versions in localStorage, read once and then removed.
  const OLD_KEYS = (() => {
    const keys = [];
    if (location.protocol === 'file:') {
      const parts = decodeURIComponent(location.pathname).split('/').filter(Boolean);
      parts.pop(); // index.html
      keys.push(`${LEGACY_KEY}:${parts.join('\\')}`);
    }
    keys.push(LEGACY_KEY);
    return keys;
  })();
  const DB_NAME = 'tucan-catalog';
  const DB_STORE = 'state';
  const SAVE_DELAY = 300;
  const VERSION = 1;
  const IMAGES = [
    'public/pages/separata-diciembre-portada.webp',
    ...Array.from({ length: 14 }, (_, i) => `public/pages/separata-diciembre-pagina-${i + 2}.webp`),
  ];

  // How a page distributes its blocks. Images fill whatever space the layout gives them.
  const LAYOUTS = ['single', 'stack', 'columns', 'grid', 'feature-left', 'feature-right'];
  const IMAGE_FITS = ['cover', 'contain'];
  // How many image slots each layout's template has.
  const LAYOUT_CELLS = { single: 1, stack: 2, columns: 2, grid: 4, 'feature-left': 3, 'feature-right': 3 };

  const listeners = new Set();
  let state = null;
  let error = '';

  const uid = (prefix) => `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
  const str = (value, fallback = '') => (typeof value === 'string' ? value : fallback);
  const clamp = (n, min, max) => Math.min(max, Math.max(min, n));

  function imageBlock(src, alt) {
    return {
      id: uid('blk'),
      type: 'image',
      columns: 1,
      fit: 'cover',
      items: [{ id: uid('it'), src, alt, hotspots: [] }],
    };
  }

  // A page with no images gets its layout's template: empty slots ready to fill.
  // Pages that already have images are left alone, so a slot removed on purpose
  // does not come back.
  function withTemplate(page) {
    if (!page.blocks.some((block) => block.type === 'image')) {
      for (let i = 0; i < (LAYOUT_CELLS[page.layout] || 1); i += 1) page.blocks.push(imageBlock('', ''));
    }
    return page;
  }

  function newPage(layout = 'single') {
    return withTemplate({ id: uid('pg'), title: '', subtitle: '', layout, blocks: [] });
  }

  function defaultState() {
    const sections = [{
      id: uid('sec'),
      title: 'Portada',
      pages: [{
        id: uid('pg'),
        title: '',
        subtitle: '',
        layout: 'single',
        blocks: [imageBlock(IMAGES[0], 'Portada')],
      }],
    }];

    for (let page = 2; page <= 15; page += 2) {
      sections.push({
        id: uid('sec'),
        title: `Sección ${(page - 2) / 2 + 1}`,
        pages: [
          {
            id: uid('pg'), title: '', subtitle: '', layout: 'single',
            blocks: [imageBlock(`public/pages/separata-diciembre-pagina-${page}.webp`, `Página ${page}`)],
          },
          {
            id: uid('pg'), title: '', subtitle: '', layout: 'single',
            blocks: [imageBlock(`public/pages/separata-diciembre-pagina-${page + 1}.webp`, `Página ${page + 1}`)],
          },
        ],
      });
    }

    return {
      version: VERSION,
      meta: { title: 'Separata Economía — Diciembre 2026', accent: '#8c6d31' },
      sections,
    };
  }

  // Clickable product zones on an image. Coordinates are fractions (0..1) of
  // the image itself, so they survive layout, fit and screen-size changes.
  function normalizeHotspots(raw) {
    if (!Array.isArray(raw)) return [];
    const unit = (n) => clamp(Number(n) || 0, 0, 1);
    return raw.slice(0, 60).map((spot) => {
      const x = unit(spot && spot.x);
      const y = unit(spot && spot.y);
      return {
        id: str(spot && spot.id) || uid('hs'),
        x,
        y,
        w: clamp(Number(spot && spot.w) || 0, 0.01, 1 - x),
        h: clamp(Number(spot && spot.h) || 0, 0.01, 1 - y),
        label: str(spot && spot.label).slice(0, 120),
        url: str(spot && spot.url).slice(0, 2000),
      };
    });
  }

  function normalizeBlock(raw) {
    const type = ['products', 'text', 'image'].includes(raw && raw.type) ? raw.type : 'products';
    const columns = clamp(Number(raw && raw.columns) || 1, 1, 4);
    const items = Array.isArray(raw && raw.items) ? raw.items.slice(0, 60) : [];
    const block = { id: str(raw && raw.id) || uid('blk'), type, columns, items: [] };

    if (type === 'products') {
      block.items = items.map((item) => ({
        id: str(item && item.id) || uid('pr'),
        name: str(item && item.name),
        description: str(item && item.description),
        price: str(item && item.price),
        oldPrice: str(item && item.oldPrice),
        badge: str(item && item.badge),
        image: str(item && item.image),
      }));
    } else if (type === 'text') {
      block.items = [{
        id: uid('it'),
        title: str(items[0] && items[0].title),
        body: str(items[0] && items[0].body),
      }];
    } else {
      block.items = [{
        id: uid('it'),
        src: str(items[0] && items[0].src),
        alt: str(items[0] && items[0].alt),
        hotspots: normalizeHotspots(items[0] && items[0].hotspots),
      }];
      block.fit = IMAGE_FITS.includes(raw && raw.fit) ? raw.fit : 'cover';
    }
    return block;
  }

  function normalizePage(raw) {
    const blocks = Array.isArray(raw && raw.blocks) ? raw.blocks.slice(0, 40) : [];
    let layout = LAYOUTS.includes(raw && raw.layout) ? raw.layout : '';
    if (!layout) {
      // Older saves stored left/right on each image: turn that into a page layout.
      const side = blocks.find((b) => b && b.type === 'image' && (b.align === 'left' || b.align === 'right'));
      layout = side ? `feature-${side.align}` : 'stack';
    }
    // A single full-page image looks the same as "Completa"; name it that way so
    // the template does not ask for a second slot.
    if (layout === 'stack' && blocks.length <= 1) layout = 'single';
    return withTemplate({
      id: str(raw && raw.id) || uid('pg'),
      title: str(raw && raw.title),
      subtitle: str(raw && raw.subtitle),
      layout,
      blocks: blocks.map(normalizeBlock),
    });
  }

  function normalize(raw) {
    const meta = raw && typeof raw.meta === 'object' && raw.meta ? raw.meta : {};
    const sections = Array.isArray(raw && raw.sections) ? raw.sections.slice(0, 100) : [];
    const accent = str(meta.accent);

    return {
      version: VERSION,
      savedAt: Number(raw && raw.savedAt) || 0,
      meta: {
        title: str(meta.title, 'Separata Economía — Diciembre 2026'),
        accent: /^#[0-9a-f]{6}$/i.test(accent) ? accent : '#8c6d31',
      },
      sections: sections.map((section) => ({
        id: str(section && section.id) || uid('sec'),
        title: str(section && section.title, 'Sin título'),
        pages: (Array.isArray(section && section.pages) ? section.pages.slice(0, 2) : []).map(normalizePage),
      })),
    };
  }

  /* ── IndexedDB ── */

  let dbPromise = null;

  function openDb() {
    if (!dbPromise) {
      dbPromise = new Promise((resolve, reject) => {
        const request = indexedDB.open(DB_NAME, 1);
        request.onupgradeneeded = () => request.result.createObjectStore(DB_STORE);
        request.onsuccess = () => resolve(request.result);
        request.onerror = () => reject(request.error);
      });
      dbPromise.catch(() => { dbPromise = null; });
    }
    return dbPromise;
  }

  async function dbRun(mode, action) {
    const db = await openDb();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(DB_STORE, mode);
      const request = action(tx.objectStore(DB_STORE));
      tx.oncomplete = () => resolve(request && request.result);
      tx.onerror = () => reject(tx.error);
      tx.onabort = () => reject(tx.error);
    });
  }

  const readSaved = () => dbRun('readonly', (store) => store.get(STORAGE_KEY));
  const writeSaved = (data) => dbRun('readwrite', (store) => store.put(data, STORAGE_KEY));

  function setError(message) {
    if (message === error) return;
    error = message;
    listeners.forEach((fn) => {
      try { fn(state); } catch (e) { console.error(e); }
    });
  }

  // Many small edits in a row become one write.
  let saveTimer = null;
  function scheduleWrite() {
    window.clearTimeout(saveTimer);
    saveTimer = window.setTimeout(() => {
      // A copy: later edits must not change what is being written.
      writeSaved(JSON.parse(JSON.stringify(state)))
        .then(() => setError(''))
        .catch((e) => {
          console.error('[Tucan] no se pudo guardar el catálogo', e);
          setError('No se pudo guardar en este navegador: espacio lleno. Usa «Descargar» para no perder el catálogo.');
        });
    }, SAVE_DELAY);
  }

  // Every change is kept in this browser. To share the catalog, «Descargar».
  function persist() {
    state.savedAt = Date.now();
    scheduleWrite();
    listeners.forEach((fn) => {
      try { fn(state); } catch (e) { console.error(e); }
    });
  }

  // Older versions saved in localStorage: moved here once, then removed there.
  function takeOldSave() {
    try {
      for (const key of OLD_KEYS) {
        const raw = localStorage.getItem(key);
        if (raw) {
          OLD_KEYS.forEach((k) => localStorage.removeItem(k));
          return JSON.parse(raw);
        }
      }
    } catch (e) { /* nothing to move */ }
    return null;
  }

  // The catalog that comes with the page (public/catalog-data.js) and the copy
  // in this browser: whichever was saved last wins. On another computer there
  // is no local copy, so the page's catalog is what shows up.
  async function load() {
    let local = null;
    try {
      local = (await readSaved()) || null;
    } catch (e) {
      error = 'No se pudo leer el guardado de este navegador.';
    }
    const old = local ? null : takeOldSave();
    if (old) local = old;

    const project = window.TUCAN_CATALOG && typeof window.TUCAN_CATALOG === 'object' ? window.TUCAN_CATALOG : null;
    const savedAt = (data) => (data && Number(data.savedAt)) || 0;
    const source = project && (!local || savedAt(project) >= savedAt(local)) ? project : local;

    if (source) {
      state = normalize(source);
      if (source !== project && old) scheduleWrite(); // finish moving the old save
    } else {
      state = defaultState();
      persist();
    }
    return state;
  }

  /* ── Catalog built from the images already in public/pages ── */

  // True when at least one page shows an image (empty slots do not count).
  function hasImages() {
    return Boolean(state) && state.sections.some((section) => section.pages.some((page) => page.blocks.some((block) => (
      block.type === 'image'
        ? Boolean(block.items[0] && block.items[0].src)
        : block.type === 'products' && block.items.some((item) => item.image)
    ))));
  }

  // The browser cannot list public/pages, so these usual names are tried one by one.
  const PROBE_NAMES = [
    'public/pages/separata-diciembre-portada.webp',
    ...Array.from({ length: 59 }, (_, i) => `public/pages/separata-diciembre-pagina-${i + 2}.webp`),
  ];

  const imageExists = (src) => new Promise((resolve) => {
    const img = new Image();
    img.onload = () => resolve(true);
    img.onerror = () => resolve(false);
    img.src = src;
  });

  // Cover first, then natural order (pagina-2, pagina-3 … pagina-10).
  function sortImages(paths) {
    const isCover = (p) => /portada|cover/i.test(p.split('/').pop());
    return [...new Set(paths)].sort((a, b) => (
      (isCover(b) - isCover(a)) || a.localeCompare(b, undefined, { numeric: true, sensitivity: 'base' })
    ));
  }

  // Same shape as the default catalog: the cover alone, then two pages per section.
  function sectionsFromImages(paths) {
    const name = (p) => p.split('/').pop().replace(/\.[^.]+$/, '');
    const page = (src) => ({ id: uid('pg'), title: '', subtitle: '', layout: 'single', blocks: [imageBlock(src, name(src))] });
    const sections = [];
    let rest = paths;
    if (/portada|cover/i.test(name(paths[0]))) {
      sections.push({ id: uid('sec'), title: 'Portada', pages: [page(paths[0])] });
      rest = paths.slice(1);
    }
    for (let i = 0; i < rest.length; i += 2) {
      sections.push({
        id: uid('sec'),
        title: `Sección ${i / 2 + 1}`,
        pages: rest.slice(i, i + 2).map(page),
      });
    }
    return sections;
  }

  // If the catalog shows no images but public/pages has some, the catalog is
  // rebuilt from them, so a folder with images never shows "no hay catálogo".
  // `skip()` lets the caller cancel (e.g. while a «Borrar todo» is emptying the folder).
  async function fillFromFolder(skip) {
    if (!state || hasImages()) return false;
    if (skip && skip()) return false;

    const found = await Promise.all(PROBE_NAMES.map(imageExists));
    const paths = PROBE_NAMES.filter((_, i) => found[i]);
    if (!paths.length || hasImages() || (skip && skip())) return false;

    state = normalize({ meta: state.meta, sections: sectionsFromImages(sortImages(paths)) });
    persist();
    console.info(`[Tucan] catálogo armado con ${paths.length} imágenes de public/pages`);
    return true;
  }

  /* ── Images deleted from public/pages outside the editor ── */

  // Only project files are checked; links to other sites are left alone.
  const isProjectFile = (src) => typeof src === 'string' && src.startsWith('public/');

  // The query string skips the browser cache, which may still hold a deleted file.
  const fileExists = (src) => imageExists(`${src}${src.includes('?') ? '&' : '?'}check=${Date.now()}`);

  function pageHasContent(page) {
    return page.blocks.some((block) => {
      if (block.type === 'image') return Boolean(block.items[0] && block.items[0].src);
      if (block.type === 'text') return Boolean(block.items[0] && (block.items[0].title || block.items[0].body));
      return block.items.length > 0;
    });
  }

  // Drops the images whose file no longer exists, then the pages left with
  // nothing on them, then the sections left with no pages. Empty slots on
  // pages whose images were not touched stay as they are.
  async function pruneMissing() {
    if (!state) return false;
    const srcs = new Set();
    state.sections.forEach((section) => section.pages.forEach((page) => page.blocks.forEach((block) => {
      if (block.type === 'image' && block.items[0] && isProjectFile(block.items[0].src)) srcs.add(block.items[0].src);
      if (block.type === 'products') block.items.forEach((item) => { if (isProjectFile(item.image)) srcs.add(item.image); });
    })));
    if (!srcs.size) return false;

    const list = [...srcs];
    const found = await Promise.all(list.map(fileExists));
    const missing = new Set(list.filter((_, i) => !found[i]));
    if (!missing.size) return false;

    let changed = false;
    state.sections = state.sections.filter((section) => {
      const before = section.pages.length;
      section.pages = section.pages.filter((page) => {
        let touched = false;
        page.blocks = page.blocks.filter((block) => {
          if (block.type === 'image' && block.items[0] && missing.has(block.items[0].src)) {
            touched = true;
            return false;
          }
          if (block.type === 'products') {
            block.items.forEach((item) => {
              if (missing.has(item.image)) { item.image = ''; touched = true; }
            });
          }
          return true;
        });
        if (touched) changed = true;
        return !touched || pageHasContent(page);
      });
      return section.pages.length > 0 || before === 0;
    });
    if (!changed) return false;

    persist();
    console.info(`[Tucan] ${missing.size} imágenes ya no están en public/pages: se quitaron del catálogo`, [...missing]);
    return true;
  }

  // Called when an image fails to load in the page: checks the folder shortly after.
  let pruneTimer = null;
  function schedulePrune() {
    window.clearTimeout(pruneTimer);
    pruneTimer = window.setTimeout(() => {
      pruneMissing().catch((e) => console.error('[Tucan] no se pudieron revisar las imágenes', e));
    }, 300);
  }

  window.TucanState = {
    uid,
    hasImages,
    fillFromFolder,
    pruneMissing,
    schedulePrune,
    LAYOUTS,
    newPage,
    load,
    get: () => state,
    getError: () => error,
    subscribe(fn) {
      listeners.add(fn);
      return () => listeners.delete(fn);
    },
    update(mutator) {
      if (!state) return;
      mutator(state);
      persist();
    },
    replace(next) {
      state = normalize(next);
      persist();
    },
    reset() {
      state = defaultState();
      persist();
    },
    clear() {
      state = { version: VERSION, savedAt: 0, meta: state.meta, sections: [] };
      persist();
    },
    toJSON() {
      return JSON.stringify(state, null, 2);
    },
  };
})();
