/*
 * Read-only viewer of a downloaded catalog (designs «ZIP · Visor Escritorio /
 * Móvil»). «Descargar» in the editor copies this file into the ZIP next to
 * viewer.css, index.html and catalog-data.js (window.TUCAN_CATALOG).
 *
 * Plain script, no build and no dependencies: it also opens from file://.
 * Page rendering mirrors src/components/catalog/CatalogPage.tsx; keep both
 * in step. User text always goes through textContent, never innerHTML.
 */
(function () {
  "use strict";

  var catalog = window.TUCAN_CATALOG && typeof window.TUCAN_CATALOG === "object" ? window.TUCAN_CATALOG : {};
  var title = String(catalog.title || "Catálogo");
  var sections = (Array.isArray(catalog.sections) ? catalog.sections : []).filter(function (s) {
    return s && Array.isArray(s.pages) && s.pages.length > 0;
  });
  var totalPages = sections.reduce(function (n, s) { return n + s.pages.length; }, 0);
  var MOBILE = window.matchMedia("(max-width: 768px)");

  // lucide icons (same set as the app), drawn at 24 and scaled by size.
  var ICONS = {
    bag: '<path d="M16 10a4 4 0 0 1-8 0"/><path d="M3.103 6.034h17.794"/><path d="M3.4 5.467a2 2 0 0 0-.4 1.2V20a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V6.667a2 2 0 0 0-.4-1.2l-2-2.667A2 2 0 0 0 17 2H7a2 2 0 0 0-1.6.8z"/>',
    go: '<path d="M7 7h10v10"/><path d="M7 17 17 7"/>',
    prev: '<path d="m15 18-6-6 6-6"/>',
    next: '<path d="m9 18 6-6-6-6"/>',
    share: '<circle cx="18" cy="5" r="3"/><circle cx="6" cy="12" r="3"/><circle cx="18" cy="19" r="3"/><line x1="8.59" x2="15.42" y1="13.51" y2="17.49"/><line x1="15.41" x2="8.59" y1="6.51" y2="10.49"/>',
    maximize: '<path d="M8 3H5a2 2 0 0 0-2 2v3"/><path d="M21 8V5a2 2 0 0 0-2-2h-3"/><path d="M3 16v3a2 2 0 0 0 2 2h3"/><path d="M16 21h3a2 2 0 0 0 2-2v-3"/>',
    minimize: '<path d="M8 3v3a2 2 0 0 1-2 2H3"/><path d="M21 8h-3a2 2 0 0 1-2-2V3"/><path d="M3 16h3a2 2 0 0 1 2 2v3"/><path d="M16 21v-3a2 2 0 0 1 2-2h3"/>',
    book: '<path d="M12 5v16"/><path d="M20.001 19A2 2 0 0 0 22 17V5a2 2 0 0 0-1.999-2L16 3.002A5 5 0 0 0 12 5a5 5 0 0 0-4-2H4a2 2 0 0 0-2 2v12a2 2 0 0 0 1.999 2H8a5 5 0 0 1 4 2 5 5 0 0 1 4-2z"/>',
  };

  // Toucan mark (src/components/brand/Logo.tsx).
  var LOGO =
    '<svg viewBox="47.35 47.35 105.3 105.3" aria-hidden="true">' +
    '<path transform="translate(68.4039 72.3719)" fill="#000" d="M20.31844 0.0772c1.01933-0.14191 5.00547-0.04591 6.21553-0.03995l-0.00352 17.62986-0.00497 5.40376c-0.00547 6.2301 0.4704 6.30559 4.65361 10.6911 1.39453 1.43391 2.56641 3.06822 3.47753 4.84893 2.77734 5.53727 2.36816 10.93985 0.47071 16.62899l-18.51074 0.01074-16.59229-0.00966c0.13876-9.73077-0.09297-19.52532-0.00283-29.26274 0.02979-3.22136-0.17891-5.88573 0.51123-9.08755 0.73545-3.38788 2.29639-6.54165 4.54404-9.18102 3.96045-4.71806 9.19023-7.09726 15.2417-7.63246z"/>' +
    '<path transform="translate(76.7446 78.0079)" fill="#fcfdfd" d="M15.08899 0.00941c0.31973-0.00078 0.32901-0.05675 0.53741 0.11358 0.17059 3.04361 0.02431 7.3334 0.02646 10.51755l0.00654 20.64739c-4.46758-0.15128-7.28809-1.16923-10.67529-4.19839-2.99043-2.81819-4.76923-6.68793-4.96113-10.79287-0.22451-4.11215 1.20341-8.14353 3.96601-11.19759 3.03448-3.32127 6.65459-4.89181 11.1-5.08967z"/>' +
    '<path transform="translate(84.5248 82.9886)" fill="#000" d="M2.34119 0.02969c1.46397-0.21603 2.83526 0.769 3.09796 2.22548 0.26279 1.45647-0.67783 2.85863-2.125 3.16783-0.97823 0.209-1.99268-0.13146-2.64678-0.88835-0.6541-0.7568-0.84404-1.80991-0.4957-2.74769 0.34843-0.93768 1.17989-1.61127 2.16952-1.75727z"/>' +
    '<path transform="translate(96.8214 72.4036)" fill="#000" d="M0.01191 0.01019l2.06221-0.00938c9.58594-0.03487 18.68066 1.03153 26.03418 8.18201 5.03906 4.89972 6.62695 10.68036 6.64844 17.52349-0.71289-0.9031-1.50977-1.73627-2.37989-2.48828-7.43457-6.43851-18.57422-6.85837-27.89843-6.19855-1.49317 0.14054-2.98438 0.29562-4.47364 0.46527l-0.00478-12.17609c1.43447-0.04591 2.88662-0.10509 4.32217-0.10958 9.23535-0.02862 18.88477 2.18719 25.3535 9.28337-0.73827-1.50022-2.18652-3.33953-3.40038-4.47673-7.55371-7.07245-16.71582-7.48566-26.26279-7.34952l-0.00059-2.64601z"/>' +
    '<path transform="translate(96.807 90.9155)" fill="#000" d="M8.06798 0.09225c3.4326-0.32152 9.62695 0.23615 12.89843 1.07313 6.0166 1.53947 10.5625 3.83879 13.85449 9.17731-2.83594-1.63451-4.05859-2.16913-7.10156-3.18298-9.34082-2.47402-18.34766-0.76432-27.71201 0.83874 0.02695-2.40097 0.02451-4.80225-0.00733-7.20322 2.68125-0.31575 5.37265-0.55014 8.06798-0.70298z"/>' +
    "</svg>";

  function el(tag, className, text) {
    var node = document.createElement(tag);
    if (className) node.className = className;
    if (text != null) node.textContent = text;
    return node;
  }

  function icon(name, size) {
    var span = el("span", "icon");
    span.setAttribute("aria-hidden", "true");
    span.innerHTML =
      '<svg width="' + size + '" height="' + size + '" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">' +
      ICONS[name] + "</svg>";
    return span;
  }

  function button(className, label, iconName, size) {
    var b = el("button", className);
    b.type = "button";
    b.setAttribute("aria-label", label);
    b.title = label;
    b.appendChild(icon(iconName, size));
    return b;
  }

  function safeUrl(value) {
    try {
      var url = new URL(String(value || ""));
      return ["http:", "https:", "mailto:", "tel:"].indexOf(url.protocol) >= 0 ? url.href : "";
    } catch {
      return "";
    }
  }

  var sectionName = function (s) { return String(s.title || "").trim() || s.label || "Sección"; };

  /* ── Pages (port of CatalogPage) ── */

  var fitLayers = [];
  var resizer = "ResizeObserver" in window ? new ResizeObserver(function () { fitLayers.forEach(function (fit) { fit(); }); }) : null;

  // Custom proportions of the slots (src/lib/catalog/split.ts): shares of
  // each column and row, only on pages made of images.
  function splitOf(page, list) {
    var n = list.length;
    var split = page.split;
    if (n < 2 || !split || !list.every(function (b) { return b.type === "image"; })) return null;
    var counts = { cols: 0, rows: n };
    if (page.layout === "columns") counts = { cols: n, rows: 0 };
    else if (page.layout === "grid") counts = { cols: 2, rows: Math.ceil(n / 2) > 1 ? Math.ceil(n / 2) : 0 };
    else if (page.layout === "feature-left" || page.layout === "feature-right") counts = { cols: 2, rows: n > 2 ? n - 1 : 0 };
    var ok = function (t, len) { return Array.isArray(t) && len > 1 && t.length === len && t.every(function (v) { return v > 0; }); };
    return { cols: ok(split.cols, counts.cols) ? split.cols : null, rows: ok(split.rows, counts.rows) ? split.rows : null };
  }

  var fr = function (t) { return t.map(function (f) { return "minmax(0, " + f + "fr)"; }).join(" "); };

  function renderPage(page) {
    var article = el("article", "page");
    var blocks = el("div", "blocks layout-" + (page.layout || "single"));
    article.appendChild(blocks);
    var list = Array.isArray(page.blocks) ? page.blocks : [];
    var split = splitOf(page, list);
    var grow = function (node, share) { if (share) node.style.flexGrow = String(share); return node; };
    if (page.layout === "feature-left" || page.layout === "feature-right") {
      var main = el("div", "feature-main");
      if (split && split.cols) main.style.flexGrow = String(split.cols[0]);
      list.slice(0, 1).forEach(function (b) { main.appendChild(renderBlock(b)); });
      blocks.appendChild(main);
      if (list.length > 1) {
        var side = el("div", "feature-side");
        if (split && split.cols) side.style.flexGrow = String(split.cols[1]);
        list.slice(1).forEach(function (b, i) { side.appendChild(grow(renderBlock(b), split && split.rows && split.rows[i])); });
        blocks.appendChild(side);
      }
    } else {
      if (split && (page.layout === "columns" || page.layout === "grid")) {
        if (split.cols) blocks.style.gridTemplateColumns = fr(split.cols);
        if (split.rows) blocks.style.gridTemplateRows = fr(split.rows);
      }
      var stacked = page.layout !== "columns" && page.layout !== "grid";
      list.forEach(function (b, i) { blocks.appendChild(grow(renderBlock(b), stacked && split && split.rows && split.rows[i])); });
    }
    return article;
  }

  function renderBlock(block) {
    var items = Array.isArray(block.items) ? block.items : [];
    if (block.type === "text") return renderText(items[0] || {});
    if (block.type === "products") return renderProducts(items, block.columns);
    return renderImage(items[0] || {}, block.fit === "contain");
  }

  function renderText(item) {
    var node = el("div", "block text");
    if (item.title) node.appendChild(el("h3", "text-title", item.title));
    String(item.body || "").split(/\n+/).forEach(function (line) {
      if (line.trim()) node.appendChild(el("p", "text-body", line.trim()));
    });
    return node;
  }

  function renderProducts(items, columns) {
    var node = el("div", "block products");
    if (!items.length) return node;
    var grid = el("div", "product-grid");
    grid.style.setProperty("--cols", String(columns || 2));
    items.forEach(function (item) {
      var card = el("div", "product");
      var name = String(item.name || "");
      var placeholder = el("div", "product-placeholder", name.trim().charAt(0).toUpperCase() || "·");
      if (item.image) {
        var img = el("img", "product-image");
        img.src = item.image;
        img.alt = name || "Producto";
        img.loading = "lazy";
        img.onerror = function () { img.replaceWith(placeholder); };
        card.appendChild(img);
      } else {
        card.appendChild(placeholder);
      }
      if (item.badge) card.appendChild(el("span", "product-badge", item.badge));
      var body = el("div", "product-body");
      if (name) body.appendChild(el("h4", "product-name", name));
      if (item.description) body.appendChild(el("p", "product-desc", item.description));
      if (item.price || item.oldPrice) {
        var price = el("div", "product-price");
        if (item.price) price.appendChild(el("strong", null, item.price));
        if (item.oldPrice) price.appendChild(el("s", null, item.oldPrice));
        body.appendChild(price);
      }
      card.appendChild(body);
      grid.appendChild(card);
    });
    node.appendChild(grid);
    return node;
  }

  function renderImage(item, contain) {
    var node = el("div", "block image");
    if (!item.src) {
      node.appendChild(el("div", "empty-slot"));
      return node;
    }
    var img = el("img", "img" + (contain ? " contain" : ""));
    img.src = item.src;
    img.alt = item.alt || "";
    img.loading = "lazy";
    img.draggable = false;
    node.appendChild(img);

    var spots = (Array.isArray(item.hotspots) ? item.hotspots : []).filter(function (h) { return safeUrl(h.url); });
    if (!spots.length) return node;
    var layer = el("div", "hotspots");
    spots.forEach(function (spot) { layer.appendChild(renderHotspot(spot)); });
    node.appendChild(layer);

    // Keep the layer exactly over the visible image (cover crops, contain letterboxes).
    function fit() {
      var W = node.clientWidth;
      var H = node.clientHeight;
      if (!img.naturalWidth || !W || !H) return;
      var scale = (contain ? Math.min : Math.max)(W / img.naturalWidth, H / img.naturalHeight);
      var w = img.naturalWidth * scale;
      var h = img.naturalHeight * scale;
      layer.style.left = (W - w) / 2 + "px";
      layer.style.top = (H - h) / 2 + "px";
      layer.style.width = w + "px";
      layer.style.height = h + "px";
    }
    img.addEventListener("load", fit);
    fitLayers.push(fit);
    if (resizer) resizer.observe(node);
    return node;
  }

  function renderHotspot(spot) {
    var name = String(spot.label || "").trim() || "Ver producto";
    var a = el("a", "hotspot");
    a.href = safeUrl(spot.url);
    a.target = "_blank";
    a.rel = "noopener noreferrer";
    a.draggable = false;
    a.setAttribute("aria-label", name + " (se abre en una pestaña nueva)");
    a.style.left = spot.x * 100 + "%";
    a.style.top = spot.y * 100 + "%";
    a.style.width = spot.w * 100 + "%";
    a.style.height = spot.h * 100 + "%";
    // Near the right edge the tag opens to the left so it stays on the page.
    var pin = el("span", "hotspot-pin" + (spot.x + spot.w / 2 > 0.62 ? " flip" : ""));
    pin.setAttribute("aria-hidden", "true");
    var dot = el("span", "hotspot-dot");
    dot.appendChild(icon("bag", 14));
    var tag = el("span", "hotspot-tag");
    tag.appendChild(el("span", "hotspot-name", name));
    var go = el("span", "hotspot-go");
    go.appendChild(icon("go", 13));
    tag.appendChild(go);
    pin.appendChild(dot);
    pin.appendChild(tag);
    a.appendChild(pin);
    return a;
  }

  /* ── Slides: a section per slide on desktop (up to 2 pages), a page on mobile ── */

  function buildSlides(mobile) {
    var slides = [];
    var pageNo = 0;
    sections.forEach(function (section) {
      if (mobile) {
        section.pages.forEach(function (page) {
          slides.push({ key: section.id + ":" + page.id, section: section, pages: [page], first: pageNo++ });
        });
      } else {
        slides.push({ key: section.id, section: section, pages: section.pages.slice(0, 2), first: pageNo });
        pageNo += section.pages.length;
      }
    });
    return slides;
  }

  /* ── Chrome ── */

  var accent = /^#[0-9a-f]{6}$/i.test(catalog.accent || "") ? catalog.accent : "";
  if (accent) document.documentElement.style.setProperty("--catalog-accent", accent);

  document.body.className = "tv";
  var bg = el("div", "bg");
  bg.setAttribute("aria-hidden", "true");
  bg.appendChild(el("span", "blob blob-a"));
  bg.appendChild(el("span", "blob blob-b"));
  document.body.appendChild(bg);
  document.body.appendChild(el("h1", "sr-only", title));

  function madeWith() {
    var made = el("p", "made");
    var logo = el("span", "logo");
    logo.innerHTML = LOGO;
    made.appendChild(logo);
    made.appendChild(el("span", "made-label", "Hecho con"));
    made.appendChild(el("strong", "made-brand", "TUCAN | EDIT"));
    return made;
  }

  if (!sections.length) {
    var card = el("main", "message glass");
    card.appendChild(icon("book", 28));
    card.appendChild(el("h2", null, title));
    card.appendChild(el("p", null, "Este catálogo todavía no tiene páginas."));
    document.body.appendChild(card);
    document.body.appendChild(madeWith());
    return;
  }

  var exported = new Date(catalog.exportedAt || Date.now());
  var when = "";
  try {
    when = new Intl.DateTimeFormat("es", { month: "long", year: "numeric" }).format(exported);
    when = when.charAt(0).toUpperCase() + when.slice(1);
  } catch { /* no date */ }

  var header = el("header", "top");
  var brand = el("div", "brand glass");
  brand.appendChild(el("span", "brand-name", title));
  brand.appendChild(el("span", "brand-sub", (when ? when + " · " : "") + totalPages + (totalPages === 1 ? " página" : " páginas")));
  header.appendChild(brand);

  var tools = el("div", "tools glass");
  var counter = el("span", "counter");
  counter.setAttribute("aria-hidden", "true");
  var counterNow = el("strong");
  counter.appendChild(counterNow);
  counter.appendChild(el("span", null, "/ " + totalPages));
  tools.appendChild(counter);

  var toast = el("p", "toast glass");
  toast.setAttribute("role", "status");
  var toastTimer = 0;
  function say(text) {
    toast.textContent = text;
    toast.classList.add("show");
    window.clearTimeout(toastTimer);
    toastTimer = window.setTimeout(function () { toast.classList.remove("show"); }, 2200);
  }

  // Sharing only makes sense once the folder is published.
  if (location.protocol === "http:" || location.protocol === "https:") {
    var share = button("tool", "Compartir", "share", 15);
    share.addEventListener("click", function () {
      var data = { title: title, url: location.href };
      if (navigator.share) {
        navigator.share(data).catch(function () {});
      } else if (navigator.clipboard) {
        navigator.clipboard.writeText(location.href).then(function () { say("Enlace copiado"); }, function () { say("No se pudo copiar el enlace"); });
      }
    });
    tools.appendChild(share);
  }

  var root = document.documentElement;
  var full = null;
  if (root.requestFullscreen) {
    full = button("tool", "Pantalla completa", "maximize", 15);
    full.addEventListener("click", function () {
      if (document.fullscreenElement) document.exitFullscreen();
      else root.requestFullscreen().catch(function () {});
    });
    document.addEventListener("fullscreenchange", function () {
      var on = Boolean(document.fullscreenElement);
      full.replaceChildren(icon(on ? "minimize" : "maximize", 15));
      full.setAttribute("aria-label", on ? "Salir de pantalla completa" : "Pantalla completa");
      full.title = full.getAttribute("aria-label");
    });
    tools.appendChild(full);
  }
  header.appendChild(tools);
  document.body.appendChild(header);

  var stage = el("main", "stage");
  stage.setAttribute("aria-roledescription", "carrusel");
  stage.setAttribute("aria-label", title);
  var track = el("div", "track");
  stage.appendChild(track);
  var prevBtn = button("arrow arrow-prev glass", "Anterior", "prev", 20);
  var nextBtn = button("arrow arrow-next glass", "Siguiente", "next", 20);
  stage.appendChild(prevBtn);
  stage.appendChild(nextBtn);
  document.body.appendChild(stage);

  var bottom = el("footer", "bottom");
  var nav = el("nav", "pager glass");
  nav.setAttribute("aria-label", "Páginas");
  var mPrev = button("round", "Anterior", "prev", 18);
  var mNext = button("round", "Siguiente", "next", 18);
  var current = el("div", "current");
  current.setAttribute("aria-live", "polite");
  var eyebrow = el("span", "eyebrow");
  var currentTitle = el("span", "current-title");
  var currentPages = el("span", "current-pages");
  current.appendChild(eyebrow);
  current.appendChild(currentTitle);
  current.appendChild(currentPages);
  var row = el("div", "pager-row");
  row.appendChild(mPrev);
  row.appendChild(current);
  row.appendChild(mNext);
  var dots = el("div", "dots");
  nav.appendChild(row);
  nav.appendChild(dots);
  bottom.appendChild(nav);

  var hints = el("div", "hints");
  hints.setAttribute("aria-hidden", "true");
  [["← →", "Navegar"], ["Desliza", "en móvil"]].forEach(function (pair) {
    var hint = el("span", "hint");
    hint.appendChild(el("kbd", null, pair[0]));
    hint.appendChild(document.createTextNode(" " + pair[1]));
    hints.appendChild(hint);
  });
  bottom.appendChild(hints);
  bottom.appendChild(madeWith());
  document.body.appendChild(bottom);
  document.body.appendChild(toast);

  /* ── State ── */

  var VIEW_KEY = "tucan-view:" + title;
  var slides = [];
  var index = 0;

  function paint(preferredKey) {
    slides = buildSlides(MOBILE.matches);
    var found = -1;
    if (preferredKey) {
      found = slides.findIndex(function (s) { return s.key === preferredKey; });
      if (found < 0) {
        var sectionId = String(preferredKey).split(":")[0];
        found = slides.findIndex(function (s) { return s.section.id === sectionId; });
      }
    }
    index = found >= 0 ? found : Math.min(index, slides.length - 1);

    fitLayers = [];
    if (resizer) resizer.disconnect();
    track.replaceChildren();
    slides.forEach(function (slide, i) {
      var node = el("div", "slide");
      node.setAttribute("aria-roledescription", "diapositiva");
      node.setAttribute("aria-label", sectionName(slide.section) + ", " + pagesText(slide));
      var spread = el("div", "spread" + (slide.pages.length > 1 ? " pair" : ""));
      slide.pages.forEach(function (page) { spread.appendChild(renderPage(page)); });
      node.appendChild(spread);
      track.appendChild(node);
      slide.node = node;
      if (i === index) node.querySelectorAll("img").forEach(function (img) { img.loading = "eager"; });
    });
    update();
  }

  function pagesText(slide) {
    var first = slide.first + 1;
    return slide.pages.length > 1 ? "Págs. " + first + "–" + (first + 1) : "Pág. " + first;
  }

  function update() {
    var slide = slides[index];
    track.style.transform = "translateX(" + -index * 100 + "%)";
    slides.forEach(function (s, i) {
      var away = i !== index;
      s.node.setAttribute("aria-hidden", String(away));
      s.node.inert = away;
    });
    var first = slide.first + 1;
    counterNow.textContent = slide.pages.length > 1 ? first + "–" + (first + 1) : String(first);
    eyebrow.textContent = (slide.section.label || "") + " · Pág. " + first + " de " + totalPages;
    currentTitle.textContent = sectionName(slide.section);
    currentPages.textContent = pagesText(slide);
    prevBtn.disabled = mPrev.disabled = index === 0;
    nextBtn.disabled = mNext.disabled = index >= slides.length - 1;
    paintDots();
    try { sessionStorage.setItem(VIEW_KEY, slide.key); } catch { /* not kept */ }
  }

  // Up to 9 dots, a window around the current slide.
  var MAX_DOTS = 9;
  function paintDots() {
    var start = Math.max(0, Math.min(index - Math.floor(MAX_DOTS / 2), slides.length - MAX_DOTS));
    var end = Math.min(slides.length, start + MAX_DOTS);
    dots.replaceChildren();
    for (var i = start; i < end; i += 1) {
      var dot = el("button", "dot" + (i === index ? " active" : ""));
      dot.type = "button";
      dot.dataset.index = String(i);
      dot.setAttribute("aria-label", sectionName(slides[i].section) + ", " + pagesText(slides[i]));
      if (i === index) dot.setAttribute("aria-current", "page");
      dots.appendChild(dot);
    }
  }

  function go(i) {
    if (i < 0 || i >= slides.length || i === index) return;
    index = i;
    update();
  }

  /* ── Input ── */

  prevBtn.addEventListener("click", function () { go(index - 1); });
  nextBtn.addEventListener("click", function () { go(index + 1); });
  mPrev.addEventListener("click", function () { go(index - 1); });
  mNext.addEventListener("click", function () { go(index + 1); });
  dots.addEventListener("click", function (event) {
    var dot = event.target.closest(".dot");
    if (dot) go(Number(dot.dataset.index));
  });

  document.addEventListener("keydown", function (event) {
    if (event.metaKey || event.ctrlKey || event.altKey) return;
    var moves = { ArrowRight: 1, PageDown: 1, " ": 1, ArrowLeft: -1, PageUp: -1 };
    if (event.key === " " && event.target.closest && event.target.closest("button, a")) return;
    if (event.key === "Home") go(0);
    else if (event.key === "End") go(slides.length - 1);
    else if (moves[event.key]) go(index + moves[event.key]);
    else return;
    event.preventDefault();
  });

  var touch = null;
  stage.addEventListener("touchstart", function (event) {
    touch = { x: event.touches[0].clientX, y: event.touches[0].clientY };
  }, { passive: true });
  stage.addEventListener("touchend", function (event) {
    if (!touch) return;
    var dx = event.changedTouches[0].clientX - touch.x;
    var dy = event.changedTouches[0].clientY - touch.y;
    touch = null;
    if (Math.abs(dx) < 40 || Math.abs(dy) > Math.abs(dx)) return;
    go(index + (dx < 0 ? 1 : -1));
  }, { passive: true });

  // Desktop ↔ mobile rebuilds the slides and keeps the reader's place.
  MOBILE.addEventListener("change", function () {
    var slide = slides[index];
    paint(MOBILE.matches ? slide.section.id + ":" + slide.pages[0].id : slide.section.id);
  });

  // Open where the reader was, without sliding in from the cover.
  var saved = null;
  try { saved = sessionStorage.getItem(VIEW_KEY); } catch { /* none */ }
  paint(saved);
  void track.offsetWidth;
  track.classList.add("animated");
})();
