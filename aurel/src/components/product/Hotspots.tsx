"use client";

import { useRef, useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import { ArcLamp } from "./ArcLamp";
import { Stage } from "@/components/three/Stage";
import { useScrub } from "@/components/three/useScrub";
import { Mono } from "@/components/ui/Primitives";
import { useT } from "@/lib/i18n";
import type { FinishId } from "@/lib/products";

/** Where to point, in metres on the lamp itself. */
const POINTS: { id: string; at: [number, number, number] }[] = [
  { id: "diffusor", at: [-0.2, 0.437, 0.012] },
  { id: "gelenk", at: [0.018, 0.458, -0.036] },
  { id: "rad", at: [0, 0.034, 0.036] },
  { id: "endkappe", at: [0.423, 0.456, 0] },
];

/** Rough positions for the drawn fallback and the first paint. */
const FLAT = [[38, 34], [50, 32], [50, 78], [82, 32]];

export function Hotspots({ finishId }: { finishId: FinishId }) {
  const [active, setActive] = useState<string | null>(null);
  const t = useT();
  const root = useRef<HTMLDivElement>(null);
  const scrub = useScrub(root, "pass");

  return (
    <div
      ref={root}
      className="relative aspect-[4/3.4] rounded-2xl border"
      style={{ borderColor: "var(--line)", background: "var(--color-paper-2)" }}
    >
      <div className="absolute inset-0">
      <Stage
        className="h-full w-full rounded-2xl"
        label="AUREL ARC MAX"
        fallback={<ArcLamp finishId={finishId} modelId="arc-max" kelvin={3400} intensity={0.7} className="w-full" />}
        draw={(k, _dt, _now, reduced) => {
          const a = reduced ? 0.35 : k.mix(0.75, -0.15, scrub.current.p);
          const shot = { pos: [Math.sin(a) * 1.75, 0.5, Math.cos(a) * 1.75] as [number, number, number], look: [0, 0.235, 0] as [number, number, number], fov: 29 };
          const el = root.current;
          // the points stay on the part while the camera walks round it
          if (el) {
            POINTS.forEach((q, i) => {
              const [x, y] = k.project(shot, el.clientWidth / el.clientHeight, q.at);
              const n = el.querySelector<HTMLElement>(`[data-point="${i}"]`);
              n?.style.setProperty("left", `${(x * 100).toFixed(2)}%`);
              n?.style.setProperty("top", `${(y * 100).toFixed(2)}%`);
            });
          }
          return { ...k.REST, shot, finish: finishId, kelvin: 3400, lum: 0.8 };
        }}
      />
      </div>

      {POINTS.map((p, index) => {
        const copy = t.viewer.hotspots[index];
        const isOpen = active === p.id;
        return (
          <div key={p.id} data-point={index} className="absolute" style={{ left: `${FLAT[index][0]}%`, top: `${FLAT[index][1]}%`, zIndex: isOpen ? 5 : 1 }}>
            <button
              type="button"
              onClick={() => setActive(isOpen ? null : p.id)}
              aria-expanded={isOpen}
              aria-label={copy.title}
              className="relative grid h-11 w-11 -translate-x-1/2 -translate-y-1/2 place-items-center"
            >
              <span
                className="absolute h-6 w-6 rounded-full transition-transform duration-300"
                style={{
                  background: "color-mix(in srgb, var(--color-ember) 26%, transparent)",
                  transform: isOpen ? "scale(1.25)" : "scale(1)",
                }}
              />
              <span className="relative h-2.5 w-2.5 rounded-full bg-ink" />
            </button>

            <AnimatePresence>
              {isOpen ? (
                <motion.div
                  initial={{ opacity: 0, y: 6, scale: 0.97 }}
                  animate={{ opacity: 1, y: 0, scale: 1 }}
                  exit={{ opacity: 0, y: 4, scale: 0.98 }}
                  transition={{ duration: 0.24, ease: [0.22, 1, 0.36, 1] }}
                  className="glass absolute z-[4] w-[248px] -translate-x-1/2 rounded-xl border p-4 shadow-[0_16px_40px_-24px_rgba(19,18,17,0.6)]"
                  style={{
                    borderColor: "var(--line-strong)",
                    top: 22,
                    left: index === 3 ? -90 : index === 0 ? 60 : 0,
                  }}
                >
                  <p className="text-[14px] font-medium">{copy.title}</p>
                  <p className="mt-1.5 text-[13px] leading-relaxed text-ink-2">{copy.body}</p>
                </motion.div>
              ) : null}
            </AnimatePresence>
          </div>
        );
      })}

      <Mono className="absolute bottom-4 left-5 text-ink-3">
        {active ? t.viewer.hotspotClose : t.viewer.hotspotHint}
      </Mono>
    </div>
  );
}
