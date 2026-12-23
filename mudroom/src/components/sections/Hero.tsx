"use client";

import { useRef } from "react";
import { ArrowDown, ArrowRight } from "lucide-react";
import { WashScene } from "@/components/product/WashScene";
import { Stage } from "@/components/three/Stage";
import { cue, useScrub } from "@/components/three/useScrub";
import { ButtonLink } from "@/components/ui/Button";
import { Mono, StatusDot } from "@/components/ui/Primitives";
import type { Shot } from "@/three/engine";

const PHASES = [
  { at: 0, label: "Ready" },
  { at: 0.07, label: "Door closing" },
  { at: 0.23, label: "Washing" },
  { at: 0.63, label: "Door opening" },
  { at: 0.74, label: "Ride out" },
] as const;

/* Lines that belong to a stretch of the film. */
const CUES = [
  { from: 0.09, to: 0.21, title: "Door down.", note: "Light curtain clear · shutters both ends" },
  { from: 0.25, to: 0.38, title: "Water on.", note: "12-nozzle ring · 25 – 55 bar" },
  { from: 0.41, to: 0.6, title: "Mud off.", note: "Three brushes · soft filament · force-limited" },
  { from: 0.63, to: 0.74, title: "Door up.", note: "Run-off to the filter · bay clear" },
];

const FILM: [number, Shot][] = [
  [0, { pos: [3.3, 1.5, 7.5], look: [0, 0.93, 0], fov: 29, shift: [0.22, 0] }],
  [0.05, { pos: [3.2, 1.4, 6.5], look: [0.1, 0.93, 0], fov: 29, shift: [0.19, 0] }],
  [0.15, { pos: [3.9, 1.0, 2.5], look: [0.95, 0.86, 0], fov: 34, shift: [0.1, 0] }],
  [0.25, { pos: [0.7, 1.12, 3.3], look: [-0.2, 0.86, 0], fov: 34, shift: [0, 0] }],
  [0.34, { pos: [-0.5, 0.62, 0.98], look: [-0.86, 0.5, 0], fov: 42, roll: 0.05 }],
  [0.44, { pos: [-0.12, 0.5, 0.86], look: [-0.36, 0.56, 0], fov: 46, roll: -0.05 }],
  [0.55, { pos: [0.72, 0.36, 0.98], look: [0.26, 0.62, 0], fov: 46, roll: -0.03 }],
  [0.66, { pos: [-1.5, 1.35, 4.2], look: [-0.1, 0.9, 0], fov: 34, roll: 0 }],
  [0.77, { pos: [4.7, 0.62, 2.5], look: [1.3, 0.78, 0], fov: 34 }],
  [0.88, { pos: [4.5, 0.55, 3.1], look: [2.5, 0.58, 0], fov: 34, shift: [0.06, 0] }],
  [1, { pos: [4.75, 0.76, 3.95], look: [2.95, 0.56, 0], fov: 31, shift: [0.225, 0] }],
];

const DRIVE_IN = 2.1;

/**
 * Page scroll is the wash cycle, and the camera goes through it: past the
 * closing shutter, through the glass, along the drivetrain while the brush
 * goes by, back out and alongside the bike as it leaves clean.
 */
export function Hero() {
  const ref = useRef<HTMLElement>(null);
  const clock = useRef({ intro: 0, spin: 0, time: 0 });
  const scrub = useScrub(ref, "pin", ({ p }, el) => {
    cue(el, p);
    el.style.setProperty("--p", p.toFixed(4));
    const i = PHASES.findLastIndex((x) => p >= x.at);
    const label = el.querySelector("[data-phase]");
    if (label && label.textContent !== PHASES[i].label) label.textContent = PHASES[i].label;
    const pct = el.querySelector("[data-pct]");
    if (pct) pct.textContent = `Cycle ${String(Math.round(p * 100)).padStart(3, "0")}%`;
    el.querySelectorAll<HTMLElement>("[data-tick]").forEach((t, j) => t.classList.toggle("bg-hivis", j <= i));
  }, 5.5);

  return (
    <section id="top" ref={ref} className="hero-film relative">
      <div className="sticky top-0 h-svh overflow-hidden bg-[#0b0d0e]">
        <Stage
          className="h-full w-full"
          label="A muddy enduro bike is washed inside the MUDROOM ONE and rides out clean"
          fallback={<WashScene progress={0.45} bikeId="enduro" className="max-w-[900px] max-lg:mt-[40vh] lg:ml-[34vw] lg:max-w-[56vw]" />}
          draw={(k, dt, _now, reduced) => {
            const c = clock.current;
            const p = scrub.current.p;
            c.intro = reduced ? 1 : Math.min(1, c.intro + dt / DRIVE_IN);
            const washing = p > 0.22 && p < 0.62;
            if (!reduced) {
              c.time += dt;
              c.spin += dt * (washing ? 10.5 : 0);
            }
            const arrive = 1 - Math.pow(1 - c.intro, 3);
            const leave = k.span(p, 0.735, 0.95);
            const sweep = k.smooth(k.span(p, 0.29, 0.585));
            const bx = k.mix(-1.24, 0.95, sweep);
            const back = k.span(p, 0.6, 0.67);
            const portrait = innerWidth < 1024;
            const shot = k.path(FILM, reduced ? 0 : p);
            if (portrait) {
              // no room beside the copy: the machine sits under it instead
              const edge = 1 - k.span(p, 0.03, 0.14) + k.span(p, 0.9, 1);
              shot.shift = [0, -0.2 * k.clamp01(edge)];
              const near = 1 - 0.34 * k.clamp01(1 - k.span(p, 0.03, 0.14));
              shot.pos = shot.pos.map((v, i) => k.mix(shot.look[i], v, near)) as typeof shot.pos;
            }
            const drop = (1 - arrive) * 0.7;
            shot.pos = [shot.pos[0] - drop * 2.2, shot.pos[1] + drop * 0.3, shot.pos[2] + drop];
            return {
              ...k.REST,
              shot,
              bikeX: k.mix(-4.1, -0.26, arrive) + (1 - Math.cos(leave * Math.PI)) / 2 * 3.24,
              steer: Math.sin(k.span(p, 0.86, 1) * Math.PI * 0.5) * 0.2,
              dirt: 1,
              wipe: p < 0.28 ? -99 : p > 0.6 ? 99 : bx,
              wet: 1 - k.span(p, 0.7, 0.97) * 0.75,
              door: k.smooth(k.span(p, 0.075, 0.2)) - k.smooth(k.span(p, 0.63, 0.73)),
              brushX: back > 0 ? k.mix(0.95, -1.24, k.smooth(back)) : bx,
              brushIn: k.smooth(k.span(p, 0.25, 0.3)) * (1 - k.smooth(k.span(p, 0.575, 0.6))),
              spin: c.spin,
              flow: k.span(p, 0.23, 0.29) * (1 - k.span(p, 0.6, 0.645)),
              wetGlass: k.span(p, 0.25, 0.33) * (1 - k.span(p, 0.66, 0.8) * 0.8),
              progress: k.span(p, 0.22, 0.63),
              running: washing,
              time: c.time + 3,
            };
          }}
        >
          {/* keeps type legible over the picture, only where type is */}
          <div aria-hidden className="hero-shade pointer-events-none absolute inset-0" />
        </Stage>

        <div className="pointer-events-none absolute inset-0 z-10">
          <div className="relative mx-auto h-full w-full max-w-[1320px] px-5 sm:px-8">
            {/* ── the claim ──────────────────────────────────────────── */}
            <div data-from="0" data-to="0.085" className="cue-block pointer-events-auto absolute inset-x-5 top-24 sm:inset-x-8 lg:inset-x-auto lg:top-1/2 lg:-translate-y-1/2">
              <div className="flex items-center gap-3">
                <StatusDot />
                <Mono className="text-concrete/60">MUDROOM ONE — Automatic bike wash box</Mono>
              </div>
              <h1 className="display mt-5 text-[clamp(2.6rem,7vw,5.6rem)]">
                <span className="cue-line">Your bike.</span>
                <span className="cue-line">One click.</span>
                <span className="cue-line text-hivis">Clean.</span>
              </h1>
              <p className="mt-5 max-w-[38ch] text-[15px] leading-relaxed text-concrete/65">
                Die automatische Bike-Waschbox, die dein Fahrrad in wenigen Minuten
                wieder bereit für die nächste Runde macht.
              </p>
              <div className="mt-7 flex flex-row gap-3">
                <ButtonLink href="#buy" size="lg" className="max-sm:px-5" icon={<ArrowRight className="h-4 w-4" strokeWidth={2} />}>
                  Buy the box
                </ButtonLink>
                <ButtonLink href="#rent" size="lg" variant="outline" className="max-sm:px-5">
                  Rent it
                </ButtonLink>
              </div>
            </div>

            {/* ── the film's titles ──────────────────────────────────── */}
            {CUES.map((c) => (
              <div key={c.title} data-from={c.from} data-to={c.to} className="cue-block absolute inset-x-5 bottom-24 sm:inset-x-8" style={{ visibility: "hidden" }}>
                <p className="display text-[clamp(3rem,11vw,9.5rem)]"><span className="cue-line">{c.title}</span></p>
                <Mono className="mt-4 block text-concrete/70">{c.note}</Mono>
              </div>
            ))}

            <div data-from="0.9" data-to="1" className="cue-block pointer-events-auto absolute inset-x-5 top-24 sm:inset-x-8 lg:inset-x-auto lg:top-1/2 lg:-translate-y-1/2" style={{ visibility: "hidden" }}>
              <p className="display text-[clamp(3.4rem,11vw,9rem)] text-hivis"><span className="cue-line">Clean.</span></p>
              <p className="mt-5 max-w-[34ch] text-[15px] leading-relaxed text-concrete/70">
                Same bike, five minutes later. You did not touch a sponge.
              </p>
              <ButtonLink href="#buy" size="lg" className="mt-7" icon={<ArrowRight className="h-4 w-4" strokeWidth={2} />}>
                Buy the box
              </ButtonLink>
            </div>
          </div>
        </div>

        {/* ── cycle ticker ─────────────────────────────────────────── */}
        <div className="absolute inset-x-0 bottom-0 z-20 border-t border-[var(--edge)] bg-steel/60 backdrop-blur-sm">
          <div className="mx-auto flex w-full max-w-[1320px] items-center gap-4 px-5 py-3 sm:px-8">
            <div className="flex w-32 shrink-0 items-center gap-2">
              <StatusDot />
              <span data-phase className="mono whitespace-nowrap text-concrete/80">Ready</span>
            </div>
            <div className="relative hidden h-px flex-1 bg-[var(--edge)] sm:block">
              <div className="hero-bar absolute inset-0 origin-left bg-hivis" />
              {PHASES.map((ph) => (
                <span key={ph.label} data-tick className="absolute top-1/2 h-1.5 w-1.5 -translate-y-1/2 rounded-full bg-steel-4" style={{ left: `${ph.at * 100}%` }} />
              ))}
            </div>
            <span data-pct className="mono tnum hidden sm:block ml-auto w-24 shrink-0 text-right text-concrete/60">Cycle 000%</span>
            <div className="hero-hint ml-auto flex sm:ml-0 items-center gap-2">
              <Mono className="whitespace-nowrap text-hivis">Scroll to wash</Mono>
              <ArrowDown className="h-3.5 w-3.5 animate-bounce text-hivis" strokeWidth={2} />
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
