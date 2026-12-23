import * as THREE from "three";
import { getBike, type BikeId } from "@/lib/bikes";
import { box, disc, gear, loft, Part, type P3, type R2 } from "./geo";
import type { Materials } from "./materials";

/* Outer radius and tyre width in metres. The catalogue's drawing units are
   scaled so the wheel comes out at its real size; the rest follows. */
const WHEEL: Record<BikeId, { r: number; w: number }> = {
  mtb: { r: 0.372, w: 0.061 },
  enduro: { r: 0.374, w: 0.063 },
  downhill: { r: 0.376, w: 0.065 },
  xc: { r: 0.368, w: 0.056 },
  gravel: { r: 0.35, w: 0.045 },
  road: { r: 0.338, w: 0.029 },
  ebike: { r: 0.374, w: 0.066 },
  bmx: { r: 0.255, w: 0.053 },
};

export interface BikeModel {
  group: THREE.Group;
  /** Radians of wheel rotation, positive rolls forward (+x). */
  roll(angle: number): void;
  steer(angle: number): void;
  wheelR: number;
  wheelbase: number;
}

/** Faces +x, drive side towards +z, contact patches on y = 0, centred on x. */
export function buildBike(id: BikeId, m: Materials): BikeModel {
  const b = getBike(id);
  const { r: R, w: W } = WHEEL[id];
  const k = R / b.wheelR;
  const drop = b.bar === "drop";
  const bmx = b.bar === "bmx";
  const wb = b.wheelbase * k;
  const rx = -wb / 2;
  const fx = wb / 2;
  const bbx = rx + wb * b.csRatio;
  const bby = b.bbY * k - (b.fullSus ? 0 : 0.03);
  const tanH = Math.tan((b.headAngle * Math.PI) / 180);
  const tanS = Math.tan((b.seatAngle * Math.PI) / 180);

  // steering axis: straight through the crown, axle offset ahead of it
  const rake = b.travel ? 0.046 : 0.047;
  const crownY = R + b.crownRise * k;
  const axis = (y: number) => fx - rake - (y - R) / tanH;
  const headLen = (drop ? 0.135 : bmx ? 0.11 : 0.118);
  const htY = crownY + headLen;
  const barY = b.barY * k;

  const seatY = b.seatY * k;
  const sx = (y: number) => bbx - 0.012 - (y - bby) / tanS;
  const sjY = seatY - (b.dropper ? 0.27 : bmx ? 0.1 : id === "downhill" ? 0.15 : 0.23);

  const frame = new Part();
  const front = new Part();
  const wheelR = new Part();
  const wheelF = new Part();
  const crank = new Part();

  /* ── wheels ─────────────────────────────────────────────────────── */
  const hubW = b.travel ? 0.05 : 0.044;
  const tr = W / 2;
  for (const [part, rear] of [[wheelR, true], [wheelF, false]] as const) {
    part.add(m.rubber, new THREE.TorusGeometry(R - tr - b.knob * k * 0.4, tr, 20, 96));
    if (b.knob > 0) knobs(part, m, R, tr, id);
    const rimR = R - W * (drop ? 0.92 : 0.9);
    const deep = id === "road" ? 0.042 : 0.022;
    const rw = tr * (drop ? 0.8 : 0.62);
    const prof = [
      [rimR, -rw], [rimR + 0.004, -rw * 1.05], [rimR + 0.004, -rw * 0.8], [rimR - 0.004, 0], [rimR + 0.004, rw * 0.8],
      [rimR + 0.004, rw * 1.05], [rimR, rw], [rimR - deep * 0.55, rw * 0.86], [rimR - deep, rw * 0.36], [rimR - deep, -rw * 0.36], [rimR - deep * 0.55, -rw * 0.86], [rimR, -rw],
    ].map(([a, z]) => new THREE.Vector2(a, z));
    part.add(m.alloy, new THREE.LatheGeometry(prof, 96).rotateX(Math.PI / 2));

    const flange = rear ? 0.029 : 0.024;
    const hz = rear ? [-0.034, 0.018] : [-0.024, 0.032];
    const n = drop ? 24 : 32;
    for (let i = 0; i < n; i++) {
      const side = i % 2;
      const lead = Math.floor(i / 2) % 2 ? 1 : -1;
      const a = (i / n) * Math.PI * 2;
      const h = a + lead * 1.05;
      part.add(m.dark, spoke([Math.cos(h) * flange, Math.sin(h) * flange, hz[side]], [Math.cos(a) * (rimR - deep + 0.002), Math.sin(a) * (rimR - deep + 0.002), 0], 0.0011));
      part.add(m.steel, spoke([Math.cos(a) * (rimR - deep - 0.012), Math.sin(a) * (rimR - deep - 0.012), hz[side] * 0.05], [Math.cos(a) * (rimR - deep + 0.001), Math.sin(a) * (rimR - deep + 0.001), 0], 0.002));
    }
    part.add(m.alloy,
      disc(0.014, hubW * 2, 0, 0, 0, 24),
      disc(flange + 0.004, 0.004, 0, 0, hz[0]), disc(flange + 0.004, 0.004, 0, 0, hz[1]),
      disc(0.021, 0.02, 0, 0, hz[0] * 0.6), disc(0.021, 0.02, 0, 0, hz[1] * 0.6));
    if (b.rotorR) part.add(m.steel, rotor(rear ? 0.09 : id === "road" || drop ? 0.08 : 0.1).translate(0, 0, -0.045));
    if (b.rotorR) part.add(m.dark, spider(rear ? 0.09 : drop ? 0.08 : 0.1).translate(0, 0, -0.045));
    part.add(m.dark, new THREE.CylinderGeometry(0.0028, 0.0028, 0.045, 8).translate(0, rimR - deep - 0.02, 0));
    if (!bmx) {
      for (const s of [1, -1]) {
        const rc = R - tr - b.knob * k * 0.4;
        const ring = new THREE.RingGeometry(rc - tr * 0.62, rc + tr * 0.1, 128, 4);
        const uv = ring.attributes.uv;
        const p = ring.attributes.position;
        for (let i = 0; i < p.count; i++) {
          const x = p.getX(i), y = p.getY(i);
          const rr = Math.hypot(x, y);
          uv.setXY(i, ((Math.atan2(y, x) / Math.PI / 2 + 1) % 1) * -s, (rr - (rc - tr * 0.62)) / (tr * 0.72));
          const q = Math.min(1, Math.abs(rr - rc) / tr);
          p.setZ(i, tr * Math.sqrt(1 - q * q) + 0.0009);
        }
        // the seam segment would otherwise sample the whole strip backwards
        ring.computeVertexNormals();
        if (s < 0) ring.rotateY(Math.PI);
        part.add(m.tyreText, fixSeam(ring));
      }
    }
  }
  if (b.cassetteR && !bmx) {
    const big = drop ? 0.066 : 0.103;
    const cogs = 11;
    for (let i = 0; i < cogs; i++) {
      const f = i / (cogs - 1);
      const r = 0.021 + (big - 0.021) * Math.pow(f, 1.25);
      wheelR.add(i > 8 ? m.dark : m.cog, gear(r, Math.round((r * Math.PI * 2) / 0.0127), 0.0019, Math.max(0.017, r * 0.42), r > 0.045 ? 6 : 0).translate(0, 0, 0.062 - f * 0.036));
    }
    wheelR.add(m.dark, disc(0.018, 0.04, 0, 0, 0.044));
  } else {
    wheelR.add(m.cog, gear(0.022, 11, 0.004, 0.012).translate(0, 0, 0.04));
  }

  /* ── main frame ─────────────────────────────────────────────────── */
  const pw = drop || bmx ? 2 : 2.7;
  const f = drop ? 0.82 : bmx ? 0.72 : 1;
  const headX0 = axis(crownY + 0.006), headX1 = axis(htY);
  const dtTop: P3 = [axis(crownY + headLen * 0.24) - 0.008, crownY + headLen * 0.24, 0];
  const dtMid: P3 = b.fullSus ? [bbx + 0.13, bby + 0.075, 0] : [bbx + (dtTop[0] - bbx) * 0.5, bby + (dtTop[1] - bby) * 0.5 - 0.004, 0];
  const dtPts: P3[] = [[bbx + 0.012, bby + 0.012, 0], dtMid, [bbx + (dtTop[0] - bbx) * 0.72, bby + (dtTop[1] - bby) * 0.71, 0], dtTop];
  const e = b.battery ? 1.5 : 1;
  const dtR: R2[] = [[0.036 * f * e, 0.036 * f], [0.035 * f * e, 0.031 * f], [0.034 * f * e, 0.03 * f], [0.037 * f * Math.min(e, 1.2), 0.026 * f]];
  frame.add(m.paint, loft(dtPts, dtR, { seg: 40, rad: 28, power: pw }));
  for (const s of [1, -1]) {
    const arc: [number, number] = s > 0 ? [Math.PI / 2 - 0.62, Math.PI / 2 + 0.62] : [-Math.PI / 2 - 0.62, -Math.PI / 2 + 0.62];
    const g = loft(dtPts.slice(1), dtR.slice(1).map((r) => (r as [number, number]).map((v) => v + 0.0009) as [number, number]), { seg: 30, rad: 10, power: pw, arc, caps: false });
    frame.add(m.decal, decalUV(g, s < 0));
  }

  const ttEnd: P3 = [axis(htY - 0.03) - 0.006, htY - 0.032, 0];
  const ttStart: P3 = [sx(sjY - 0.035) + 0.004, sjY - 0.035, 0];
  const lift = drop ? 0 : -0.014;
  frame.add(m.paint, loft([ttStart, [(ttStart[0] + ttEnd[0]) / 2, (ttStart[1] + ttEnd[1]) / 2 + lift, 0], ttEnd],
    [[0.019 * f, 0.017 * f], [0.02 * f, 0.022 * f], [0.027 * f, 0.022 * f]], { seg: 30, rad: 24, power: pw }));
  frame.add(m.paint, loft([[bbx - 0.004, bby, 0], [sx(bby + (sjY - bby) * 0.4), bby + (sjY - bby) * 0.4, 0], [sx(sjY), sjY, 0]],
    [[0.03 * f, 0.034 * f], [0.02, 0.02], [0.019, 0.019]], { seg: 24, rad: 22 }));
  frame.add(m.paint, loft([[headX0, crownY + 0.006, 0], [axis(crownY + headLen / 2), crownY + headLen / 2, 0], [headX1, htY, 0]],
    [[0.031 * f, 0.031 * f], [0.026 * f, 0.025 * f], [0.028 * f, 0.028 * f]], { seg: 14, rad: 26 }));
  frame.add(m.dark, loft([[axis(htY), htY, 0], [axis(htY + 0.012), htY + 0.012, 0]], [0.026 * f, 0.021], { seg: 3, rad: 24 }));
  frame.add(m.paint, disc(0.027, 0.078, bbx, bby, 0, 32));
  frame.add(m.alloy, disc(0.024, 0.088, bbx, bby, 0, 32));
  frame.add(m.dark, disc(0.022, 0.018, 0, 0, 0, 24).rotateX(Math.PI / 2 - 0.0001).rotateZ(Math.atan(1 / tanS)).translate(sx(sjY), sjY, 0));
  if (b.battery) {
    frame.add(m.dark, disc(0.075, 0.1, bbx + 0.022, bby + 0.03, 0, 40), disc(0.055, 0.118, bbx + 0.022, bby + 0.03, 0, 40));
    frame.add(m.hivis, box(0.03, 0.004, 0.012, (ttStart[0] + ttEnd[0]) / 2, (ttStart[1] + ttEnd[1]) / 2 + 0.012, 0, 0.2));
  }
  // bottle bosses / cage on the bikes that carry one
  if (!b.fullSus && !bmx) {
    const bx = bbx + (dtTop[0] - bbx) * 0.42, by = bby + (dtTop[1] - bby) * 0.42, a = Math.atan2(dtTop[1] - bby, dtTop[0] - bbx);
    const g = new THREE.CylinderGeometry(0.036, 0.036, 0.15, 28).rotateZ(a - Math.PI / 2).translate(bx - Math.sin(a) * 0.072, by + Math.cos(a) * 0.072, 0);
    frame.add(m.grip, g, new THREE.CylinderGeometry(0.022, 0.034, 0.035, 24).rotateZ(a - Math.PI / 2).translate(bx - Math.sin(a) * 0.072 + Math.cos(a) * 0.092, by + Math.cos(a) * 0.072 + Math.sin(a) * 0.092, 0));
    frame.add(m.hivis, new THREE.CylinderGeometry(0.0365, 0.0365, 0.018, 28).rotateZ(a - Math.PI / 2).translate(bx - Math.sin(a) * 0.072 + Math.cos(a) * 0.05, by + Math.cos(a) * 0.072 + Math.sin(a) * 0.05, 0));
  }

  /* ── rear end ───────────────────────────────────────────────────── */
  const axleZ = b.travel ? 0.07 : 0.062;
  const tz = tr + 0.013;
  if (b.fullSus) {
    const pv: P3 = [bbx + 0.014, bby + 0.062, 0];
    const rk: P3 = [sx(sjY - 0.13) + 0.004, sjY - 0.13, 0];
    const rkS: P3 = [rk[0] + 0.078, rk[1] + 0.006, 0];
    const rkB: P3 = [rk[0] - 0.055, rk[1] + 0.024, 0];
    const shLow: P3 = [bbx + 0.128, bby + 0.115, 0];
    frame.add(m.paint, loft([[pv[0] - 0.01, pv[1], 0], [bbx - 0.055, bby + 0.052, 0]], [[0.026, 0.036], [0.022, 0.05]], { seg: 8, rad: 20, power: 3 }));
    for (const s of [1, -1]) {
      frame.add(m.paint, loft([[bbx - 0.04, bby + 0.05, s * 0.034], [bbx - 0.13, bby + 0.035, s * tz], [rx + 0.13, R + 0.0, s * (axleZ - 0.008)], [rx + 0.01, R - 0.002, s * axleZ]],
        [[0.021, 0.011], [0.018, 0.0095], [0.0145, 0.009], [0.018, 0.008]], { seg: 26, rad: 16, power: 2.6 }));
      frame.add(m.paint, loft([[rx + 0.008, R + 0.012, s * axleZ], [rx + 0.07, R + 0.085, s * (axleZ - 0.004)], [rkB[0] - 0.09, rkB[1] - 0.09, s * (tz + 0.008)], [rkB[0], rkB[1], s * 0.036]],
        [[0.014, 0.008], [0.011, 0.008], [0.0105, 0.0085], [0.014, 0.008]], { seg: 28, rad: 14, power: 2.4 }));
      // rocker link plate
      frame.add(m.alloy, loft([[rkB[0], rkB[1], s * 0.03], [rk[0], rk[1], s * 0.031], [rkS[0], rkS[1], s * 0.024]], [[0.012, 0.005], [0.023, 0.006], [0.012, 0.005]], { seg: 18, rad: 14, power: 3 }));
      for (const q of [rkB, rk, rkS, pv]) frame.add(m.steel, disc(0.0068, 0.004, q[0], q[1], s * (q === pv ? 0.04 : 0.038), 18));
      frame.add(m.steel, disc(0.0095, 0.006, rx, R, s * (axleZ + 0.009), 20));
    }
    // shock: body, shaft, reservoir
    const dir = new THREE.Vector3(shLow[0] - rkS[0], shLow[1] - rkS[1], 0);
    const L = dir.length();
    dir.normalize();
    const on = (t: number, off = 0): P3 => [rkS[0] + dir.x * L * t - dir.y * off, rkS[1] + dir.y * L * t + dir.x * off, 0];
    const coil = id === "downhill";
    frame.add(m.dark, loft([on(0.02), on(0.52)], [0.019, 0.0235], { seg: 6, rad: 24 }), loft([on(0.88), on(1)], [0.016, 0.012], { seg: 3, rad: 20 }));
    frame.add(coil ? m.steel : m.stanchion, loft([on(0.5), on(0.92)], 0.0105, { seg: 4, rad: 20 }));
    frame.add(m.dark, loft([on(0.05, 0.043), on(0.6, 0.043)], [0.0165, 0.0165], { seg: 4, rad: 20 }), loft([on(0.1, 0), on(0.1, 0.045)], 0.012, { seg: 3, rad: 14 }));
    frame.add(m.hivis, loft([on(0.14, 0.043), on(0.18, 0.043)], 0.0169, { seg: 1, rad: 20 }));
    if (coil) {
      const turns: P3[] = [];
      for (let i = 0; i <= 84; i++) {
        const a = (i / 12) * Math.PI * 2;
        const c = on(0.3 + (i / 84) * 0.6);
        turns.push([c[0] - dir.y * Math.cos(a) * 0.028, c[1] + dir.x * Math.cos(a) * 0.028, Math.sin(a) * 0.028]);
      }
      frame.add(m.hivis, loft(turns, 0.0046, { seg: 260, rad: 8 }));
    }
  } else {
    const top: P3 = [sx(sjY - 0.05) - 0.006, sjY - (drop ? 0.075 : 0.045), 0];
    for (const s of [1, -1]) {
      frame.add(m.paint, loft([[bbx - 0.012, bby - 0.002, s * 0.03], [bbx - 0.1, bby + (R - bby) * 0.2, s * tz], [rx + 0.1, R - 0.004, s * (axleZ - 0.007)], [rx, R, s * axleZ]],
        [[0.018 * f, 0.011], [0.013 * f, 0.0085], [0.011 * f, 0.008], [0.015, 0.0065]], { seg: 24, rad: 14 }));
      frame.add(m.paint, loft([[rx + 0.004, R + 0.012, s * axleZ], [rx + (top[0] - rx) * 0.5, R + (top[1] - R) * 0.53, s * (tz + 0.006)], [top[0] - 0.028, top[1] - 0.034, s * 0.025], [top[0] + 0.008, top[1], s * 0.012]],
        [[0.01, 0.0065], [0.0085, 0.007], [0.009, 0.008], [0.011, 0.009]], { seg: 24, rad: 12 }));
      frame.add(m.steel, disc(0.0085, 0.006, rx, R, s * (axleZ + 0.007), 18));
    }
  }
  if (b.rotorR) {
    const cx = rx + 0.055, cy = R + 0.066;
    frame.add(m.dark, new THREE.CapsuleGeometry(0.0125, 0.034, 6, 14).rotateZ(0.7).translate(cx, cy, -0.052), box(0.03, 0.018, 0.03, cx + 0.002, cy, -0.05, 0.7));
  }

  /* ── seat ───────────────────────────────────────────────────────── */
  const postTop = seatY - 0.045;
  if (b.dropper) {
    frame.add(m.dark, loft([[sx(sjY), sjY, 0], [sx(sjY + 0.05), sjY + 0.05, 0]], [0.0165, 0.0165], { seg: 2, rad: 22 }));
    frame.add(m.dark, loft([[sx(sjY + 0.042), sjY + 0.042, 0], [sx(sjY + 0.055), sjY + 0.055, 0]], 0.019, { seg: 1, rad: 22 }));
    frame.add(m.stanchion, loft([[sx(sjY + 0.05), sjY + 0.05, 0], [sx(postTop), postTop, 0]], 0.0139, { seg: 3, rad: 24 }));
  } else {
    frame.add(m.dark, loft([[sx(sjY), sjY, 0], [sx(postTop), postTop, 0]], drop ? [[0.017, 0.012], [0.015, 0.011]] : 0.0136, { seg: 3, rad: 24 }));
  }
  const cx = sx(postTop);
  frame.add(m.alloy, box(0.036, 0.018, 0.038, cx, postTop + 0.005, 0));
  for (const s of [1, -1]) {
    frame.add(m.steel, loft([[cx - 0.085, seatY - 0.018, s * 0.022], [cx - 0.045, postTop + 0.009, s * 0.022], [cx + 0.05, postTop + 0.009, s * 0.022], [cx + 0.12, seatY - 0.02, s * 0.008]], 0.0035, { seg: 24, rad: 8 }));
  }
  frame.add(m.grip, saddle(cx, seatY, drop ? 0.255 : 0.268));

  /* ── cranks and chain ───────────────────────────────────────────── */
  const ringR = drop ? 0.095 : bmx ? 0.052 : 0.067;
  const crankL = bmx ? 0.175 : 0.17;
  crank.add(m.cog, gear(ringR, Math.round((ringR * Math.PI * 2) / 0.0127), 0.0036, ringR * 0.36, 4).translate(0, 0, 0.05));
  if (drop) crank.add(m.dark, gear(ringR * 0.74, 34, 0.003, ringR * 0.42, 4).translate(0, 0, 0.043));
  crank.add(m.steel, disc(0.0115, 0.165, 0, 0, 0, 24));
  const down = -0.42;
  for (const s of [1, -1]) {
    const a = down + (s < 0 ? Math.PI : 0);
    const ux = Math.cos(a), uy = Math.sin(a);
    crank.add(m.alloy, loft([[ux * -0.012, uy * -0.012, s * 0.064], [ux * 0.05, uy * 0.05, s * 0.068], [ux * (crankL - 0.02), uy * (crankL - 0.02), s * 0.078], [ux * (crankL + 0.008), uy * (crankL + 0.008), s * 0.079]],
      [[0.021, 0.0085], [0.0145, 0.0085], [0.0125, 0.0075], [0.0135, 0.007]], { seg: 22, rad: 16, power: 3 }));
    crank.add(m.steel, disc(0.0105, 0.004, 0, 0, s * 0.0745, 20));
    const px = ux * crankL, py = uy * crankL;
    crank.add(m.steel, disc(0.0052, 0.1, px, py, s * 0.13, 14));
    if (drop) {
      crank.add(m.dark, new THREE.CapsuleGeometry(0.014, 0.06, 6, 14).rotateZ(Math.PI / 2).scale(1, 0.6, 2.2).translate(px, py, s * 0.128));
    } else {
      crank.add(m.dark, box(0.104, 0.013, 0.012, px, py, s * 0.092), box(0.104, 0.013, 0.012, px, py, s * 0.186), box(0.014, 0.014, 0.1, px - 0.046, py, s * 0.139), box(0.014, 0.014, 0.1, px + 0.046, py, s * 0.139), box(0.026, 0.017, 0.092, px, py, s * 0.139));
      for (const ox of [-0.046, 0, 0.046]) for (const oz of [0.1, 0.139, 0.178]) crank.add(m.steel, new THREE.CylinderGeometry(0.0016, 0.0016, 0.024, 6).translate(px + ox, py, s * oz));
    }
  }

  const cogR = bmx ? 0.022 : drop ? 0.034 : 0.044;
  const cz = 0.05;
  const jU: P3 = [rx + 0.016, R - (drop ? 0.088 : 0.13), cz];
  const jL: P3 = [rx + 0.042, R - (drop ? 0.145 : 0.205), cz];
  if (!bmx) {
    frame.add(m.dark,
      loft([[rx - 0.004, R - 0.004, axleZ + 0.004], [rx - 0.028, R - 0.045, axleZ + 0.012], [jU[0] - 0.004, jU[1] + 0.03, 0.072]], [[0.012, 0.007], [0.015, 0.009], [0.014, 0.012]], { seg: 14, rad: 14, power: 2.8 }),
      loft([[jU[0] - 0.012, jU[1] + 0.034, 0.066], [jU[0], jU[1] + 0.004, 0.066]], [[0.018, 0.016], [0.015, 0.009]], { seg: 8, rad: 16, power: 3 }));
    for (const z of [cz - 0.009, cz + 0.009]) frame.add(z > cz ? m.alloy : m.dark, loft([jU, jL].map(([x, y]) => [x, y, z] as P3), [[0.014, 0.0018], [0.013, 0.0018]], { seg: 8, rad: 14, power: 3 }));
    for (const j of [jU, jL]) {
      frame.add(m.dark, gear(0.0205, 12, 0.005, 0.005).translate(...j));
      frame.add(m.steel, disc(0.0055, 0.022, j[0], j[1], cz, 14));
    }
  }
  const chain = buildChain(m, [bbx, bby], ringR, [rx, R], cogR, bmx ? null : [jU, jL], cz);

  /* ── fork and cockpit (everything that steers) ──────────────────── */
  const q0 = crownY - 0.004;
  if (b.travel) {
    const fz = tr + 0.036;
    const st = id === "downhill" ? m.gold : m.stanchion;
    const legTop = b.dualCrown ? htY + 0.02 : crownY - 0.012;
    // legs run parallel to the steering axis, `lead` ahead of it
    const lead = 0.018;
    const leg = (y: number) => axis(y) + lead;
    const slide = R + (crownY - R) * 0.52;
    for (const s of [1, -1]) {
      front.add(st, loft([[leg(slide - 0.03), slide - 0.03, s * fz], [leg(legTop), legTop, s * fz]], 0.0182, { seg: 3, rad: 26 }));
      front.add(m.dark, loft([[leg(slide + 0.012), slide + 0.012, s * fz], [leg(slide), slide, s * fz], [leg(R + 0.12), R + 0.12, s * fz], [leg(R + 0.03) + 0.012, R + 0.028, s * fz], [fx, R - 0.018, s * (fz - 0.006)]],
        [[0.0235, 0.0235], [0.0245, 0.0245], [0.021, 0.0205], [0.019, 0.018], [0.017, 0.013]], { seg: 34, rad: 24 }));
      front.add(m.steel, loft([[leg(slide + 0.01), slide + 0.01, s * fz], [leg(slide + 0.017), slide + 0.017, s * fz]], 0.0215, { seg: 1, rad: 24 }));
      front.add(m.steel, disc(0.0085, 0.01, fx, R, s * (fz + 0.008), 20));
      if (b.dualCrown) front.add(m.alloy, loft([[leg(legTop + 0.004), legTop + 0.004, s * fz], [leg(legTop + 0.014), legTop + 0.014, s * fz]], 0.0185, { seg: 1, rad: 22 }));
    }
    front.add(m.hivis, loft([[leg(legTop + 0.004), legTop + 0.004, fz], [leg(legTop + 0.012), legTop + 0.012, fz]], b.dualCrown ? 0.0192 : 0.014, { seg: 1, rad: 22 }));
    const crowns = b.dualCrown ? [crownY - 0.01, htY + 0.004] : [crownY - 0.006];
    for (const y of crowns) front.add(m.alloy, loft([[leg(y), y, -fz], [axis(y) + 0.002, y + 0.004, -0.022], [axis(y) + 0.002, y + 0.004, 0.022], [leg(y), y, fz]], [[0.026, 0.019], [0.031, 0.021], [0.031, 0.021], [0.026, 0.019]], { seg: 20, rad: 18, power: 2.6 }));
    // arch over the tyre
    front.add(m.dark, loft([[leg(slide) + 0.012, slide - 0.012, -fz], [leg(slide) + 0.016, R + R + 0.022, -fz * 0.62], [leg(slide) + 0.016, R + R + 0.036, 0], [leg(slide) + 0.016, R + R + 0.022, fz * 0.62], [leg(slide) + 0.012, slide - 0.012, fz]], [[0.012, 0.012], [0.011, 0.015], [0.01, 0.016], [0.011, 0.015], [0.012, 0.012]], { seg: 40, rad: 14 }));
    front.add(m.dark, new THREE.CapsuleGeometry(0.013, 0.04, 6, 14).rotateZ(-0.25).translate(leg(R + 0.085) - 0.036, R + 0.082, -0.053), box(0.034, 0.018, 0.032, leg(R + 0.085) - 0.03, R + 0.082, -0.054));
  } else {
    const fz = tr + 0.021;
    for (const s of [1, -1]) {
      front.add(m.paint, loft([[axis(q0), q0, s * 0.017], [axis(crownY - 0.045) + 0.002, crownY - 0.045, s * fz], [axis(R + (crownY - R) * 0.4) + 0.01, R + (crownY - R) * 0.4, s * (fz + 0.008)], [fx, R, s * (hubW + 0.006)]],
        [[0.021, 0.016], [0.021, 0.011], [0.016, 0.009], [0.012, 0.0065]], { seg: 28, rad: 16, power: 2.2 }));
      front.add(m.steel, disc(0.0075, 0.008, fx, R, s * (hubW + 0.012), 18));
    }
    if (b.rotorR) front.add(m.dark, new THREE.CapsuleGeometry(0.011, 0.034, 6, 12).rotateZ(-0.2).translate(fx - 0.052, R + 0.066, -0.05));
  }
  const clampY = Math.max(htY + 0.03, barY - 0.012);
  front.add(m.dark, loft([[axis(htY + 0.004), htY + 0.004, 0], [axis(clampY + 0.022), clampY + 0.022, 0]], 0.0165, { seg: 3, rad: 22 }));
  front.add(m.alloy, loft([[axis(clampY + 0.022), clampY + 0.022, 0], [axis(clampY + 0.028), clampY + 0.028, 0]], [0.018, 0.015], { seg: 1, rad: 22 }));
  const stem = drop ? 0.1 : 0.045;
  const bx = axis(clampY) + stem;
  front.add(m.alloy, loft([[axis(clampY) - 0.012, clampY, 0], [axis(clampY) + stem * 0.5, clampY + 0.001, 0], [bx, clampY + 0.002, 0]], [[0.021, 0.021], [0.016, 0.018], [0.02, 0.026]], { seg: 14, rad: 20, power: 2.8 }));
  front.add(m.alloy, disc(0.0215, 0.05, bx, clampY + 0.002, 0, 26));
  const y0 = clampY + 0.002;
  if (drop) cockpitDrop(front, m, bx, y0);
  else cockpitFlat(front, m, bx, y0, id);
  // hoses, with the slack a real one needs to steer
  if (!bmx) {
    const hz = drop ? 0.17 : 0.24;
    front.add(m.grip,
      loft([[bx + 0.02, y0 + 0.004, -hz], [bx + 0.085, y0 - 0.02, -0.1], [bx + 0.055, y0 - 0.12, -0.05], [axis(crownY) + 0.052, crownY - 0.02, -tr - 0.03], [fx - 0.048, R + 0.17, -tr - 0.05], [fx - 0.045, R + 0.105, -0.055]], 0.0024, { seg: 60, rad: 8 }),
      loft([[bx + 0.02, y0 + 0.004, hz], [bx + 0.09, y0 - 0.03, 0.1], [bx + 0.05, y0 - 0.12, 0.045], [axis(htY - 0.05) + 0.012, htY - 0.06, 0.03]], 0.0024, { seg: 44, rad: 8 }),
      loft([[bx + 0.02, y0 + 0.004, hz - 0.03], [bx + 0.075, y0 - 0.045, 0.06], [bx + 0.045, y0 - 0.13, 0.03], [axis(htY - 0.06) + 0.01, htY - 0.07, 0.026]], 0.0022, { seg: 44, rad: 8 }));
  }

  /* ── assembly ───────────────────────────────────────────────────── */
  const group = new THREE.Group();
  const lowMud = (x: number, y: number) => {
    const nearRear = Math.max(0, 1 - Math.abs(Math.hypot(x - rx, y - R) - R) / 0.24);
    const under = Math.max(0, 1 - Math.abs(y - (bby + (x - bbx) * 1.1)) / 0.13) * (x > bbx - 0.03 ? 1 : 0);
    return Math.min(1, Math.max(0.95 - y * 0.98, nearRear * 0.62, under * 0.66));
  };
  group.add(frame.build(lowMud), chain.mesh);

  const wheelMud = (x: number, y: number) => {
    const r = Math.hypot(x, y) / R;
    return r > 0.8 ? 0.86 : r > 0.68 ? 0.66 : 0.4 - r * 0.1;
  };
  const rearW = wheelR.build(wheelMud);
  rearW.position.set(rx, R, 0);
  const cr = crank.build(() => 0.44);
  cr.position.set(bbx, bby, 0);
  group.add(rearW, cr);

  const steerG = new THREE.Group();
  steerG.add(front.build(lowMud));
  const frontW = wheelF.build(wheelMud);
  frontW.position.set(fx, R, 0);
  steerG.add(frontW);
  group.add(steerG);
  const pivot = new THREE.Vector3(axis(crownY), crownY, 0);
  const steerAxis = new THREE.Vector3(axis(htY) - axis(crownY), headLen, 0).normalize();
  const tmp = new THREE.Vector3();

  return {
    group,
    wheelR: R,
    wheelbase: wb,
    roll(a) {
      rearW.rotation.z = -a;
      frontW.rotation.z = -a;
      const c = a * (cogR / ringR);
      cr.rotation.z = -c;
      chain.advance(c * ringR);
    },
    steer(a) {
      steerG.quaternion.setFromAxisAngle(steerAxis, a);
      steerG.position.copy(pivot).sub(tmp.copy(pivot).applyQuaternion(steerG.quaternion));
    },
  };
}

/* ── parts ──────────────────────────────────────────────────────────── */

function spoke(a: P3, b: P3, r: number) {
  const A = new THREE.Vector3(...a), B = new THREE.Vector3(...b);
  const d = B.clone().sub(A);
  return new THREE.CylinderGeometry(r, r, d.length(), 6, 1, true)
    .applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize()))
    .translate((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2);
}

/** Tread as blocks, because that is where the mud lives. */
function knobs(part: Part, m: Materials, R: number, tr: number, id: BikeId) {
  const fine = id === "gravel" || id === "bmx" || id === "xc";
  const n = id === "gravel" ? 110 : id === "bmx" ? 60 : id === "xc" ? 92 : 64;
  const h = id === "gravel" ? 0.0028 : id === "xc" ? 0.0036 : id === "downhill" ? 0.0076 : 0.0062;
  const pitch = (Math.PI * 2 * R) / n;
  const rc = R - tr - 0.003;
  const block = (a: number, tilt: number, len: number, wid: number, hh: number) => {
    const g = new THREE.BoxGeometry(wid, hh * 2, len);
    // chamfer: pull the top face in so edges catch the light
    const p = g.attributes.position;
    for (let i = 0; i < p.count; i++) if (p.getY(i) > 0) p.setXYZ(i, p.getX(i) * 0.8, p.getY(i), p.getZ(i) * 0.86);
    g.computeVertexNormals();
    return g.translate(0, tr + hh * 0.35, 0).rotateX(tilt).translate(0, rc, 0).rotateZ(-a);
  };
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2;
    const odd = i % 2;
    if (odd) part.add(m.rubber, block(a, 0.2, tr * 0.42, pitch * 0.56, h), block(a, -0.2, tr * 0.42, pitch * 0.56, h));
    else part.add(m.rubber, block(a, fine ? 0.42 : 0.44, tr * 0.36, pitch * 0.46, h), block(a, fine ? -0.42 : -0.44, tr * 0.36, pitch * 0.46, h));
    const s = odd ? 0.93 : 0.86;
    part.add(m.rubber, block(a, s, tr * 0.44, pitch * 0.64, h * 1.12), block(a, -s, tr * 0.44, pitch * 0.64, h * 1.12));
  }
}

function rotor(r: number) {
  const s = new THREE.Shape();
  const n = 120;
  for (let i = 0; i <= n; i++) {
    const a = (i / n) * Math.PI * 2;
    const rr = r + Math.sin(a * 20) * 0.0011;
    if (i) s.lineTo(Math.cos(a) * rr, Math.sin(a) * rr);
    else s.moveTo(rr, 0);
  }
  const inner = new THREE.Path();
  inner.absarc(0, 0, r - 0.0165, 0, Math.PI * 2, true);
  s.holes.push(inner);
  for (let i = 0; i < 40; i++) {
    const a = (i / 40) * Math.PI * 2 + (i % 2) * 0.03;
    const p = new THREE.Path();
    const rr = r - 0.0055 - (i % 2) * 0.0055;
    p.absellipse(Math.cos(a) * rr, Math.sin(a) * rr, 0.0032, 0.0017, 0, Math.PI * 2, true, a + 0.9);
    s.holes.push(p);
  }
  return new THREE.ExtrudeGeometry(s, { depth: 0.0018, bevelEnabled: false, curveSegments: 6 });
}

function spider(r: number) {
  const arms: THREE.BufferGeometry[] = [];
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2;
    arms.push(loft([[Math.cos(a - 0.5) * 0.02, Math.sin(a - 0.5) * 0.02, 0.001], [Math.cos(a) * (r - 0.014), Math.sin(a) * (r - 0.014), 0.001]], [[0.006, 0.0016], [0.0035, 0.0016]], { seg: 4, rad: 8 }));
  }
  // merged by hand: Part.add takes a list but callers here want one geometry
  const total = arms.map((g) => g.toNonIndexed());
  const len = total.reduce((s, g) => s + g.attributes.position.count, 0);
  const out = new THREE.BufferGeometry();
  for (const [name, size] of [["position", 3], ["normal", 3], ["uv", 2]] as const) {
    const arr = new Float32Array(len * size);
    let o = 0;
    for (const g of total) {
      arr.set(g.attributes[name].array as Float32Array, o);
      o += g.attributes[name].array.length;
    }
    out.setAttribute(name, new THREE.BufferAttribute(arr, size));
  }
  return out;
}

function saddle(x: number, y: number, len: number) {
  const g = loft(
    [[x - len * 0.46, y - 0.004, 0], [x - len * 0.36, y + 0.004, 0], [x - len * 0.12, y - 0.004, 0], [x + len * 0.2, y - 0.004, 0], [x + len * 0.46, y - 0.008, 0], [x + len * 0.54, y - 0.016, 0]],
    [[0.008, 0.045], [0.017, 0.07], [0.017, 0.056], [0.015, 0.026], [0.013, 0.019], [0.006, 0.01]], { seg: 44, rad: 30, power: 2.3 });
  // a saddle is a shell: drop the wings, flatten the belly
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const z = p.getZ(i);
    p.setY(i, p.getY(i) - Math.pow(Math.abs(z) / 0.07, 2.2) * 0.02);
  }
  g.computeVertexNormals();
  return g;
}

function cockpitFlat(f: Part, m: Materials, x: number, y: number, id: BikeId) {
  const bmx = id === "bmx";
  const half = bmx ? 0.36 : id === "xc" ? 0.365 : id === "downhill" ? 0.4 : 0.39;
  const rise = bmx ? 0.21 : id === "xc" ? 0.004 : 0.03;
  const back = 0.028;
  for (const s of [1, -1]) {
    const pts: P3[] = bmx
      ? [[x, y, 0], [x, y, s * 0.06], [x - 0.004, y + rise * 0.55, s * 0.14], [x - 0.01, y + rise, s * 0.2], [x - 0.03, y + rise + 0.004, s * half]]
      : [[x, y, 0], [x, y, s * 0.045], [x - 0.004, y + rise * 0.8, s * 0.13], [x - 0.012, y + rise, s * 0.2], [x - back - 0.02, y + rise + 0.006, s * half]];
    f.add(m.dark, loft(pts, bmx ? 0.0112 : [0.0172, 0.0165, 0.0135, 0.0112, 0.0112], { seg: 44, rad: 18 }));
    const gx = (z: number) => x - 0.012 - (back + 0.008) * ((z - 0.2) / (half - 0.2));
    const yy = y + rise + 0.005;
    f.add(m.grip, loft([[gx(half - 0.135), yy, s * (half - 0.135)], [gx(half), yy + 0.001, s * half]], 0.0155, { seg: 4, rad: 24 }));
    for (let i = 0; i < 15; i++) {
      const z = half - 0.126 + i * 0.0085;
      f.add(m.grip, new THREE.TorusGeometry(0.0156, 0.0017, 6, 22).translate(gx(z), yy, s * z));
    }
    f.add(m.alloy, new THREE.CylinderGeometry(0.0175, 0.0175, 0.009, 22).rotateX(Math.PI / 2).translate(gx(half - 0.137), yy, s * (half - 0.137)), new THREE.CylinderGeometry(0.0165, 0.0165, 0.006, 22).rotateX(Math.PI / 2).translate(gx(half), yy, s * half));
    if (bmx) continue;
    const lz = half - 0.175;
    const lx = gx(lz);
    f.add(m.dark, new THREE.CapsuleGeometry(0.0105, 0.045, 6, 14).rotateX(Math.PI / 2).translate(lx + 0.03, yy - 0.012, s * (lz - 0.022)), new THREE.CylinderGeometry(0.0155, 0.0155, 0.012, 20).rotateX(Math.PI / 2).translate(lx, yy, s * lz));
    f.add(m.alloy, loft([[lx + 0.032, yy - 0.014, s * (lz - 0.004)], [lx + 0.052, yy - 0.022, s * (lz + 0.03)], [lx + 0.046, yy - 0.026, s * (lz + 0.078)], [lx + 0.054, yy - 0.026, s * (lz + 0.1)]], [[0.0055, 0.007], [0.005, 0.006], [0.005, 0.005], [0.0055, 0.005]], { seg: 20, rad: 10 }));
    if (s > 0) f.add(m.dark, new THREE.CapsuleGeometry(0.013, 0.02, 6, 12).rotateX(Math.PI / 2).translate(lx + 0.004, yy - 0.03, s * (lz - 0.02)));
  }
  if (bmx) f.add(m.dark, loft([[x - 0.004, y + rise * 0.6, -0.147], [x - 0.004, y + rise * 0.6, 0.147]], 0.008, { seg: 2, rad: 14 }));
  if (id === "enduro" || id === "downhill" || id === "ebike") f.add(m.dark, box(0.004, 0.06, 0.09, x + 0.062, y - 0.015, 0, -0.25));
}

function cockpitDrop(f: Part, m: Materials, x: number, y: number) {
  const half = 0.205;
  for (const s of [1, -1]) {
    f.add(m.dark, loft([[x, y, 0], [x, y, s * 0.05], [x - 0.004, y + 0.002, s * (half - 0.05)], [x + 0.012, y, s * (half - 0.008)], [x + 0.045, y - 0.004, s * half]], [0.0158, 0.0155, 0.0125, 0.0125, 0.0125], { seg: 34, rad: 18 }));
    f.add(m.grip, loft([[x + 0.03, y - 0.002, s * half], [x + 0.076, y - 0.018, s * (half + 0.003)], [x + 0.093, y - 0.062, s * (half + 0.007)], [x + 0.066, y - 0.108, s * (half + 0.011)], [x + 0.018, y - 0.126, s * (half + 0.013)], [x - 0.045, y - 0.128, s * (half + 0.015)]], 0.0148, { seg: 50, rad: 18 }));
    f.add(m.grip, loft([[x + 0.05, y + 0.004, s * half], [x + 0.095, y + 0.013, s * (half + 0.002)], [x + 0.126, y + 0.036, s * (half + 0.002)], [x + 0.134, y + 0.054, s * (half + 0.002)]], [[0.019, 0.016], [0.02, 0.016], [0.017, 0.014], [0.009, 0.01]], { seg: 24, rad: 18 }));
    f.add(m.alloy, loft([[x + 0.13, y + 0.018, s * (half + 0.002)], [x + 0.138, y - 0.03, s * (half + 0.006)], [x + 0.124, y - 0.085, s * (half + 0.014)], [x + 0.13, y - 0.112, s * (half + 0.018)]], [[0.006, 0.01], [0.005, 0.0095], [0.0045, 0.0085], [0.004, 0.006]], { seg: 22, rad: 12 }));
  }
}

function decalUV(g: THREE.BufferGeometry, mirror: boolean) {
  const uv = g.attributes.uv;
  for (let i = 0; i < uv.count; i++) {
    const u = 0.04 + uv.getX(i) * 0.92, v = uv.getY(i);
    uv.setXY(i, mirror ? 1 - u : u, mirror ? v : 1 - v);
  }
  return g;
}

/** Triangles that straddle u = 0 / 1 get the far vertices shifted by one. */
function fixSeam(g: THREE.BufferGeometry) {
  const f = g.index ? g.toNonIndexed() : g;
  const uv = f.attributes.uv;
  for (let i = 0; i < uv.count; i += 3) {
    const u = [uv.getX(i), uv.getX(i + 1), uv.getX(i + 2)];
    if (Math.max(...u) - Math.min(...u) > 0.5) {
      const hi = Math.max(...u);
      for (let j = 0; j < 3; j++) if (hi - u[j] > 0.5) uv.setX(i + j, u[j] + 1);
    }
  }
  return f;
}

function buildChain(m: Materials, ring: [number, number], r1: number, cog: [number, number], r2: number, jockeys: [P3, P3] | null, z: number) {
  const pts: THREE.Vector3[] = [];
  const arc = (c: [number, number] | P3, r: number, from: number, to: number, n: number) => {
    for (let i = 0; i <= n; i++) {
      const a = ((from + ((to - from) * i) / n) * Math.PI) / 180;
      pts.push(new THREE.Vector3(c[0] + Math.cos(a) * r, c[1] + Math.sin(a) * r, z));
    }
  };
  arc(ring, r1, 98, -98, 16);
  if (jockeys) {
    arc(jockeys[1], 0.021, -100, -215, 6);
    arc(jockeys[0], 0.021, -38, 28, 5);
    arc(cog, r2, -62, -262, 12);
  } else {
    arc(cog, r2, -92, -268, 12);
  }
  const curve = new THREE.CatmullRomCurve3(pts, true, "centripetal");
  curve.arcLengthDivisions = 600;
  const len = curve.getLength();
  const count = Math.round(len / 0.0127 / 2) * 2;

  const link = new Part();
  const plate = () => new THREE.CapsuleGeometry(0.0042, 0.0118, 4, 8).rotateZ(Math.PI / 2).scale(1, 1, 0.2);
  link.add(m.cog, plate().translate(0, 0, 0.0031), plate().translate(0, 0, -0.0031), disc(0.0036, 0.0066, 0.0062, 0, 0, 8));
  const src = link.build(() => 0.52).children[0] as THREE.Mesh;
  const mesh = new THREE.InstancedMesh(src.geometry, plainMetal(), count);
  mesh.castShadow = true;
  const p = new THREE.Vector3(), t = new THREE.Vector3(), o = new THREE.Object3D();
  let last = NaN;
  const advance = (d: number) => {
    if (d === last) return;
    last = d;
    for (let i = 0; i < count; i++) {
      // whole links: shifting by two keeps inner and outer plates in step
      const u = (((i / count - d / len) % 1) + 1) % 1;
      curve.getPointAt(u, p);
      curve.getTangentAt(u, t);
      o.position.copy(p);
      o.rotation.set(0, 0, Math.atan2(t.y, t.x));
      o.scale.set(1, 1, i % 2 ? 1.28 : 0.92);
      o.updateMatrix();
      mesh.setMatrixAt(i, o.matrix);
    }
    mesh.instanceMatrix.needsUpdate = true;
  };
  advance(0);
  mesh.frustumCulled = false;
  return { mesh, advance };
}

let metal: THREE.MeshStandardMaterial | null = null;
/* Instances share one geometry, so the mud noise would repeat on every
   link. The chain is steel with a brown tint instead. */
function plainMetal() {
  return (metal ??= new THREE.MeshStandardMaterial({ color: 0x74736e, metalness: 0.95, roughness: 0.36, envMapIntensity: 1.1 }));
}
