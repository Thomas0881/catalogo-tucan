(() => {
  'use strict';

  function el(tag, className, text) {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (text !== undefined && text !== null) node.textContent = String(text);
    return node;
  }

  // Only http(s), mail and phone links are ever turned into clickable anchors.
  function safeUrl(value) {
    try {
      const url = new URL(String(value || ''));
      return ['http:', 'https:', 'mailto:', 'tel:'].includes(url.protocol) ? url.href : '';
    } catch (e) {
      return '';
    }
  }

  // Place the hotspot layer exactly over the visible image, honouring
  // object-fit (cover crops, contain letterboxes) and centred positioning.
  function fitHotspots(block) {
    const img = block.querySelector('.block__image');
    const layer = block.querySelector('.hotspots');
    if (!img || !layer || !img.naturalWidth) return;
    const W = block.clientWidth;
    const H = block.clientHeight;
    if (!W || !H) return;
    const contain = block.classList.contains('block--fit-contain');
    const scale = (contain ? Math.min : Math.max)(W / img.naturalWidth, H / img.naturalHeight);
    const w = img.naturalWidth * scale;
    const h = img.naturalHeight * scale;
    layer.style.left = `${(W - w) / 2}px`;
    layer.style.top = `${(H - h) / 2}px`;
    layer.style.width = `${w}px`;
    layer.style.height = `${h}px`;
  }

  const resizeWatcher = typeof ResizeObserver === 'function'
    ? new ResizeObserver((entries) => entries.forEach((entry) => fitHotspots(entry.target)))
    : null;

  const CART_ICON = '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><circle cx="9" cy="20" r="1.4"/><circle cx="18" cy="20" r="1.4"/><path d="M2.5 3.5h2.6l2.4 11.2a1.6 1.6 0 0 0 1.6 1.3h8.6a1.6 1.6 0 0 0 1.6-1.2l1.7-7.3H6.1"/></svg>';

  function renderHotspots(wrap, img, spots) {
    const live = spots.filter((spot) => safeUrl(spot.url));
    if (!live.length) return;
    const layer = el('div', 'hotspots');
    live.forEach((spot) => {
      const link = el('a', 'hotspot');
      link.href = safeUrl(spot.url);
      link.target = '_blank';
      link.rel = 'noopener noreferrer';
      link.draggable = false;
      link.style.left = `${spot.x * 100}%`;
      link.style.top = `${spot.y * 100}%`;
      link.style.width = `${spot.w * 100}%`;
      link.style.height = `${spot.h * 100}%`;
      const name = spot.label || 'Ver producto';
      link.setAttribute('aria-label', `${name} (se abre en una pestaña nueva)`);
      // Shopping-cart badge: tells readers the zone is a link before they hover it.
      const cart = el('span', 'hotspot__cart');
      cart.setAttribute('aria-hidden', 'true');
      cart.innerHTML = CART_ICON; // static, trusted markup
      link.appendChild(cart);
      link.appendChild(el('span', 'hotspot__label', `${name} ↗`));
      layer.appendChild(link);
    });
    wrap.appendChild(layer);
    img.addEventListener('load', () => fitHotspots(wrap));
    if (resizeWatcher) resizeWatcher.observe(wrap);
    if (img.complete) requestAnimationFrame(() => fitHotspots(wrap));
  }

  function renderProduct(item) {
    const card = el('div', 'product');
    card.dataset.productId = item.id;
    let visual;

    if (item.image) {
      visual = el('img', 'product__image');
      visual.src = item.image;
      visual.alt = item.name || 'Producto';
      visual.loading = 'lazy';
      visual.draggable = false;
      visual.addEventListener('error', () => {
        visual.remove();
        card.prepend(el('div', 'product__placeholder', (item.name || '·').trim().charAt(0).toUpperCase()));
      });
    } else {
      visual = el('div', 'product__placeholder', (item.name || '·').trim().charAt(0).toUpperCase() || '·');
    }
    card.appendChild(visual);

    if (item.badge) card.appendChild(el('span', 'product__badge', item.badge));

    const body = el('div', 'product__body');
    if (item.name) body.appendChild(el('h4', 'product__name', item.name));
    if (item.description) body.appendChild(el('p', 'product__desc', item.description));
    if (item.price || item.oldPrice) {
      const price = el('div', 'product__price');
      if (item.price) price.appendChild(el('strong', '', item.price));
      if (item.oldPrice) price.appendChild(el('s', '', item.oldPrice));
      body.appendChild(price);
    }
    card.appendChild(body);
    return card;
  }

  // Ideal pixel size of every slot on a page, from the 596 × 780 page template
  // (no gaps between slots) at 2× so images stay sharp on high-density screens.
  const PAGE_W = 596;
  const PAGE_H = 780;
  const SHARPNESS = 2;

  function slotSizes(page) {
    const blocks = page.blocks || [];
    const n = blocks.length;
    const sizes = {};
    const put = (block, w, h) => {
      const key = block && block.id ? block.id : blocks.indexOf(block);
      sizes[key] = { w: Math.round(w * SHARPNESS), h: Math.round(h * SHARPNESS) };
    };
    if (!n) return sizes;

    switch (page.layout) {
      case 'columns':
        blocks.forEach((block) => put(block, PAGE_W / n, PAGE_H));
        break;
      case 'grid': {
        const rows = Math.ceil(n / 2);
        blocks.forEach((block, i) => {
          const spansRow = i === n - 1 && n % 2 === 1; // lone last cell takes the whole row
          put(block, spansRow ? PAGE_W : PAGE_W / 2, PAGE_H / rows);
        });
        break;
      }
      case 'feature-left':
      case 'feature-right':
        blocks.forEach((block, i) => {
          if (i === 0) put(block, n === 1 ? PAGE_W : PAGE_W / 2, PAGE_H);
          else put(block, PAGE_W / 2, PAGE_H / (n - 1));
        });
        break;
      default: // single / stack: full width, height shared
        blocks.forEach((block) => put(block, PAGE_W, PAGE_H / n));
    }
    return sizes;
  }

  const formatSize = (size) => (size ? `${size.w} × ${size.h} px` : '');

  function renderBlock(block, size) {
    const wrap = el('div', `block block--${block.type}`);
    wrap.dataset.blockId = block.id;

    if (block.type === 'products') {
      const grid = el('div', 'product-grid');
      grid.style.setProperty('--cols', String(block.columns || 2));
      block.items.forEach((item) => grid.appendChild(renderProduct(item)));
      if (!block.items.length) grid.appendChild(el('p', 'block__empty', 'Bloque de productos sin contenido'));
      wrap.appendChild(grid);
    } else if (block.type === 'text') {
      const item = block.items[0] || {};
      if (item.title) wrap.appendChild(el('h3', 'block__title', item.title));
      if (item.body) {
        String(item.body).split(/\n+/).forEach((line) => {
          if (line.trim()) wrap.appendChild(el('p', 'block__text', line.trim()));
        });
      }
    } else {
      const item = block.items[0] || {};
      wrap.classList.add(`block--fit-${block.fit === 'contain' ? 'contain' : 'cover'}`);
      if (item.src) {
        const img = el('img', 'block__image');
        img.src = item.src;
        img.alt = item.alt || '';
        img.draggable = false;
        // A file deleted from public/pages outside the editor: drop it from the catalog.
        img.addEventListener('error', () => {
          if (window.TucanState && window.TucanState.schedulePrune) window.TucanState.schedulePrune();
        });
        wrap.appendChild(img);
        renderHotspots(wrap, img, Array.isArray(item.hotspots) ? item.hotspots : []);
      } else {
        const empty = el('div', 'block__image-empty');
        empty.appendChild(el('span', 'block__image-empty-icon', '＋'));
        empty.appendChild(el('span', '', 'Subir imagen'));
        if (size) empty.appendChild(el('span', 'block__image-size', formatSize(size)));
        wrap.appendChild(empty);
      }
    }
    return wrap;
  }

  function renderPage(page) {
    const article = el('article', 'page');
    article.dataset.pageId = page.id;

    const layout = page.layout || 'stack';
    const sizes = slotSizes(page);
    const blocks = el('div', `page__blocks page__blocks--${layout}`);

    if (layout === 'feature-left' || layout === 'feature-right') {
      // First block takes the big half; the rest stack in the other half.
      const main = el('div', 'feature__main');
      const side = el('div', 'feature__side');
      page.blocks.forEach((block, i) => (i === 0 ? main : side).appendChild(renderBlock(block, sizes[block.id])));
      blocks.appendChild(main);
      blocks.appendChild(side);
    } else {
      page.blocks.forEach((block) => blocks.appendChild(renderBlock(block, sizes[block.id])));
    }
    article.appendChild(blocks);
    return article;
  }

  window.TucanRender = { renderPage, safeUrl, slotSizes, formatSize };
})();
