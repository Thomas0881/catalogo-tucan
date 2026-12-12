# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Qué es

Catálogo/revista web ("Separata Economía") con editor integrado en el navegador. La interfaz está en español; los comentarios del código, en inglés.

## Migración en curso (rama `next-migration`)

Se migra a **Next.js 16 (App Router, TypeScript, `src/`) + Supabase** (Postgres, Auth, Storage), con el rediseño hecho en pen.dev (`C:/Users/gthom/Downloads/TUCAN/untitled.pen`, que se lee con el MCP `pencil`). Las tareas y fases están en HOT, proyecto «CATALOGO TUCAN» (hitos F0–F6).

- La app vanilla original vive en `legacy/` como referencia hasta terminar (ESLint la ignora). Las secciones «Ejecutar `legacy/`» y «Arquitectura» describen esa versión.
- Comandos: `npm run dev`, `npm run build`, `npm run lint`, `npm test` (tests unitarios `*.test.ts`). Supabase local (requiere Docker Desktop abierto): `npm run db:start`, `npm run db:reset` (reaplica las migraciones) `npm run test:rls` (prueba las reglas RLS contra el stack local), `npm run test:repo` (prueba el repositorio contra el stack local) y `npm run db:types` (regenera `src/lib/supabase/database.types.ts`; hay que correrlo tras cada migración).
- Estilos: CSS Modules + variables globales (sin Tailwind). Cache Components desactivado.
- Tokens del .pen en `src/app/globals.css` (`--bg`, `--surface`, `--text`, `--muted`, `--accent`, `--glass*`…, por `[data-theme]`). Fuentes `--font-ui` (Inter) y `--font-brand` (Inter Tight). El tema se guarda en `localStorage` (`tucan-theme`) y un script inline en `layout.tsx` lo aplica antes del primer pintado (`src/lib/theme.ts`, `ThemeToggle`).
- Auth (Supabase, email y contraseña, y Google):
  - Clientes en `src/lib/supabase/` (`server.ts` y `client.ts`).
  - `src/proxy.ts` (en Next 16 reemplaza a `middleware.ts`) refresca la sesión y protege rutas según `src/lib/auth/routes.ts`: `/inicio`, `/editor/*`, `/vista/*`, `/nueva-clave`, `/comunidad`, `/perfil` y `/u/*` piden sesión; `/login`, `/registro` y `/recuperar` son solo para invitados.
  - Las acciones están en `src/app/(auth)/actions.ts`. Los enlaces de los correos llegan a `src/app/auth/confirm/route.ts` (`code` PKCE o `token_hash`). `next` pasa por `safeNext` para no salir del sitio.
  - Google (`signInWithGoogle`, OAuth PKCE): vuelve a `/auth/confirm`; si el usuario cancela o falla, `/login?error=cancelado|oauth`. El perfil toma nombre y foto de Google (trigger `handle_new_user`). Para activarlo: cliente OAuth web en Google Cloud con redirect `https://pfhglqbfbwiblxkjijzj.supabase.co/auth/v1/callback`, y en Supabase (Auth → Providers → Google) su client id y secret; en URL Configuration, el dominio del sitio en Redirect URLs. En local: `auth.external.google` en `supabase/config.jsonc` (`enabled: true`, credenciales en `supabase/.env`, redirect `http://127.0.0.1:54321/auth/v1/callback`).
  - En local la confirmación de email está activada: los correos se ven en Mailpit, en http://127.0.0.1:54324.
  - Para usar la app contra Supabase local: `NEXT_PUBLIC_SUPABASE_URL=http://127.0.0.1:54321` y la key de `npx supabase status`, en `.env.development.local` (en `next dev` pisa a `.env.local`, que queda apuntando a la nube; borrarlo para volver a la nube).
  - Si `supabase start` falla al descargar una imagen de PostgREST, borrar `supabase/.temp/rest-version`: `link` fija versiones de la nube que pueden no existir como imagen.
- Componentes reutilizables (CSS Module propio cada uno; solo tokens). Antes de crear UI nueva, usar o extender estos:
  - `src/components/ui/`: `Button`/`ButtonLink` (primary/secondary/ghost, loading), `TextField` (label, icono, error, hint, endAdornment), `PasswordField` (ojo + `showStrength`), `PasswordStrength`, `Checkbox`, `SegmentedControl` (pestañas con enlaces o botones e indicador deslizante), `Divider`, `Alert`, `GlassPanel` (vidrio `soft`/`strong`/`panel`, en `glass.module.css`; `panel` es el de las pantallas de la app), `Pill`, `ChipGroup` (filtros), `IconButton`, `Avatar` (foto o iniciales), `ChoiceDialog` (lista de opciones del tablero «Diálogos», p. ej. «¿Qué quieres borrar?»), `Menu` (popover con teclado y `header` opcional; es opaco porque un `backdrop-filter` dentro de una tarjeta de vidrio no difumina la página) y `Dialog` (modal del tablero «Diálogos» sobre `<dialog>`, tono accent/danger). Los dos modales son de vidrio (`--surface` al 58 %, blur) sobre un fondo apenas oscurecido; `TextField` es semitransparente para ir sobre vidrio.
  - En un `*.module.css`, los selectores de elemento sueltos (`input:focus-visible`) son globales y se filtran a otras páginas una vez cargados: anidarlos bajo una clase.
  - `src/components/brand/`: `Logo` (`s`/`m`/`l`, los componentes «Logo Tucán» del .pen), `BrandMark` (logo + «TUCAN | EDIT», `s`/`m`/`l`) y `GoogleIcon`.
  - `src/components/backgrounds/LiquidBackground`: el shader `liquid-mono.glsl` del .pen en WebGL. Cambia de paleta según el tema y respeta `prefers-reduced-motion`. Las pantallas de la app (Inicio, editor) lo usan con `veil={0.55}`: una capa de `--bg` encima lo suaviza. En la limpieza no se llama `loseContext()`: Strict Mode reusa el contexto.
  - `src/components/decor/FloatingCard`: imagen en un marco de vidrio rotado.
  - `src/components/catalog/LayoutThumb`: página en blanco con las celdas de un layout (miniaturas de plantillas y portadas sin foto).
  - `src/components/catalog/CatalogPage`: render de una página en React (port de `catalog-render.js`): layouts, bloques image/products/text y hotspots con el estilo del .pen. `showEmpty` muestra las celdas vacías con su tamaño ideal (para el editor) y `renderBlockOverlay` permite dibujar encima de cada bloque.
  - `src/components/catalog/useSlides`: diapositivas y posición actual (sección por diapositiva en escritorio, página en móvil ≤768px; la posición se guarda en `sessionStorage` `tucan-view` por catálogo).
  - Clase global `.sr-only` en `globals.css`.
  - `backdrop-filter`: escribir solo la propiedad sin prefijo. Si se agrega también `-webkit-backdrop-filter`, el minificador deja solo la prefijada y Chrome no difumina.
  - Iconos: `lucide-react`, la misma librería del .pen.
  - Helper `cx` en `src/lib/cx.ts`.
- Pantallas de auth: `src/app/(auth)/layout.tsx` monta el fondo, el hero (`_components/AuthHero`, cuyo título depende de la ruta), las tarjetas flotantes y la tarjeta (`_components/AuthCard`, con el selector Login/Registro). Las páginas solo renderizan su formulario de `forms.tsx`. Google usa `signInWithGoogle`: si el proveedor no está activo en Supabase (lo consulta en `/auth/v1/settings`), muestra un aviso en vez de fallar. Fotos de las tarjetas: `public/auth/` (Unsplash).
- Visor público `/c/[slug]` (`src/app/c/[slug]/`, diseños «Visor · Escritorio/Móvil»): página de servidor con metadatos OG que lee con `getPublishedCatalog` (funciona sin sesión) y `_components/Viewer` (cliente): flechas, teclado (← → Espacio Inicio Fin), swipe, índice, miniaturas y avance. «Editar» y ⌘E solo aparecen si el lector es el dueño. Helpers puros en `src/lib/catalog/render.ts` (`safeUrl`, `slotSizes`, `buildSlides`, `findSlide`, `pageImage`, `readerHref`), con tests.
- Vista previa `/vista/[id]`: el mismo `Viewer` con `getCatalog`, para el dueño y los participantes, publicada o no (sin indexar), con el aviso «No publicado · Vista previa» (`preview`). «Ver como lector» (editor, tarjetas y diálogo de Inicio) usa `readerHref`: `/c/[slug]` si está publicado y `/vista/[id]` si no; nunca obliga a publicar.
- Editor `/editor/[id]` (`src/app/editor/[id]/`, diseño «Editor · Escritorio»). La página (servidor) carga con `getCatalog` (404 si no es tuyo) y `_components/EditorView` (cliente) arma todo:
  - Estado en `useEditorState`: historial con deshacer/rehacer (las ediciones con la misma `key` en menos de 1 s se juntan, como al escribir) y autoguardado con `createAutosave` directo desde el navegador (`updateCatalog` con el cliente de browser). Indicador Guardado/Guardando/Sin guardar.
  - Las ediciones son funciones puras en `src/lib/catalog/edit.ts` (`setLayout`, `swapImages`, `addSection`, `moveSection`, `deletePage`…), con tests: devuelven una copia nueva y nunca tocan la anterior (deshacer depende de eso). También `LAYOUT_OPTIONS`, `sectionLabel` (Portada, Sección 1…) y `slotLabel`.
  - Piezas: `EditBar` (Listo, sección, estado, deshacer, tema, menú), `LayoutPanel` (en un pliego, selector Izquierda/Derecha de la página que se edita, que también se elige con la etiqueta bajo cada página y se marca con un contorno; cantidad de imágenes, variante, espacios; edita bloques de texto y productos si los hay), `Canvas` (páginas con `CatalogPage` y una capa por bloque: seleccionar, subir, soltar archivos, arrastrar una foto sobre otra para intercambiarlas, barra contextual), `Filmstrip` (secciones, insertar entre ellas, arrastrar para reordenar) y `EditorDialogs` (Nueva sección, Sección, «¿Qué quieres borrar?» con `ChoiceDialog`, confirmaciones, renombrar).
  - Imágenes: `compressImage` (`src/lib/catalog/compress.ts`, WebP de hasta 2000 px) y `uploadImage` desde el navegador.
  - Proporciones de los espacios: `SplitHandles` dibuja sobre cada página líneas entre los espacios. Se arrastran, o se mueven con las flechas si tienen foco (Shift da pasos más largos). Doble clic las iguala. «Restablecer proporciones», al pie de la página y en el panel, vuelve a los espacios iguales (`edit.resetSplit`). Se guardan en `page.split` (`{cols?, rows?}`, fracciones) y la lógica está en `src/lib/catalog/split.ts` (`trackCount`, `resolveSplit`, `moveBorder`, `cleanTracks`), con tests. Solo se pueden ajustar páginas hechas solo de imágenes. Cambiar de distribución o borrar un espacio vuelve a la proporción por defecto. Lo aplican `CatalogPage`, `slotSizes` y el visor del ZIP.
  - Animaciones: `src/lib/useFlip.ts` (FLIP con Web Animations; elementos marcados con un atributo y con `key` estable). Las páginas que se intercambian, los espacios que se mueven o cambian de tamaño (se revelan con `clip-path`, sin estirar fotos), los espacios del panel y las secciones del filmstrip se deslizan a su lugar. Una foto que cambia aparece con un fundido. Al cambiar de sección, la nueva entra por el lado de donde viene. Todo se apaga con `prefers-reduced-motion`.
  - Atajos: ⌘E sale, ⌘Z/⌘⇧Z, ← → y ⌫ quita la imagen seleccionada. Bajo 1100 px el panel se abre con un botón.
  - Móvil (≤768 px, diseños «Editor · Móvil» y «Editor · Móvil · Distribución»): una página por diapositiva. La EditBar deja solo Listo, la sección, deshacer y el menú (rehacer y el tema pasan al menú). Bajo la página van el selector «Izquierda · Derecha» de la sección (con el botón de intercambiar) y el estado de guardado. La barra «Distribución · Espacios · Descargar» abre el `LayoutPanel` como hoja inferior (`mode` "all" o "slots"). En el filmstrip, mantener pulsada una miniatura la levanta para reordenar (el arrastre HTML solo funciona con mouse). `useMediaQuery` está en `src/lib/`, y `useTheme` en `ThemeToggle`.
  - Estudio de enlaces (`HotspotStudio`, diseño «Estudio · Enlaces de productos»): se abre con «Enlaces» en la barra contextual de una imagen. Dibujar, mover y redimensionar zonas (también con flechas; Alt redimensiona), zoom, nombre y link por zona con validación, y «Detectar con IA». Trabaja sobre una copia y solo al guardar hace `edit.setHotspots` (un paso de deshacer). Lógica pura en `src/lib/catalog/hotspots.ts` (`checkUrl`, geometría, `toDetections`, `freshZones`, `cleanSpots`), con tests.
  - Detección: `src/lib/catalog/detect.ts` importa TF.js (`tfjs-core`, backends webgl/cpu, `tfjs-converter`) y `coco-ssd` con `import()` al primer uso, así no entran en el bundle del editor. Los pesos del modelo (~25 MB) se bajan del CDN de Google. Las personas se ignoran.
  - Colaboración: «Compartir» en la EditBar abre `ShareDialog`. El dueño invita a usuarios con cuenta (por @usuario o nombre si su perfil es público, o por correo exacto; sin enviar correos) como Editor o Lector, cambia roles y quita personas; los demás ven la lista y pueden salir. Solo el dueño publica, comparte y borra; un lector que abre `/editor/[id]` va a `/vista/[id]`. `useCatalogChannel`: canal Realtime privado `catalog:{id}` con presencia (avatares de quién más está editando) y un aviso «saved» tras cada guardado. Concurrencia optimista: cada guardado manda el `data_version` del que partió; si alguien guardó antes, el estado pasa a `conflict`, el autoguardado se detiene y aparece «Ver sus cambios / Guardar la mía». Si llega un aviso sin cambios propios pendientes, se recargan los datos solos (sin historial de deshacer).
  - Descarga ZIP (`DownloadDialog`, diseño «Modal Nombre del ZIP»): «Descargar» en la EditBar pide el nombre y arma el ZIP en el navegador con el estado actual (sin pasar por el servidor). Lógica pura en `src/lib/export/` (`zip.ts`: ZIP sin compresión con CRC; `build.ts`: `planExport` reescribe las imágenes a `secciones/NN-Nombre/pagina-N[-izquierda|-derecha][-K].ext`, cada fuente una sola vez, y quita links inseguros; `buildExport` las baja de Storage de a 4 y avisa las que fallan), con tests.
  - El visor del ZIP (diseños «ZIP · Visor Escritorio/Móvil») es JS y CSS planos en `public/export/viewer.js` y `viewer.css`: se copian tal cual al ZIP (el CSS minificado) junto a `index.html` y `catalog-data.js` (`window.TUCAN_CATALOG`), así abre también desde `file://`. Su render de páginas copia a `CatalogPage` (TSX y CSS): un cambio de render va en los dos. Tema según `prefers-color-scheme`; sin fuentes web (Inter si está instalada).
- Inicio (`src/app/inicio/`, diseño «Inicio · Escritorio»):
  - `page.tsx` (servidor) lee el perfil, `listCatalogs` y `listTemplates`, y se los pasa a `_components/HomeView` (cliente).
  - `HomeView` maneja la búsqueda (⌘K/Ctrl+K), la vista de cuadrícula o lista, los filtros de plantillas y los diálogos. Llama a las Server Actions de `src/lib/catalog/actions.ts`.
  - Crear un catálogo o usar una plantilla lleva a `/editor/[id]`.
  - Secciones (`_components/sections.tsx`): la barra lateral, las pestañas móviles, «Ver todos» y «Ver todo» cambian la vista con `?ver=catalogos|plantillas|compartidos` (sin `ver` = Inicio: resumen, 8 catálogos y plantillas). «Compartidos» (`SharedCatalogCard`) lista los catálogos donde el usuario participa: dueño, rol y última edición; el editor abre el editor y el lector la vista previa; «Salir del catálogo». `SectionLink` hace `pushState` (sin ir al servidor; atrás funciona) y `useHomeSection` lee la vista.
  - Móvil (≤768 px, diseño «Inicio · Compartido Phone»): `_components/PhoneHome.tsx` agrega encabezado (marca y menú de cuenta en el avatar: nombre y correo, tema y cerrar sesión) con «Catálogos», tarjeta «Continuar» (con «Ver como lector»/«Vista previa»; la flecha abre el editor), fila «Recientes» y barra de pestañas fija (Inicio, Catálogos, nuevo, Plantillas, Buscar). Tocar la tarjeta «Continuar» o una de «Recientes» abre un `ChoiceDialog`: Editar y Ver como lector (si no está publicado, avisa y abre la vista previa). Se oculta la barra lateral; las secciones de catálogos y plantillas son las mismas de escritorio.
  - La barra lateral (`Sidebar`, con «Comunidad» y el chip de usuario que lleva a `/perfil`) y el marco de las demás pantallas (`AppFrame`: fondo, barra lateral y, en móvil, encabezado y pestañas) viven en `inicio/_components`. `getShellData` (`src/lib/app/shell.ts`) les da el usuario y los contadores. `SectionLink` fuera de `/inicio` navega normal.
- Comunidad (diseños «Comunidad · Escritorio/Búsqueda», «Perfil público» y «Mi perfil»). Alcance: directorio, perfiles y seguir. Me gusta, vistas, colecciones, guardados, mensajes y subir avatar quedan fuera.
  - `/comunidad`: cifras, creadores con filtros en la URL (`?q`, `?filtro=siguiendo|populares|nuevos`, `?orden=seguidores|recientes|nombre`), «Cargar más» y buscador con lista desplegable (`CreatorSearch`, ⌘K, consulta la RPC desde el navegador).
  - `/u/[username]`: perfil público (Publicados, Acerca de, Seguir). `/perfil`: el propio, con Publicados/Borradores, % de perfil completo y `EditProfileDialog`.
  - Piezas en `src/components/community/` (`CreatorCard`, `FollowButton` optimista, `ProfileHero`, `ProfileCatalogCard`, `ProfileBits`). Datos en `src/lib/community/`: `repo.ts`, `actions.ts` y `profile.ts` (validación, % completo, `formatCount`), con tests.
  - Privacidad: el correo solo se muestra y se busca si el usuario activa `show_email` (apagado por defecto). Todos aparecen en Comunidad salvo que apaguen `is_public`.
- Env: copiar `.env.example` a `.env.local` (`NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`). Proyecto en la nube: ref `pfhglqbfbwiblxkjijzj`, ya vinculado con la CLI. Para subir migraciones: `npx supabase db push --remote --dry-run` y luego sin `--dry-run`. Sin `--remote` el comando apunta al stack local.
- Modelo del catálogo en TS: `src/lib/catalog/types.ts` (`CatalogData`, `Section`, `Page`, `Block`…) y `normalize.ts`, una copia de `normalize` de `catalog-state.js`. `normalize(data)` acepta lo que haya en `catalogs.data` o un guardado legacy; `normalizeMeta` saca título y acento. También están `newPage`, `newSection`, `emptyCatalog`, `imageSources`, `uid` y `LAYOUT_CELLS`. Los tests corren con `node --test`, que lee TS directo sin compilar. Por eso, entre archivos de `src/lib/catalog` los imports en runtime llevan `.ts` y se evita la sintaxis TS que no se puede quitar sin más (como parameter properties o enums).
- Acceso a datos: todo pasa por `src/lib/catalog/repo.ts`. Cada función recibe un cliente Supabase (tipado con `Database`) y RLS hace el control de acceso.
  - Funciones: `listCatalogs` (solo los propios), `listTemplates`, `getCatalog`, `getPublishedCatalog`, `createCatalog`, `updateCatalog` (con `expectedVersion` opcional: error `conflict` si cambió) / `renameCatalog`, `deleteCatalog` (también borra su carpeta de Storage), `duplicateCatalog`, `createFromTemplate`, `saveAsTemplate`, `publishCatalog`/`unpublishCatalog` (el slug se genera una vez y se mantiene) y `uploadImage`/`removeImage`.
  - Al copiar un catálogo se copian también las imágenes de su carpeta, así borrar una copia no rompe la otra.
  - Los errores son `RepoError` con un `code`.
  - Compartir: `src/lib/catalog/members.ts` (`getRole`, `listParticipants`, `findInvitees`, `addMember`, `setMemberRole`, `removeMember`, `leaveCatalog`, `listSharedCatalogs`), con sus Server Actions en `actions.ts`.
  - Las Server Actions de `src/lib/catalog/actions.ts` lo envuelven: devuelven `{ok, value | error}` y revalidan `/inicio`.
  - Las imágenes se suben desde el navegador con el cliente de browser, porque las Server Actions tienen límite de tamaño.
  - Autoguardado: `createAutosave` en `autosave.ts` (debounce, sin guardados solapados).
- Base de datos (`supabase/migrations/`): `profiles` (un trigger la crea al registrarse, con un `username` único sacado del correo vía `make_username`), `catalogs` y `follows`. El árbol del catálogo va en `data` (jsonb, `CatalogData`, sin `meta`: título y acento son columnas). Una plantilla es `is_template = true`; si no tiene dueño (`owner_id` null) es del sistema y la lee cualquier usuario con sesión. RLS: cada usuario solo accede a lo suyo y a lo que le compartieron. La columna generada `stats` (`catalog_stats(data)`) guarda `{sections, pages, filled, images[2], layouts[2]}` para los listados, sin leer `data`. La migración `20261209000000` siembra 4 plantillas del sistema (Farmacia, Belleza, Moda, Hogar) con celdas vacías. El visor público lee con la RPC `get_published_catalog(slug)`: no hay lectura anónima directa de la tabla. Comunidad (migración `20261212000000`): los perfiles ajenos solo se leen por RPC `security definer` (`community_creators`, `community_stats`, `community_profile`, `community_catalogs`, solo con sesión), que devuelven el correo solo si `show_email`. `follows` va por RLS (solo se siguen perfiles públicos, vía `is_public_profile`). Un trigger pone `catalogs.published_at` al publicar. Colaboración (migración `20261213000000`): `catalog_members(catalog_id, user_id, role editor|viewer)`; `catalog_role(id)` (owner/editor/viewer) en las políticas: los participantes leen, los editores actualizan, y el trigger `guard_catalog_update` impide que un no dueño cambie `owner_id`, `published`, `slug` o la plantilla; también pone `updated_by` y sube `data_version` solo cuando cambia `data`. RPCs `catalog_participants`, `find_invitees` (sin correos) y `shared_catalogs`. Políticas en `realtime.messages` para el canal `catalog:{id}`.
- Storage: bucket público `catalog-images` (10 MB; webp/png/jpeg/avif), con ruta `{owner_id}/{catalog_id}/{archivo}`. Solo el dueño del catálogo y sus editores suben, listan y borran (`owns_catalog_image`; siempre en la carpeta del dueño). La lectura es por URL pública, sin firmar, y nadie puede listar el bucket. Borrar un catálogo no borra sus imágenes en la base: lo hace `deleteCatalog`.
- Next solo admite un `next dev` por carpeta. Para probar contra Supabase local mientras otro dev está corriendo: `next build` con las variables locales y luego `next start -p 3001`.
- `next dev` regenera `AGENTS.md`. Esta versión de Next trae cambios: consultar `node_modules/next/dist/docs/` antes de escribir código de Next.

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
3. **Implementar** en esa rama. Verificar con `npm run lint`, `npm test` y `npm run build` (y a mano con `npm run dev`).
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

## Ejecutar `legacy/`

- Servir `legacy/` por http (VS Code Live Server). No abrir `index.html` como `file://`: «Descargar» lee archivos con `fetch` y necesita http(s).
- `.vscode/settings.json` hace que Live Server ignore `**/public/**` para que no recargue mientras se edita.
- Los scripts y el CSS llevan `?v=30` en `legacy/index.html`. Sube ese número al cambiar JS/CSS para invalidar la caché.

## Arquitectura (`legacy/`)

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
