"use client";

import { useCallback, useEffect, useMemo, useReducer, useRef, useState } from "react";
import { createAutosave } from "@/lib/catalog/autosave";
import { updateCatalog } from "@/lib/catalog/repo";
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

export type SaveStatus = "saved" | "saving" | "error";

/**
 * The catalog being edited: undo/redo history plus autosave to Supabase
 * (debounced, straight from the browser; RLS lets only the owner write).
 */
export function useEditorState(catalogId: string, initial: CatalogData) {
  const [history, dispatch] = useReducer(reducer, { past: [], present: initial, future: [], lastKey: null, lastAt: 0 });
  const [status, setStatus] = useState<SaveStatus>("saved");
  const [savedAt, setSavedAt] = useState<Date | null>(null);
  const db = useMemo(() => createClient(), []);

  const autosave = useMemo(
    () =>
      createAutosave(async (data: CatalogData) => {
        try {
          await updateCatalog(db, catalogId, { data });
          setStatus((s) => (s === "saving" ? "saved" : s));
          setSavedAt(new Date());
        } catch (error) {
          console.error("[editor] save failed", error);
          setStatus("error");
          throw error;
        }
      }, 700),
    [db, catalogId],
  );

  // Save every change except the data the page loaded with.
  const first = useRef(true);
  useEffect(() => {
    if (first.current) {
      first.current = false;
      return;
    }
    setStatus("saving");
    autosave.schedule(history.present);
  }, [autosave, history.present]);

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
    flush: autosave.flush,
    db,
  };
}
