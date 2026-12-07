# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Qué es

Catálogo/revista web estático ("Separata Economía") con editor integrado en el navegador. JS vanilla, sin build, sin dependencias, sin tests ni linter. La interfaz está en español; los comentarios del código, en inglés.

## Git

- Nunca añadir atribución a Claude: nada de `Co-Authored-By: Claude ...` en commits ni «Generated with Claude Code» en PRs, issues o comentarios.
- `.claude/settings.json` desactiva la atribución automática de Claude Code. El repo usa el autor `Thomas0881` (email noreply de GitHub) en su config local.

## CI (GitHub Actions)

Ambos usan `anthropics/claude-code-action@v1` con el secret `CLAUDE_CODE_OAUTH_TOKEN`.

- `.github/workflows/issue-quality.yml`: al abrir un issue, job `mejorar` lo revisa, reestructura y etiqueta (`calidad-revisada`), o pide datos (`necesita-info`). Solo lee código y edita el issue. Salta los issues con la etiqueta `hot` o de autor bot (los crea HOT). Después, job `resolver` hace que Claude lo resuelva, solo si menciona `@claude` y no tiene `necesita-info`.
- `.github/workflows/claude.yml`: responde a `@claude` en comentarios y revisiones, y a issues asignados. No escucha `opened` para no adelantarse a `issue-quality.yml`.

## HOT (Hub de Operaciones Técnicas)

HOT es la única fuente de verdad de las tareas: el trabajo vive en solicitudes `REQ-XXXXXX`. Nada de TODO ni planes de estado en archivos locales.

**Regla:** el orquestador NUNCA llama herramientas `mcp__hot-platform__*` directamente. SIEMPRE delega en el agente `project-manager`.

| Pieza | Dónde |
| --- | --- |
| MCP `hot-platform` | Registrado a nivel usuario (`~/.claude.json`). NUNCA en `.mcp.json` ni en archivos versionados; la clave no se copia ni se muestra |
| Agente `project-manager` | `.claude/agents/project-manager.md` (vive en el repo, versionado) |
| Skill `hot-mcp-workflows` | `.claude/skills/hot-mcp-workflows/` (v1.5.0, copiada de nebula-client) |
| Memoria del agente | `.claude/agent-memory/project-manager/` (local, en `.gitignore`) |
| Config del agente | `.claude/project-manager.config.json` (versionado) |

**Configuración HOT:**

| Parámetro | Valor |
| --- | --- |
| Proyecto | `CATALOGO TUCAN` (`ca90f51e-7073-49d0-bc22-dd6914cc573a`) |
| Repo label | `catalogo` (`Thomas0881/catalogo-tucan`) |
| Rama base | `develop` (rama de integración creada desde `main`) |
| Ciclo de vida | `ready` → `in_progress` → `under_review` → `resolved` |

### Flujo

1. **FASE 0:** `project-manager` localiza o crea la solicitud (con assignee, `estimated_hours` y `due_date`).
2. **Arrancar:** solicitud a `in_progress` + `create_github_issue_branch` con `extra_labels: ["hot"]`. HOT crea el issue y la rama `{prefix}/{issue}-{slug}` desde `develop`. NUNCA `git checkout -b` a mano: `git fetch` y checkout de la rama creada.
3. **Implementar** en esa rama. No hay tests ni build: la verificación es manual, sirviendo la carpeta con Live Server.
4. **PR:** push de la rama → `create_github_pr` hacia `develop` con `Closes #N` → solicitud a `under_review`. El merge en GitHub NO resuelve la solicitud.
5. **Cierre:** el usuario confirma el merge → solicitud a `resolved` con el comentario `Real: X h (est. Y h)`.

Commits con el código al final: `feat(scope): descripción (REQ-XXXXXX)` (también `fix`, `chore`, `refactor`, `docs`). Sin atribución a Claude, tampoco en lo que HOT escriba en GitHub.

La etiqueta `hot` hace que `issue-quality.yml` no reescriba los issues creados por HOT.

### Plantilla para invocar al agente

```
Agent(
  subagent_type="project-manager",
  description="HOT: {acción} REQ-XXXXXX",
  prompt="
    Project: CATALOGO TUCAN
    Repo: catalogo (base branch develop)
    ACCION: {crear solicitud | arrancar REQ-X | abrir PR de REQ-X | cerrar REQ-X tras merge | consultar}
    CONTEXTO: {resumen del trabajo, archivos, criterio de aceptación}

    REGLAS:
    1. Lee .claude/project-manager.config.json y tu memoria antes de empezar.
    2. Carga la skill .claude/skills/hot-mcp-workflows/SKILL.md.
    3. Toda solicitud nace con assignee, estimated_hours y due_date. Ninguna > 16 h.
    4. Al arrancar, pasa extra_labels: [\"hot\"] a create_github_issue_branch.
    5. Sin atribución a Claude en issues, PR ni comentarios.
    6. Anuncia cada valor derivado en una línea corregible y termina con la tabla resumen.
    7. Cuando termines, DETENTE y retorna control.
  "
)
```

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
