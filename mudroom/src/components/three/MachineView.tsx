"use client";

import { useRef } from "react";
import { WashScene } from "@/components/product/WashScene";
import type { BikeId } from "@/lib/bikes";
import { Stage } from "./Stage";
import { useScrub } from "./useScrub";

/** The machine as an object in a card; the camera drifts as it scrolls by. */
export function MachineView({
  bikeId,
  shell = "#20252a",
  mode = "idle",
  className = "aspect-[16/10]",
}: {
  bikeId?: BikeId;
  shell?: string;
  mode?: "idle" | "washing" | "clean";
  className?: string;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const scrub = useScrub(ref, "pass");
  const spin = useRef(0);
  const washing = mode === "washing";
  return (
    <div ref={ref}>
      <Stage
        className={className}
        label="MUDROOM ONE automatic bike wash box"
        fallback={<WashScene progress={washing ? 0.45 : mode === "clean" ? 0.9 : 0.02} bikeId={bikeId} bikeless={!bikeId} shell={shell} />}
        draw={(k, dt, now, reduced) => {
          const p = reduced ? 0.6 : scrub.current.p;
          if (washing && !reduced) spin.current += dt * 9;
          const a = k.mix(-0.62, 0.74, p);
          const sweep = Math.sin(now * 0.45) * 0.5 + 0.5;
          const bx = washing ? k.mix(-0.95, 0.5, reduced ? 0.5 : sweep) : -1.24;
          return {
            ...k.REST,
            shot: { pos: [Math.sin(a) * 6.1, k.mix(2.3, 1.15, p), Math.cos(a) * 6.1], look: [0, 0.93, 0], fov: 27 },
            bike: bikeId ?? null,
            shell,
            dirt: 1,
            wipe: mode === "idle" ? -99 : washing ? bx : 99,
            wet: washing ? 1 : 0.35,
            door: washing ? 1 : 0,
            flow: washing ? 1 : 0,
            wetGlass: washing ? 1 : 0,
            brushX: bx,
            brushIn: washing ? 1 : 0,
            spin: spin.current,
            running: washing,
            progress: washing ? 0.62 : mode === "clean" ? 1 : 0,
            time: reduced ? 4 : now,
          };
        }}
      />
    </div>
  );
}
