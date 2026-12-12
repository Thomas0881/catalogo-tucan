"use client";

import { useCallback, useEffect, useMemo, useReducer, useRef, useState } from "react";
import { createAutosave } from "@/lib/catalog/autosave";
import { getCatalog, RepoError, updateCatalog } from "@/lib/catalog/repo";
import type { CatalogData } from "@/lib/catalog/types";
import { createClient } from "@/lib/supabase/client";

const HISTORY_LIMIT = 100;
/** Edits with the same key this close together merge into one undo step (typing). */
const COALESCE_MS = 1000;

interface History {
  past: CatalogData[];
  present: CatalogData;
  future: CatalogData[];
  lastKey: string | null;
  lastAt: number;
}

type Action =
  | { type: "apply"; data: CatalogData; key?: string; at: number }
  | { type: "reset"; data: CatalogData }
  | { type: "undo" }
  | { type: "redo" };

function reducer(state: History, action: Action): History {
  switch (action.type) {
    case "apply": {
      if (action.data === state.present) return state;
      const merge = action.key && action.key === state.lastKey && action.at - state.lastAt < COALESCE_MS;
      return {
        past: merge ? state.past : [...state.past, state.present].slice(-HISTORY_LIMIT),
        present: action.data,
        future: [],
        lastKey: action.key ?? null,
        lastAt: action.at,
      };
    }
    // Someone else's version replaces ours: undo would revert their work.
    case "reset":
      return { past: [], present: action.data, future: [], lastKey: null, lastAt: 0 };
    case "undo": {
      const previous = state.past.at(-1);
      if (!previous) return state;
      return { past: state.past.slice(0, -1), present: previous, future: [state.present, ...state.future], lastKey: null, lastAt: 0 };
    }
    case "redo": {
      const [next, ...rest] = state.future;
      if (!next) return state;
      return { past: [...state.past, state.present], present: next, future: rest, lastKey: null, lastAt: 0 };
    }
  }
}

export type SaveStatus = "saved" | "saving" | "error" | "conflict";

interface Options {
  /** `data_version` of the loaded data. */
  version: number;
  /** Read-only (viewer): nothing is saved. */
  readOnly?: boolean;
  /** After each save, with the new version (to tell the others). */
  onSaved?: (version: number) => void;
}

/**
 * The catalog being edited: undo/redo history plus autosave to Supabase
 * (debounced, straight from the browser; RLS lets the owner and editors write).
 *
 * Several people can edit: each save sends the `data_version` it started from,
 * and fails with a conflict if someone else saved in between. Then autosave
 * stops until the user reloads (theirs wins) or overwrites (ours wins).
 * `syncRemote` loads someone else's save when there is nothing of ours pending.
 */
export function useEditorState(catalogId: string, initial: CatalogData, { version: initialVersion, readOnly, onSaved }: Options) {
  const [history, dispatch] = useReducer(reducer, { past: [], present: initial, future: [], lastKey: null, lastAt: 0 });
  const [status, setStatus] = useState<SaveStatus>("saved");
  const [savedAt, setSavedAt] = useState<Date | null>(null);
  const db = useMemo(() => createClient(), []);
  const version = useRef(initialVersion);
  const conflicted = useRef(false);
  const onSavedRef = useRef(onSaved);
  useEffect(() => {
    onSavedRef.current = onSaved;
  }, [onSaved]);

  const autosave = useMemo(
    () =>
      // eslint-disable-next-line react-hooks/refs -- the refs are read when a save runs, never during render
      createAutosave(async (data: CatalogData) => {
        if (conflicted.current) return;
        try {
          const saved = await updateCatalog(db, catalogId, { data }, version.current);
          version.current = saved.dataVersion;
          setStatus((s) => (s === "saving" ? "saved" : s));
          setSavedAt(new Date());
          onSavedRef.current?.(saved.dataVersion);
        } catch (error) {
          if (error instanceof RepoError && error.code === "conflict") {
            conflicted.current = true;
            setStatus("conflict");
            return;
          }
          console.error("[editor] save failed", error);
          setStatus("error");
          throw error;
        }
      }, 700),
    [db, catalogId],
  );

  // Save every change except the data the page loaded with (or that came
  // from someone else).
  const skipSave = useRef(true);
  useEffect(() => {
    if (skipSave.current) {
      skipSave.current = false;
      return;
    }
    if (readOnly) return;
    if (!conflicted.current) setStatus("saving");
    autosave.schedule(history.present);
  }, [autosave, history.present, readOnly]);

  // Leaving with unsaved changes: save now and ask the browser to wait.
  useEffect(() => {
    const onBeforeUnload = (event: BeforeUnloadEvent) => {
      if (!autosave.pending) return;
      void autosave.flush();
      event.preventDefault();
    };
    window.addEventListener("beforeunload", onBeforeUnload);
    return () => window.removeEventListener("beforeunload", onBeforeUnload);
  }, [autosave]);

  const apply = useCallback((data: CatalogData, key?: string) => dispatch({ type: "apply", data, key, at: Date.now() }), []);

  // Keeps `update` stable while always reading the latest data.
  const present = useRef(history.present);
  useEffect(() => {
    present.current = history.present;
  }, [history.present]);

  /** Applies an edit to the current data: `update((d) => edit.setFit(d, id, "contain"))`. */
  const update = useCallback(
    (change: (data: CatalogData) => CatalogData, key?: string) => {
      // Updated right away so two edits in the same event build on each other.
      const next = change(present.current);
      present.current = next;
      apply(next, key);
    },
    [apply],
  );

  const retry = useCallback(() => {
    setStatus("saving");
    autosave.schedule(present.current);
    void autosave.flush();
  }, [autosave]);

  /** Loads the saved catalog over ours (theirs wins). Returns false if it failed. */
  const reload = useCallback(async () => {
    try {
      autosave.cancel();
      const fresh = await getCatalog(db, catalogId);
      version.current = fresh.dataVersion;
      conflicted.current = false;
      skipSave.current = true;
      present.current = fresh.data;
      dispatch({ type: "reset", data: fresh.data });
      setStatus("saved");
      return true;
    } catch (error) {
      console.error("[editor] reload failed", error);
      return false;
    }
  }, [autosave, catalogId, db]);

  /** Saves ours over whatever is saved (ours wins). */
  const overwrite = useCallback(async () => {
    const { data: row } = await db.from("catalogs").select("data_version").eq("id", catalogId).maybeSingle();
    if (row) version.current = row.data_version;
    conflicted.current = false;
    retry();
  }, [catalogId, db, retry]);

  /** Someone else saved `remoteVersion`: load it if we have nothing pending. */
  const syncRemote = useCallback(
    async (remoteVersion: number): Promise<"ignored" | "reloaded" | "conflict"> => {
      if (remoteVersion <= version.current || conflicted.current) return "ignored";
      if (autosave.pending) {
        conflicted.current = true;
        autosave.cancel();
        setStatus("conflict");
        return "conflict";
      }
      return (await reload()) ? "reloaded" : "ignored";
    },
    [autosave, reload],
  );

  return {
    data: history.present,
    update,
    undo: useCallback(() => dispatch({ type: "undo" }), []),
    redo: useCallback(() => dispatch({ type: "redo" }), []),
    canUndo: history.past.length > 0,
    canRedo: history.future.length > 0,
    status,
    savedAt,
    retry,
    reload,
    overwrite,
    syncRemote,
    flush: autosave.flush,
    db,
  };
}
