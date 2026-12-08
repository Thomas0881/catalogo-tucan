(() => {
  'use strict';

  /*
   * Read-only viewer used by the downloaded catalog («Descargar»).
   * Shows window.TUCAN_CATALOG (catalog-data.js) with catalog-render.js:
   * no editor, no saving, no folder access. This file is not loaded by the
   * project's own index.html; catalog-download.js copies it into the ZIP.
   */

  const Render = window.TucanRender;
  const catalog = window.TUCAN_CATALOG && typeof window.TUCAN_CATALOG === 'object'
    ? window.TUCAN_CATALOG
    : { meta: {}, sections: [] };
  const sections = (Array.isArray(catalog.sections) ? catalog.sections : [])
    .filter((section) => Array.isArray(section.pages) && section.pages.length > 0);

  const slider = document.getElementById('slider');
  const prevBtn = document.getElementById('prevBtn');
  const nextBtn = document.getElementById('nextBtn');
  const indicator = document.getElementById('pageIndicator');
  const magazine = document.getElementById('magazine');

  let slides = [];
  let current = 0;
  let lastMobile = window.innerWidth <= 768;

  // Where the reader is, kept for this tab only, so a reload reopens the same section.
  const VIEW_KEY = 'tucan-view';
  const savedView = (() => {
    try { return JSON.parse(sessionStorage.getItem(VIEW_KEY)) || null; } catch (e) { return null; }
  })();

  function rememberView() {
    const slide = slides[current];
    if (!slide) return;
    try { sessionStorage.setItem(VIEW_KEY, JSON.stringify({ key: slide.key })); } catch (e) { /* not kept */ }
  }

  const isMobile = () => window.innerWidth <= 768;

  // Mobile: each page is its own slide. Desktop: one slide per section (1 or 2 pages).
  function buildSlides() {
    if (isMobile()) {
      const result = [];
      sections.forEach((section) => section.pages.forEach((page) => {
        result.push({ key: `${section.id}:${page.id}`, sectionId: section.id, pages: [page] });
      }));
      return result;
    }
    return sections.map((section) => ({ key: section.id, sectionId: section.id, pages: section.pages.slice(0, 2) }));
  }

  function paint(preferredKey) {
    slides = buildSlides();
    let found = -1;
    if (preferredKey) {
      found = slides.findIndex((slide) => slide.key === preferredKey);
      if (found < 0) {
        const sectionId = String(preferredKey).split(':')[0];
        found = slides.findIndex((slide) => slide.sectionId === sectionId);
      }
    }
    current = found >= 0 ? found : Math.min(current, Math.max(0, slides.length - 1));

    slider.replaceChildren();
    indicator.replaceChildren();
    slides.forEach((slide, index) => {
      const node = document.createElement('div');
      node.className = `slide ${slide.pages.length > 1 ? 'slide--pair' : 'slide--single'}`;
      slide.pages.forEach((page) => node.appendChild(Render.renderPage(page)));
      slider.appendChild(node);

      const dot = document.createElement('button');
      dot.type = 'button';
      dot.className = 'page-indicator__dot';
      dot.dataset.index = String(index);
      dot.setAttribute('aria-label', `Ir a ${slide.pages.length > 1 ? 'la sección' : 'la página'} ${index + 1}`);
      indicator.appendChild(dot);
    });
    updateSlider();
  }

  function updateSlider() {
    slider.style.transform = `translateX(-${current * 100}vw)`;
    prevBtn.disabled = current === 0;
    nextBtn.disabled = current >= slides.length - 1;
    indicator.querySelectorAll('.page-indicator__dot').forEach((dot, index) => {
      dot.classList.toggle('active', index === current);
    });
    rememberView();
  }

  function goNext() {
    if (current >= slides.length - 1) return;
    current += 1;
    updateSlider();
  }

  function goPrev() {
    if (current <= 0) return;
    current -= 1;
    updateSlider();
  }

  /* ── Catalog look and empty state ── */

  const meta = catalog.meta || {};
  document.documentElement.style.setProperty('--accent', /^#[0-9a-f]{6}$/i.test(meta.accent || '') ? meta.accent : '#8c6d31');
  if (meta.title) document.title = meta.title;

  const hasImages = sections.some((section) => section.pages.some((page) => (page.blocks || []).some((block) => (
    block.type === 'image'
      ? Boolean(block.items && block.items[0] && block.items[0].src)
      : block.type === 'products' && (block.items || []).some((item) => item.image)
  ))));
  document.getElementById('viewEmpty').hidden = hasImages;
  document.body.classList.toggle('catalog-empty', !hasImages);

  /* ── Navigation ── */

  prevBtn.addEventListener('click', goPrev);
  nextBtn.addEventListener('click', goNext);

  indicator.addEventListener('click', (event) => {
    const dot = event.target.closest('.page-indicator__dot');
    if (!dot) return;
    const index = Number(dot.dataset.index);
    if (!Number.isInteger(index) || index < 0 || index >= slides.length) return;
    current = index;
    updateSlider();
  });

  document.addEventListener('keydown', (event) => {
    if (event.key === 'ArrowRight' || event.key === ' ') {
      event.preventDefault();
      goNext();
    }
    if (event.key === 'ArrowLeft') {
      event.preventDefault();
      goPrev();
    }
  });

  let touchStartX = 0;
  let touchStartY = 0;
  let swiping = false;

  slider.addEventListener('touchstart', (event) => {
    touchStartX = event.touches[0].clientX;
    touchStartY = event.touches[0].clientY;
    swiping = true;
  }, { passive: true });

  slider.addEventListener('touchend', (event) => {
    if (!swiping) return;
    swiping = false;
    const dx = event.changedTouches[0].clientX - touchStartX;
    const dy = event.changedTouches[0].clientY - touchStartY;
    if (Math.abs(dx) < 40 || Math.abs(dy) > Math.abs(dx)) return;
    if (dx < 0) goNext();
    else goPrev();
  }, { passive: true });

  const hint = document.createElement('div');
  hint.className = 'swipe-hint';
  hint.textContent = 'Desliza o usa las flechas para navegar';
  magazine.appendChild(hint);

  window.addEventListener('resize', () => {
    const nowMobile = isMobile();
    if (nowMobile === lastMobile) {
      updateSlider();
      return;
    }
    lastMobile = nowMobile;
    const previous = slides[current];
    const preferred = previous
      ? (nowMobile ? `${previous.sectionId}:${previous.pages[0].id}` : previous.sectionId)
      : null;
    paint(preferred);
  });

  // Open where the reader was, without sliding in from the cover.
  slider.style.transition = 'none';
  paint(savedView && savedView.key);
  void slider.offsetWidth;
  slider.style.transition = '';
})();
