"use client";

import { useRef } from "react";
import { motion } from "motion/react";
import { ArcLamp } from "@/components/product/ArcLamp";
import { AnimatedNumber } from "@/components/ui/AnimatedNumber";
import { Reveal } from "@/components/ui/Reveal";
import { Mono, SectionKicker } from "@/components/ui/Primitives";
import { Stage } from "@/components/three/Stage";
import { cue, useScrub } from "@/components/three/useScrub";
import { useT } from "@/lib/i18n";

const EVIDENCE = [
  { value: 6500, suffix: " K" },
  { value: 83, suffix: " %" },
  { value: 38, prefix: "+", suffix: " min" },
];

/** Eleven at night under office light, until somebody switches it off. */
function Switchover() {
  const ref = useRef<HTMLDivElement>(null);
  const t = useT();
  const scrub = useScrub(ref, "pin", ({ p }, el) => cue(el, p));
  return (
    <div ref={ref} className="relative h-[330vh]">
      <div className="sticky top-0 h-svh overflow-hidden">
        <Stage
          night
          className="h-full w-full"
          label={t.problem.title}
          fallback={<ArcLamp finishId="graphite" modelId="arc-max" kelvin={2100} className="max-w-[720px] max-lg:mb-[34vh] lg:ml-[36vw]" />}
          draw={(k, _dt, now, reduced) => {
            const p = scrub.current.p;
            const q = reduced ? 0 : p;
            // the tube goes first, a beat of darkness, then the lamp
            const out = k.span(p, 0.45, 0.47);
            const on = k.smooth(k.span(p, 0.52, 0.66));
            const shot = {
              pos: [k.mix(-0.35, 0.55, k.smooth(q)), k.mix(0.62, 0.36, k.smooth(q)), k.mix(2.9, 1.55, k.smooth(q))] as [number, number, number],
              look: [0, 0.27, 0] as [number, number, number],
              fov: 30,
              shift: (innerWidth < innerHeight ? [0, 0.17] : [0.19, 0]) as [number, number],
            };
            return { ...k.REST, shot, set: "room", hour: 1, ceiling: 1 - out, kelvin: 2100, lum: on, time: reduced || !on ? 0 : now };
          }}
        >
          <div aria-hidden className="night-shade pointer-events-none absolute inset-0" />
        </Stage>
        <div className="pointer-events-none absolute inset-0">
          <div className="relative mx-auto h-full max-w-[1240px] px-5 sm:px-8">
            <div className="absolute left-5 top-24 sm:left-8"><SectionKicker index="01" label={t.problem.kicker} night /></div>
            <div data-from="0" data-to="0.46" className="cue-block absolute inset-x-5 bottom-14 sm:inset-x-8 lg:bottom-auto lg:right-auto lg:top-1/2 lg:w-[31rem] lg:-translate-y-1/2">
              <h2 className="h-section text-[clamp(2.4rem,1.4rem+4vw,4.6rem)]"><span className="cue-line">{t.problem.title}</span></h2>
              <p className="mt-6 max-w-[46ch] text-[15px] leading-relaxed text-paper/80 sm:text-[17px]">{t.problem.body1}</p>
            </div>
            <div data-from="0.62" data-to="1" className="cue-block absolute inset-x-5 bottom-14 sm:inset-x-8 lg:bottom-auto lg:right-auto lg:top-1/2 lg:w-[29rem] lg:-translate-y-1/2" style={{ visibility: "hidden" }}>
              <p className="h-section text-[clamp(1.6rem,1.1rem+1.9vw,2.7rem)] !leading-[1.14]"><span className="cue-line">{t.problem.body2}</span></p>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

export function Problem() {
  const t = useT();

  return (
    <section data-nav-theme="dark" className="relative bg-night pb-24 text-paper sm:pb-32">
      <Switchover />
      <div className="relative z-[2] mx-auto max-w-[1240px] px-5 sm:px-8">
        {/* evidence */}
        <div className="mt-16 grid gap-px sm:grid-cols-3" style={{ background: "var(--line-night)" }}>
          {EVIDENCE.map((item, i) => {
            const copy = t.problem.evidence[i];
            return (
            <motion.div
              key={copy.label}
              initial={{ opacity: 0, y: 20 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true, margin: "-12% 0px" }}
              transition={{ duration: 0.6, delay: i * 0.09, ease: [0.22, 1, 0.36, 1] }}
              className="bg-night px-1 py-8 sm:px-7"
            >
              <div className="text-[clamp(2.4rem,1.6rem+2.6vw,3.4rem)] leading-none font-medium tracking-[-0.04em] tabular-nums">
                <AnimatedNumber value={item.value} prefix={item.prefix} suffix={item.suffix} />
              </div>
              <p className="mt-3 text-[15px] font-medium">{copy.label}</p>
              <p className="mt-2 max-w-[34ch] text-[13.5px] leading-relaxed text-paper/50">
{copy.note}
              </p>
            </motion.div>
            );
          })}
        </div>

        <Reveal>
          <Mono className="mt-10 block text-paper/35">
{t.problem.source}
          </Mono>
        </Reveal>
      </div>
    </section>
  );
}
