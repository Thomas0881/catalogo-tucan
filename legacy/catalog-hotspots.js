(() => {
  'use strict';

  /*
   * Product links editor ("Enlaces de productos").
   * Lets the editor mark zones on an image and give each one a link.
   * Zones can be found automatically with an in-browser object detector
   * (TensorFlow.js + COCO-SSD, loaded on demand) and then adjusted by hand.
   */

  const State = window.TucanState;
  const uid = State.uid;

  const TFJS_URL = 'https://cdn.jsdelivr.net/npm/@tensorflow/tfjs@4.22.0/dist/tf.min.js';
  const COCO_URL = 'https://cdn.jsdelivr.net/npm/@tensorflow-models/coco-ssd@2.2.3/dist/coco-ssd.min.js';
  const MIN_SCORE = 0.3;
  const MIN_SIZE = 0.02; // smallest zone, as a fraction of the image

  // COCO-SSD class names → Spanish labels. People are skipped on purpose:
  // in a catalog they are models in the ad, not products to sell.
  const LABELS = {
    bicycle: 'Bicicleta', car: 'Carro', motorcycle: 'Moto', airplane: 'Avión', bus: 'Bus', train: 'Tren',
    truck: 'Camión', boat: 'Bote', 'traffic light': 'Semáforo', 'fire hydrant': 'Hidrante', 'stop sign': 'Señal de pare',
    'parking meter': 'Parquímetro', bench: 'Banca', bird: 'Pájaro', cat: 'Gato', dog: 'Perro', horse: 'Caballo',
    sheep: 'Oveja', cow: 'Vaca', elephant: 'Elefante', bear: 'Oso', zebra: 'Cebra', giraffe: 'Jirafa',
    backpack: 'Morral', umbrella: 'Sombrilla', handbag: 'Bolso', tie: 'Corbata', suitcase: 'Maleta',
    frisbee: 'Frisbee', skis: 'Esquís', snowboard: 'Snowboard', 'sports ball': 'Balón', kite: 'Cometa',
    'baseball bat': 'Bate', 'baseball glove': 'Guante', skateboard: 'Patineta', surfboard: 'Tabla de surf',
    'tennis racket': 'Raqueta', bottle: 'Botella', 'wine glass': 'Copa', cup: 'Vaso / taza', fork: 'Tenedor',
    knife: 'Cuchillo', spoon: 'Cuchara', bowl: 'Tazón', banana: 'Banano', apple: 'Manzana', sandwich: 'Sándwich',
    orange: 'Naranja', broccoli: 'Brócoli', carrot: 'Zanahoria', 'hot dog': 'Perro caliente', pizza: 'Pizza',
    donut: 'Dona', cake: 'Torta', chair: 'Silla', couch: 'Sofá', 'potted plant': 'Planta', bed: 'Cama',
    'dining table': 'Mesa', toilet: 'Sanitario', tv: 'Televisor', laptop: 'Portátil', mouse: 'Mouse',
    remote: 'Control remoto', keyboard: 'Teclado', 'cell phone': 'Celular', microwave: 'Microondas',
    oven: 'Horno', toaster: 'Tostadora', sink: 'Lavaplatos', refrigerator: 'Nevera', book: 'Libro',
    clock: 'Reloj', vase: 'Florero', scissors: 'Tijeras', 'teddy bear': 'Peluche', 'hair drier': 'Secador',
    toothbrush: 'Cepillo de dientes',
  };

  const $el = (tag, className, text) => {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (text !== undefined && text !== null) node.textContent = String(text);
    return node;
  };
  const clamp = (n, min, max) => Math.min(max, Math.max(min, n));
  const dialogs = () => window.TucanDialogs || {};

  /* ───────────── URL handling ───────────── */

  // Accepts "tienda.com/x" (adds https://), full URLs, mailto: and tel:.
  // Returns { url, ok } — ok is false when the text cannot be a safe link.
  function normalizeUrl(input) {
    const text = String(input || '').trim();
    if (!text) return { url: '', ok: true };
    const candidate = /^[a-z][a-z0-9+.-]*:/i.test(text) ? text : `https://${text}`;
    const safe = window.TucanRender.safeUrl(candidate);
    return safe ? { url: safe, ok: true } : { url: text, ok: false };
  }

  /* ───────────── Detector (lazy loaded) ───────────── */

  let modelPromise = null;

  function loadScript(src) {
    return new Promise((resolve, reject) => {
      const existing = document.querySelector(`script[data-src="${src}"]`);
      if (existing) {
        if (existing.dataset.loaded) resolve();
        else existing.addEventListener('load', resolve);
        return;
      }
      const script = document.createElement('script');
      script.src = src;
      script.async = true;
      script.crossOrigin = 'anonymous';
      script.dataset.src = src;
      script.onload = () => { script.dataset.loaded = '1'; resolve(); };
      script.onerror = () => reject(new Error('network'));
      document.head.appendChild(script);
    });
  }

  function loadModel() {
    if (!modelPromise) {
      modelPromise = loadScript(TFJS_URL)
        .then(() => loadScript(COCO_URL))
        .then(() => window.cocoSsd.load({ base: 'mobilenet_v2' }))
        .catch((error) => {
          modelPromise = null; // allow a retry
          throw error;
        });
    }
    return modelPromise;
  }

  function overlap(a, b) {
    const x1 = Math.max(a.x, b.x);
    const y1 = Math.max(a.y, b.y);
    const x2 = Math.min(a.x + a.w, b.x + b.w);
    const y2 = Math.min(a.y + a.h, b.y + b.h);
    const inter = Math.max(0, x2 - x1) * Math.max(0, y2 - y1);
    const union = a.w * a.h + b.w * b.h - inter;
    return union ? inter / union : 0;
  }

  async function detect(src) {
    const model = await loadModel();
    const image = new Image();
    image.src = src;
    await image.decode();
    const found = await model.detect(image, 30, MIN_SCORE);
    const W = image.naturalWidth;
    const H = image.naturalHeight;
    return found
      .filter((item) => item.class !== 'person')
      .map((item) => {
        const [bx, by, bw, bh] = item.bbox;
        const x = clamp(bx / W, 0, 1);
        const y = clamp(by / H, 0, 1);
        return {
          x,
          y,
          w: clamp(bw / W, MIN_SIZE, 1 - x),
          h: clamp(bh / H, MIN_SIZE, 1 - y),
          label: LABELS[item.class] || item.class,
          score: item.score,
        };
      });
  }

  /* ───────────── Studio ───────────── */

  let studio = null; // current session

  function blockIn(state, id) {
    for (const section of state.sections) {
      for (const page of section.pages) {
        const block = page.blocks.find((item) => item.id === id);
        if (block) return block;
      }
    }
    return null;
  }

  function open(blockId, options = {}) {
    const block = blockIn(State.get(), blockId);
    const item = block && block.items[0];
    if (!item || !item.src) return;
    if (studio) close(true);

    studio = {
      blockId,
      src: item.src,
      spots: (item.hotspots || []).map((spot) => ({ ...spot })),
      selected: null,
      drawing: false,
      dirty: false,
      onSave: options.onSave,
      previousFocus: document.activeElement,
      gesture: null,
      nodes: {},
    };
    build();
  }

  function build() {
    const n = studio.nodes;
    n.root = $el('div', 'hs-studio');
    n.root.setAttribute('role', 'dialog');
    n.root.setAttribute('aria-modal', 'true');
    n.root.setAttribute('aria-label', 'Enlaces de productos');

    const panel = $el('div', 'hs-panel');
    panel.tabIndex = -1;
    n.panel = panel;

    // Header
    const head = $el('div', 'hs-head');
    const titles = $el('div', 'hs-head__titles');
    titles.appendChild($el('h2', 'hs-head__title', 'Enlaces de productos'));
    titles.appendChild($el('p', 'hs-head__sub', 'Marca los productos de la imagen y asígnales un link. En la revista, el lector podrá hacer clic sobre ellos.'));
    head.appendChild(titles);
    const closeBtn = $el('button', 'hs-icon-btn', '×');
    closeBtn.type = 'button';
    closeBtn.setAttribute('aria-label', 'Cerrar');
    closeBtn.addEventListener('click', requestClose);
    head.appendChild(closeBtn);
    panel.appendChild(head);

    // Body: stage + sidebar
    const body = $el('div', 'hs-body');

    const stage = $el('div', 'hs-stage');
    const canvas = $el('div', 'hs-canvas');
    const img = $el('img', 'hs-canvas__img');
    img.src = studio.src;
    img.alt = '';
    img.draggable = false;
    canvas.appendChild(img);
    const boxes = $el('div', 'hs-boxes');
    canvas.appendChild(boxes);
    stage.appendChild(canvas);
    const stageHint = $el('div', 'hs-stage__hint');
    stage.appendChild(stageHint);
    body.appendChild(stage);
    Object.assign(n, { stage, canvas, img, boxes, stageHint });

    const side = $el('div', 'hs-side');
    const tools = $el('div', 'hs-tools');
    n.detectBtn = $el('button', 'hs-btn hs-btn--primary');
    n.detectBtn.type = 'button';
    n.detectBtn.innerHTML = '<span aria-hidden="true">✨</span> Detectar productos';
    n.detectBtn.addEventListener('click', runDetection);
    n.drawBtn = $el('button', 'hs-btn');
    n.drawBtn.type = 'button';
    n.drawBtn.innerHTML = '<span aria-hidden="true">▭</span> Dibujar zona';
    n.drawBtn.addEventListener('click', () => setDrawing(!studio.drawing));
    tools.appendChild(n.detectBtn);
    tools.appendChild(n.drawBtn);
    side.appendChild(tools);
    n.status = $el('p', 'hs-status');
    n.status.setAttribute('role', 'status');
    side.appendChild(n.status);
    n.list = $el('div', 'hs-list');
    side.appendChild(n.list);
    body.appendChild(side);
    panel.appendChild(body);

    // Footer
    const foot = $el('div', 'hs-foot');
    n.count = $el('span', 'hs-foot__count');
    foot.appendChild(n.count);
    const cancel = $el('button', 'hs-btn', 'Cancelar');
    cancel.type = 'button';
    cancel.addEventListener('click', requestClose);
    const save = $el('button', 'hs-btn hs-btn--primary', 'Guardar cambios');
    save.type = 'button';
    save.addEventListener('click', commit);
    foot.appendChild(cancel);
    foot.appendChild(save);
    panel.appendChild(foot);

    n.root.appendChild(panel);
    document.body.appendChild(n.root);

    // Events
    n.root.addEventListener('keydown', onKeyDown);
    n.root.addEventListener('pointerdown', (event) => {
      if (event.target === n.root) requestClose();
    });
    canvas.addEventListener('pointerdown', onCanvasPointerDown);
    img.addEventListener('load', layoutCanvas);
    n.onResize = () => layoutCanvas();
    window.addEventListener('resize', n.onResize);

    if (img.complete) layoutCanvas();
    renderBoxes();
    renderList();
    setStatus('');
    updateHint();
    panel.focus();
  }

  // Size the canvas to the image (contain) so boxes can use plain percentages.
  function layoutCanvas() {
    const { stage, canvas, img } = studio.nodes;
    if (!img.naturalWidth) return;
    const pad = 24;
    const W = stage.clientWidth - pad * 2;
    const H = stage.clientHeight - pad * 2;
    const scale = Math.min(W / img.naturalWidth, H / img.naturalHeight);
    canvas.style.width = `${Math.max(40, Math.round(img.naturalWidth * scale))}px`;
    canvas.style.height = `${Math.max(40, Math.round(img.naturalHeight * scale))}px`;
  }

  function setStatus(text, tone = '') {
    const { status } = studio.nodes;
    status.textContent = text;
    status.dataset.tone = tone;
    status.hidden = !text;
  }

  function updateHint() {
    const { stageHint, canvas, drawBtn } = studio.nodes;
    canvas.classList.toggle('is-drawing', studio.drawing);
    drawBtn.classList.toggle('is-active', studio.drawing);
    drawBtn.setAttribute('aria-pressed', String(studio.drawing));
    stageHint.textContent = studio.drawing
      ? 'Arrastra sobre la imagen para marcar un producto · Esc para terminar'
      : 'Arrastra una zona para moverla · usa la esquina para cambiar su tamaño';
  }

  function setDrawing(on) {
    studio.drawing = Boolean(on);
    updateHint();
  }

  function markDirty() {
    studio.dirty = true;
  }

  /* ── Boxes on the image ── */

  function renderBoxes() {
    const { boxes } = studio.nodes;
    boxes.replaceChildren();
    studio.spots.forEach((spot, index) => {
      const box = $el('div', 'hs-box');
      box.dataset.id = spot.id;
      box.classList.toggle('is-selected', spot.id === studio.selected);
      box.classList.toggle('is-missing', !spot.url);
      box.style.left = `${spot.x * 100}%`;
      box.style.top = `${spot.y * 100}%`;
      box.style.width = `${spot.w * 100}%`;
      box.style.height = `${spot.h * 100}%`;
      box.appendChild($el('span', 'hs-box__num', index + 1));
      if (spot.label) box.appendChild($el('span', 'hs-box__label', spot.label));
      const handle = $el('span', 'hs-box__handle');
      handle.dataset.role = 'resize';
      box.appendChild(handle);
      boxes.appendChild(box);
    });
    const { count } = studio.nodes;
    const linked = studio.spots.filter((spot) => normalizeUrl(spot.url).ok && spot.url).length;
    count.textContent = studio.spots.length
      ? `${studio.spots.length} ${studio.spots.length === 1 ? 'zona' : 'zonas'} · ${linked} con link`
      : '';
  }

  function select(id, { focusField = false } = {}) {
    studio.selected = id;
    renderBoxes();
    studio.nodes.list.querySelectorAll('.hs-card').forEach((card) => {
      const on = card.dataset.id === id;
      card.classList.toggle('is-selected', on);
      if (on) {
        card.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
        if (focusField) {
          const input = card.querySelector('[data-field="url"]');
          if (input) input.focus();
        }
      }
    });
  }

  function pointInCanvas(event) {
    const rect = studio.nodes.canvas.getBoundingClientRect();
    return {
      x: clamp((event.clientX - rect.left) / rect.width, 0, 1),
      y: clamp((event.clientY - rect.top) / rect.height, 0, 1),
    };
  }

  function onCanvasPointerDown(event) {
    if (event.button !== 0) return;
    const { canvas } = studio.nodes;
    const p = pointInCanvas(event);
    const boxEl = event.target.closest('.hs-box');

    if (boxEl && !studio.drawing) {
      const spot = studio.spots.find((item) => item.id === boxEl.dataset.id);
      if (!spot) return;
      select(spot.id);
      studio.gesture = {
        type: event.target.dataset.role === 'resize' ? 'resize' : 'move',
        spot,
        start: p,
        origin: { ...spot },
      };
    } else {
      // Dragging on empty image (or anywhere in draw mode) draws a new zone.
      // A plain click just deselects: the tentative zone is dropped if too small.
      if (!boxEl) select(null);
      const spot = { id: uid('hs'), x: p.x, y: p.y, w: 0, h: 0, label: '', url: '' };
      studio.gesture = { type: 'draw', spot, start: p, added: false };
    }

    canvas.setPointerCapture(event.pointerId);
    canvas.addEventListener('pointermove', onCanvasPointerMove);
    canvas.addEventListener('pointerup', onCanvasPointerUp, { once: true });
    canvas.addEventListener('pointercancel', onCanvasPointerUp, { once: true });
    event.preventDefault();
  }

  function onCanvasPointerMove(event) {
    const g = studio && studio.gesture;
    if (!g) return;
    const p = pointInCanvas(event);
    const dx = p.x - g.start.x;
    const dy = p.y - g.start.y;
    const s = g.spot;

    if (g.type === 'move') {
      s.x = clamp(g.origin.x + dx, 0, 1 - s.w);
      s.y = clamp(g.origin.y + dy, 0, 1 - s.h);
    } else if (g.type === 'resize') {
      s.w = clamp(g.origin.w + dx, MIN_SIZE, 1 - s.x);
      s.h = clamp(g.origin.h + dy, MIN_SIZE, 1 - s.y);
    } else {
      s.x = Math.min(g.start.x, p.x);
      s.y = Math.min(g.start.y, p.y);
      s.w = Math.abs(dx);
      s.h = Math.abs(dy);
      if (!g.added && s.w > 0.01 && s.h > 0.01) {
        g.added = true;
        studio.spots.push(s);
        studio.selected = s.id;
      }
    }
    if (g.type !== 'draw' || g.added) {
      markDirty();
      renderBoxes();
    }
  }

  function onCanvasPointerUp() {
    const { canvas } = studio.nodes;
    canvas.removeEventListener('pointermove', onCanvasPointerMove);
    const g = studio.gesture;
    studio.gesture = null;
    if (!g) return;

    if (g.type === 'draw') {
      if (!g.added) return;
      if (g.spot.w < MIN_SIZE || g.spot.h < MIN_SIZE) {
        studio.spots = studio.spots.filter((item) => item !== g.spot);
        renderBoxes();
        return;
      }
      renderList();
      select(g.spot.id, { focusField: true });
      return;
    }
    renderList();
    select(g.spot.id);
  }

  /* ── Sidebar list ── */

  function renderList() {
    const { list } = studio.nodes;
    list.replaceChildren();

    if (!studio.spots.length) {
      const empty = $el('div', 'hs-empty');
      empty.appendChild($el('p', 'hs-empty__title', 'Aún no hay productos marcados'));
      empty.appendChild($el('p', 'hs-empty__text', 'Usa «Detectar productos» para que la IA los busque, o arrastra sobre la imagen para marcarlos a mano.'));
      list.appendChild(empty);
      return;
    }

    studio.spots.forEach((spot, index) => {
      const card = $el('div', 'hs-card');
      card.dataset.id = spot.id;
      card.classList.toggle('is-selected', spot.id === studio.selected);

      const top = $el('div', 'hs-card__top');
      top.appendChild($el('span', 'hs-card__num', index + 1));
      const name = $el('input', 'hs-input hs-input--name');
      name.type = 'text';
      name.placeholder = 'Nombre del producto';
      name.value = spot.label;
      name.dataset.field = 'label';
      top.appendChild(name);
      const del = $el('button', 'hs-icon-btn hs-icon-btn--danger', '✕');
      del.type = 'button';
      del.title = 'Quitar zona';
      del.setAttribute('aria-label', `Quitar zona ${index + 1}`);
      del.dataset.action = 'delete';
      top.appendChild(del);
      card.appendChild(top);

      const url = $el('input', 'hs-input');
      url.type = 'url';
      url.inputMode = 'url';
      url.placeholder = 'Link, ej. droguerialaeconomia.com/producto';
      url.value = spot.url;
      url.dataset.field = 'url';
      card.appendChild(url);

      const check = normalizeUrl(spot.url);
      const note = $el('p', 'hs-card__note');
      if (!spot.url) {
        note.textContent = 'Sin link: no será clicable en la revista';
        note.dataset.tone = 'warn';
      } else if (!check.ok) {
        note.textContent = 'Link no válido';
        note.dataset.tone = 'error';
      } else {
        note.textContent = 'Se abre en una pestaña nueva';
        note.dataset.tone = 'ok';
      }
      card.appendChild(note);
      list.appendChild(card);
    });

    list.oninput = onListInput;
    list.onchange = onListChange;
    list.onclick = onListClick;
    list.onfocusin = (event) => {
      const card = event.target.closest('.hs-card');
      if (card && card.dataset.id !== studio.selected) {
        studio.selected = card.dataset.id;
        renderBoxes();
        list.querySelectorAll('.hs-card').forEach((c) => c.classList.toggle('is-selected', c === card));
      }
    };
  }

  function spotFromEvent(event) {
    const card = event.target.closest('.hs-card');
    return card ? studio.spots.find((spot) => spot.id === card.dataset.id) : null;
  }

  function onListInput(event) {
    const spot = spotFromEvent(event);
    const field = event.target.dataset.field;
    if (!spot || !field) return;
    spot[field] = event.target.value;
    markDirty();
    renderBoxes();
  }

  // On blur: tidy the URL (add https://) and refresh the validation note.
  function onListChange(event) {
    const spot = spotFromEvent(event);
    if (!spot || event.target.dataset.field !== 'url') return;
    const check = normalizeUrl(event.target.value);
    spot.url = check.url;
    renderList();
    renderBoxes();
  }

  function onListClick(event) {
    const spot = spotFromEvent(event);
    if (!spot) return;
    if (event.target.closest('[data-action="delete"]')) {
      removeSpot(spot.id);
    } else if (spot.id !== studio.selected) {
      select(spot.id);
    }
  }

  function removeSpot(id) {
    studio.spots = studio.spots.filter((spot) => spot.id !== id);
    if (studio.selected === id) studio.selected = null;
    markDirty();
    renderBoxes();
    renderList();
  }

  /* ── Detection ── */

  async function runDetection() {
    const { detectBtn } = studio.nodes;
    const session = studio;
    detectBtn.disabled = true;
    detectBtn.classList.add('is-busy');
    setStatus(modelPromise ? 'Analizando la imagen…' : 'Cargando el reconocimiento de objetos (solo la primera vez)…', 'busy');

    try {
      const found = await detect(session.src);
      if (studio !== session) return; // closed meanwhile
      const fresh = found.filter((item) => !session.spots.some((spot) => overlap(spot, item) > 0.55));
      fresh.forEach((item) => session.spots.push({
        id: uid('hs'), x: item.x, y: item.y, w: item.w, h: item.h, label: item.label, url: '',
      }));
      if (fresh.length) {
        markDirty();
        setStatus(`Se encontraron ${fresh.length} ${fresh.length === 1 ? 'objeto' : 'objetos'}. Revisa los nombres, ajusta las zonas y escribe el link de cada uno.`, 'ok');
      } else if (found.length) {
        setStatus('Los objetos detectados ya estaban marcados.', 'ok');
      } else {
        setStatus('No se reconocieron objetos en esta imagen. Puedes marcarlos a mano arrastrando sobre ella.', 'warn');
      }
      renderBoxes();
      renderList();
    } catch (error) {
      if (studio !== session) return;
      const message = error && error.message === 'network'
        ? 'No se pudo descargar el reconocimiento de objetos. Revisa tu conexión a internet e inténtalo de nuevo.'
        : (error && error.name === 'SecurityError')
          ? 'El navegador bloqueó el análisis de esta imagen. Abre el catálogo desde un servidor (por ejemplo Live Server) o vuelve a subir la imagen.'
          : 'No se pudo analizar la imagen. Puedes marcar los productos a mano.';
      setStatus(message, 'error');
    } finally {
      if (studio === session) {
        detectBtn.disabled = false;
        detectBtn.classList.remove('is-busy');
      }
    }
  }

  /* ── Keyboard, save, close ── */

  function onKeyDown(event) {
    event.stopPropagation(); // keep carousel / editor shortcuts out
    const typing = /^(INPUT|TEXTAREA)$/.test(event.target.tagName);
    if (event.key === 'Escape') {
      event.preventDefault();
      if (studio.drawing) setDrawing(false);
      else if (typing) event.target.blur();
      else requestClose();
    } else if ((event.key === 'Delete' || event.key === 'Backspace') && !typing && studio.selected) {
      event.preventDefault();
      removeSpot(studio.selected);
    }
  }

  function commit() {
    const spots = studio.spots
      .filter((spot) => spot.w >= MIN_SIZE && spot.h >= MIN_SIZE)
      .map((spot) => {
        const check = normalizeUrl(spot.url);
        return {
          id: spot.id,
          x: spot.x,
          y: spot.y,
          w: spot.w,
          h: spot.h,
          label: spot.label.trim(),
          url: check.ok ? check.url : '',
        };
      });
    const { blockId, onSave } = studio;
    State.update((state) => {
      const block = blockIn(state, blockId);
      if (block && block.items[0]) block.items[0].hotspots = spots;
    });
    close(true);
    if (onSave) onSave(spots);
  }

  async function requestClose() {
    if (!studio) return;
    if (studio.dirty && dialogs().confirm) {
      const session = studio;
      const discard = await dialogs().confirm({
        title: '¿Descartar los cambios?',
        message: 'Hay zonas o links sin guardar en esta imagen.',
        confirmText: 'Descartar',
        cancelText: 'Seguir editando',
      });
      if (!discard || studio !== session) return;
    }
    close(true);
  }

  function close() {
    if (!studio) return;
    const { root, onResize } = studio.nodes;
    window.removeEventListener('resize', onResize);
    root.classList.add('is-closing');
    window.setTimeout(() => root.remove(), 160);
    const focus = studio.previousFocus;
    studio = null;
    if (focus && focus.focus) focus.focus();
  }

  window.TucanHotspots = {
    open,
    isOpen: () => Boolean(studio),
    close: requestClose,
  };
})();
