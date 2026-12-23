"use client";

import { useRef, useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import { Moon, Sun } from "lucide-react";
import { ArcLamp } from "./ArcLamp";
import { FINISHES, getModel, type FinishId, type ModelId } from "@/lib/products";
import { Mono } from "@/components/ui/Primitives";
import { fmt, useT } from "@/lib/i18n";
import { cn } from "@/components/ui/cn";
import { Stage } from "@/components/three/Stage";
import { useScrub } from "@/components/three/useScrub";
import type { Shot } from "@/three/engine";

/** Camera positions round the same lamp. */
const VIEWS: Record<"gesamt" | "leiste" | "sockel", Shot> = {
  gesamt: { pos: [0.62, 0.46, 1.78], look: [0, 0.225, 0], fov: 28 },
  leiste: { pos: [0.62, 0.36, 0.44], look: [0.13, 0.44, 0], fov: 34 },
  sockel: { pos: [0.19, 0.2, 0.42], look: [0, 0.045, 0], fov: 31 },
};

type ViewIdKey = keyof typeof VIEWS;

type ViewId = ViewIdKey;

interface ProductViewerProps {
  finishId: FinishId;
  modelId: ModelId;
  onFinishChange?: (id: FinishId) => void;
  /** Compact drops the view tabs — used where space is tight. */
  compact?: boolean;
  className?: string;
}

export function ProductViewer({
  finishId,
  modelId,
  onFinishChange,
  compact = false,
  className,
}: ProductViewerProps) {
  const [view, setView] = useState<ViewId>("gesamt");
  const [night, setNight] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  const scrub = useScrub(ref, "pass");
  const live = useRef({ shot: { ...VIEWS.gesamt }, yaw: 0, aim: 0, night: 0 });
  const drag = useRef<{ x: number; from: number } | null>(null);
  const model = getModel(modelId);
  const t = useT();

  const kelvin = night ? 1900 : 5400;
  const intensity = night ? 0.72 : 1;
  const note = fmt(t.viewer.notes[view], { cm: model.barLengthCm });

  return (
    <div className={cn("flex flex-col gap-5", className)}>
      <div
        ref={ref}
        className="relative isolate aspect-[4/3] overflow-hidden rounded-2xl border transition-colors duration-700 sm:aspect-[16/11]"
        style={{
          borderColor: night ? "var(--line-night)" : "var(--line)",
          background: night
            ? "radial-gradient(70% 60% at 50% 42%, #1a1a1d, #0b0b0c 78%)"
            : "radial-gradient(70% 60% at 50% 38%, #faf9f6, var(--color-paper-2) 82%)",
        }}
      >
        {/* day / night */}
        <button
          type="button"
          onClick={() => setNight((n) => !n)}
          aria-pressed={night}
          className={cn(
            "absolute top-3 right-3 z-[3] inline-flex h-11 items-center gap-2 rounded-full border px-4 text-[12.5px] transition-colors duration-300 sm:h-9 sm:px-3",
            night
              ? "border-[var(--line-night-strong)] bg-white/[0.06] text-paper"
              : "border-[var(--line-strong)] bg-white/60 text-ink",
          )}
        >
          {night ? <Moon size={13} strokeWidth={1.75} /> : <Sun size={13} strokeWidth={1.75} />}
          {night ? t.viewer.night : t.viewer.day}
        </button>

        <div
          className="absolute inset-0 cursor-grab touch-pan-y active:cursor-grabbing"
          onPointerDown={(e) => {
            e.currentTarget.setPointerCapture(e.pointerId);
            drag.current = { x: e.clientX, from: live.current.aim };
          }}
          onPointerMove={(e) => {
            if (drag.current) live.current.aim = drag.current.from + (e.clientX - drag.current.x) * 0.008;
          }}
          onPointerUp={() => (drag.current = null)}
          onPointerCancel={() => (drag.current = null)}
        >
          <Stage
            className="h-full w-full"
            label={`AUREL ${model.name} — ${t.finishes[finishId].name}`}
            fallback={<ArcLamp finishId={finishId} modelId={modelId} kelvin={kelvin} intensity={intensity} />}
            draw={(k, dt, _now, reduced) => {
              const l = live.current;
              const e = reduced ? 1 : 1 - Math.exp(-dt * 5.5);
              const to = VIEWS[view];
              for (const key of ["pos", "look"] as const) l.shot[key] = l.shot[key].map((v, i) => v + (to[key][i] - v) * e) as [number, number, number];
              l.shot.fov = l.shot.fov! + (to.fov! - l.shot.fov!) * e;
              l.night += ((night ? 1 : 0) - l.night) * e;
              l.yaw += (l.aim - l.yaw) * (reduced ? 1 : 1 - Math.exp(-dt * 9));
              const r = (v: number) => Math.round(v * 2000) / 2000;
              // the turn on scroll only makes sense for the whole lamp
              const drift = reduced ? 0 : (0.5 - scrub.current.p) * (view === "gesamt" ? 1.5 : 0.5);
              return {
                ...k.REST,
                shot: { pos: l.shot.pos.map(r) as [number, number, number], look: l.shot.look.map(r) as [number, number, number], fov: r(l.shot.fov!) },
                finish: finishId,
                len: model.barLengthCm / 100,
                yaw: r(l.yaw + drift),
                kelvin: Math.round(k.mix(5400, 1900, l.night)),
                lum: r(k.mix(1, 0.85, l.night)),
                studio: r(1 - l.night * 0.96),
              };
            }}
          />
        </div>
        <div className="pointer-events-none absolute bottom-3 left-4 z-[3]">
          <AnimatePresence mode="wait">
            <motion.div
              key={view + String(night)}
              initial={{ opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -6 }}
              transition={{ duration: 0.25 }}
            >
              <Mono className={night ? "text-paper/50" : "text-ink-3"}>{note}</Mono>
            </motion.div>
          </AnimatePresence>
        </div>
      </div>

      {!compact ? (
        <div className="flex flex-wrap items-center justify-between gap-4">
          {/* views */}
          <div
            className="inline-flex rounded-full border p-1"
            style={{ borderColor: "var(--line-strong)" }}
            role="tablist"
            aria-label={t.viewer.view}
          >
            {(Object.keys(VIEWS) as ViewId[]).map((id) => (
              <button
                key={id}
                type="button"
                role="tab"
                aria-selected={view === id}
                onClick={() => setView(id)}
                className={cn(
                  "relative min-h-[40px] rounded-full px-4 py-2.5 text-[12.5px] transition-colors duration-200 sm:min-h-0 sm:px-3.5 sm:py-1.5",
                  view === id ? "text-paper" : "text-ink-2 hover:text-ink",
                )}
              >
                {view === id ? (
                  <motion.span
                    layoutId="viewer-tab"
                    className="absolute inset-0 rounded-full bg-ink"
                    transition={{ type: "spring", stiffness: 380, damping: 34 }}
                  />
                ) : null}
                <span className="relative z-[2]">{t.viewer.views[id]}</span>
              </button>
            ))}
          </div>

          {/* finishes */}
          {onFinishChange ? (
            <div className="flex items-center gap-2.5">
              <Mono className="mr-1 text-ink-3">{t.common.finishLabel}</Mono>
              {FINISHES.map((f) => (
                <button
                  key={f.id}
                  type="button"
                  onClick={() => onFinishChange(f.id)}
                  aria-label={t.finishes[f.id].name}
                  aria-pressed={finishId === f.id}
                  title={t.finishes[f.id].name}
                  className={cn(
                    "grid h-11 w-11 place-items-center rounded-full transition-transform duration-200 hover:scale-110",
                    finishId === f.id && "ring-1 ring-ink ring-offset-2 ring-offset-[var(--color-paper)]",
                  )}
                >
                  <span
                    className="h-6 w-6 rounded-full border"
                    style={{ background: f.swatch, borderColor: "var(--line-strong)" }}
                  />
                </button>
              ))}
            </div>
          ) : (
            <Mono className="text-ink-3">{fmt(t.viewer.coverage, { coverage: t.models[modelId].coverage })}</Mono>
          )}
        </div>
      ) : null}
    </div>
  );
}
