"use client";

import { ArrowRight, Eye, LayoutGrid, LayoutTemplate, List, PenLine, Search, Trash2 } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState, useSyncExternalStore, useTransition } from "react";
import { LiquidBackground } from "@/components/backgrounds/LiquidBackground";
import { Alert } from "@/components/ui/Alert";
import { Button } from "@/components/ui/Button";
import { ChipGroup } from "@/components/ui/ChipGroup";
import { ChoiceDialog } from "@/components/ui/ChoiceDialog";
import { Dialog } from "@/components/ui/Dialog";
import { GlassPanel } from "@/components/ui/GlassPanel";
import { TextField } from "@/components/ui/TextField";
import * as actions from "@/lib/catalog/actions";
import { readerHref } from "@/lib/catalog/render";
import type { SharedCatalog } from "@/lib/catalog/members";
import type { CatalogSummary } from "@/lib/catalog/repo";
import { cx } from "@/lib/cx";
import { CatalogCard, type CatalogCommand } from "./CatalogCard";
import { ContinueCard } from "./ContinueCard";
import { formatToday, plural } from "./format";
import { PhoneContinue, PhoneHeader, PhoneRecents, PhoneTabBar } from "./PhoneHome";
import { ProfileCard } from "./ProfileCard";
import { SharedCatalogCard } from "./SharedCatalogCard";
import { Sidebar } from "./Sidebar";
import { BlankTemplateCard, TemplateCard } from "./TemplateCard";
import styles from "./home.module.css";
import { SectionLink, useHomeSection } from "./sections";

export type HomeUser = {
  id: string;
  name: string;
  email: string;
  avatarUrl: string | null;
  username: string;
};

type Props = {
  user: HomeUser;
  catalogs: CatalogSummary[];
  templates: CatalogSummary[];
  shared: SharedCatalog[];
};
type DialogState = {
  kind: "rename" | "delete" | "template";
  catalog: CatalogSummary;
} | null;

const PREVIEW_COUNT = 8;
const MINE = "__mine";
const ALL = "__all";

const noop = () => () => {};
const shortcutLabel = () => (/Mac|iPhone|iPad/.test(navigator.platform) ? "⌘K" : "Ctrl K");

const matches = (catalog: CatalogSummary, query: string) => catalog.title.toLocaleLowerCase("es").includes(query) || (catalog.templateCategory ?? "").toLocaleLowerCase("es").includes(query);

export function HomeView({ user, catalogs, templates, shared }: Props) {
  const router = useRouter();
  const section = useHomeSection();
  const home = section === "inicio";
  const [query, setQuery] = useState("");
  const [view, setView] = useState<"grid" | "list">("grid");
  const [filter, setFilter] = useState(ALL);
  const [dialog, setDialog] = useState<DialogState>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState<string | null>(null);
  // Phone: a catalog card tapped in «Continuar» or «Recientes».
  const [picked, setPicked] = useState<CatalogSummary | null>(null);
  const [, startTransition] = useTransition();
  const search = useRef<HTMLInputElement>(null);
  const shortcut = useSyncExternalStore(noop, shortcutLabel, () => "⌘K");

  // ⌘K / Ctrl+K jumps to the search box.
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "k") {
        event.preventDefault();
        search.current?.focus();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  const term = query.trim().toLocaleLowerCase("es");
  const foundCatalogs = term ? catalogs.filter((c) => matches(c, term)) : catalogs;
  const visibleCatalogs = section !== "inicio" || term ? foundCatalogs : foundCatalogs.slice(0, PREVIEW_COUNT);
  const foundShared = term ? shared.filter((c) => c.title.toLocaleLowerCase("es").includes(term) || c.owner.name.toLocaleLowerCase("es").includes(term)) : shared;

  const categories = useMemo(
    () =>
      [
        ...new Set(
          templates
            .filter((t) => !t.ownerId)
            .map((t) => t.templateCategory)
            .filter((c): c is string => !!c),
        ),
      ].sort((a, b) => a.localeCompare(b, "es")),
    [templates],
  );
  const chips = [{ value: ALL, label: "Todas" }, ...(templates.some((t) => t.ownerId) ? [{ value: MINE, label: "Mis plantillas" }] : []), ...categories.map((c) => ({ value: c, label: c }))];
  const activeFilter = chips.some((chip) => chip.value === filter) ? filter : ALL;
  const visibleTemplates = templates
    .filter((t) => (activeFilter === ALL ? true : activeFilter === MINE ? !!t.ownerId : t.templateCategory === activeFilter && !t.ownerId))
    .filter((t) => !term || matches(t, term));

  /** Runs an action; on success optionally opens the editor of the returned id. */
  function run<T>(key: string, work: () => Promise<actions.Result<T>>, then?: (value: T) => void) {
    setBusy(key);
    setError("");
    startTransition(async () => {
      const result = await work();
      setBusy(null);
      if (!result.ok) return setError(result.error);
      setDialog(null);
      then?.(result.value);
    });
  }

  const openEditor = (id: string) => router.push(`/editor/${id}`);
  const create = () => run("create", () => actions.createCatalogAction(), openEditor);
  const applyTemplate = (template: CatalogSummary) => run(template.id, () => actions.createFromTemplateAction(template.id), openEditor);

  function onCommand(command: CatalogCommand, catalog: CatalogSummary) {
    if (command === "rename" || command === "delete" || command === "template") return setDialog({ kind: command, catalog });
    if (command === "duplicate") run(catalog.id, () => actions.duplicateCatalogAction(catalog.id));
    if (command === "publish") run(catalog.id, () => actions.publishCatalogAction(catalog.id));
    if (command === "unpublish") run(catalog.id, () => actions.unpublishCatalogAction(catalog.id));
  }

  const dialogBusy = !!dialog && busy === dialog.catalog.id;
  const closeDialog = () => setDialog(null);
  const field = (name: string) => (document.getElementById(`dialog-${name}`) as HTMLInputElement | null)?.value ?? "";

  return (
    <div className={styles.screen}>
      <LiquidBackground veil={0.55} />
      <Sidebar user={user} catalogCount={catalogs.length} templateCount={templates.length} sharedCount={shared.length} onCreate={create} creating={busy === "create"} section={section} />

      <main className={styles.main} id="inicio">
        <PhoneHeader user={user} />
        <header className={styles.topBar}>
          <div className={styles.greeting}>
            <p className={styles.date} suppressHydrationWarning>
              {formatToday()}
            </p>
            <h1 className={styles.hello}>Hola, {user.name.split(" ")[0]}</h1>
          </div>
          <label className={styles.search}>
            <Search size={16} aria-hidden="true" />
            <span className="sr-only">Buscar catálogos y plantillas</span>
            <input
              ref={search}
              type="search"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              onKeyDown={(event) => event.key === "Escape" && setQuery("")}
              placeholder="Buscar catálogos y plantillas"
              className={styles.searchInput}
            />
            <kbd className={styles.kbd}>{shortcut}</kbd>
          </label>
        </header>

        {error && (
          <Alert tone="error" className={styles.error}>
            {error}
          </Alert>
        )}

        {home && !term && (
          <div className={styles.phoneOnly}>
            <PhoneContinue catalog={catalogs[0]} onCreate={create} creating={busy === "create"} onPick={setPicked} />
            <PhoneRecents catalogs={catalogs.slice(1, 9)} onPick={setPicked} />
          </div>
        )}

        {home && (
          <div className={styles.heroRow}>
            <ContinueCard catalog={catalogs[0]} onCreate={create} creating={busy === "create"} />
            <ProfileCard user={user} catalogs={catalogs} />
          </div>
        )}

        {section === "compartidos" && (
          <section aria-labelledby="compartidos" className={styles.section}>
            <div className={styles.sectionHeader}>
              <div>
                <h2 id="compartidos" className={styles.sectionTitle}>
                  Compartidos conmigo
                </h2>
                <p className={styles.sectionSub}>
                  {term
                    ? `${plural(foundShared.length, "resultado", "resultados")} para «${query.trim()}»`
                    : `${plural(shared.length, "catálogo", "catálogos")} donde participas · ordenados por última edición`}
                </p>
              </div>
            </div>
            {foundShared.length ? (
              <div className={view === "grid" ? styles.catalogGrid : styles.catalogList}>
                {foundShared.map((catalog) => (
                  <SharedCatalogCard key={catalog.id} catalog={catalog} view={view} onLeave={(c) => run(c.id, () => actions.leaveCatalogAction(c.id))} />
                ))}
              </div>
            ) : (
              <GlassPanel strength="panel" radius={24} className={styles.empty}>
                <p className={styles.emptyTitle}>{term ? "Ningún catálogo compartido coincide" : "Nadie te compartió catálogos todavía"}</p>
                <p className={styles.emptyText}>{term ? "Prueba con otro nombre." : "Cuando alguien te invite a editar o ver un catálogo, aparecerá aquí."}</p>
              </GlassPanel>
            )}
          </section>
        )}

        {section !== "plantillas" && section !== "compartidos" && (
          <section aria-labelledby="catalogos" className={styles.section}>
            <div className={styles.sectionHeader}>
              <div>
                <h2 id="catalogos" className={styles.sectionTitle}>
                  Mis catálogos
                </h2>
                <p className={styles.sectionSub}>
                  {term ? `${plural(foundCatalogs.length, "resultado", "resultados")} para «${query.trim()}»` : `${plural(catalogs.length, "catálogo", "catálogos")} · ordenados por última edición`}
                </p>
              </div>
              <div className={styles.tools}>
                <div className={styles.viewToggle} role="group" aria-label="Vista">
                  {(["grid", "list"] as const).map((mode) => (
                    <button
                      key={mode}
                      type="button"
                      aria-pressed={view === mode}
                      aria-label={mode === "grid" ? "Cuadrícula" : "Lista"}
                      className={cx(styles.viewButton, view === mode && styles.viewActive)}
                      onClick={() => setView(mode)}
                    >
                      {mode === "grid" ? <LayoutGrid size={14} /> : <List size={14} />}
                    </button>
                  ))}
                </div>
                {home && !term && catalogs.length > PREVIEW_COUNT && (
                  <SectionLink section="catalogos" className={styles.seeAll}>
                    Ver todos
                    <ArrowRight size={14} />
                  </SectionLink>
                )}
              </div>
            </div>

            {visibleCatalogs.length ? (
              <div className={view === "grid" ? styles.catalogGrid : styles.catalogList}>
                {visibleCatalogs.map((catalog) => (
                  <CatalogCard key={catalog.id} catalog={catalog} view={view} onCommand={onCommand} />
                ))}
              </div>
            ) : (
              <GlassPanel strength="panel" radius={24} className={styles.empty}>
                <p className={styles.emptyTitle}>{term ? "Ningún catálogo coincide" : "Todavía no tienes catálogos"}</p>
                <p className={styles.emptyText}>{term ? "Prueba con otro nombre." : "Crea uno en blanco o parte de una plantilla."}</p>
                {!term && (
                  <Button size="sm" onClick={create} loading={busy === "create"}>
                    Nuevo catálogo
                  </Button>
                )}
              </GlassPanel>
            )}
          </section>
        )}

        {section !== "catalogos" && section !== "compartidos" && (
          <section aria-labelledby="plantillas" className={styles.section}>
            <div className={styles.sectionHeader}>
              <div>
                <h2 id="plantillas" className={styles.sectionTitle}>
                  Plantillas
                </h2>
                <p className={styles.sectionSub}>Empieza desde una base y personalízala</p>
              </div>
              {chips.length > 1 && <ChipGroup label="Filtrar plantillas" items={chips} value={activeFilter} onChange={setFilter} />}
            </div>
            <div className={styles.templateGrid}>
              {visibleTemplates.map((template) => (
                <TemplateCard key={template.id} template={template} mine={template.ownerId === user.id} busy={busy === template.id} onUse={applyTemplate} onCommand={onCommand} />
              ))}
              {!term && <BlankTemplateCard onCreate={create} busy={busy === "create"} />}
            </div>
            {term && !visibleTemplates.length && <p className={styles.sectionSub}>Ninguna plantilla coincide.</p>}
          </section>
        )}
      </main>

      <PhoneTabBar
        active={section}
        onCreate={create}
        creating={busy === "create"}
        onSearch={() => {
          window.scrollTo({ top: 0, behavior: "smooth" });
          search.current?.focus({ preventScroll: true });
        }}
      />

      <ChoiceDialog
        open={!!picked}
        onClose={() => setPicked(null)}
        eyebrow={picked?.title}
        title="¿Qué quieres hacer?"
        choices={
          picked
            ? [
                {
                  title: "Editar",
                  detail: "Abre el catálogo en el editor",
                  icon: <PenLine size={18} />,
                  onSelect: () => openEditor(picked.id),
                },
                {
                  title: "Ver como lector",
                  detail: picked.published ? "Así lo ven tus lectores" : "No publicado · vista previa solo para ti",
                  icon: <Eye size={18} />,
                  onSelect: () => router.push(readerHref(picked)),
                },
              ]
            : []
        }
      />

      <Dialog
        open={dialog?.kind === "rename"}
        onClose={closeDialog}
        title={dialog?.catalog.isTemplate ? "Renombrar plantilla" : "Renombrar catálogo"}
        icon={<PenLine size={24} />}
        confirmLabel="Guardar"
        loading={dialogBusy}
        onConfirm={() => dialog && run(dialog.catalog.id, () => actions.renameCatalogAction(dialog.catalog.id, field("title")))}
      >
        {dialog?.kind === "rename" && <TextField id="dialog-title" label="Nombre" defaultValue={dialog.catalog.title} maxLength={200} required autoFocus />}
      </Dialog>

      <Dialog
        open={dialog?.kind === "template"}
        onClose={closeDialog}
        title="Guardar como plantilla"
        message="Se guardará una copia con sus páginas e imágenes en «Mis plantillas». El catálogo no cambia."
        icon={<LayoutTemplate size={24} />}
        confirmLabel="Guardar plantilla"
        loading={dialogBusy}
        onConfirm={() =>
          dialog &&
          run(
            dialog.catalog.id,
            () => actions.saveAsTemplateAction(dialog.catalog.id, field("category").trim() || null, field("template-title")),
            () => setFilter(MINE),
          )
        }
      >
        {dialog?.kind === "template" && (
          <div className={styles.dialogFields}>
            <TextField id="dialog-template-title" label="Nombre" defaultValue={dialog.catalog.title} maxLength={200} required autoFocus />
            <TextField id="dialog-category" label="Categoría (opcional)" placeholder="Farmacia, Moda…" maxLength={60} list="template-categories" />
            <datalist id="template-categories">
              {categories.map((c) => (
                <option key={c} value={c} />
              ))}
            </datalist>
          </div>
        )}
      </Dialog>

      <Dialog
        open={dialog?.kind === "delete"}
        onClose={closeDialog}
        tone="danger"
        title={`¿Eliminar «${dialog?.catalog.title ?? ""}»?`}
        message={
          dialog?.catalog.isTemplate
            ? "Se borrará la plantilla con todas sus imágenes. No se puede deshacer."
            : "Se borrarán sus páginas, sus imágenes y sus enlaces de productos. No se puede deshacer."
        }
        icon={<Trash2 size={24} />}
        confirmLabel="Eliminar"
        confirmIcon={<Trash2 size={15} />}
        loading={dialogBusy}
        onConfirm={() => dialog && run(dialog.catalog.id, () => actions.deleteCatalogAction(dialog.catalog.id))}
      />
    </div>
  );
}
