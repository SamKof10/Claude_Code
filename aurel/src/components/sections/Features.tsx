"use client";

import { useRef } from "react";
import { ArcLamp } from "@/components/product/ArcLamp";
import { Mono, SectionKicker } from "@/components/ui/Primitives";
import { Stage } from "@/components/three/Stage";
import { setTone } from "@/components/three/tone";
import { cue, useScrub } from "@/components/three/useScrub";
import { useT } from "@/lib/i18n";
import type { Shot } from "@/three/engine";

const VIEWS: [number, Shot][] = [
  [0, { pos: [0.95, 0.46, 2.15], look: [0, 0.26, 0], fov: 28, shift: [0.23, 0] }],
  [0.1, { pos: [1.15, 0.46, 1.8], look: [0, 0.27, 0], fov: 29, shift: [0.22, 0] }],
  [0.27, { pos: [1.2, 0.48, 1.06], look: [0, 0.345, 0], fov: 43, shift: [0.18, 0] }],
  // between the board and the lenses, looking up into the emitters
  [0.43, { pos: [0.34, 0.375, 0.18], look: [0.15, 0.485, 0], fov: 47, shift: [0.12, 0] }],
  [0.56, { pos: [0.06, 0.37, 0.17], look: [-0.12, 0.485, 0], fov: 47, shift: [0.12, 0] }],
  [0.69, { pos: [0.48, 0.47, 0.34], look: [0.14, 0.31, 0], fov: 42, shift: [0.16, 0] }],
  [0.85, { pos: [0.2, 0.25, 0.41], look: [0, 0.075, 0.01], fov: 35, shift: [0.17, 0] }],
  [1, { pos: [-0.7, 0.42, 1.75], look: [0, 0.24, 0], fov: 28 }],
];
const START = [0.19, 0.39, 0.6, 0.78];

const lights = (p: number) => {
  const c = (a: number, b: number) => Math.min(1, Math.max(0, (p - a) / (b - a)));
  return 1 - c(0.35, 0.41) + c(0.73, 0.79);
};

/** The lamp comes apart, one decision per stop. */
export function Features() {
  const ref = useRef<HTMLElement>(null);
  const t = useT();
  const scrub = useScrub(ref, "pin", ({ p }, el) => {
    cue(el, p);
    setTone(el, lights(p) < 0.45);
    el.style.setProperty("--p", p.toFixed(4));
  });

  return (
    <section id="features" ref={ref} data-tone="light" className="tour tone relative">
      <div className="sticky top-0 h-svh overflow-hidden">
        <Stage
          className="h-full w-full"
          label={t.featuresSection.title}
          fallback={<ArcLamp finishId="graphite" modelId="arc-max" kelvin={3800} intensity={0.7} className="max-w-[760px] max-lg:mb-[30vh] lg:ml-[36vw] lg:max-w-[52vw]" />}
          draw={(k, _dt, _now, reduced) => {
            const p = scrub.current.p;
            // without camera moves the stops cut instead of travelling
            const at = reduced ? [0, 0.27, 0.5, 0.69, 0.85][START.filter((s) => p > s - 0.02).length] : p;
            const shot = k.path(VIEWS, at);
            if (innerWidth < innerHeight) shot.shift = [0, 0.15];
            const sweep = k.span(p, 0.16, 0.36);
            const mixDown = k.smooth(k.span(p, 0.42, 0.56));
            const turn = k.smooth(k.span(p, 0.79, 0.93));
            return {
              ...k.REST,
              shot,
              explode: reduced ? (at > 0.1 ? 1 : 0) : k.smooth(k.span(p, 0.09, 0.23)) * (1 - k.smooth(k.span(p, 0.93, 0.995))),
              kelvin: p < 0.38
                ? k.mix(2000, 6400, Math.sin(sweep * Math.PI))
                : p < 0.6 ? k.mix(6400, 1900, mixDown) : k.mix(1900, 4000, k.smooth(k.span(p, 0.6, 0.72))),
              lum: 0.9 - 0.55 * Math.sin(turn * Math.PI),
              dial: turn * 3.4,
              studio: k.smooth(k.clamp01(lights(p))) * 0.96 + 0.04,
              key: k.mix(1.25, -1.1, reduced ? 0.3 : k.smooth(sweep)),
            };
          }}
        >
          <div aria-hidden className="tour-shade pointer-events-none absolute inset-0" />
        </Stage>

        <div className="pointer-events-none absolute inset-0">
          <div className="relative mx-auto h-full max-w-[1240px] px-5 sm:px-8">
            <div data-from="0" data-to="0.15" className="cue-block absolute inset-x-5 bottom-14 sm:inset-x-8 lg:bottom-auto lg:right-auto lg:top-1/2 lg:w-[30rem] lg:-translate-y-1/2">
              <SectionKicker index="04" label={t.featuresSection.kicker} className="tone-kicker" />
              <h2 className="h-section mt-6 max-w-[16ch] text-[clamp(2.2rem,1.4rem+3.4vw,4rem)]"><span className="cue-line">{t.featuresSection.title}</span></h2>
              <p className="mt-5 max-w-[42ch] text-[16px] leading-relaxed opacity-75">{t.featuresSection.lede}</p>
            </div>

            {t.features.map((f, i) => (
              <div key={f.kicker} data-from={START[i]} data-to={START[i] + (i === 3 ? 0.165 : 0.17)} className="cue-block absolute inset-x-5 bottom-10 sm:inset-x-8 lg:bottom-auto lg:right-auto lg:top-1/2 lg:w-[26rem] lg:-translate-y-1/2" style={{ visibility: "hidden" }}>
                <Mono className="tone-accent">{String(i + 1).padStart(2, "0")} — {f.kicker}</Mono>
                <h3 className="h-section mt-4 text-[clamp(1.7rem,1.2rem+1.9vw,2.8rem)]"><span className="cue-line">{f.title}</span></h3>
                <p className="mt-4 text-[14.5px] leading-relaxed opacity-80 sm:text-[15.5px]">{f.body}</p>
                <dl className="mt-5 flex flex-wrap gap-x-10 gap-y-3">
                  {f.spec.map((s) => (
                    <div key={s.label}>
                      <dt className="mono-label opacity-65">{s.label}</dt>
                      <dd className="mt-1 font-mono text-[15px] tabular-nums">{s.value}</dd>
                    </div>
                  ))}
                </dl>
              </div>
            ))}
          </div>
        </div>

        <div aria-hidden className="absolute inset-y-0 right-4 hidden flex-col justify-center gap-2 lg:flex">
          {START.map((s, i) => (
            <span key={s} className="tour-tick h-9 w-px" style={{ "--a": s, "--b": START[i + 1] ?? 0.95 } as React.CSSProperties}><i /></span>
          ))}
        </div>
      </div>
    </section>
  );
}
