"use client";

import { useRef } from "react";
import { motion } from "motion/react";
import { ArrowDown, ArrowRight } from "lucide-react";
import { ArcLamp } from "@/components/product/ArcLamp";
import { Badge, Mono, StatusDot } from "@/components/ui/Primitives";
import { ButtonLink } from "@/components/ui/Button";
import { Stage } from "@/components/three/Stage";
import { setTone } from "@/components/three/tone";
import { cue, useScrub } from "@/components/three/useScrub";
import { dayProgressToClock, dayProgressToKelvin, formatPrice, kelvinToCss } from "@/lib/format";
import { daylight } from "@/lib/day";
import { fmt, useI18n } from "@/lib/i18n";
import { MODELS } from "@/lib/products";
import { ShinyLabel } from "@/components/ui/reactbits";
import type { Shot } from "@/three/engine";

/** Where we are in the 06:00–23:00 waking window, right now. */
function currentDayProgress(): number {
  const now = new Date();
  return Math.min(1, Math.max(0, (now.getHours() * 60 + now.getMinutes() - 6 * 60) / (17 * 60)));
}

/** The camera's day: to recut the film, move these. */
const FILM: [number, Shot][] = [
  [0, { pos: [0.4, 0.52, 3.05], look: [0, 0.29, 0], fov: 28, shift: [0.2, 0] }],
  [0.1, { pos: [0.3, 0.49, 2.7], look: [0, 0.29, 0], fov: 28, shift: [0.17, 0] }],
  [0.23, { pos: [-0.78, 0.42, 1.25], look: [0.02, 0.29, 0], fov: 33, shift: [0.05, 0] }],
  [0.36, { pos: [-0.5, 0.365, 0.4], look: [0.1, 0.42, 0], fov: 42, roll: -0.03, shift: [0.08, 0] }],
  [0.49, { pos: [0.22, 0.6, 0.8], look: [0.05, 0.02, 0.12], fov: 36, shift: [0.17, 0.03] }],
  [0.61, { pos: [0.2, 0.15, 0.33], look: [-0.02, 0.03, 0.02], fov: 33, shift: [0.2, 0.1] }],
  [0.74, { pos: [0.9, 0.3, 1.3], look: [-0.08, 0.27, -0.1], fov: 35, shift: [0.13, 0.02] }],
  [0.87, { pos: [-0.46, 0.34, 0.62], look: [0.08, 0.37, 0], fov: 43, roll: 0.03, shift: [0.08, 0] }],
  [1, { pos: [0.25, 0.46, 3.05], look: [0, 0.27, 0], fov: 28, shift: [0.22, 0] }],
];
const CUES: [number, number][] = [[0.15, 0.28], [0.31, 0.42], [0.445, 0.545], [0.57, 0.67], [0.7, 0.8], [0.825, 0.915]];

/**
 * Page scroll is the day. The sun crosses the wall, the lamp follows it with
 * its colour temperature, and the camera walks from the room to the wheel
 * and back. The slider at the bottom is the same number: drag it and the
 * page scrolls, scroll and it moves.
 */
export function Hero() {
  const ref = useRef<HTMLElement>(null);
  const slider = useRef<HTMLInputElement>(null);
  const intro = useRef(0);
  /** Until when the slider belongs to the hand on it, not to the scroll. */
  const held = useRef(0);
  const { t, locale } = useI18n();
  const tag = locale === "de" ? "de-DE" : "en-GB";
  const cheapest = Math.min(...MODELS.map((m) => m.priceCents));

  const scrub = useScrub(ref, "pin", ({ p }, el) => {
    cue(el, p);
    setTone(el, daylight(p) < 0.4);
    const kelvin = Math.round(dayProgressToKelvin(p) / 20) * 20;
    el.style.setProperty("--p", p.toFixed(4));
    el.style.setProperty("--k-glow", kelvinToCss(kelvin));
    const write = (sel: string, text: string) => {
      const n = el.querySelector(sel);
      if (n && n.textContent !== text) n.textContent = text;
    };
    const clock = dayProgressToClock(p);
    write("[data-clock]", clock);
    write("[data-kelvin]", `${kelvin.toLocaleString(tag)} K`);
    const s = slider.current;
    if (s && performance.now() > held.current) s.value = String(Math.round(p * 1000));
    s?.setAttribute("aria-valuetext", fmt(t.hero.scrubValue, { clock, kelvin }));
  }, 5.5);

  const goTo = (p: number, behavior: ScrollBehavior) => {
    const el = ref.current;
    if (!el) return;
    const b = el.getBoundingClientRect();
    window.scrollTo({ top: b.top + window.scrollY + p * (b.height - innerHeight), behavior });
  };

  return (
    <section id="start" ref={ref} data-tone="light" className="day-film tone relative">
      <div className="sticky top-0 h-svh overflow-hidden">
        <Stage
          className="h-full w-full"
          label={t.hero.lampAlt}
          fallback={<ArcLamp finishId="graphite" modelId="arc-max" kelvin={3400} className="max-w-[760px] max-lg:mt-[38vh] lg:ml-[36vw] lg:max-w-[54vw]" />}
          draw={(k, dt, now, reduced) => {
            const p = scrub.current.p;
            intro.current = reduced ? 1 : Math.min(1, intro.current + dt / 1.7);
            const on = k.smooth(intro.current);
            const shot = k.path(FILM, reduced ? 0 : p);
            if (innerWidth < innerHeight) {
              // no room beside the copy: the lamp sits under it instead
              const edge = 1 - k.span(p, 0.04, 0.16) + k.span(p, 0.9, 1);
              shot.shift = [0, -0.21 * k.clamp01(edge) + 0.06 * (1 - k.clamp01(edge))];
              const near = 1 - 0.24 * k.clamp01(edge);
              shot.pos = shot.pos.map((v, i) => k.mix(shot.look[i], v, near)) as typeof shot.pos;
            }
            shot.pos = [shot.pos[0] - (1 - on) * 0.35, shot.pos[1] + (1 - on) * 0.05, shot.pos[2] + (1 - on) * 0.3];
            const turn = k.smooth(k.span(p, 0.54, 0.68));
            return {
              ...k.REST,
              shot,
              set: "room",
              hour: p,
              kelvin: dayProgressToKelvin(p),
              // the wheel in close-up does what a wheel does
              lum: on * (0.62 + 0.38 * Math.sin(Math.PI * Math.pow(p, 0.92))) * (1 - 0.45 * Math.sin(turn * Math.PI)),
              dial: turn * 2.6,
              time: reduced || p < 0.7 ? 0 : now,
            };
          }}
        >
          <div aria-hidden className="film-shade pointer-events-none absolute inset-0" />
        </Stage>

        <div className="pointer-events-none absolute inset-0 z-[2]">
          <div className="relative mx-auto h-full max-w-[1320px] px-5 sm:px-8">
            <div data-from="0" data-to="0.115" className="cue-block absolute inset-x-5 top-24 sm:inset-x-8 lg:right-auto lg:top-[46%] lg:w-[34rem] lg:-translate-y-1/2">
              <motion.div initial={{ opacity: 0, y: 24 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.9, ease: [0.22, 1, 0.36, 1] }}>
                <Badge animated className="overflow-hidden text-ink">
                  <StatusDot />
                  <ShinyLabel text={t.hero.badge} />
                  <ArrowRight size={12} strokeWidth={2} className="text-ink-3" />
                </Badge>
                <h1 className="display mt-5 text-[clamp(2.5rem,1.3rem+4.6vw,5rem)]">
                  <span className="cue-line">{t.hero.headline[0]}</span>
                  <span className="cue-line">{t.hero.headline[1]}</span>
                </h1>
                <p className="mt-5 max-w-[44ch] text-[15.5px] leading-relaxed opacity-80 sm:text-[17px]">{t.hero.lede}</p>
                <div className="mt-7 flex flex-col gap-3 sm:flex-row">
                  <ButtonLink href="/produkt" size="lg" magnetic shimmer>
                    {fmt(t.nav.buyFrom, { price: formatPrice(cheapest) })}
                  </ButtonLink>
                  <ButtonLink href="#produkt" variant="secondary" size="lg" className="!bg-paper/75 max-sm:hidden">
                    {t.hero.ctaSecondary}
                    <ArrowDown size={15} strokeWidth={1.75} />
                  </ButtonLink>
                </div>
              </motion.div>
            </div>

            {t.hero.film.map((c, i) => (
              <div key={c.title} data-from={CUES[i][0]} data-to={CUES[i][1]} className="cue-block absolute inset-x-5 bottom-32 sm:inset-x-8 sm:bottom-36" style={{ visibility: "hidden" }}>
                <p className="display max-w-[11ch] text-[clamp(2.9rem,9vw,8.2rem)]"><span className="cue-line">{c.title}</span></p>
                <Mono className="mt-4 block opacity-80">{c.note}</Mono>
              </div>
            ))}

            <div data-from="0.945" data-to="1" className="cue-block absolute inset-x-5 top-24 sm:inset-x-8 lg:right-auto lg:top-[46%] lg:-translate-y-1/2" style={{ visibility: "hidden" }}>
              <p className="display text-[clamp(3.2rem,8vw,7.4rem)]"><span className="cue-line">{t.hero.night}</span></p>
              <p className="mt-5 max-w-[34ch] text-[16px] leading-relaxed opacity-75 sm:text-[17px]">{t.hero.nightLede}</p>
              <ButtonLink href="/produkt" variant="night" size="lg" className="mt-7">
                {fmt(t.nav.buyFrom, { price: formatPrice(cheapest) })}
                <ArrowRight size={16} strokeWidth={1.75} />
              </ButtonLink>
            </div>
          </div>
        </div>

        {/* ── the day, as a control ──────────────────────────────────── */}
        <div className="absolute inset-x-0 bottom-0 z-[3] pb-[max(1rem,env(safe-area-inset-bottom))]">
          <div className="mx-auto max-w-[1320px] px-5 sm:px-8">
            <div className="flex items-end justify-between gap-4">
              <div>
                <Mono className="opacity-70">{t.hero.timeOfDay}</Mono>
                <div className="mt-1 flex items-baseline gap-3">
                  <span data-clock className="font-mono text-[22px] leading-none tabular-nums">06:00</span>
                  <button type="button" onClick={() => goTo(currentDayProgress(), "smooth")} aria-label={t.hero.jumpNow} className="mono-label -my-3 py-3 underline decoration-dotted underline-offset-4 opacity-80 hover:opacity-100">
                    {t.hero.now}
                  </button>
                </div>
              </div>
              <Mono className="film-hint hidden pb-0.5 sm:block">{t.hero.scrollHint} ↓</Mono>
              <div className="text-right">
                <Mono className="opacity-70">{t.hero.colourTemp}</Mono>
                <div data-kelvin className="mt-1 font-mono text-[22px] leading-none tabular-nums">2.000 K</div>
              </div>
            </div>
            <div className="relative mt-1">
              <div
                aria-hidden
                className="pointer-events-none absolute inset-x-0 top-1/2 h-[3px] -translate-y-1/2 rounded-full"
                style={{ background: `linear-gradient(to right, ${[0, 0.2, 0.5, 0.8, 1].map((x) => kelvinToCss(dayProgressToKelvin(x), 0.1)).join(", ")})` }}
              />
              <input
                ref={slider}
                type="range"
                min={0}
                max={1000}
                defaultValue={0}
                onInput={(e) => {
                  held.current = performance.now() + 900;
                  goTo(Number(e.currentTarget.value) / 1000, "instant");
                }}
                aria-label={t.hero.scrubAria}
                className="scrub relative z-[2] block h-9 w-full"
              />
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
