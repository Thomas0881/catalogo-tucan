(async () => {
  'use strict';

  const State = window.TucanState;
  const Render = window.TucanRender;
  const Editor = window.TucanEditor;

  // The catalog saved in this browser is read first (IndexedDB is asynchronous).
  await State.load();

  const slider = document.getElementById('slider');
  const prevBtn = document.getElementById('prevBtn');
  const nextBtn = document.getElementById('nextBtn');
  const indicator = document.getElementById('pageIndicator');
  const magazine = document.getElementById('magazine');

  let slides = [];
  let current = 0;
  let lastMobile = window.innerWidth <= 768;
  let paintTimer = null;

  // Where the reader is, kept for this tab only: if the page reloads (for
  // example Live Server reacting to an uploaded image) it reopens at the same
  // section instead of going back to the cover.
  const VIEW_KEY = 'tucan-view';
  const savedView = (() => {
    try { return JSON.parse(sessionStorage.getItem(VIEW_KEY)) || null; } catch (e) { return null; }
  })();

  function rememberView() {
    const slide = slides[current];
    if (!slide) return;
    try { sessionStorage.setItem(VIEW_KEY, JSON.stringify({ key: slide.key, sectionId: slide.sectionId })); } catch (e) { /* not kept */ }
  }

  const isMobile = () => window.innerWidth <= 768;

  // Mobile: each page is its own slide. Desktop: one slide per section (1 or 2 pages).
  function buildSlides() {
    const sections = State.get().sections.filter((section) => section.pages.length > 0);

    if (isMobile()) {
      const result = [];
      sections.forEach((section) => {
        section.pages.forEach((page) => {
          result.push({ key: `${section.id}:${page.id}`, sectionId: section.id, pages: [page] });
        });
      });
      return result;
    }

    return sections.map((section) => ({
      key: section.id,
      sectionId: section.id,
      pages: section.pages.slice(0, 2),
    }));
  }

  function paint(preferredKey) {
    slides = buildSlides();
    let found = -1;
    if (preferredKey) {
      found = slides.findIndex((slide) => slide.key === preferredKey);
      if (found < 0) {
        // A mobile key ("section:page") or a desktop one (the section id).
        const sectionId = String(preferredKey).split(':')[0];
        found = slides.findIndex((slide) => slide.sectionId === sectionId);
      }
    }
    current = found >= 0 ? found : Math.min(current, Math.max(0, slides.length - 1));

    slider.replaceChildren();
    indicator.replaceChildren();

    slides.forEach((slide) => {
      const node = document.createElement('div');
      node.className = `slide ${slide.pages.length > 1 ? 'slide--pair' : 'slide--single'}`;
      slide.pages.forEach((page) => node.appendChild(Render.renderPage(page)));
      slider.appendChild(node);

      const dot = document.createElement('button');
      dot.type = 'button';
      dot.className = 'page-indicator__dot';
      dot.dataset.index = String(slider.children.length - 1);
      dot.setAttribute('aria-label', `Ir a ${slide.pages.length > 1 ? 'la sección' : 'la página'} ${slider.children.length}`);
      indicator.appendChild(dot);
    });

    updateSlider();
    updateViewEmpty();
  }

  // Readers get a clear message instead of blank pages when there is nothing
  // to show: no sections, or only empty image slots. (Hidden while editing,
  // where the editor has its own empty state.)
  const viewEmpty = document.getElementById('viewEmpty');

  function updateViewEmpty() {
    const empty = !State.hasImages();
    viewEmpty.hidden = !empty;
    document.body.classList.toggle('catalog-empty', empty);
  }

  document.getElementById('viewEmptyEdit').addEventListener('click', () => Editor.toggle());

  function schedulePaint() {
    window.clearTimeout(paintTimer);
    paintTimer = window.setTimeout(() => paint(slides[current] && slides[current].key), 120);
  }

  function updateSlider() {
    slider.style.transform = `translateX(-${current * 100}vw)`;
    prevBtn.disabled = current === 0;
    nextBtn.disabled = current >= slides.length - 1;
    indicator.querySelectorAll('.page-indicator__dot').forEach((dot, index) => {
      dot.classList.toggle('active', index === current);
    });
    rememberView();
    if (window.TucanEditor && window.TucanEditor.onViewUpdate) {
      window.TucanEditor.onViewUpdate({ slides, index: current });
    }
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

  function applyMeta() {
    const meta = State.get().meta;
    document.documentElement.style.setProperty('--accent', meta.accent || '#8c6d31');
    if (meta.title) document.title = meta.title;
  }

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

  State.subscribe(() => {
    applyMeta();
    schedulePaint();
  });
  applyMeta();

  document.addEventListener('keydown', (event) => {
    if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'e') {
      event.preventDefault();
      Editor.toggle();
      return;
    }
    if (event.key === 'Escape') {
      if (window.TucanEditor && window.TucanEditor.handleEscape && window.TucanEditor.handleEscape()) return;
      Editor.close();
      return;
    }

    const target = event.target;
    if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.tagName === 'SELECT' || target.isContentEditable)) return;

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
    if (document.body.classList.contains('editing')) return;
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
  hint.textContent = 'Desliza o usa las flechas para navegar · Ctrl+E para editar';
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

  Editor.init({
    goPrev,
    goNext,
    repaintNow(key) {
      window.clearTimeout(paintTimer);
      paint(key);
    },
    focus(sectionId, pageId) {
      window.clearTimeout(paintTimer);
      paint(`${sectionId}:${pageId}`);
    },
  });

  // Open where the reader was, without sliding in from the cover.
  slider.style.transition = 'none';
  paint(savedView && savedView.key);
  void slider.offsetWidth; // apply the position before turning the animation back on
  slider.style.transition = '';
  Editor.restoreEditing();

  // First drop images deleted from public/pages; then, if the catalog has no
  // images but the folder does, build it from them.
  State.pruneMissing()
    .then(() => State.fillFromFolder())
    .catch((e) => console.error('[Tucan] no se pudo armar el catálogo desde public/pages', e));
})().catch((e) => console.error('[Tucan] no se pudo abrir el catálogo', e));
