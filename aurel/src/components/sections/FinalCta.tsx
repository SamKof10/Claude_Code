"use client";

import { useRef } from "react";
import { ArrowRight } from "lucide-react";
import { ArcLamp } from "@/components/product/ArcLamp";
import { ButtonLink } from "@/components/ui/Button";
import { Mono } from "@/components/ui/Primitives";
import { Stage } from "@/components/three/Stage";
import { cue, useScrub } from "@/components/three/useScrub";
import { formatPrice } from "@/lib/format";
import { fmt, useT } from "@/lib/i18n";
import { MODELS } from "@/lib/products";

/** Last thing on the page: the lamp turns itself down as you leave. */
export function FinalCta() {
  const ref = useRef<HTMLElement>(null);
  const t = useT();
  const cheapest = Math.min(...MODELS.map((m) => m.priceCents));
  const scrub = useScrub(ref, "pin", ({ p }, el) => cue(el, p));

  return (
    <section ref={ref} data-nav-theme="dark" className="relative h-[230vh] bg-night text-paper">
      <div className="sticky top-0 h-svh overflow-hidden">
        <Stage
          night
          className="h-full w-full"
          label={`AUREL ARC MAX — ${t.finalCta.stamp}`}
          fallback={<ArcLamp finishId="graphite" modelId="arc-max" kelvin={1900} intensity={0.8} className="mt-[44vh] max-w-[620px]" />}
          draw={(k, _dt, now, reduced) => {
            const p = scrub.current.p;
            const q = k.smooth(reduced ? 0.6 : p);
            const tall = innerWidth < innerHeight;
            return {
              ...k.REST,
              shot: { pos: [k.mix(-0.9, 0, q), k.mix(0.3, 0.42, q), k.mix(1.7, 3.5, q)], look: [0, k.mix(0.36, 0.27, q), 0], fov: k.mix(38, 30, q), shift: [0, tall ? -0.25 : -0.27] },
              set: "room", hour: 1, kelvin: 1800,
              lum: k.mix(1, 0.3, k.smooth(k.span(p, 0.45, 1))),
              time: reduced ? 0 : now,
            };
          }}
        >
          <div aria-hidden className="cta-shade pointer-events-none absolute inset-0" />
        </Stage>
        <div className="pointer-events-none absolute inset-0 px-5 pt-[13vh] text-center sm:px-8">
          <div data-from="0.12" data-to="1" className="cue-block" style={{ visibility: "hidden" }}>
            <Mono className="text-ember">{t.finalCta.stamp}</Mono>
            <h2 className="h-section mx-auto mt-5 max-w-[16ch] text-[clamp(2.2rem,1.3rem+3.6vw,4.2rem)]"><span className="cue-line">{t.finalCta.title}</span></h2>
            <p className="mx-auto mt-5 max-w-[48ch] text-[15px] leading-relaxed text-paper/75 sm:text-[17px]">{t.finalCta.lede}</p>
            <div className="mx-auto mt-7 flex max-w-[340px] flex-col items-center justify-center gap-3 sm:max-w-none sm:flex-row">
              <ButtonLink href="/produkt" variant="night" size="lg" magnetic shimmer className="w-full sm:w-auto">
                {fmt(t.nav.buyFrom, { price: formatPrice(cheapest) })}
                <ArrowRight size={16} strokeWidth={1.75} />
              </ButtonLink>
              <ButtonLink href="#faq" variant="nightSecondary" size="lg" className="w-full sm:w-auto">{t.finalCta.secondary}</ButtonLink>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
