"use client";

import { useRef } from "react";
import { useScrub } from "@/components/three/useScrub";

const ROWS = ["Dirt stops here", "Ride it filthy"];

/** Two lines of type geared to the scroll, leaning with its speed. */
export function Kinetic() {
  const ref = useRef<HTMLElement>(null);
  useScrub(ref, "pass", ({ p, v }, el) => {
    el.style.setProperty("--p", p.toFixed(4));
    el.style.setProperty("--lean", `${Math.max(-16, Math.min(16, v * -22)).toFixed(2)}deg`);
  }, 6);
  return (
    <section ref={ref} aria-label="Dirt stops here" className="overflow-hidden bg-hivis py-10 text-steel sm:py-14">
      {ROWS.map((t, i) => (
        <p key={t} aria-hidden className={`display kinetic-${i} whitespace-nowrap text-[clamp(4.5rem,15vw,14rem)] !leading-[0.92]`}>
          {Array.from({ length: 4 }, () => t).join(" / ")}
        </p>
      ))}
    </section>
  );
}
