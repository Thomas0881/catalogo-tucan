"use client";

import { useLayoutEffect, useRef, type RefObject } from "react";

// FLIP animations (First, Last, Invert, Play) with the Web Animations API:
// when `trigger` changes, every element marked with `[attr]` inside
// `container` that moved glides from its old place to the new one. Elements
// are matched by the attribute's value, so React must keep them keyed.

export const EASE = "cubic-bezier(0.2, 0.7, 0.2, 1)";
export const DURATION = 320;

export const reducedMotion = () => typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;

interface Box {
  x: number;
  y: number;
  w: number;
  h: number;
}

interface Options {
  /** Also animate size changes: the element is revealed from its old size
   *  with a clip, so pictures are never stretched. */
  resize?: boolean;
  /** Fade in elements that were not there before (only if others stayed). */
  enter?: boolean;
  /** Measure each element against its closest ancestor matching this selector
   *  (e.g. its page), so moving that ancestor is not a move of the element. */
  within?: string;
}

function measure(container: HTMLElement, attr: string, within?: string) {
  const root = container.getBoundingClientRect();
  const boxes = new Map<string, Box>();
  container.querySelectorAll<HTMLElement>(`[${attr}]`).forEach((el) => {
    const r = el.getBoundingClientRect();
    const parent = within ? el.parentElement?.closest(within) : null;
    const origin = parent ? parent.getBoundingClientRect() : root;
    // Relative to the container and its scroll, so scrolling is not a move.
    boxes.set(el.getAttribute(attr)!, {
      x: r.left - origin.left + (parent ? 0 : container.scrollLeft),
      y: r.top - origin.top + (parent ? 0 : container.scrollTop),
      w: r.width,
      h: r.height,
    });
  });
  return boxes;
}

export function useFlip(container: RefObject<HTMLElement | null>, attr: string, trigger: unknown, { resize = false, enter = false, within }: Options = {}) {
  const last = useRef<Map<string, Box> | null>(null);
  const lastTrigger = useRef<unknown>(undefined);

  // Keep the last positions current when the container resizes (no animation).
  useLayoutEffect(() => {
    const el = container.current;
    if (!el) return;
    const observer = new ResizeObserver(() => {
      last.current = measure(el, attr, within);
    });
    observer.observe(el);
    return () => observer.disconnect();
  }, [container, attr, within]);

  // Measures after every render, so positions are always fresh, but only
  // animates when `trigger` changed.
  useLayoutEffect(() => {
    const el = container.current;
    if (!el) return;
    const before = last.current;
    const after = measure(el, attr, within);
    last.current = after;
    const changed = !Object.is(lastTrigger.current, trigger);
    lastTrigger.current = trigger;
    if (!before || !changed || reducedMotion()) return;

    const kept = [...after.keys()].some((key) => before.has(key));
    if (!kept) return; // a whole new set (another section): nothing to relate

    el.querySelectorAll<HTMLElement>(`[${attr}]`).forEach((node) => {
      const key = node.getAttribute(attr)!;
      const to = after.get(key)!;
      const from = before.get(key);
      if (!from) {
        if (enter) node.animate([{ opacity: 0, transform: "scale(0.96)" }, { opacity: 1, transform: "none" }], { duration: DURATION, easing: EASE });
        return;
      }
      const dx = from.x - to.x;
      const dy = from.y - to.y;
      // Growing: start clipped to the old size. Shrinking needs no clip.
      const right = resize ? Math.max(0, to.w - from.w) : 0;
      const bottom = resize ? Math.max(0, to.h - from.h) : 0;
      if (Math.abs(dx) < 1 && Math.abs(dy) < 1 && right < 1 && bottom < 1) return;
      // A clip also hides shadows, so it is only used when the size changes.
      const clip = right >= 1 || bottom >= 1;
      node.animate(
        [
          { transform: `translate(${dx}px, ${dy}px)`, ...(clip && { clipPath: `inset(0 ${right}px ${bottom}px 0)` }) },
          { transform: "none", ...(clip && { clipPath: "inset(0 0 0 0)" }) },
        ],
        { duration: DURATION, easing: EASE },
      );
    });
  });
}
