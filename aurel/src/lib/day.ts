const clamp = (v: number) => Math.min(1, Math.max(0, v));

/** Sun's way across the waking day: 0 rising, 1 set. 0 = 06:00, 1 = 23:00. */
export const sunPath = (hour: number) => (hour + 0.14) / 0.98;

/** How much of the light in the room is the sky's, 0–1. */
export function daylight(hour: number) {
  const u = sunPath(hour);
  if (u >= 1) return 0;
  const v = clamp(Math.sin(u * Math.PI) / 0.62);
  return v * v * (3 - 2 * v);
}
