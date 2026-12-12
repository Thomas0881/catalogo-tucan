# Catálogo Tucán — Separata Economía

Catálogo/revista web estático («Separata Economía») con un editor integrado en el navegador.

> **Migración en curso:** el proyecto pasa a Next.js + Supabase (rama `next-migration`). La app nueva vive en `src/`: `npm install` y luego `npm run dev`, con `.env.local` creado a partir de `.env.example`. La versión vanilla descrita abajo está en `legacy/` hasta que termine la migración.

## Cómo ejecutarlo (`legacy/`)

Sirve la carpeta `legacy/` por http, por ejemplo con la extensión **Live Server** de VS Code.

> No abras `index.html` directamente como `file://`: la opción «Descargar» lee archivos con `fetch` y necesita http(s).

La configuración de `.vscode/settings.json` hace que Live Server ignore `public/**`, para que la página no se recargue mientras editas.

## Uso

- **Navegar**: teclado, deslizar (swipe) o los puntos de la parte inferior. En escritorio se ve una sección por diapositiva (hasta 2 páginas); en móvil (≤768px), una página por diapositiva.
- **Modo edición**: pulsa `Ctrl+E` para abrir la barra de edición (layouts, imágenes, textos, enlaces de productos sobre las imágenes).
- **Descargar**: genera en el navegador un ZIP de solo lectura con el catálogo, listo para subir a [Netlify Drop](https://app.netlify.com/drop).
- **Tema**: claro/oscuro, se recuerda en el navegador.

## Estructura (`legacy/`)

| Archivo | Función |
| --- | --- |
| `index.html`, `index.css` | Página principal y estilos |
| `index.js` | Controlador del slider y navegación |
| `catalog-state.js` | Modelo de datos y persistencia en el navegador |
| `catalog-render.js` | Dibujo de las páginas (compartido con el visor descargado) |
| `catalog-editor.js` | Modo edición |
| `catalog-hotspots.js` | Zonas enlazadas sobre imágenes |
| `catalog-download.js` | Generación del ZIP |
| `catalog-viewer.js` | Visor de solo lectura incluido en el ZIP |
| `public/catalog-data.js` | Catálogo inicial (lo genera el editor; no editar a mano) |
| `public/pages/` | Imágenes de las páginas |

Los scripts y el CSS llevan un parámetro de versión (`?v=N`) en `index.html`; súbelo al cambiar JS o CSS para invalidar la caché.
