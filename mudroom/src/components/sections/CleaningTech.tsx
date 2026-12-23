"use client";

import { useRef, useState } from "react";
import { motion } from "motion/react";
import { PROGRAMS, TECH } from "@/lib/content";
import { WashScene } from "@/components/product/WashScene";
import { Stage } from "@/components/three/Stage";
import { cue, useScrub } from "@/components/three/useScrub";
import { Reveal } from "@/components/ui/Reveal";
import type { Shot } from "@/three/engine";
import { DemoNote, Mono, Section, SectionMarker } from "@/components/ui/Primitives";
import { cn } from "@/components/ui/cn";

export function CleaningTech() {
  const [programId, setProgramId] = useState(PROGRAMS[1].id);
  const program = PROGRAMS.find((p) => p.id === programId) ?? PROGRAMS[0];

  return (
    <>
      <Teardown />
      <Section tone="dark" className="!pt-20">
      {/* ── programs ─────────────────────────────────────────────────── */}
      <Reveal>
        <div className="flex flex-wrap items-baseline justify-between gap-4">
          <h3 className="display text-[26px]">Automatic programs</h3>
          <Mono className="text-concrete/35">Select to compare</Mono>
        </div>

        <div className="mt-6 grid gap-6 lg:grid-cols-[1fr_1.1fr]">
          <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-1">
            {PROGRAMS.map((p) => {
              const selected = p.id === program.id;
              return (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => setProgramId(p.id)}
                  aria-pressed={selected}
                  className={cn(
                    "flex items-center justify-between gap-4 rounded-[4px] border px-4 py-4 text-left transition-colors duration-200",
                    selected
                      ? "border-hivis bg-hivis/[0.06]"
                      : "border-[var(--edge)] bg-steel-2/40 hover:border-[var(--edge-strong)]",
                  )}
                >
                  <span className="flex items-center gap-3">
                    <span
                      className={cn(
                        "h-2 w-2 rounded-full transition-colors",
                        selected ? "bg-hivis" : "bg-concrete/20",
                      )}
                    />
                    <span className="text-sm font-semibold tracking-tight">{p.name}</span>
                  </span>
                  <span className="tnum mono text-concrete/45">{p.duration}</span>
                </button>
              );
            })}
          </div>

          <motion.div
            key={program.id}
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.35, ease: [0.22, 1, 0.36, 1] }}
            className="anim-edge rounded-[5px] border border-[var(--edge)] bg-steel-2/50 p-6 sm:p-8"
          >
            <Mono className="text-hivis">Program · {program.name}</Mono>
            <p className="mt-4 max-w-[46ch] text-[15px] leading-relaxed text-concrete/65">
              {program.blurb}
            </p>
            <dl className="mt-6 grid grid-cols-2 gap-x-6 gap-y-4">
              {[
                ["Cycle time", program.duration],
                ["Water per cycle", program.water],
                ["Peak pressure", program.pressure],
                ["Brushes", program.brushes],
              ].map(([k, v]) => (
                <div key={k}>
                  <dt className="mono text-concrete/35">{k}</dt>
                  <dd className="tnum mt-1 text-lg font-semibold tracking-tight">{v}</dd>
                </div>
              ))}
            </dl>
            <DemoNote className="mt-6">
              Concept figures for a prototype machine — not certified performance data.
            </DemoNote>
          </motion.div>
        </div>
      </Reveal>
    </Section>
    </>
  );
}

const VIEWS: [number, Shot][] = [
  [0, { pos: [0.6, 1.2, 5.9], look: [0, 0.95, 0], fov: 32 }],
  [0.16, { pos: [5.2, 2.7, 5.6], look: [0.1, 1.15, 0.1], fov: 36, shift: [0.1, 0] }],
  // inside the exploded front panel from here on, back out past its edge
  [0.28, { pos: [1.55, 1.3, 1.5], look: [0, 0.95, 0], fov: 46, shift: [0.16, 0] }],
  [0.38, { pos: [1.0, 1.12, 1.5], look: [-0.1, 0.9, 0], fov: 46, shift: [0.16, 0] }],
  [0.54, { pos: [-1.7, 0.75, 1.45], look: [-0.2, 1.45, 0], fov: 42, shift: [0.1, 0] }],
  [0.73, { pos: [0.75, 0.55, 1.35], look: [-0.38, 0.52, 0], fov: 38, shift: [0.12, 0] }],
  [0.82, { pos: [2.1, 0.95, 1.95], look: [0.4, 0.8, 0.5], fov: 36, shift: [0.12, 0] }],
  [0.9, { pos: [2.5, 1.35, 4.0], look: [0.85, 1.0, 1.0], fov: 32, shift: [0.12, 0] }],
  [1, { pos: [0.4, 1.3, 6.0], look: [0, 0.95, 0], fov: 32 }],
];
const START = [0.2, 0.4, 0.6, 0.8];

/** The machine comes apart around the bike, one system per stop. */
function Teardown() {
  const ref = useRef<HTMLElement>(null);
  const spin = useRef(0);
  const scrub = useScrub(ref, "pin", ({ p }, el) => cue(el, p));
  return (
    <section id="tech" ref={ref} className="relative h-[520vh] bg-[#0b0d0e]">
      <div className="sticky top-0 h-svh overflow-hidden">
        <Stage
          className="h-full w-full"
          label="Exploded view of the wash box: shell, brushes, water ring and controls"
          fallback={<WashScene progress={0.45} bikeId="ebike" />}
          draw={(k, dt, now, reduced) => {
            const p = scrub.current.p;
            const brushes = k.span(p, 0.2, 0.25) * (1 - k.span(p, 0.38, 0.42));
            const water = k.span(p, 0.4, 0.45) * (1 - k.span(p, 0.56, 0.6));
            if (!reduced) spin.current += dt * 7 * brushes;
            return {
              ...k.REST,
              shot: reduced ? VIEWS[1][1] : k.path(VIEWS, p),
              bike: "ebike",
              dirt: 0,
              wet: water,
              wipe: 99,
              explode: k.smooth(k.span(p, 0.03, 0.17)) * (1 - k.smooth(k.span(p, 0.9, 0.99))),
              brushX: k.mix(-1.24, 0.1, k.smooth(brushes)),
              brushIn: brushes * 0.35,
              spin: spin.current,
              flow: water * 0.9,
              time: reduced ? 4 : now,
            };
          }}
        >
          <div aria-hidden className="tear-shade pointer-events-none absolute inset-0" />
        </Stage>
        <div className="pointer-events-none absolute inset-0">
          <div className="relative mx-auto h-full max-w-[1320px] px-5 sm:px-8">
            <div className="absolute left-5 top-24 sm:left-8"><SectionMarker number="03" label="Technology" /></div>
            <div data-from="0" data-to="0.17" className="cue-block absolute inset-x-5 bottom-14 sm:inset-x-8">
              <h2 className="display text-[clamp(2.8rem,10vw,9rem)]">
                <span className="cue-line">Nothing here</span>
                <span className="cue-line">is magic.</span>
              </h2>
            </div>
            {TECH.map((t, i) => (
              <div key={t.title} data-from={START[i]} data-to={START[i] + 0.17} className="cue-block absolute inset-x-5 bottom-10 sm:inset-x-8 lg:bottom-auto lg:right-auto lg:top-1/2 lg:w-[400px] lg:-translate-y-1/2" style={{ visibility: "hidden" }}>
                <Mono className="text-hivis">{t.spec}</Mono>
                <h3 className="display mt-4 text-[clamp(2rem,4vw,3.4rem)]"><span className="cue-line">{t.title}</span></h3>
                <p className="mt-4 max-w-[46ch] text-[15px] leading-relaxed text-concrete/70">{t.copy}</p>
              </div>
            ))}
          </div>
        </div>
      </div>
    </section>
  );
}
