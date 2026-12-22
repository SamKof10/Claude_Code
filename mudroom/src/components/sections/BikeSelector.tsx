"use client";

import { useEffect, useRef, useState, type PointerEvent } from "react";
import { Check } from "lucide-react";
import { BIKES, COMPATIBILITY, getBike, type BikeId } from "@/lib/bikes";
import { BikeArt } from "@/components/product/BikeArt";
import { Stage } from "@/components/three/Stage";
import { useScrub } from "@/components/three/useScrub";
import { Reveal, TextReveal } from "@/components/ui/Reveal";
import { Mono, Section, SectionMarker, SpecRow } from "@/components/ui/Primitives";
import { cn } from "@/components/ui/cn";

export function BikeSelector() {
  const [id, setId] = useState<BikeId>("enduro");
  const bike = getBike(id);

  return (
    <Section id="product" tone="dark">
      <SectionMarker number="01" label="Compatibility" />
      <div className="mt-6 grid gap-6 md:grid-cols-[1.1fr_1fr] md:items-end">
        <TextReveal text="One box. Every bike." className="h-section text-[clamp(2.1rem,5.6vw,4rem)]" />
        <Reveal>
          <p className="lede text-concrete/50">
            The bay is sized around the longest bike most people own, not around
            the shortest. Pick a discipline and see how it sits inside.
          </p>
        </Reveal>
      </div>

      {/* selector */}
      <Reveal className="mt-10">
        <div className="no-scrollbar -mx-5 flex gap-2 overflow-x-auto px-5 sm:mx-0 sm:px-0">
          {BIKES.map((b) => (
            <button
              key={b.id}
              type="button"
              onClick={() => setId(b.id)}
              aria-pressed={id === b.id}
              className={cn(
                "mono relative shrink-0 rounded-[3px] border px-4 py-3 transition-colors duration-200",
                id === b.id
                  ? "border-hivis text-hivis"
                  : "border-[var(--edge)] text-concrete/50 hover:border-[var(--edge-strong)] hover:text-concrete",
              )}
            >
              {b.name}
            </button>
          ))}
        </div>
      </Reveal>

      <div className="mt-8 grid gap-8 lg:grid-cols-[1.25fr_1fr]">
        {/* the bike, in the bay */}
        <Reveal className="relative">
          <Turntable id={id} />
          <p className="mt-3 text-sm leading-relaxed text-concrete/45">{bike.blurb}</p>
        </Reveal>

        {/* specs */}
        <Reveal index={1}>
          <div className="flex items-center justify-between">
            <Mono className="text-concrete/45">Bike compatibility</Mono>
            <span className="mono inline-flex items-center gap-1.5 rounded-full border border-hivis/40 px-2.5 py-1 text-hivis">
              <Check className="h-3 w-3" strokeWidth={3} />
              Fits
            </span>
          </div>

          <div className="mt-4">
            <SpecRow label="Wheel size" value={bike.spec.wheelSize} />
            <SpecRow label="Bike length" value={bike.spec.length} />
            <SpecRow label="Handlebar width" value={bike.spec.barWidth} />
            <SpecRow label="Frame sizes" value={bike.spec.frameSizes} />
            <SpecRow label="Weight" value={bike.spec.weight} />
            <SpecRow
              label="E-bike compatible"
              value={
                <span className={bike.spec.ebike ? "text-hivis" : undefined}>
                  {bike.spec.ebike ? "Yes — motor and battery sealed" : "N/A"}
                </span>
              }
            />
          </div>

          <div className="mt-8 rounded-[4px] border border-[var(--edge)] bg-steel-2/50 p-5">
            <Mono className="text-concrete/40">The envelope</Mono>
            <dl className="mt-3 grid grid-cols-2 gap-x-6 gap-y-2 text-sm">
              {[
                ["Max length", COMPATIBILITY.maxLength],
                ["Max width", COMPATIBILITY.maxWidth],
                ["Max height", COMPATIBILITY.maxHeight],
                ["Max weight", COMPATIBILITY.maxWeight],
              ].map(([k, v]) => (
                <div key={k} className="flex justify-between gap-3">
                  <dt className="text-concrete/40">{k}</dt>
                  <dd className="tnum font-medium">{v}</dd>
                </div>
              ))}
            </dl>
            <p className="mt-4 border-t border-[var(--edge)] pt-3 text-xs text-concrete/40">
              Wheels {COMPATIBILITY.wheelSizes}.
            </p>
            <ul className="mt-3 space-y-1.5">
              {COMPATIBILITY.notes.map((note) => (
                <li key={note} className="flex gap-2 text-xs leading-relaxed text-concrete/35">
                  <span className="mt-[7px] h-px w-2.5 shrink-0 bg-concrete/25" />
                  {note}
                </li>
              ))}
            </ul>
          </div>
        </Reveal>
      </div>
    </Section>
  );
}

/** Turns with the page and under a finger; a new bike rolls the old one out. */
function Turntable({ id }: { id: BikeId }) {
  const ref = useRef<HTMLDivElement>(null);
  const scrub = useScrub(ref, "pass");
  const s = useRef({ shown: id, want: id, out: 0, inn: 0, yaw: 0, vel: 0, drag: false, x: 0 });
  useEffect(() => {
    s.current.want = id;
  }, [id]);
  const down = (e: PointerEvent<HTMLDivElement>) => {
    s.current.drag = true;
    s.current.x = e.clientX;
    e.currentTarget.setPointerCapture(e.pointerId);
  };
  const move = (e: PointerEvent) => {
    const c = s.current;
    if (!c.drag) return;
    const d = (e.clientX - c.x) * 0.0085;
    c.x = e.clientX;
    c.yaw += d;
    c.vel = d * 40;
  };
  const up = () => { s.current.drag = false; };
  return (
    <div ref={ref} onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up} className="cursor-grab touch-pan-y select-none active:cursor-grabbing">
      <Stage
        className="aspect-[4/3] rounded-[8px] sm:aspect-[16/10]"
        label={`${getBike(id).name} bike, three-dimensional view`}
        fallback={<BikeArt bikeId={id} />}
        draw={(k, dt, _n, reduced) => {
          const c = s.current;
          if (reduced) c.shown = c.want;
          if (c.want !== c.shown) {
            c.out += dt / 0.5;
            if (c.out >= 1) {
              // off frame: swap, then the next one rolls in
              c.shown = c.want;
              c.out = 0;
              c.inn = 1;
            }
          } else {
            c.out = Math.max(0, c.out - dt / 0.5);
            c.inn = Math.max(0, c.inn - dt / 0.8);
          }
          if (!c.drag) {
            c.yaw += c.vel * dt;
            c.vel *= Math.exp(-dt * 3);
          }
          const x = c.out * c.out * 4.2 - c.inn ** 3 * 4.2;
          const turn = reduced ? 0.3 : k.mix(1.0, -0.75, scrub.current.p);
          const yaw = (turn + c.yaw) * (1 - Math.min(1, Math.abs(x) * 0.8));
          return {
            ...k.REST,
            machine: false, bike: c.shown, bikeX: x, bikeYaw: yaw, dirt: 0,
            steer: -yaw * 0.16,
            shot: { pos: [0.25, 0.9, 4.1], look: [0, 0.53, 0], fov: 24 },
          };
        }}
      >
        <Mono className="pointer-events-none absolute bottom-4 left-4 text-concrete/50">Drag to turn</Mono>
      </Stage>
    </div>
  );
}
