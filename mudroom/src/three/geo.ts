import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";

export type P3 = [number, number, number];
/** Radius in the bike plane, radius across it. */
export type R2 = number | [number, number];

const Z = new THREE.Vector3(0, 0, 1);
const Y = new THREE.Vector3(0, 1, 0);

interface LoftOptions {
  /** Samples along the path. */
  seg?: number;
  /** Samples around the section. */
  rad?: number;
  /** 2 is an ellipse, higher is boxier — hydroformed tubes sit near 2.6. */
  power?: number;
  /** Angular range, for decals wrapped on part of a tube. */
  arc?: [number, number];
  caps?: boolean;
  closed?: boolean;
}

/**
 * A swept tube whose section changes along its length. Everything on the
 * bike that is not turned or extruded is one of these: real frame tubes
 * swell at the joints and flatten in between, and that is most of what
 * makes a frame look like a frame instead of plumbing.
 */
export function loft(points: P3[], radii: R2 | R2[], o: LoftOptions = {}): THREE.BufferGeometry {
  const { seg = 24, rad = 18, power = 2, arc = [0, Math.PI * 2], caps = true, closed = false } = o;
  const curve = new THREE.CatmullRomCurve3(points.map((p) => new THREE.Vector3(...p)), closed, "centripetal");
  const list = Array.isArray(radii) && Array.isArray(radii[0]) ? (radii as R2[]) : null;
  const plain = Array.isArray(radii) && !list && (radii as R2[]).length !== 2 ? (radii as R2[]) : null;
  const stops: [number, number][] = (list ?? plain ?? [radii as R2]).map((r) =>
    Array.isArray(r) ? r : [r, r],
  );
  const at = (t: number): [number, number] => {
    if (stops.length === 1) return stops[0];
    const f = t * (stops.length - 1);
    const i = Math.min(stops.length - 2, Math.floor(f));
    let u = f - i;
    u = u * u * (3 - 2 * u);
    return [
      stops[i][0] + (stops[i + 1][0] - stops[i][0]) * u,
      stops[i][1] + (stops[i + 1][1] - stops[i][1]) * u,
    ];
  };

  const pos: number[] = [];
  const nor: number[] = [];
  const uv: number[] = [];
  const idx: number[] = [];
  const T = new THREE.Vector3();
  const B = new THREE.Vector3();
  const N = new THREE.Vector3();
  const v = new THREE.Vector3();
  const e = 2 / power;
  const spow = (x: number) => Math.sign(x) * Math.pow(Math.abs(x), e);

  for (let i = 0; i <= seg; i++) {
    const t = i / seg;
    const c = curve.getPoint(t);
    curve.getTangent(t, T).normalize();
    const ref = Math.abs(T.z) > 0.9 ? Y : Z;
    B.copy(ref).addScaledVector(T, -T.dot(ref)).normalize();
    N.crossVectors(B, T).normalize();
    const [rn, rb] = at(t);
    for (let j = 0; j <= rad; j++) {
      const a = arc[0] + ((arc[1] - arc[0]) * j) / rad;
      const cs = spow(Math.cos(a));
      const sn = spow(Math.sin(a));
      v.copy(c).addScaledVector(N, cs * rn).addScaledVector(B, sn * rb);
      pos.push(v.x, v.y, v.z);
      v.set(0, 0, 0).addScaledVector(N, Math.cos(a) / rn).addScaledVector(B, Math.sin(a) / rb).normalize();
      nor.push(v.x, v.y, v.z);
      uv.push(t, j / rad);
    }
  }
  const w = rad + 1;
  for (let i = 0; i < seg; i++) {
    for (let j = 0; j < rad; j++) {
      const a = i * w + j;
      idx.push(a, a + 1, a + w, a + 1, a + w + 1, a + w);
    }
  }
  if (caps && !closed && arc[1] - arc[0] > 6.2) {
    for (const end of [0, 1]) {
      const c = curve.getPoint(end);
      curve.getTangent(end, T).normalize().multiplyScalar(end ? 1 : -1);
      const base = pos.length / 3;
      const ring = end * seg * w;
      pos.push(c.x, c.y, c.z);
      nor.push(T.x, T.y, T.z);
      uv.push(end, 0);
      for (let j = 0; j <= rad; j++) {
        pos.push(pos[(ring + j) * 3], pos[(ring + j) * 3 + 1], pos[(ring + j) * 3 + 2]);
        nor.push(T.x, T.y, T.z);
        uv.push(end, j / rad);
      }
      for (let j = 0; j < rad; j++) {
        if (end) idx.push(base, base + 1 + j, base + 2 + j);
        else idx.push(base, base + 2 + j, base + 1 + j);
      }
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute("normal", new THREE.Float32BufferAttribute(nor, 3));
  g.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  return g;
}

export const move = (g: THREE.BufferGeometry, x: number, y: number, z: number) => g.translate(x, y, z);

/** Cylinder whose axis runs across the bike (z). */
export function disc(r: number, width: number, x: number, y: number, z = 0, seg = 28, r2 = r) {
  return new THREE.CylinderGeometry(r, r2, width, seg).rotateX(Math.PI / 2).translate(x, y, z);
}

export function box(w: number, h: number, d: number, x: number, y: number, z: number, rz = 0) {
  return new THREE.BoxGeometry(w, h, d).rotateZ(rz).translate(x, y, z);
}

/** Flat gear: teeth on the outside, a hole and lightening slots inside. */
export function gear(r: number, teeth: number, thick: number, hole: number, windows = 0) {
  const s = new THREE.Shape();
  const n = teeth * 4;
  for (let i = 0; i <= n; i++) {
    const a = (i / n) * Math.PI * 2;
    const k = i % 4;
    const rr = k === 1 || k === 2 ? r + 0.0035 : r - 0.0025;
    if (i === 0) s.moveTo(Math.cos(a) * rr, Math.sin(a) * rr);
    else s.lineTo(Math.cos(a) * rr, Math.sin(a) * rr);
  }
  const h = new THREE.Path();
  h.absarc(0, 0, hole, 0, Math.PI * 2, true);
  s.holes.push(h);
  if (windows) {
    const ri = hole + (r - hole) * 0.22;
    const ro = hole + (r - hole) * 0.74;
    for (let i = 0; i < windows; i++) {
      const a0 = ((i + 0.14) / windows) * Math.PI * 2;
      const a1 = ((i + 0.86) / windows) * Math.PI * 2;
      const p = new THREE.Path();
      p.absarc(0, 0, ro, a0, a1, false);
      p.absarc(0, 0, ri, a1, a0, true);
      s.holes.push(p);
    }
  }
  return new THREE.ExtrudeGeometry(s, { depth: thick, bevelEnabled: false, curveSegments: 10 }).translate(0, 0, -thick / 2);
}

/** Rounded rectangle, optionally clockwise so it can be used as a hole. */
export function rrect(x0: number, y0: number, x1: number, y1: number, r: number, path: THREE.Path = new THREE.Shape()) {
  path.moveTo(x0 + r, y0);
  path.lineTo(x1 - r, y0);
  path.absarc(x1 - r, y0 + r, r, -Math.PI / 2, 0, false);
  path.lineTo(x1, y1 - r);
  path.absarc(x1 - r, y1 - r, r, 0, Math.PI / 2, false);
  path.lineTo(x0 + r, y1);
  path.absarc(x0 + r, y1 - r, r, Math.PI / 2, Math.PI, false);
  path.lineTo(x0, y0 + r);
  path.absarc(x0 + r, y0 + r, r, Math.PI, Math.PI * 1.5, false);
  return path;
}

/**
 * Collects geometry per material and merges it, so a bike with a few
 * hundred parts draws in a dozen calls.
 */
export class Part {
  private buckets = new Map<THREE.Material, THREE.BufferGeometry[]>();

  add(mat: THREE.Material, ...geoms: THREE.BufferGeometry[]) {
    const list = this.buckets.get(mat) ?? [];
    for (const g of geoms) {
      const flat = g.index ? g.toNonIndexed() : g;
      for (const name of Object.keys(flat.attributes)) {
        if (name !== "position" && name !== "normal" && name !== "uv") flat.deleteAttribute(name);
      }
      list.push(flat);
    }
    this.buckets.set(mat, list);
    return this;
  }

  /** `mud` answers how readily dirt settles at a point, 0–1. */
  build(mud: (x: number, y: number, z: number) => number = () => 0, shadows = true) {
    const group = new THREE.Group();
    for (const [mat, list] of this.buckets) {
      const g = mergeGeometries(list, false);
      if (!g) continue;
      const p = g.attributes.position;
      const m = new Float32Array(p.count);
      for (let i = 0; i < p.count; i++) m[i] = mud(p.getX(i), p.getY(i), p.getZ(i));
      g.setAttribute("aMud", new THREE.BufferAttribute(m, 1));
      const mesh = new THREE.Mesh(g, mat);
      mesh.castShadow = shadows && !mat.transparent;
      mesh.receiveShadow = shadows;
      group.add(mesh);
      list.forEach((x) => x.dispose());
    }
    return group;
  }
}
