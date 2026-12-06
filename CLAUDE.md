# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Qué es

Catálogo/revista web estático ("Separata Economía") con editor integrado en el navegador. JS vanilla, sin build, sin dependencias, sin tests ni linter. La interfaz está en español; los comentarios del código, en inglés.

## Git

- Nunca añadir atribución a Claude: nada de `Co-Authored-By: Claude ...` en commits ni «Generated with Claude Code» en PRs, issues o comentarios.
- `.claude/settings.json` desactiva la atribución automática de Claude Code. El repo usa el autor `Thomas0881` (email noreply de GitHub) en su config local.

## CI (GitHub Actions)

Ambos usan `anthropics/claude-code-action@v1` con el secret `CLAUDE_CODE_OAUTH_TOKEN`.

- `.github/workflows/issue-quality.yml`: al abrir un issue, job `mejorar` lo revisa, reestructura y etiqueta (`calidad-revisada`), o pide datos (`necesita-info`). Solo lee código y edita el issue. Después, job `resolver` hace que Claude lo resuelva, solo si menciona `@claude` y no tiene `necesita-info`.
- `.github/workflows/claude.yml`: responde a `@claude` en comentarios y revisiones, y a issues asignados. No escucha `opened` para no adelantarse a `issue-quality.yml`.

## Ejecutar

- Servir la carpeta por http (VS Code Live Server). No abrir `index.html` como `file://`: «Descargar» lee archivos con `fetch` y necesita http(s).
- `.vscode/settings.json` hace que Live Server ignore `public/**` para que no recargue mientras se edita.
- Los scripts y el CSS llevan `?v=30` en `index.html`. Sube ese número al cambiar JS/CSS para invalidar la caché.

## Arquitectura

Scripts clásicos (no módulos ES) cargados en orden por `index.html`. Cada uno es una IIFE que expone un global en `window`:

1. `public/catalog-data.js` → `window.TUCAN_CATALOG`: catálogo inicial (JSON en JS). Lo genera el editor; no editarlo a mano.
2. `catalog-state.js` → `TucanState`: modelo de datos, `normalize`, persistencia en IndexedDB (clave por `location.pathname`), pub/sub (`subscribe`). Al cargar gana el `savedAt` más reciente entre `TUCAN_CATALOG` y la copia del navegador.
3. `catalog-render.js` → `TucanRender`: dibuja páginas (`renderPage`). Lo comparten el editor y el visor descargado. `safeUrl` solo permite http/https/mailto/tel.
4. `catalog-editor.js` → `TucanEditor`: modo edición (Ctrl+E), barra de edición, popovers, layouts, arrastrar para intercambiar imágenes.
5. `catalog-hotspots.js`: zonas enlazadas sobre imágenes («Enlaces de productos»). Detecta objetos con TensorFlow.js + COCO-SSD, cargados bajo demanda desde un CDN.
6. `catalog-download.js`: arma en el navegador un ZIP sin compresión, solo para ver: `index.html` generado, CSS minificado, `catalog-render.js`, `catalog-viewer.js`, `catalog-data.js` e imágenes en `secciones/NN-Nombre/`. Listo para Netlify Drop.
7. `index.js`: controlador del slider. Espera `State.load()`, construye las diapositivas, maneja la navegación (teclado, swipe, puntos) y llama a `Editor.init` con sus callbacks.

`catalog-viewer.js` NO se carga en `index.html`: es el visor de solo lectura que va dentro del ZIP. Los cambios de renderizado o de navegación suelen tener que reflejarse en `index.js` y en `catalog-viewer.js`.

### Modelo de datos

`catalog → sections[] → pages[] → blocks[]`. Tipos de bloque: `image`, `products`, `text`. Un item de imagen tiene `{src, alt, hotspots[]}`. Layouts: `single, stack, columns, grid, feature-left, feature-right`, con sus celdas en `LAYOUT_CELLS` (`catalog-state.js`). Los ids salen de `uid(prefix)` (`sec_`, `pg_`, `blk_`, `it_`).

### Comportamientos clave

- Escritorio: una diapositiva por sección (hasta 2 páginas). Móvil (≤768px): una diapositiva por página. Las claves de diapositiva son `sectionId` o `sectionId:pageId`.
- Al iniciar, `pruneMissing()` quita las imágenes que ya no existen en `public/pages`, y `fillFromFolder()` arma el catálogo desde esa carpeta si no tiene imágenes. El navegador no puede listar carpetas: prueba nombres fijos `separata-diciembre-portada.webp` y `separata-diciembre-pagina-N.webp` (`PROBE_NAMES`).
- Tema claro/oscuro en `localStorage` (`tucan-theme`), aplicado antes del primer pintado. La posición de lectura va en `sessionStorage` (`tucan-view`).
