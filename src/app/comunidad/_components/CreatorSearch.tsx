"use client";

import { ArrowRight, ChevronRight, Mail, Search } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useId, useRef, useState, useSyncExternalStore } from "react";
import styles from "@/components/community/community.module.css";
import { Avatar } from "@/components/ui/Avatar";
import { Button } from "@/components/ui/Button";
import { cx } from "@/lib/cx";
import { formatNumber } from "@/lib/community/profile";
import { listCreators, type Creator } from "@/lib/community/repo";
import { createClient } from "@/lib/supabase/client";

const LIMIT = 5;
const noop = () => () => {};
const shortcutLabel = () => (/Mac|iPhone|iPad/.test(navigator.platform) ? "⌘K" : "Ctrl K");

/** The name with the matched part in bold. */
function Highlight({ text, term }: { text: string; term: string }) {
  const at = term ? text.toLocaleLowerCase("es").indexOf(term.toLocaleLowerCase("es")) : -1;
  if (at < 0) return <>{text}</>;
  return (
    <>
      {text.slice(0, at)}
      <mark>{text.slice(at, at + term.length)}</mark>
      {text.slice(at + term.length)}
    </>
  );
}

type Results = { term: string; creators: Creator[]; total: number };

/** «Search» of Comunidad (pen.dev «Comunidad · Búsqueda»): up to 5 matches as you
 * type; Enter or «Ver todos» filters the page. */
export function CreatorSearch({ initialQuery, onSubmit }: { initialQuery: string; onSubmit: (query: string) => void }) {
  const router = useRouter();
  const [value, setValue] = useState(initialQuery);
  const [results, setResults] = useState<Results | null>(null);
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(-1);
  const input = useRef<HTMLInputElement>(null);
  const root = useRef<HTMLFormElement>(null);
  const listId = useId();
  const shortcut = useSyncExternalStore(noop, shortcutLabel, () => "⌘K");
  const term = value.trim();

  // ⌘K / Ctrl+K jumps to the search box.
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "k") {
        event.preventDefault();
        input.current?.focus();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  // Debounced lookup; a newer term cancels the older answer.
  useEffect(() => {
    if (!term) return;
    let stale = false;
    const timer = setTimeout(async () => {
      try {
        const page = await listCreators(createClient(), { query: term, limit: LIMIT });
        if (!stale) setResults({ term, creators: page.creators, total: page.total });
      } catch {
        if (!stale) setResults({ term, creators: [], total: 0 });
      }
    }, 180);
    return () => {
      stale = true;
      clearTimeout(timer);
    };
  }, [term]);

  // Click outside closes the list.
  useEffect(() => {
    if (!open) return;
    const close = (event: PointerEvent) => {
      if (!root.current?.contains(event.target as Node)) setOpen(false);
    };
    document.addEventListener("pointerdown", close);
    return () => document.removeEventListener("pointerdown", close);
  }, [open]);

  const shown = term && results?.term === term ? results : null;
  const options = shown ? shown.creators.length + 1 : 0; // + «Ver todos»
  const visible = open && !!term && !!shown;

  const submit = (query = term) => {
    setOpen(false);
    input.current?.blur();
    onSubmit(query);
  };

  const openCreator = (creator: Creator) => {
    setOpen(false);
    router.push(`/u/${creator.username}`);
  };

  const onKeyDown = (event: React.KeyboardEvent<HTMLInputElement>) => {
    if (event.key === "Escape") {
      event.preventDefault();
      if (visible) setOpen(false);
      else setValue("");
      return;
    }
    if (!visible || !options) return;
    if (event.key === "ArrowDown" || event.key === "ArrowUp") {
      event.preventDefault();
      const step = event.key === "ArrowDown" ? 1 : -1;
      // -1 is the input itself; past either end wraps around through it.
      setActive((i) => {
        const next = i + step;
        return next < -1 ? options - 1 : next >= options ? -1 : next;
      });
    }
    if (event.key === "Enter" && active >= 0) {
      event.preventDefault();
      if (shown && active < shown.creators.length) openCreator(shown.creators[active]);
      else submit();
    }
  };

  return (
    <form
      ref={root}
      role="search"
      className={styles.searchForm}
      onSubmit={(event) => {
        event.preventDefault();
        submit();
      }}
    >
      <label className={cx(styles.glass, styles.search)}>
        <Search size={16} aria-hidden="true" />
        <span className="sr-only">Buscar creadores</span>
        <input
          ref={input}
          data-app-search
          type="search"
          role="combobox"
          aria-expanded={visible}
          aria-controls={listId}
          aria-autocomplete="list"
          aria-activedescendant={visible && active >= 0 ? `${listId}-${active}` : undefined}
          value={value}
          onChange={(event) => {
            setValue(event.target.value);
            setActive(-1);
            setOpen(true);
          }}
          onFocus={() => setOpen(true)}
          onKeyDown={onKeyDown}
          placeholder="Buscar por nombre o @usuario…"
          className={styles.searchInput}
          autoComplete="off"
          maxLength={80}
        />
        <kbd className={styles.kbd}>{visible ? "Esc" : shortcut}</kbd>
      </label>
      <Button type="submit" size="sm" iconLeft={<Search size={15} />}>
        Buscar
      </Button>

      {visible && shown && (
        <div className={cx(styles.glass, styles.results)}>
          <div className={styles.resultsHead}>
            <span className={styles.resultsTitle}>Coincidencias para «{shown.term}»</span>
            {shown.total > 0 && (
              <span>
                {Math.min(shown.creators.length, LIMIT)} de {formatNumber(shown.total)}
              </span>
            )}
          </div>
          <div id={listId} role="listbox" aria-label="Creadores">
            {shown.creators.map((creator, i) => (
              <div
                key={creator.id}
                id={`${listId}-${i}`}
                role="option"
                aria-selected={active === i}
                className={styles.result}
                onPointerDown={(event) => event.preventDefault()}
                onClick={() => openCreator(creator)}
                onPointerEnter={() => setActive(i)}
                style={{ cursor: "pointer" }}
              >
                <Avatar name={creator.name} src={creator.avatarUrl} size={38} />
                <span className={styles.resultText}>
                  <span className={styles.resultName}>
                    <Highlight text={creator.name} term={shown.term} />
                  </span>
                  <span className={styles.resultMeta}>
                    {creator.email ? (
                      <>
                        <Mail size={11} aria-hidden="true" style={{ verticalAlign: "-1px", marginRight: 5 }} />
                        {creator.email}
                      </>
                    ) : (
                      `@${creator.username}`
                    )}
                    {creator.headline && ` · ${creator.headline}`}
                  </span>
                </span>
                <ChevronRight size={15} className={styles.muted} aria-hidden="true" />
              </div>
            ))}
            {!shown.creators.length && <p className={styles.resultsEmpty}>Nadie coincide con «{shown.term}».</p>}
            {shown.creators.length > 0 && (
              <div
                id={`${listId}-${shown.creators.length}`}
                role="option"
                aria-selected={active === shown.creators.length}
                className={styles.resultsFoot}
                onPointerDown={(event) => event.preventDefault()}
                onClick={() => submit()}
                onPointerEnter={() => setActive(shown.creators.length)}
              >
                Ver todos los resultados para «{shown.term}»
                <ArrowRight size={14} aria-hidden="true" />
              </div>
            )}
          </div>
        </div>
      )}
    </form>
  );
}
