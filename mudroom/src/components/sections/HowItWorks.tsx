"use client";

import { useRef } from "react";
import { WashScene } from "@/components/product/WashScene";
import { Stage } from "@/components/three/Stage";
import { cue, useScrub } from "@/components/three/useScrub";
import { Mono, SectionMarker } from "@/components/ui/Primitives";
import type { Shot } from "@/three/engine";

const STEPS = [
  {
    n: "01",
    title: "Ride in",
    copy: "Roll the bike in and put it on the rail. No stand, no straps, no taking the wheels out.",
    meta: "≈ 10 seconds",
  },
  {
    n: "02",
    title: "Close",
    copy: "The shutter comes down on a light curtain. If anything is still in the doorway, it does not move.",
    meta: "≈ 6 seconds",
  },
  {
    n: "03",
    title: "One click",
    copy: "Pick a program, press the button. Brushes close in, the ring runs, the water finds the drivetrain.",
    meta: "2 – 5 minutes",
  },
  {
    n: "04",
    title: "Ride out",
    copy: "The shutter lifts, the run-off goes to the filter, the bay is ready for the next bike.",
    meta: "≈ 10 seconds",
  },
];

const N = STEPS.length;

/* One camera position per step; it travels between them. */
const VIEWS: [number, Shot][] = [
  [0, { pos: [-4.9, 1.0, 3.4], look: [-1.7, 0.72, 0], fov: 32 }],
  [0.2, { pos: [-4.1, 0.95, 3.5], look: [-0.9, 0.8, 0], fov: 32 }],
  [0.36, { pos: [-3.7, 1.15, 1.9], look: [-1.0, 0.85, 0], fov: 34 }],
  [0.5, { pos: [1.5, 1.12, 2.5], look: [1.02, 1.0, 0.6], fov: 32 }],
  [0.62, { pos: [1.2, 1.02, 1.95], look: [1.0, 0.92, 0.6], fov: 34 }],
  [0.74, { pos: [1.1, 1.1, 3.6], look: [0.2, 0.9, 0], fov: 34 }],
  [0.88, { pos: [4.4, 0.8, 3.6], look: [1.6, 0.72, 0], fov: 32 }],
  [1, { pos: [5.2, 0.9, 3.5], look: [2.3, 0.62, 0], fov: 32 }],
];

export function HowItWorks() {
  const ref = useRef<HTMLElement>(null);
  const spin = useRef(0);
  const scrub = useScrub(ref, "pin", ({ p }, el) => {
    cue(el, p);
    el.style.setProperty("--p", p.toFixed(4));
  });

  return (
    <section id="how" ref={ref} className="relative h-[480vh] bg-concrete text-steel">
      <div className="sticky top-0 flex h-svh flex-col gap-5 overflow-hidden px-3 pb-3 pt-20 sm:px-5 sm:pb-5 lg:grid lg:grid-cols-[minmax(0,1fr)_minmax(0,1.9fr)] lg:gap-8">
        <div className="relative order-2 min-h-[210px] px-2 sm:px-3 lg:order-1 lg:h-full lg:pl-[max(0.75rem,calc((100vw-1320px)/2))]">
          <div className="hidden lg:block">
            <SectionMarker number="02" label="Operation" dark={false} />
            <h2 className="h-section mt-5 text-[clamp(1.8rem,2.6vw,2.6rem)]">How it works</h2>
          </div>
          <div className="relative lg:absolute lg:inset-x-3 lg:bottom-10 lg:left-[max(0.75rem,calc((100vw-1320px)/2))]">
            {STEPS.map((s, i) => (
              <div
                key={s.n}
                data-from={i === 0 ? 0 : i / N + 0.01}
                data-to={i === N - 1 ? 1 : (i + 1) / N - 0.01}
                className="cue-block absolute inset-x-0 top-0 lg:bottom-0 lg:top-auto"
                style={i ? { visibility: "hidden" } : undefined}
              >
                <p className="display tnum text-[clamp(4.5rem,15vw,15rem)] !leading-[0.8] !tracking-[-0.06em]"><span className="cue-line">{s.n}</span></p>
                <h3 className="display mt-4 text-[clamp(1.8rem,3.6vw,3.4rem)]"><span className="cue-line">{s.title}</span></h3>
                <p className="mt-3 max-w-[38ch] text-[15px] leading-relaxed text-steel/70">{s.copy}</p>
                <Mono className="mt-4 block text-steel/60">{s.meta}</Mono>
              </div>
            ))}
          </div>
        </div>

        <Stage
          className="order-1 min-h-0 flex-1 rounded-[10px] lg:order-2 lg:h-full"
          label="The four steps of a wash, seen from outside the machine"
          fallback={<WashScene progress={0.45} bikeId="downhill" />}
          draw={(k, dt, now, reduced) => {
            const p = scrub.current.p;
            const running = p > 0.6 && p < 0.77;
            if (running && !reduced) spin.current += dt * 10;
            const go = k.smooth(k.span(p, 0.61, 0.75));
            const bx = k.mix(-1.24, 0.95, go);
            return {
              ...k.REST,
              shot: reduced ? VIEWS[5][1] : k.path(VIEWS, p),
              bike: "downhill",
              bikeX: k.mix(-3.7, -0.26, k.smooth(k.span(p, 0, 0.22))) + k.smooth(k.span(p, 0.81, 1)) * 3.1,
              wipe: p < 0.61 ? -99 : p > 0.75 ? 99 : bx,
              wet: 1 - k.span(p, 0.84, 1) * 0.6,
              door: k.smooth(k.span(p, 0.27, 0.42)) - k.smooth(k.span(p, 0.75, 0.82)),
              brushX: bx,
              brushIn: running ? Math.min(1, k.span(p, 0.6, 0.63) * 1.2) : 0,
              spin: spin.current,
              flow: k.span(p, 0.59, 0.63) * (1 - k.span(p, 0.75, 0.78)),
              wetGlass: k.span(p, 0.61, 0.66),
              running,
              progress: k.span(p, 0.6, 0.77),
              time: reduced ? 4 : now,
            };
          }}
        >
          <div aria-hidden className="absolute inset-x-5 bottom-5 flex gap-2">
            {STEPS.map((s, i) => (
              <span key={s.n} className="h-0.5 flex-1 overflow-hidden bg-white/15">
                <span className="step-fill block h-full origin-left bg-hivis" style={{ ["--i" as string]: i }} />
              </span>
            ))}
          </div>
        </Stage>
      </div>
    </section>
  );
}
