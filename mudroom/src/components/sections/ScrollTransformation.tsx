"use client";

import { useRef } from "react";
import { BikeArt } from "@/components/product/BikeArt";
import { Stage } from "@/components/three/Stage";
import { cue, useScrub } from "@/components/three/useScrub";
import { SectionMarker } from "@/components/ui/Primitives";
import type { Shot } from "@/three/engine";

const X = -0.26;
const ORBIT: [number, Shot][] = [
  [0, { pos: [X + 1.5, 0.5, 1.15], look: [X + 0.6, 0.42, 0], fov: 36, roll: -0.04 }],
  [0.16, { pos: [X - 0.2, 0.72, 4.3], look: [X, 0.52, 0], fov: 30 }],
  [0.42, { pos: [X - 1.5, 0.62, 2.3], look: [X - 0.3, 0.5, 0], fov: 36 }],
  [0.62, { pos: [X + 0.3, 0.42, 1.75], look: [X + 0.25, 0.5, 0], fov: 40, roll: 0.03 }],
  [0.82, { pos: [X + 2.3, 0.85, 3.3], look: [X, 0.52, 0], fov: 30 }],
  [1, { pos: [X + 0.5, 0.75, 4.2], look: [X, 0.52, 0], fov: 29 }],
];

/** One bike, one brush, no cut: the clean half is the same mesh. */
export function ScrollTransformation() {
  const ref = useRef<HTMLElement>(null);
  const spin = useRef(0);
  const wipeAt = (p: number) => Math.min(1, Math.max(0, (p - 0.2) / 0.56));
  const scrub = useScrub(ref, "pin", ({ p }, el) => {
    cue(el, p);
    const w = wipeAt(p);
    el.style.setProperty("--w", w.toFixed(4));
    const n = el.querySelector("[data-removed]");
    if (n) n.textContent = String(Math.round(w * 100));
  });

  return (
    <section ref={ref} className="relative h-[420vh] bg-[#0b0d0e]">
      <div className="sticky top-0 h-svh overflow-hidden">
        <Stage
          className="h-full w-full"
          label="A brush sweeps along a muddy trail bike and leaves it clean"
          fallback={<BikeArt bikeId="mtb" dirt={1} />}
          draw={(k, dt, now, reduced) => {
            const p = scrub.current.p, w = wipeAt(p);
            const on = w > 0 && w < 1;
            if (on && !reduced) spin.current += dt * 10;
            const bx = k.mix(X - 1.35, X + 1.35, w);
            return {
              ...k.REST,
              shot: reduced ? ORBIT[5][1] : k.path(ORBIT, p),
              machine: false,
              rigOnly: on,
              bike: "mtb",
              bikeX: X,
              wheel: reduced ? 0 : p * 5,
              wipe: w <= 0 ? -99 : w >= 1 ? 99 : bx,
              wet: 1 - k.span(p, 0.8, 1) * 0.8,
              brushX: bx,
              brushIn: 1,
              spin: spin.current,
              flow: on ? Math.min(1, w * 12, (1 - w) * 12) * 0.75 : 0,
              time: reduced ? 4 : now,
            };
          }}
        />
        <div className="pointer-events-none absolute inset-0">
          <div className="relative mx-auto h-full max-w-[1320px] px-5 sm:px-8">
            <div className="absolute inset-x-5 top-24 flex items-start justify-between gap-6 sm:inset-x-8">
              <SectionMarker number="04" label="The point" />
              <p className="mono tnum text-right text-concrete/60">
                Dirt removed
                <span className="display mt-2 block text-[clamp(2.4rem,6vw,5rem)] !tracking-[-0.04em] text-concrete">
                  <span data-removed>0</span>%
                </span>
              </p>
            </div>
            <div data-from="0" data-to="0.34" className="cue-block absolute bottom-20 left-5 sm:left-8">
              <h2 className="display text-[clamp(3rem,12vw,11rem)] text-[#a07a45]"><span className="cue-line">From this…</span></h2>
            </div>
            <div data-from="0.74" data-to="1" className="cue-block absolute bottom-20 right-5 text-right sm:right-8" style={{ visibility: "hidden" }}>
              <h2 className="display text-[clamp(3rem,12vw,11rem)] text-hivis"><span className="cue-line">…to this.</span></h2>
              <p className="ml-auto mt-4 max-w-[42ch] rounded-[3px] bg-[#0b0d0e]/75 px-4 py-3 text-sm leading-relaxed text-concrete/90">
                Four minutes, hands in your pockets. No bucket, no brush, no black
                puddle on the drive.
              </p>
            </div>
          </div>
        </div>
        <div aria-hidden className="wipe-bar absolute inset-x-0 bottom-0 h-1 origin-left bg-hivis" />
      </div>
    </section>
  );
}
