"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import type { SceneState } from "@/three/engine";
import { cn } from "@/components/ui/cn";

type Kit = typeof import("@/three/engine");
export type StageDraw = (kit: Kit, dt: number, now: number, reduced: boolean) => SceneState | null;

/**
 * A window onto the shared 3D scene. The engine is loaded on the client
 * only; without WebGL the drawn SVG fallback takes the canvas's place.
 */
export function Stage({
  draw,
  label,
  fallback,
  className,
  night,
  children,
}: {
  draw: StageDraw;
  label: string;
  fallback?: ReactNode;
  className?: string;
  /** Dark ground while the scene is still loading. */
  night?: boolean;
  children?: ReactNode;
}) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const latest = useRef(draw);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    latest.current = draw;
  });

  useEffect(() => {
    let off: (() => void) | undefined;
    let gone = false;
    import("@/three/engine").then((kit) => {
      const el = canvas.current;
      if (gone || !el) return;
      const engine = kit.getEngine();
      if (!engine) return setFailed(true);
      off = engine.add(el, (dt, now) => latest.current(kit, dt, now, engine.reduced));
    }).catch(() => setFailed(true));
    return () => {
      gone = true;
      off?.();
    };
  }, []);

  return (
    <div className={cn("relative overflow-hidden", className)}>
      {failed ? (
        <div className="stage-fallback absolute inset-0 grid place-items-center p-4">{fallback}</div>
      ) : (
        <canvas ref={canvas} role="img" aria-label={label} className={cn("stage-canvas absolute inset-0 h-full w-full", night && "stage-night")} />
      )}
      {children}
    </div>
  );
}
