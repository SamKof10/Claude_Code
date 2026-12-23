"use client";

import { useEffect, useRef, type RefObject } from "react";

export interface Scrub {
  /** Damped progress, 0–1. */
  p: number;
  /** Change per second, for things that react to speed. */
  v: number;
}

/**
 * Scroll position of a section as a damped number, outside React state.
 * `pin` measures a tall section with a sticky child; `pass` measures an
 * element travelling from the bottom edge of the screen to the top one.
 * `onFrame` writes to the DOM directly — nothing here re-renders.
 */
export function useScrub(
  ref: RefObject<HTMLElement | null>,
  mode: "pin" | "pass",
  onFrame?: (s: Scrub, el: HTMLElement) => void,
  damp = 7,
) {
  const state = useRef<Scrub>({ p: 0, v: 0 });
  const cb = useRef(onFrame);
  useEffect(() => {
    cb.current = onFrame;
  });

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const s = state.current;
    const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;
    let raf = 0;
    let last = 0;
    let first = true;
    const tick = (now: number) => {
      const dt = Math.min(0.06, (now - last) / 1000);
      last = now;
      const b = el.getBoundingClientRect();
      const raw = mode === "pin" ? -b.top / Math.max(1, b.height - innerHeight) : (innerHeight - b.top) / (innerHeight + b.height);
      const target = Math.min(1, Math.max(0, raw));
      const prev = s.p;
      s.p = first || reduce ? target : s.p + (target - s.p) * (1 - Math.exp(-dt * damp));
      if (Math.abs(target - s.p) < 0.00005) s.p = target;
      s.v = dt > 0 && !first ? (s.p - prev) / dt : 0;
      first = false;
      cb.current?.(s, el);
      raf = requestAnimationFrame(tick);
    };
    const io = new IntersectionObserver(([e]) => {
      cancelAnimationFrame(raf);
      if (e.isIntersecting) {
        last = performance.now();
        raf = requestAnimationFrame(tick);
      }
    }, { rootMargin: "20% 0px" });
    io.observe(el);
    return () => {
      io.disconnect();
      cancelAnimationFrame(raf);
    };
  }, [ref, mode, damp]);

  return state;
}

/** 0 → 1 → 0 across a window, with soft shoulders. */
export function windowed(p: number, a: number, b: number, edge = 0.03) {
  const c = (x: number) => Math.min(1, Math.max(0, x));
  const i = c((p - a) / edge), o = c((b - p) / edge);
  return { in: i * i * (3 - 2 * i), out: o * o * (3 - 2 * o) };
}

/** Drives every `[data-from][data-to]` child: --in and --out, 0–1. */
export function cue(root: HTMLElement, p: number) {
  root.querySelectorAll<HTMLElement>("[data-from]").forEach((n) => {
    const a = Number(n.dataset.from), b = Number(n.dataset.to);
    const w = windowed(p, a, b);
    const i = a <= 0 ? 1 : w.in, o = b >= 1 ? 1 : w.out;
    n.style.setProperty("--in", i.toFixed(3));
    n.style.setProperty("--out", o.toFixed(3));
    const live = i * o > 0.4;
    n.style.visibility = i * o < 0.005 ? "hidden" : "visible";
    n.style.pointerEvents = live ? "" : "none";
  });
}
