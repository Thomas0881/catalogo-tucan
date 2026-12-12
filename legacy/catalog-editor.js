(() => {
  'use strict';

  const State = window.TucanState;
  const uid = State.uid;
  const TYPE_LABELS = { products: 'Productos', text: 'Texto', image: 'Imagen' };
  // Page layouts: number of cells in the mini icon, label and a one-line explanation.
  const LAYOUTS = [
    { id: 'single', label: 'Completa', cells: 1, note: 'Una sola imagen ocupa toda la página.' },
    { id: 'stack', label: 'Apiladas', cells: 2, note: 'Los bloques van uno debajo del otro, a todo el ancho.' },
    { id: 'columns', label: 'Lado a lado', cells: 2, note: 'Los bloques se reparten en columnas del mismo ancho.' },
    { id: 'grid', label: 'Cuadrícula', cells: 4, note: 'Los bloques se ordenan de a dos por fila.' },
    { id: 'feature-left', label: 'Grande izq.', cells: 3, note: 'El primer bloque ocupa la mitad izquierda; los demás se apilan a la derecha.' },
    { id: 'feature-right', label: 'Grande der.', cells: 3, note: 'El primer bloque ocupa la mitad derecha; los demás se apilan a la izquierda.' },
  ];
  // Sections are named by position: the first is the cover, the rest are numbered.
  const sectionName = (index) => (index === 0 ? 'Portada' : `Sección ${index}`);
  const isFeature = (layout) => layout === 'feature-left' || layout === 'feature-right';
  const $ = (selector) => document.querySelector(selector);

  let editing = false;
  let callbacks = {};
  let current = { slides: [], index: 0 };
  let lastKey = null;
  let pop = null;
  let hintShown = false;

  let editbar;
  let toggle;
  let titleBtn;
  let railLeft;
  let railRight;
  let popover;
  let statusEl;
  let emptyState;
  let hintToast;
  let sliderEl;

  /* ───────────── DOM helpers ───────────── */

  function el(tag, className, text) {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (text !== undefined && text !== null) node.textContent = String(text);
    return node;
  }

  function uiBtn(text, action, data = {}, className = 'ui-btn') {
    const node = el('button', className, text);
    node.type = 'button';
    node.dataset.action = action;
    Object.keys(data).forEach((key) => { node.dataset[key] = data[key]; });
    return node;
  }

  function iconBtn(glyph, action, data = {}, extra = '') {
    return uiBtn(glyph, action, data, `ui-btn ui-btn--icon ${extra}`.trim());
  }

  function field(label, name, value, options = {}) {
    const wrap = el('label', 'ui-field');
    wrap.appendChild(el('span', 'ui-field__label', label));
    const input = el(options.multiline ? 'textarea' : 'input', 'ui-field__input');
    if (options.multiline) input.rows = options.rows || 3;
    else input.type = options.type || 'text';
    input.value = value == null ? '' : String(value);
    input.dataset.field = name;
    wrap.appendChild(input);
    return wrap;
  }

  function fileButton(label, scope, id, className = 'ui-btn') {
    const wrap = el('label', `${className} ui-btn--file`);
    wrap.appendChild(el('span', '', label));
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = 'image/*';
    input.dataset.action = 'file';
    input.dataset.scope = scope;
    input.dataset.id = id;
    wrap.appendChild(input);
    return wrap;
  }

  const attr = (name, value) => `[${name}="${String(value).replace(/"/g, '\\"')}"]`;

  /* ───────────── Model helpers ───────────── */

  const getState = () => State.get();

  function sectionIn(state, id) {
    return state.sections.find((section) => section.id === id) || null;
  }

  function pageIn(state, id) {
    for (const section of state.sections) {
      const index = section.pages.findIndex((page) => page.id === id);
      if (index >= 0) return { section, page: section.pages[index], index };
    }
    return null;
  }

  function blockIn(state, id) {
    for (const section of state.sections) {
      for (const page of section.pages) {
        const block = page.blocks.find((item) => item.id === id);
        if (block) return { section, page, block };
      }
    }
    return null;
  }

  function productIn(state, id) {
    for (const section of state.sections) {
      for (const page of section.pages) {
        for (const block of page.blocks) {
          if (block.type !== 'products') continue;
          const product = block.items.find((item) => item.id === id);
          if (product) return { section, page, block, product };
        }
      }
    }
    return null;
  }

  const findSection = (id) => sectionIn(getState(), id);
  const findPage = (id) => pageIn(getState(), id);
  const findBlock = (id) => blockIn(getState(), id);
  const findProduct = (id) => productIn(getState(), id);

  function currentSection() {
    const slide = current.slides[current.index];
    if (slide) {
      const section = findSection(slide.sectionId);
      if (section) return section;
    }
    return getState().sections[0] || null;
  }

  function move(array, from, direction) {
    const to = from + direction;
    if (to < 0 || to >= array.length) return false;
    const temp = array[from];
    array[from] = array[to];
    array[to] = temp;
    return true;
  }

  const newPage = () => State.newPage();

  function newBlock(type) {
    if (type === 'text') {
      return { id: uid('blk'), type, columns: 1, items: [{ id: uid('it'), title: '', body: '' }] };
    }
    if (type === 'image') {
      return {
        id: uid('blk'),
        type,
        columns: 1,
        fit: 'cover',
        items: [{ id: uid('it'), src: '', alt: '', hotspots: [] }],
      };
    }
    return { id: uid('blk'), type: 'products', columns: 2, items: [] };
  }

  function newProduct() {
    return { id: uid('pr'), name: '', description: '', price: '', oldPrice: '', badge: '', image: '' };
  }

  /* ───────────── Dialogs (replace the browser's confirm / alert) ───────────── */

  const ICONS = {
    danger: '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 6h18"/><path d="M8 6V4h8v2"/><path d="M19 6l-1 14H6L5 6"/><path d="M10 11v6M14 11v6"/></svg>',
    info: '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="9.5"/><path d="M12 8v5"/><path d="M12 16.5v.01"/></svg>',
  };

  let activeDialog = null;

  // Resolves true when confirmed, false when cancelled (button, Esc or backdrop).
  // Optional: `content` (a node shown under the message), `icon` (trusted SVG
  // markup), `className` (extra class on the card) and `focusConfirm`.
  function showDialog({ title, message, confirmText = 'Aceptar', cancelText = 'Cancelar', tone = 'danger', alertOnly = false, content = null, icon = '', className = '', focusConfirm = false }) {
    if (activeDialog) activeDialog.finish(false);

    return new Promise((resolve) => {
      const previousFocus = document.activeElement;
      const backdrop = el('div', 'modal');
      const card = el('div', `modal__card modal__card--${tone} ${className}`.trim());
      card.setAttribute('role', alertOnly ? 'alertdialog' : 'dialog');
      card.setAttribute('aria-modal', 'true');
      card.setAttribute('aria-labelledby', 'modalTitle');
      card.setAttribute('aria-describedby', 'modalText');

      const iconBox = el('div', 'modal__icon');
      iconBox.innerHTML = icon || ICONS[tone] || ICONS.info; // static, trusted markup
      card.appendChild(iconBox);

      const heading = el('h2', 'modal__title', title);
      heading.id = 'modalTitle';
      card.appendChild(heading);
      if (message) {
        const text = el('p', 'modal__text', message);
        text.id = 'modalText';
        card.appendChild(text);
      }
      if (content) card.appendChild(content);

      const actions = el('div', 'modal__actions');
      let cancelBtn = null;
      if (!alertOnly) {
        cancelBtn = el('button', 'modal__btn modal__btn--ghost', cancelText);
        cancelBtn.type = 'button';
        actions.appendChild(cancelBtn);
      }
      const okBtn = el('button', `modal__btn modal__btn--${alertOnly ? 'primary' : tone}`, confirmText);
      okBtn.type = 'button';
      actions.appendChild(okBtn);
      card.appendChild(actions);
      backdrop.appendChild(card);

      function finish(result) {
        if (!activeDialog || activeDialog.backdrop !== backdrop) return;
        activeDialog = null;
        backdrop.classList.add('is-closing');
        window.setTimeout(() => backdrop.remove(), 160);
        if (previousFocus && previousFocus.focus) previousFocus.focus();
        resolve(result);
      }

      okBtn.addEventListener('click', () => finish(true));
      if (cancelBtn) cancelBtn.addEventListener('click', () => finish(false));
      backdrop.addEventListener('pointerdown', (event) => {
        if (event.target === backdrop) finish(false);
      });
      backdrop.addEventListener('keydown', (event) => {
        // Keep keys away from the carousel shortcuts underneath.
        event.stopPropagation();
        if (event.key === 'Escape') {
          event.preventDefault();
          finish(false);
        } else if (event.key === 'Tab') {
          // Keep focus inside the card (it may hold extra buttons, e.g. «Copiar»).
          const items = [...card.querySelectorAll('button:not([disabled]), input:not([disabled])')];
          const i = items.indexOf(document.activeElement);
          event.preventDefault();
          items[(i + (event.shiftKey ? items.length - 1 : 1)) % items.length].focus();
        }
      });

      document.body.appendChild(backdrop);
      activeDialog = { backdrop, finish };
      // Destructive actions start on "Cancelar" so Enter never deletes by accident.
      (focusConfirm ? okBtn : (cancelBtn || okBtn)).focus();
    });
  }

  const confirmDialog = (options) => showDialog(options);
  const alertDialog = (options) => showDialog({ tone: 'info', confirmText: 'Entendido', ...options, alertOnly: true });
  window.TucanDialogs = { confirm: confirmDialog, alert: alertDialog };

  /* ───────────── Product links (hotspots) ───────────── */

  const hotspotCount = (block) => {
    const item = block && block.items[0];
    return item && Array.isArray(item.hotspots) ? item.hotspots.filter((spot) => spot.url).length : 0;
  };

  function openHotspots(blockId) {
    if (!window.TucanHotspots) return;
    const loc = findBlock(blockId);
    const pageId = loc && loc.page.id;
    closePopover();
    window.TucanHotspots.open(blockId, {
      onSave: () => {
        callbacks.repaintNow && callbacks.repaintNow();
        if (pageId && findPage(pageId)) openPage(pageId);
      },
    });
  }

  /* ───────────── Popover shell ───────────── */

  function closePopover() {
    pop = null;
    popover.hidden = true;
    popover.replaceChildren();
    document.querySelectorAll('.is-editing').forEach((node) => node.classList.remove('is-editing'));
  }

  function setSelection(sectionId, pageId, blockId, productId) {
    pop = { sectionId, pageId, blockId, productId, kind: '' };
  }

  function openPage(pageId) {
    const loc = findPage(pageId);
    if (!loc) return;
    setSelection(loc.section.id, pageId, null, null);
    pop.kind = 'page';
    renderPopover();
  }

  function openBlock(blockId) {
    const loc = findBlock(blockId);
    if (!loc) return;
    setSelection(loc.section.id, loc.page.id, blockId, null);
    pop.kind = 'block';
    renderPopover();
  }

  function openProduct(productId) {
    const loc = findProduct(productId);
    if (!loc) return;
    setSelection(loc.section.id, loc.page.id, loc.block.id, productId);
    pop.kind = 'product';
    renderPopover();
  }

  function openSection() {
    const section = currentSection();
    if (!section) return;
    setSelection(section.id, null, null, null);
    pop.kind = 'section';
    renderPopover();
  }

  function anchorFor() {
    if (!pop) return null;
    if (pop.kind === 'page') return document.querySelector(attr('data-page-id', pop.pageId));
    if (pop.kind === 'block') return document.querySelector(attr('data-block-id', pop.blockId));
    if (pop.kind === 'product') return document.querySelector(attr('data-product-id', pop.productId));
    if (pop.kind === 'section') return titleBtn;
    if (pop.kind === 'delete') return editbar.querySelector('[data-action="delete"]');
    return null;
  }

  function positionPopover() {
    if (!pop || popover.hidden) return;
    const anchor = anchorFor();
    if (!anchor) {
      closePopover();
      return;
    }

    if (window.innerWidth <= 768) {
      popover.classList.add('popover--sheet');
      popover.style.left = '';
      popover.style.top = '';
      popover.style.visibility = '';
      return;
    }

    popover.classList.remove('popover--sheet');
    popover.style.visibility = 'hidden';
    popover.style.left = '0px';
    popover.style.top = '0px';

    const width = popover.offsetWidth;
    const height = popover.offsetHeight;
    const rect = anchor.getBoundingClientRect();
    const pad = 14;
    const topLimit = 70;

    let left;
    if (rect.right + pad + width <= window.innerWidth - pad) left = rect.right + pad;
    else if (rect.left - pad - width >= pad) left = rect.left - pad - width;
    else left = Math.max(pad, Math.min(window.innerWidth - width - pad, rect.left + rect.width / 2 - width / 2));

    let top = rect.top;
    if (top + height > window.innerHeight - pad) top = window.innerHeight - height - pad;
    top = Math.max(topLimit, top);
    if (height > window.innerHeight - topLimit - pad) top = topLimit;

    popover.style.left = `${Math.round(left)}px`;
    popover.style.top = `${Math.round(top)}px`;
    popover.style.visibility = '';
  }

  function renderPopover() {
    if (!pop) return;
    popover.replaceChildren();
    popover.hidden = false;
    popover.classList.remove('popover--sheet');

    if (pop.kind === 'page') buildPagePopover();
    else if (pop.kind === 'block') buildBlockPopover();
    else if (pop.kind === 'product') buildProductPopover();
    else if (pop.kind === 'section') buildSectionPopover();
    else if (pop.kind === 'delete') buildDeletePopover();

    positionPopover();
    markSelection();
  }

  function markSelection() {
    document.querySelectorAll('.is-editing').forEach((node) => node.classList.remove('is-editing'));
    const anchor = anchorFor();
    if (!anchor) return;
    if (pop.kind === 'page' || pop.kind === 'block' || pop.kind === 'product') {
      anchor.classList.add('is-editing');
    }
  }

  function popHead(eyebrow, title, options = {}) {
    const head = el('div', 'popover__head');
    const main = el('div', 'popover__head-main');
    if (options.back) {
      const back = iconBtn('←', 'back', {}, 'popover__back');
      back.setAttribute('aria-label', 'Volver');
      main.appendChild(back);
    }
    const heading = el('div', 'popover__heading');
    heading.appendChild(el('span', 'popover__eyebrow', eyebrow));
    heading.appendChild(el('h3', 'popover__title', title));
    main.appendChild(heading);
    head.appendChild(main);
    const closeBtn = iconBtn('×', 'close', {}, 'popover__close');
    closeBtn.setAttribute('aria-label', 'Cerrar');
    head.appendChild(closeBtn);
    return head;
  }

  /* ───────────── Popover builders ───────────── */

  function blockSummary(block) {
    if (block.type === 'products') {
      const count = block.items.length;
      return `${count} ${count === 1 ? 'producto' : 'productos'} · ${block.columns} col.`;
    }
    if (block.type === 'text') return (block.items[0] && block.items[0].title) || 'Texto libre';
    const item = block.items[0];
    return item && item.src ? 'Imagen cargada' : 'Sin imagen';
  }

  function blockRow(block, index, total, layout) {
    const row = el('div', 'list-row');
    const main = el('button', 'list-row__main');
    main.type = 'button';
    main.dataset.action = 'open-block';
    main.dataset.id = block.id;
    const name = el('span', 'list-row__name', TYPE_LABELS[block.type] || 'Bloque');
    if (index === 0 && isFeature(layout)) name.appendChild(el('span', 'list-row__tag', 'Grande'));
    main.appendChild(name);
    main.appendChild(el('span', 'list-row__meta', blockSummary(block)));
    row.appendChild(main);

    const tools = el('div', 'list-row__tools');
    if (index > 0) tools.appendChild(iconBtn('↑', 'move-block', { id: block.id, dir: '-1' }));
    if (index < total - 1) tools.appendChild(iconBtn('↓', 'move-block', { id: block.id, dir: '1' }));
    tools.appendChild(iconBtn('✕', 'del-block', { id: block.id }, 'ui-btn--danger'));
    row.appendChild(tools);
    return row;
  }

  function productRow(item, index) {
    const row = el('div', 'list-row');
    const main = el('button', 'list-row__main');
    main.type = 'button';
    main.dataset.action = 'open-product';
    main.dataset.id = item.id;

    if (item.image) {
      const img = el('img', 'list-row__thumb');
      img.src = item.image;
      img.alt = '';
      main.appendChild(img);
    } else {
      main.appendChild(el('span', 'list-row__thumb list-row__thumb--empty', index + 1));
    }

    const text = el('span', 'list-row__text');
    text.appendChild(el('span', 'list-row__name', item.name || `Producto ${index + 1}`));
    if (item.price) text.appendChild(el('span', 'list-row__meta', item.price));
    main.appendChild(text);
    row.appendChild(main);
    row.appendChild(iconBtn('✕', 'del-product', { id: item.id }, 'ui-btn--danger'));
    return row;
  }

  function imageSlot(block, index, total, label, size) {
    const item = block.items[0] || {};
    const row = el('div', 'img-slot');

    // The thumbnail itself is the upload button.
    const thumb = el('label', `img-slot__thumb${item.src ? '' : ' img-slot__thumb--empty'}`);
    thumb.title = item.src ? 'Cambiar imagen' : 'Subir imagen';
    if (item.src) {
      const img = el('img');
      img.src = item.src;
      img.alt = '';
      thumb.appendChild(img);
    } else {
      thumb.appendChild(el('span', '', '＋'));
    }
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = 'image/*';
    input.dataset.action = 'file';
    input.dataset.scope = 'block';
    input.dataset.id = block.id;
    thumb.appendChild(input);
    row.appendChild(thumb);

    const info = el('div', 'img-slot__info');
    info.appendChild(el('span', 'img-slot__name', label));
    if (size) {
      const dims = el('span', 'img-slot__size', `Ideal: ${window.TucanRender.formatSize(size)}`);
      dims.title = 'Tamaño recomendado para que la imagen llene su espacio sin recortes ni pérdida de nitidez';
      info.appendChild(dims);
    }
    const links = hotspotCount(block);
    info.appendChild(el('span', 'img-slot__meta', item.src
      ? (links ? `${links} ${links === 1 ? 'producto enlazado' : 'productos enlazados'}` : 'Clic en la miniatura para cambiar')
      : 'Clic en ＋ para subir'));
    row.appendChild(info);

    const tools = el('div', 'list-row__tools');
    if (item.src) {
      const linkBtn = uiBtn('🔗', 'hotspots', { id: block.id }, `ui-btn ui-btn--icon img-slot__links${links ? ' has-links' : ''}`);
      linkBtn.title = 'Enlaces de productos';
      linkBtn.setAttribute('aria-label', `Enlaces de productos (${links})`);
      if (links) linkBtn.appendChild(el('span', 'img-slot__links-count', links));
      tools.appendChild(linkBtn);
    }
    if (index > 0) tools.appendChild(iconBtn('↑', 'move-block', { id: block.id, dir: '-1' }));
    if (index < total - 1) tools.appendChild(iconBtn('↓', 'move-block', { id: block.id, dir: '1' }));
    tools.appendChild(iconBtn('✕', 'del-block', { id: block.id }, 'ui-btn--danger'));
    row.appendChild(tools);
    return row;
  }

  function slotLabel(layout, index, imageNumber) {
    if (isFeature(layout)) {
      if (index === 0) return `Grande (${layout === 'feature-left' ? 'izquierda' : 'derecha'})`;
      return `Lado ${layout === 'feature-left' ? 'derecho' : 'izquierdo'} ${index}`;
    }
    return `Imagen ${imageNumber}`;
  }

  function buildPagePopover() {
    const loc = findPage(pop.pageId);
    if (!loc) return closePopover();
    const { section, page, index } = loc;
    const layout = page.layout || 'stack';

    popover.appendChild(popHead('Página', `Página ${index + 1}`));
    const body = el('div', 'popover__body');

    body.appendChild(el('p', 'popover__label', 'Distribución'));
    const picker = el('div', 'layout-pick');
    LAYOUTS.forEach((option) => {
      const btn = uiBtn('', 'set-layout', { value: option.id }, `layout-pick__btn${option.id === layout ? ' is-active' : ''}`);
      // Tooltip lists the ideal size of each slot this layout would create.
      const preview = { layout: option.id, blocks: Array.from({ length: option.cells }, (_, i) => ({ id: `p${i}` })) };
      const sizes = Object.values(window.TucanRender.slotSizes(preview)).map(window.TucanRender.formatSize);
      const unique = [...new Set(sizes)];
      btn.title = `${option.note}\nImágenes ideales: ${unique.join(' · ')}`;
      const icon = el('span', `layout-icon layout-icon--${option.id}`);
      for (let i = 0; i < option.cells; i += 1) icon.appendChild(el('span'));
      btn.appendChild(icon);
      btn.appendChild(el('span', 'layout-pick__label', option.label));
      picker.appendChild(btn);
    });
    body.appendChild(picker);

    body.appendChild(el('p', 'popover__label', 'Imágenes'));
    const slotSizeMap = window.TucanRender.slotSizes(page);
    let imageNumber = 0;
    page.blocks.forEach((block, i) => {
      if (block.type === 'image') {
        imageNumber += 1;
        body.appendChild(imageSlot(block, i, page.blocks.length, slotLabel(layout, i, imageNumber), slotSizeMap[block.id]));
      } else {
        // Leftover product/text blocks: still listed so they can be removed or edited.
        body.appendChild(blockRow(block, i, page.blocks.length, layout));
      }
    });
    body.appendChild(uiBtn('＋ Agregar imagen', 'add-block', { type: 'image' }, 'ui-btn ui-btn--primary ui-btn--block'));
    popover.appendChild(body);

    if (section.pages.length > 1) {
      const foot = el('div', 'popover__foot');
      foot.appendChild(uiBtn('Borrar esta página', 'del-page', { id: page.id }, 'ui-btn ui-btn--danger-solid'));
      popover.appendChild(foot);
    }
  }

  function buildBlockPopover() {
    const loc = findBlock(pop.blockId);
    if (!loc) return closePopover();
    const { block } = loc;

    popover.appendChild(popHead('Editar bloque', TYPE_LABELS[block.type] || 'Bloque', { back: true }));
    const body = el('div', 'popover__body');

    if (block.type === 'products') {
      body.appendChild(el('p', 'popover__label', 'Columnas'));
      const seg = el('div', 'seg');
      [1, 2, 3, 4].forEach((n) => {
        seg.appendChild(uiBtn(String(n), 'set-columns', { value: String(n) }, `seg__btn${block.columns === n ? ' is-active' : ''}`));
      });
      body.appendChild(seg);
      body.appendChild(el('p', 'popover__label', 'Productos'));
      if (!block.items.length) body.appendChild(el('p', 'popover__empty', 'Agrega el primer producto de este bloque.'));
      block.items.forEach((item, i) => body.appendChild(productRow(item, i)));
      body.appendChild(uiBtn('＋ Agregar producto', 'add-product', {}, 'ui-btn ui-btn--primary ui-btn--block'));
    } else if (block.type === 'text') {
      body.appendChild(field('Título del bloque', 'block-title', block.items[0] && block.items[0].title));
      body.appendChild(field('Texto (una línea por párrafo)', 'block-body', block.items[0] && block.items[0].body, { multiline: true, rows: 5 }));
    } else {
      const item = block.items[0] || {};
      if (item.src) {
        const img = el('img', 'popover__preview');
        img.src = item.src;
        img.alt = '';
        body.appendChild(img);
      } else {
        body.appendChild(el('div', 'popover__preview popover__preview--empty', 'Sin imagen'));
      }
      if (item.src) {
        const links = hotspotCount(block);
        const linkBtn = uiBtn('', 'hotspots', { id: block.id }, 'ui-btn ui-btn--primary ui-btn--block');
        linkBtn.appendChild(el('span', '', '🔗 Enlaces de productos'));
        if (links) linkBtn.appendChild(el('span', 'ui-btn__badge', links));
        body.appendChild(linkBtn);
      }
      body.appendChild(fileButton('Subir / reemplazar imagen', 'block', block.id, 'ui-btn ui-btn--block'));
      if (item.src && hotspotCount(block)) {
        body.appendChild(el('p', 'popover__note', 'Si reemplazas la imagen se quitarán sus enlaces de productos.'));
      }

      const fit = block.fit === 'contain' ? 'contain' : 'cover';
      body.appendChild(el('p', 'popover__label', 'Ajuste de la imagen'));
      const fitSeg = el('div', 'seg');
      [['cover', 'Rellenar espacio'], ['contain', 'Mostrar completa']].forEach(([value, label]) => {
        fitSeg.appendChild(uiBtn(label, 'set-fit', { value }, `seg__btn${fit === value ? ' is-active' : ''}`));
      });
      body.appendChild(fitSeg);
      body.appendChild(el('p', 'popover__note', fit === 'cover'
        ? 'Cubre todo su espacio; puede recortar los bordes.'
        : 'Se ve entera; puede dejar franjas vacías.'));

      if (item.src) body.appendChild(uiBtn('Quitar imagen', 'clear-image', { scope: 'block', id: block.id }, 'ui-btn ui-btn--small ui-btn--danger'));
    }

    popover.appendChild(body);
    const foot = el('div', 'popover__foot');
    foot.appendChild(uiBtn('Eliminar bloque', 'del-block', { id: block.id }, 'ui-btn ui-btn--small ui-btn--danger'));
    popover.appendChild(foot);
  }

  function buildProductPopover() {
    const loc = findProduct(pop.productId);
    if (!loc) return closePopover();
    const { product, block } = loc;
    const index = block.items.findIndex((item) => item.id === product.id);

    popover.appendChild(popHead('Editar producto', `Producto ${index + 1}`, { back: true }));
    const body = el('div', 'popover__body');

    const media = el('div', 'product-editor');
    if (product.image) {
      const img = el('img', 'product-editor__thumb');
      img.src = product.image;
      img.alt = '';
      media.appendChild(img);
    } else {
      media.appendChild(el('div', 'product-editor__thumb product-editor__thumb--empty', 'Sin foto'));
    }
    const mediaActions = el('div', 'product-editor__actions');
    mediaActions.appendChild(fileButton('Subir foto', 'product', product.id));
    if (product.image) {
      mediaActions.appendChild(uiBtn('Quitar', 'clear-image', { scope: 'product', id: product.id }, 'ui-btn ui-btn--small ui-btn--danger'));
    }
    media.appendChild(mediaActions);
    body.appendChild(media);

    body.appendChild(field('Nombre', 'product-name', product.name));
    body.appendChild(field('Descripción', 'product-description', product.description, { multiline: true, rows: 2 }));
    body.appendChild(field('Precio (ej. $ 1.290)', 'product-price', product.price));
    body.appendChild(field('Precio anterior', 'product-oldprice', product.oldPrice));
    body.appendChild(field('Etiqueta / badge', 'product-badge', product.badge));
    popover.appendChild(body);

    const foot = el('div', 'popover__foot');
    foot.appendChild(iconBtn('↑', 'move-product', { id: product.id, dir: '-1' }));
    foot.appendChild(iconBtn('↓', 'move-product', { id: product.id, dir: '1' }));
    foot.appendChild(uiBtn('Eliminar producto', 'del-product', { id: product.id }, 'ui-btn ui-btn--small ui-btn--danger'));
    popover.appendChild(foot);
  }

  function openDelete() {
    const section = currentSection();
    if (!section) return;
    setSelection(section.id, null, null, null);
    pop.kind = 'delete';
    renderPopover();
  }

  function dangerOption(title, detail, action, data = {}) {
    const btn = uiBtn('', action, data, 'danger-option');
    btn.appendChild(el('span', 'danger-option__title', title));
    btn.appendChild(el('span', 'danger-option__detail', detail));
    return btn;
  }

  function buildDeletePopover() {
    const section = findSection(pop.sectionId);
    if (!section) return closePopover();
    const index = getState().sections.findIndex((item) => item.id === section.id);

    popover.appendChild(popHead('Borrar', sectionName(index)));
    const body = el('div', 'popover__body');

    if (section.pages.length > 1) {
      section.pages.forEach((page, i) => {
        const side = i === 0 ? 'izquierda' : 'derecha';
        body.appendChild(dangerOption(
          `Borrar página ${side}`,
          'La sección queda con una sola página.',
          'del-page',
          { id: page.id },
        ));
      });
    } else {
      body.appendChild(el('p', 'popover__note', 'Esta sección tiene una sola página: para quitarla, borra la sección completa.'));
    }

    body.appendChild(dangerOption(
      'Borrar sección completa',
      `Elimina ${section.pages.length === 1 ? 'su página' : 'sus 2 páginas'} y todas sus imágenes.`,
      'del-section',
    ));

    // Starting over: kept apart from the per-section options.
    body.appendChild(el('hr', 'popover__divider'));
    const total = getState().sections.length;
    body.appendChild(dangerOption(
      'Borrar todo el catálogo',
      `Elimina las ${total} ${total === 1 ? 'sección' : 'secciones'} para empezar uno desde cero.`,
      'clear-catalog',
    ));
    popover.appendChild(body);
  }

  // Empties the catalog saved in this browser.
  async function clearCatalog() {
    closePopover();
    const total = getState().sections.length;
    const ok = await confirmDialog({
      title: '¿Borrar todo el catálogo?',
      message: `Se eliminarán las ${total} ${total === 1 ? 'sección' : 'secciones'} con todas sus páginas, imágenes y links. Esto no se puede deshacer.`,
      confirmText: 'Borrar todo',
    });
    if (!ok) return;

    State.clear();
    callbacks.repaintNow && callbacks.repaintNow();
    updateChrome();
  }

  function buildSectionPopover() {
    const section = findSection(pop.sectionId);
    if (!section) return closePopover();
    const sections = getState().sections;
    const index = sections.findIndex((item) => item.id === section.id);

    popover.appendChild(popHead('Sección', sectionName(index)));
    const body = el('div', 'popover__body');
    body.appendChild(el('p', 'popover__note', `${section.pages.length} ${section.pages.length === 1 ? 'página' : 'páginas'} · máximo 2`));

    if (section.pages.length < 2) {
      const add = el('div', 'add-row');
      add.appendChild(uiBtn('＋ Página a la izquierda', 'add-page-left', {}, 'ui-chip'));
      add.appendChild(uiBtn('＋ Página a la derecha', 'add-page-right', {}, 'ui-chip'));
      body.appendChild(add);
    } else {
      body.appendChild(uiBtn('⇄ Intercambiar páginas izquierda y derecha', 'swap-pages', { id: section.id }, 'ui-btn ui-btn--block'));
    }
    popover.appendChild(body);

    const foot = el('div', 'popover__foot');
    if (index > 0) foot.appendChild(iconBtn('↑', 'move-section', { dir: '-1' }));
    if (index < sections.length - 1) foot.appendChild(iconBtn('↓', 'move-section', { dir: '1' }));
    foot.appendChild(uiBtn('Borrar sección completa', 'del-section', {}, 'ui-btn ui-btn--danger-solid'));
    popover.appendChild(foot);
  }

  /* ───────────── Chrome ───────────── */

  // Save indicator: "Guardando…" right after a change, then "Guardado" (with the
  // time in the tooltip), or "Sin guardar" if localStorage refused the write.
  let saveTimer = null;
  let lastSavedAt = null;
  const STATUS_TEXT = { saving: 'Guardando…', saved: 'Guardado', error: 'Sin guardar' };

  function renderStatus(status) {
    if (!statusEl) return;
    statusEl.dataset.state = status;
    statusEl.querySelector('.save-status__text').textContent = STATUS_TEXT[status];
    const time = lastSavedAt && lastSavedAt.toLocaleTimeString('es', { hour: '2-digit', minute: '2-digit' });
    const where = 'en este navegador (para compartirlo, usa «Descargar»)';
    statusEl.title = status === 'error'
      ? State.getError()
      : (time ? `Último guardado a las ${time}, ${where}` : `Cambios guardados ${where}`);
  }

  function updateStatus() {
    if (State.getError()) renderStatus('error');
    else if (!saveTimer) renderStatus('saved');
  }

  function onStateSaved() {
    window.clearTimeout(saveTimer);
    if (State.getError()) {
      saveTimer = null;
      renderStatus('error');
      return;
    }
    renderStatus('saving');
    saveTimer = window.setTimeout(() => {
      saveTimer = null;
      lastSavedAt = new Date();
      renderStatus('saved');
      statusEl.classList.remove('is-pulse');
      void statusEl.offsetWidth; // restart the confirmation animation
      statusEl.classList.add('is-pulse');
    }, 550);
  }

  /* ───────────── Theme ───────────── */

  function applyTheme(theme) {
    const value = theme === 'dark' ? 'dark' : 'light';
    document.documentElement.dataset.theme = value;
    // Both switches (view mode and edit bar) stay in sync.
    document.querySelectorAll('[data-action="theme"]').forEach((btn) => {
      const active = btn.dataset.value === value;
      btn.classList.toggle('is-active', active);
      btn.setAttribute('aria-pressed', String(active));
    });
    return value;
  }

  function setTheme(theme) {
    const value = applyTheme(theme);
    try { localStorage.setItem('tucan-theme', value); } catch (e) { /* theme just won't persist */ }
  }

  function setRail(rail, visible, hint) {
    rail.hidden = !visible;
    if (hint) {
      rail.title = hint;
      rail.setAttribute('aria-label', hint);
      const label = rail.querySelector('.rail__hint');
      if (label) label.textContent = hint;
    }
  }

  function updateChrome() {
    const state = getState();
    const section = currentSection();
    const index = section ? state.sections.findIndex((item) => item.id === section.id) : -1;

    if (section) {
      titleBtn.disabled = false;
      titleBtn.replaceChildren(el('strong', '', sectionName(index)));
    } else {
      titleBtn.disabled = true;
      titleBtn.replaceChildren(el('strong', '', 'Sin secciones'));
    }

    const twoPages = Boolean(section && section.pages.length >= 2);
    setRail(railLeft, Boolean(editing && section && !twoPages), 'Página a la izquierda');
    setRail(railRight, Boolean(editing), !section || twoPages ? 'Nueva sección' : 'Página a la derecha');

    emptyState.hidden = !(editing && !state.sections.length);
    updateStatus();
  }

  const SWAP_ICON = '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M7 4 3 8l4 4"/><path d="M3 8h13"/><path d="m17 20 4-4-4-4"/><path d="M21 16H8"/></svg>';

  function renderChips() {
    document.querySelectorAll('.page-chip, .page-swap').forEach((chip) => chip.remove());
    if (!editing) return;

    // Swap button centred on the spine of every two-page spread.
    document.querySelectorAll('.slider .slide--pair').forEach((slideEl) => {
      const first = slideEl.querySelector('.page');
      const loc = first && findPage(first.dataset.pageId);
      if (!loc) return;
      const btn = el('button', 'page-swap');
      btn.type = 'button';
      btn.dataset.sectionId = loc.section.id;
      btn.setAttribute('aria-label', 'Intercambiar páginas izquierda y derecha');
      btn.innerHTML = SWAP_ICON; // static, trusted markup
      btn.appendChild(el('span', 'page-swap__hint', 'Intercambiar páginas'));
      slideEl.appendChild(btn);
    });

    document.querySelectorAll('.slider .page').forEach((pageEl) => {
      const loc = findPage(pageEl.dataset.pageId);
      const layout = (loc && loc.page.layout) || 'single';
      const option = LAYOUTS.find((item) => item.id === layout) || LAYOUTS[0];
      const chip = el('button', 'page-chip');
      chip.type = 'button';
      chip.dataset.pageId = pageEl.dataset.pageId;
      chip.title = `Cambiar la distribución de esta página (ahora: ${option.label})`;

      // Mini drawing of the page's current layout, so the button explains itself.
      const icon = el('span', `layout-icon layout-icon--${option.id} page-chip__layout`);
      for (let i = 0; i < option.cells; i += 1) icon.appendChild(el('span'));
      chip.appendChild(icon);
      chip.appendChild(el('span', 'page-chip__label', 'Distribución'));
      chip.appendChild(el('span', 'page-chip__page', loc ? `Pág. ${loc.index + 1}` : 'Pág.'));
      pageEl.appendChild(chip);
    });
  }

  function showHint() {
    if (hintShown) return;
    hintShown = true;
    hintToast.hidden = false;
    window.setTimeout(() => { hintToast.hidden = true; }, 4500);
  }

  function setEditing(next) {
    editing = Boolean(next);
    document.body.classList.toggle('editing', editing);
    editbar.hidden = !editing;
    toggle.hidden = editing;
    toggle.setAttribute('aria-expanded', String(editing));
    if (!editing) closePopover();
    updateChrome();
    renderChips();
    if (editing) showHint();
    // Remembered for this tab so a reload keeps the editor open.
    try { sessionStorage.setItem(EDITING_KEY, editing ? '1' : '0'); } catch (e) { /* not kept */ }
  }

  const EDITING_KEY = 'tucan-editing';

  // After a reload (e.g. Live Server reacting to an uploaded image), reopen the editor.
  function restoreEditing() {
    let was = false;
    try { was = sessionStorage.getItem(EDITING_KEY) === '1'; } catch (e) { /* not kept */ }
    if (was && !editing) {
      hintShown = true; // the hint was already seen before the reload
      setEditing(true);
    }
  }

  /* ───────────── Actions ───────────── */

  function addBlock(type) {
    const loc = findPage(pop.pageId);
    if (!loc) return;
    const block = newBlock(type);
    State.update((state) => {
      const found = pageIn(state, loc.page.id);
      if (found) found.page.blocks.push(block);
    });
    callbacks.repaintNow && callbacks.repaintNow();
    if (type === 'image') {
      openPage(loc.page.id);
      const input = popover.querySelector(`input[data-action="file"]${attr('data-id', block.id)}`);
      if (input) input.click();
      return;
    }
    openBlock(block.id);
  }

  function moveBlock(id, direction) {
    State.update((state) => {
      const found = blockIn(state, id);
      if (!found) return;
      const index = found.page.blocks.findIndex((item) => item.id === id);
      if (index >= 0) move(found.page.blocks, index, direction);
    });
    callbacks.repaintNow && callbacks.repaintNow();
    renderPopover();
  }

  async function deleteBlock(id) {
    const found = findBlock(id);
    if (!found) return;
    const isImage = found.block.type === 'image';
    const ok = await confirmDialog({
      title: isImage ? '¿Quitar esta imagen?' : '¿Quitar este bloque?',
      message: isImage
        ? 'Se quitará este recuadro de la página junto con su imagen.'
        : 'Se quitará este bloque de la página.',
      confirmText: 'Quitar',
    });
    if (!ok || !findBlock(id)) return;
    const pageId = found.page.id;
    State.update((state) => {
      const target = blockIn(state, id);
      if (target) target.page.blocks = target.page.blocks.filter((block) => block.id !== id);
    });
    callbacks.repaintNow && callbacks.repaintNow();
    openPage(pageId);
  }

  function setColumns(value) {
    State.update((state) => {
      const found = blockIn(state, pop.blockId);
      if (found) found.block.columns = Number(value);
    });
    callbacks.repaintNow && callbacks.repaintNow();
    renderPopover();
  }

  // Choosing a layout also builds its template: empty image slots up to the
  // layout's cell count. Switching to a smaller layout drops only EMPTY slots
  // from the end, never an image that was already uploaded.
  function setLayout(value) {
    const option = LAYOUTS.find((item) => item.id === value);
    if (!option) return;
    State.update((state) => {
      const found = pageIn(state, pop.pageId);
      if (!found) return;
      const page = found.page;
      page.layout = value;

      const isEmptyImage = (block) => block.type === 'image' && !(block.items[0] && block.items[0].src);
      let images = page.blocks.filter((block) => block.type === 'image').length;
      while (images < option.cells) {
        page.blocks.push(newBlock('image'));
        images += 1;
      }
      for (let i = page.blocks.length - 1; i >= 0 && images > option.cells; i -= 1) {
        if (isEmptyImage(page.blocks[i])) {
          page.blocks.splice(i, 1);
          images -= 1;
        }
      }
    });
    callbacks.repaintNow && callbacks.repaintNow();
    renderPopover();
  }

  function setImageOption(key, value) {
    State.update((state) => {
      const found = blockIn(state, pop.blockId);
      if (found && found.block.type === 'image') found.block[key] = value;
    });
    callbacks.repaintNow && callbacks.repaintNow();
    renderPopover();
  }

  function addProduct() {
    const loc = findBlock(pop.blockId);
    if (!loc) return;
    const product = newProduct();
    State.update((state) => {
      const found = blockIn(state, loc.block.id);
      if (found) found.block.items.push(product);
    });
    callbacks.repaintNow && callbacks.repaintNow();
    openProduct(product.id);
  }

  async function deleteProduct(id) {
    const ok = await confirmDialog({
      title: '¿Eliminar este producto?',
      message: 'Se quitará del bloque de productos.',
      confirmText: 'Eliminar',
    });
    if (!ok) return;
    const found = findProduct(id);
    if (!found) return;
    const blockId = found.block.id;
    State.update((state) => {
      const target = productIn(state, id);
      if (target) target.block.items = target.block.items.filter((item) => item.id !== id);
    });
    callbacks.repaintNow && callbacks.repaintNow();
    openBlock(blockId);
  }

  function moveProduct(id, direction) {
    State.update((state) => {
      const found = productIn(state, id);
      if (!found) return;
      const index = found.block.items.findIndex((item) => item.id === id);
      if (index >= 0) move(found.block.items, index, direction);
    });
    callbacks.repaintNow && callbacks.repaintNow();
    renderPopover();
  }

  function clearImage(scope, id) {
    State.update((state) => {
      if (scope === 'block') {
        const found = blockIn(state, id);
        if (found && found.block.items[0]) Object.assign(found.block.items[0], { src: '', hotspots: [] });
      } else {
        const found = productIn(state, id);
        if (found) found.product.image = '';
      }
    });
    callbacks.repaintNow && callbacks.repaintNow();
    renderPopover();
  }

  function addPage(side) {
    const section = currentSection();
    if (!section) {
      addSection();
      return;
    }
    if (section.pages.length >= 2) return;
    const page = newPage();
    const sectionId = section.id;
    State.update((state) => {
      const target = sectionIn(state, sectionId);
      if (!target) return;
      if (side === 'left') target.pages.unshift(page);
      else target.pages.push(page);
    });
    callbacks.focus && callbacks.focus(sectionId, page.id);
    openPage(page.id);
  }

  // Left page becomes right and vice versa (layouts and images travel with their page).
  function swapPages(sectionId) {
    const section = findSection(sectionId);
    if (!section || section.pages.length < 2) return;
    const reopenSection = pop && pop.kind === 'section';
    closePopover();
    State.update((state) => {
      const target = sectionIn(state, sectionId);
      if (target && target.pages.length === 2) target.pages.reverse();
    });
    callbacks.repaintNow && callbacks.repaintNow();
    getState().sections.find((item) => item.id === sectionId).pages.forEach((page, i) => {
      const node = document.querySelector(attr('data-page-id', page.id));
      if (node) node.classList.add(i === 0 ? 'just-swapped-left' : 'just-swapped-right');
    });
    if (reopenSection) openSection();
  }

  async function deletePage(pageId) {
    const loc = findPage(pageId);
    if (!loc || loc.section.pages.length <= 1) return;
    const side = loc.index === 0 ? 'izquierda' : 'derecha';
    const ok = await confirmDialog({
      title: `¿Borrar la página ${side}?`,
      message: 'Se eliminarán la página y todas sus imágenes. Esta acción no se puede deshacer.',
      confirmText: 'Borrar página',
    });
    if (!ok || !findPage(pageId)) return;
    const { section, page } = loc;
    State.update((state) => {
      const target = sectionIn(state, section.id);
      if (target) target.pages = target.pages.filter((item) => item.id !== page.id);
    });
    closePopover();
    const updated = findSection(section.id);
    if (updated && updated.pages.length) {
      callbacks.focus && callbacks.focus(updated.id, updated.pages[0].id);
      openPage(updated.pages[0].id);
    } else {
      callbacks.repaintNow && callbacks.repaintNow();
    }
  }

  function addSection() {
    const state = getState();
    const anchor = currentSection();
    const index = anchor ? state.sections.findIndex((item) => item.id === anchor.id) : state.sections.length - 1;
    const section = { id: uid('sec'), title: '', pages: [newPage()] };
    State.update((next) => { next.sections.splice(index + 1, 0, section); });
    callbacks.focus && callbacks.focus(section.id, section.pages[0].id);
    openSection();
  }

  function moveSection(direction) {
    const sectionId = pop.sectionId;
    State.update((state) => {
      const index = state.sections.findIndex((item) => item.id === sectionId);
      if (index >= 0) move(state.sections, index, direction);
    });
    callbacks.focus && callbacks.focus(sectionId);
    renderPopover();
  }

  async function deleteSection() {
    const section = pop && findSection(pop.sectionId);
    if (!section) return;
    const position = getState().sections.findIndex((item) => item.id === section.id);
    const pages = section.pages.length;
    const ok = await confirmDialog({
      title: `¿Borrar ${sectionName(position)}?`,
      message: `Se eliminarán ${pages === 1 ? 'su página' : `sus ${pages} páginas`} y todas sus imágenes. Esta acción no se puede deshacer.`,
      confirmText: 'Borrar sección',
    });
    if (!ok || !findSection(section.id)) return;
    const index = getState().sections.findIndex((item) => item.id === section.id);
    State.update((state) => { state.sections = state.sections.filter((item) => item.id !== section.id); });
    closePopover();
    const remaining = getState().sections;
    const next = remaining[Math.min(index, remaining.length - 1)];
    if (next) callbacks.focus && callbacks.focus(next.id, next.pages[0] && next.pages[0].id);
    else callbacks.repaintNow && callbacks.repaintNow();
  }

  /* ───────────── Field updates ───────────── */

  function applyField(name, value) {
    if (!pop) return;
    State.update((state) => {
      switch (name) {
        case 'block-title':
        case 'block-body': {
          const found = blockIn(state, pop.blockId);
          if (found && found.block.items[0]) {
            found.block.items[0][name === 'block-title' ? 'title' : 'body'] = value;
          }
          break;
        }
        case 'block-alt': {
          const found = blockIn(state, pop.blockId);
          if (found && found.block.items[0]) found.block.items[0].alt = value;
          break;
        }
        case 'product-name':
        case 'product-description':
        case 'product-price':
        case 'product-oldprice':
        case 'product-badge': {
          const found = productIn(state, pop.productId);
          const key = {
            'product-name': 'name',
            'product-description': 'description',
            'product-price': 'price',
            'product-oldprice': 'oldPrice',
            'product-badge': 'badge',
          }[name];
          if (found) found.product[key] = value;
          break;
        }
        default:
          break;
      }
    });
  }

  /* ───────────── Events ───────────── */

  function onPopoverClick(event) {
    const target = event.target.closest('[data-action]');
    if (!target) return;
    const action = target.dataset.action;
    if (action === 'file') return;
    event.preventDefault();

    switch (action) {
      case 'close': closePopover(); break;
      case 'back':
        if (pop && pop.kind === 'product') openBlock(pop.blockId);
        else if (pop && pop.kind === 'block') openPage(pop.pageId);
        break;
      case 'open-block': openBlock(target.dataset.id); break;
      case 'open-product': openProduct(target.dataset.id); break;
      case 'add-block': addBlock(target.dataset.type); break;
      case 'set-layout': setLayout(target.dataset.value); break;
      case 'set-fit': setImageOption('fit', target.dataset.value === 'contain' ? 'contain' : 'cover'); break;
      case 'move-block': moveBlock(target.dataset.id, Number(target.dataset.dir)); break;
      case 'del-block': deleteBlock(target.dataset.id); break;
      case 'set-columns': setColumns(target.dataset.value); break;
      case 'add-product': addProduct(); break;
      case 'del-product': deleteProduct(target.dataset.id); break;
      case 'move-product': moveProduct(target.dataset.id, Number(target.dataset.dir)); break;
      case 'clear-image': clearImage(target.dataset.scope, target.dataset.id); break;
      case 'hotspots': openHotspots(target.dataset.id); break;
      case 'del-page': deletePage(target.dataset.id); break;
      case 'add-page-left': addPage('left'); break;
      case 'add-page-right': addPage('right'); break;
      case 'move-section': moveSection(Number(target.dataset.dir)); break;
      case 'swap-pages': swapPages(target.dataset.id); break;
      case 'del-section': deleteSection(); break;
      case 'clear-catalog': clearCatalog(); break;
      default: break;
    }
  }

  function onPopoverInput(event) {
    const name = event.target.dataset.field;
    if (name) applyField(name, event.target.value);
  }

  // Resizes to at most 1600 px (enough for the largest slot at 2×) and
  // re-encodes as WebP (JPEG where WebP is not available). Resolves a Blob.
  function compressImage(file) {
    return new Promise((resolve, reject) => {
      const url = URL.createObjectURL(file);
      const image = new Image();
      image.onerror = () => {
        URL.revokeObjectURL(url);
        reject(new Error('No se pudo abrir la imagen'));
      };
      image.onload = () => {
        URL.revokeObjectURL(url);
        const scale = Math.min(1, 1600 / Math.max(image.width, image.height));
        const canvas = document.createElement('canvas');
        canvas.width = Math.max(1, Math.round(image.width * scale));
        canvas.height = Math.max(1, Math.round(image.height * scale));
        canvas.getContext('2d').drawImage(image, 0, 0, canvas.width, canvas.height);
        canvas.toBlob((webp) => {
          if (webp && webp.type === 'image/webp') return resolve(webp);
          canvas.toBlob((jpeg) => (jpeg ? resolve(jpeg) : reject(new Error('No se pudo convertir la imagen'))), 'image/jpeg', 0.85);
        }, 'image/webp', 0.85);
      };
      image.src = url;
    });
  }

  function blobToDataUrl(blob) {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(reader.result);
      reader.onerror = () => reject(reader.error);
      reader.readAsDataURL(blob);
    });
  }

  function onPopoverChange(event) {
    const target = event.target.closest('[data-action="file"]');
    if (!target) return;
    const file = target.files && target.files[0];
    target.value = '';
    if (!file) return;

    if (!file.type.startsWith('image/')) {
      alertDialog({
        title: 'Archivo no válido',
        message: 'Selecciona un archivo de imagen (JPG, PNG o WebP).',
      });
      return;
    }

    (async () => {
      // The image is kept inside the catalog, in this browser; «Descargar» turns
      // it into a file of the downloaded catalog.
      const src = await blobToDataUrl(await compressImage(file));
      State.update((state) => {
        if (target.dataset.scope === 'block') {
          const found = blockIn(state, target.dataset.id);
          // Zones belong to the old picture, so a new picture starts clean.
          if (found && found.block.items[0]) Object.assign(found.block.items[0], { src, hotspots: [] });
        } else {
          const found = productIn(state, target.dataset.id);
          if (found) found.product.image = src;
        }
      });
      callbacks.repaintNow && callbacks.repaintNow();
      renderPopover();
    })().catch(() => alertDialog({
      title: 'No se pudo cargar la imagen',
      message: 'El archivo puede estar dañado o en un formato no compatible. Prueba con otra imagen.',
    }));
  }

  /* ───────────── Download the finished catalog (ZIP) ───────────── */

  let downloading = false;

  // The name of the download, chosen each time (the last one is suggested).
  // Resolves the typed name, or null when cancelled.
  const ZIP_NAME_KEY = 'tucan-zip-name';

  async function askDownloadName(state) {
    const Download = window.TucanDownload;
    let suggested = '';
    try { suggested = localStorage.getItem(ZIP_NAME_KEY) || ''; } catch (e) { suggested = ''; }
    if (!suggested) suggested = (state.meta && state.meta.title) || 'Catálogo';

    const wrap = el('div', 'zip-name');
    const input = el('input', 'zip-name__input');
    input.type = 'text';
    input.value = suggested;
    input.maxLength = 80;
    input.setAttribute('aria-label', 'Nombre de la descarga');
    const preview = el('p', 'zip-name__preview');
    const showPreview = () => { preview.textContent = `Se descargará como «${Download.fileNameFor(input.value.trim(), state)}»`; };
    showPreview();
    input.addEventListener('input', showPreview);
    wrap.appendChild(input);
    wrap.appendChild(preview);

    const opened = confirmDialog({
      tone: 'info',
      title: 'Nombre de la descarga',
      message: 'Así se llamarán el archivo ZIP y la carpeta que trae dentro.',
      content: wrap,
      confirmText: 'Descargar',
    });
    // Enter in the field downloads.
    input.addEventListener('keydown', (event) => {
      if (event.key !== 'Enter') return;
      event.preventDefault();
      const ok = wrap.parentElement && wrap.parentElement.querySelector('.modal__btn--info');
      if (ok) ok.click();
    });
    window.setTimeout(() => { input.focus(); input.select(); }, 0);
    if (!(await opened)) return null;

    const name = input.value.trim();
    try { localStorage.setItem(ZIP_NAME_KEY, name); } catch (e) { /* just not suggested next time */ }
    return name;
  }

  async function downloadCatalog(button) {
    const Download = window.TucanDownload;
    if (!Download || downloading) return;
    if (!Download.available()) {
      await alertDialog({
        title: 'Abre el catálogo con Live Server',
        message: 'Para descargar, el navegador tiene que leer los archivos del catálogo, y no lo permite cuando index.html se abre con doble clic. Ábrelo con Live Server (o desde su página publicada) y vuelve a pulsar «Descargar».',
      });
      return;
    }
    const state = getState();
    if (!State.hasImages()) {
      await alertDialog({ title: 'No hay nada que descargar', message: 'El catálogo todavía no tiene imágenes.' });
      return;
    }
    const empty = Download.countEmptySlots(state);
    if (empty) {
      const ok = await confirmDialog({
        tone: 'info',
        title: 'Hay espacios sin imagen',
        message: `${empty} ${empty === 1 ? 'espacio de imagen está vacío' : 'espacios de imagen están vacíos'}. Se verán así en la descarga. ¿Descargar igual?`,
        confirmText: 'Descargar igual',
      });
      if (!ok) return;
    }

    const name = await askDownloadName(state);
    if (name === null) return;

    downloading = true;
    button.disabled = true;
    const label = button.querySelector('.download-btn__text');
    try {
      const { failed, fileName } = await Download.download(state, (done, total) => {
        if (label) label.textContent = `Preparando ${done}/${total}`;
      }, name);
      await alertDialog({
        title: failed.length ? 'Descarga lista, con imágenes faltantes' : 'Descarga lista',
        message: (failed.length
          ? `${failed.length} ${failed.length === 1 ? 'imagen no se pudo incluir' : 'imágenes no se pudieron incluir'} (puede que el archivo ya no exista).\n\n`
          : '')
          + `Se descargó «${fileName}». Descomprímelo: dentro está la carpeta «secciones» con una carpeta por sección, y el catálogo en versión solo para ver (sin editor), listo para abrir o para arrastrar entero a Netlify Drop (app.netlify.com/drop).`,
      });
    } catch (e) {
      console.error('[Tucan] no se pudo crear la descarga', e);
      await alertDialog({ title: 'No se pudo descargar', message: 'No se pudieron leer los archivos del catálogo. Recarga la página e inténtalo de nuevo.' });
    } finally {
      downloading = false;
      button.disabled = false;
      if (label) label.textContent = 'Descargar';
    }
  }

  function onEditbarClick(event) {
    const target = event.target.closest('[data-action]');
    if (!target) return;
    switch (target.dataset.action) {
      case 'exit': setEditing(false); break;
      case 'prev': callbacks.goPrev && callbacks.goPrev(); break;
      case 'next': callbacks.goNext && callbacks.goNext(); break;
      case 'title': openSection(); break;
      case 'add-section': addSection(); break;
      case 'delete': openDelete(); break;
      case 'theme': setTheme(target.dataset.value); break;
      case 'download': downloadCatalog(target); break;
      default: break;
    }
  }

  /* ───────────── Drag an image onto another slot to swap them ───────────── */

  const DRAG_THRESHOLD = 6; // px the pointer must travel before a press becomes a drag
  let drag = null;
  let suppressClick = false;

  // Swap two blocks wherever they are (same page or the facing page).
  function swapBlocks(idA, idB) {
    State.update((state) => {
      const a = blockIn(state, idA);
      const b = blockIn(state, idB);
      if (!a || !b) return;
      const ia = a.page.blocks.findIndex((block) => block.id === idA);
      const ib = b.page.blocks.findIndex((block) => block.id === idB);
      a.page.blocks[ia] = b.block;
      b.page.blocks[ib] = a.block;
    });
  }

  function imageBlockAt(x, y) {
    const hit = document.elementFromPoint(x, y);
    const block = hit && hit.closest('.slider .block--image[data-block-id]');
    return block || null;
  }

  function onDragPointerDown(event) {
    if (!editing || event.button !== 0 || drag) return;
    const source = event.target.closest('.block--image[data-block-id]');
    if (!source || event.target.closest('.page-chip')) return;
    drag = {
      id: source.dataset.blockId,
      source,
      startX: event.clientX,
      startY: event.clientY,
      active: false,
      ghost: null,
      target: null,
    };
    document.addEventListener('pointermove', onDragPointerMove);
    document.addEventListener('pointerup', onDragPointerUp);
    document.addEventListener('pointercancel', cancelDrag);
  }

  function startDrag() {
    drag.active = true;
    closePopover();
    document.body.classList.add('is-dragging');
    drag.source.classList.add('is-drag-source');

    // Small floating copy of the image that follows the pointer.
    const rect = drag.source.getBoundingClientRect();
    const scale = Math.min(1, 150 / Math.max(rect.width, rect.height));
    const ghost = el('div', 'drag-ghost');
    ghost.style.width = `${Math.round(rect.width * scale)}px`;
    ghost.style.height = `${Math.round(rect.height * scale)}px`;
    const img = drag.source.querySelector('img');
    if (img) ghost.style.backgroundImage = `url("${img.src}")`;
    else ghost.appendChild(el('span', '', 'Recuadro vacío'));
    document.body.appendChild(ghost);
    drag.ghost = ghost;
  }

  function onDragPointerMove(event) {
    if (!drag) return;
    if (!drag.active) {
      const moved = Math.hypot(event.clientX - drag.startX, event.clientY - drag.startY);
      if (moved < DRAG_THRESHOLD) return;
      startDrag();
    }
    event.preventDefault();
    drag.ghost.style.transform = `translate(${event.clientX + 14}px, ${event.clientY + 14}px)`;

    const over = imageBlockAt(event.clientX, event.clientY);
    const target = over && over !== drag.source ? over : null;
    if (target !== drag.target) {
      if (drag.target) drag.target.classList.remove('is-drop-target');
      if (target) target.classList.add('is-drop-target');
      drag.target = target;
    }
  }

  function endDrag() {
    document.removeEventListener('pointermove', onDragPointerMove);
    document.removeEventListener('pointerup', onDragPointerUp);
    document.removeEventListener('pointercancel', cancelDrag);
    if (!drag) return;
    if (drag.ghost) drag.ghost.remove();
    drag.source.classList.remove('is-drag-source');
    if (drag.target) drag.target.classList.remove('is-drop-target');
    document.body.classList.remove('is-dragging');
    drag = null;
  }

  function onDragPointerUp() {
    if (!drag) return;
    const wasActive = drag.active;
    const sourceId = drag.id;
    const targetId = drag.target && drag.target.dataset.blockId;
    endDrag();
    if (!wasActive) return; // plain click: let the normal click handler run

    // The click that follows a drag must not open the editor/file picker.
    suppressClick = true;
    window.setTimeout(() => { suppressClick = false; }, 0);

    if (!targetId) return;
    swapBlocks(sourceId, targetId);
    callbacks.repaintNow && callbacks.repaintNow();
    [sourceId, targetId].forEach((id) => {
      const node = document.querySelector(attr('data-block-id', id));
      if (node) node.classList.add('just-dropped');
    });
  }

  function cancelDrag() {
    const wasActive = drag && drag.active;
    endDrag();
    if (wasActive) {
      suppressClick = true;
      window.setTimeout(() => { suppressClick = false; }, 0);
    }
  }

  function onSliderClick(event) {
    if (!editing) return;
    if (suppressClick) {
      suppressClick = false;
      return;
    }
    const swap = event.target.closest('.page-swap');
    if (swap) {
      swapPages(swap.dataset.sectionId);
      return;
    }
    const chip = event.target.closest('.page-chip');
    if (chip) {
      openPage(chip.dataset.pageId);
      return;
    }
    // Empty image placeholder: open the file picker straight away.
    const emptyImage = event.target.closest('.block__image-empty');
    const emptyBlock = emptyImage && emptyImage.closest('[data-block-id]');
    if (emptyBlock) {
      openBlock(emptyBlock.dataset.blockId);
      const input = popover.querySelector('input[data-action="file"]');
      if (input) input.click();
      return;
    }
    const product = event.target.closest('[data-product-id]');
    if (product) {
      openProduct(product.dataset.productId);
      return;
    }
    const block = event.target.closest('[data-block-id]');
    if (block) {
      openBlock(block.dataset.blockId);
      return;
    }
    const page = event.target.closest('[data-page-id]');
    if (page) openPage(page.dataset.pageId);
  }

  function onDocumentPointerDown(event) {
    if (!pop || popover.hidden) return;
    if (event.target.closest('.modal, .hs-studio')) return;
    if (popover.contains(event.target)) return;
    closePopover();
  }

  function onViewUpdate(view) {
    current = view;
    const slide = view.slides[view.index] || null;
    const key = slide ? slide.key : null;
    const navigated = key !== lastKey;
    lastKey = key;
    if (!editing) return;

    updateChrome();
    if (navigated) closePopover();
    else if (pop) {
      if (anchorFor()) {
        markSelection();
        positionPopover();
      } else {
        closePopover();
      }
    }
    renderChips();
  }

  /* ───────────── Public API ───────────── */

  function init(options) {
    callbacks = options || {};
    editbar = $('#editbar');
    toggle = $('#editorToggle');
    titleBtn = $('#editbarTitle');
    railLeft = $('#railLeft');
    railRight = $('#railRight');
    popover = $('#popover');
    statusEl = $('#editorStatus');
    emptyState = $('#editEmpty');
    hintToast = $('#editHint');
    sliderEl = $('#slider');

    toggle.addEventListener('click', () => setEditing(true));
    $('#viewTheme').addEventListener('click', (event) => {
      const btn = event.target.closest('[data-action="theme"]');
      if (btn) setTheme(btn.dataset.value);
    });
    editbar.addEventListener('click', onEditbarClick);
    railLeft.addEventListener('click', () => {
      if (currentSection()) addPage('left');
      else addSection();
    });
    railRight.addEventListener('click', () => {
      const section = currentSection();
      if (!section || section.pages.length >= 2) addSection();
      else addPage('right');
    });
    emptyState.addEventListener('click', (event) => {
      if (event.target.closest('[data-action="add-section"]')) addSection();
    });
    popover.addEventListener('click', onPopoverClick);
    popover.addEventListener('input', onPopoverInput);
    popover.addEventListener('change', onPopoverChange);
    sliderEl.addEventListener('click', onSliderClick);
    sliderEl.addEventListener('pointerdown', onDragPointerDown);
    document.addEventListener('pointerdown', onDocumentPointerDown);
    window.addEventListener('resize', () => {
      if (pop) positionPopover();
    });
    State.subscribe(onStateSaved);
    applyTheme(document.documentElement.dataset.theme);

    updateChrome();
  }

  function handleEscape() {
    if (!editing) return false;
    if (window.TucanHotspots && window.TucanHotspots.isOpen()) return true;
    if (drag) {
      cancelDrag();
      return true;
    }
    if (pop) {
      closePopover();
      return true;
    }
    setEditing(false);
    return true;
  }

  window.TucanEditor = {
    init,
    restoreEditing,
    onViewUpdate,
    toggle: () => setEditing(!editing),
    close: () => { if (editing) setEditing(false); },
    handleEscape,
    isEditing: () => editing,
  };
})();
