"use client";

import { useCallback, useEffect, useMemo, useState, useSyncExternalStore } from "react";
import { buildSlides, findSlide, MOBILE_QUERY } from "@/lib/catalog/render";
import type { CatalogData } from "@/lib/catalog/types";

const VIEW_KEY = "tucan-view";

function subscribeMobile(onChange: () => void) {
  const query = window.matchMedia(MOBILE_QUERY);
  query.addEventListener("change", onChange);
  return () => query.removeEventListener("change", onChange);
}

const isMobileNow = () => window.matchMedia(MOBILE_QUERY).matches;

/** Where the reader was in this catalog, kept for the tab only. */
function readView(catalogId: string): string | null {
  try {
    const saved = JSON.parse(sessionStorage.getItem(VIEW_KEY) ?? "null");
    return saved?.id === catalogId && typeof saved.key === "string" ? saved.key : null;
  } catch {
    return null;
  }
}

/**
 * Slides of a catalog and the current one. Desktop shows a section (spread)
 * per slide, mobile (≤768px) a page. The position is tracked by slide key, so
 * crossing the breakpoint keeps the reader in the same section.
 */
export function useSlides(catalogId: string, data: CatalogData) {
  const mobile = useSyncExternalStore(subscribeMobile, isMobileNow, () => false);
  const slides = useMemo(() => buildSlides(data, mobile), [data, mobile]);
  const [key, setKey] = useState<string | null>(null);
  // No slide-in animation while restoring the saved position.
  const [ready, setReady] = useState(false);

  useEffect(() => {
    setKey(readView(catalogId)); // eslint-disable-line react-hooks/set-state-in-effect -- sessionStorage only exists in the browser
    const frame = requestAnimationFrame(() => setReady(true));
    return () => cancelAnimationFrame(frame);
  }, [catalogId]);

  const found = findSlide(slides, key);
  const index = found >= 0 ? found : 0;
  const slide = slides[index];

  useEffect(() => {
    if (!slide) return;
    try {
      sessionStorage.setItem(VIEW_KEY, JSON.stringify({ id: catalogId, key: slide.key }));
    } catch {
      // Position just won't be remembered.
    }
  }, [catalogId, slide]);

  const go = useCallback(
    (to: number) => {
      const target = slides[Math.max(0, Math.min(slides.length - 1, to))];
      if (target) setKey(target.key);
    },
    [slides],
  );

  return {
    slides,
    slide,
    index,
    mobile,
    ready,
    go,
    next: () => go(index + 1),
    prev: () => go(index - 1),
    hasNext: index < slides.length - 1,
    hasPrev: index > 0,
  };
}
