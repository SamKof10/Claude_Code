"use client";

import { useRef } from "react";
import { AccessoryArt } from "@/components/product/AccessoryArt";
import { ArcLamp } from "@/components/product/ArcLamp";
import { useT } from "@/lib/i18n";
import { getFinish, getModel, type AccessoryId, type FinishId, type ModelId } from "@/lib/products";
import { Stage } from "./Stage";
import { useScrub } from "./useScrub";

/** The lamp as an object in a card; the camera walks round it on scroll. */
export function LampView({
  finishId,
  modelId = "arc",
  accessoryId,
  kelvin = 3800,
  intensity = 0.75,
  still = false,
  className = "aspect-[4/3]",
}: {
  finishId: FinishId;
  modelId?: ModelId;
  accessoryId?: AccessoryId;
  kelvin?: number;
  intensity?: number;
  /** One fixed view, for thumbnails. */
  still?: boolean;
  className?: string;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const scrub = useScrub(ref, "pass");
  const t = useT();
  const len = getModel(modelId).barLengthCm / 100;
  const label = accessoryId
    ? `AUREL ${accessoryId.toUpperCase()} — ${t.accessories[accessoryId].title}, ${t.finishes[finishId].name}`
    : `AUREL ${getModel(modelId).name} — ${t.finishes[getFinish(finishId).id].name}`;
  return (
    <div ref={ref}>
      <Stage
        className={className}
        label={label}
        fallback={
          accessoryId
            ? <AccessoryArt accessoryId={accessoryId} finishId={finishId} kelvin={kelvin} intensity={intensity} />
            : <ArcLamp finishId={finishId} modelId={modelId} kelvin={kelvin} intensity={intensity} />
        }
        draw={(k, _dt, _now, reduced) => {
          const p = still || reduced ? 0.62 : scrub.current.p;
          const a = k.mix(-0.85, 0.95, p);
          const y = k.mix(0.72, 0.36, p);
          const tall = accessoryId === "arch";
          const r = accessoryId === "clip" ? 1.42 : tall ? 1.95 : k.mix(1.55, 1.95, (len - 0.58) / 0.26);
          const cx = tall ? -0.06 : 0;
          const cy = tall ? 0.335 : accessoryId === "clip" ? 0.28 : 0.225;
          return {
            ...k.REST,
            shot: { pos: [cx + Math.sin(a) * r, y, Math.cos(a) * r], look: [cx, cy, 0], fov: 27 },
            mount: accessoryId ?? "stand",
            finish: finishId,
            len: accessoryId ? 0.58 : len,
            kelvin,
            lum: intensity,
            // pale metal needs a ground to stand out from
            studio: finishId === "alabaster" ? 0.72 : 1,
            key: k.mix(1.1, 0.2, p),
          };
        }}
      />
    </div>
  );
}
