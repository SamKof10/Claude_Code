import * as THREE from "three";
import type { FinishId } from "@/lib/products";

/** Deterministic, so two loads of the page look the same. */
export function rng(seed: number) {
  let s = seed;
  return () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };
}

export function canvasTexture(w: number, h: number, draw: (c: CanvasRenderingContext2D) => void, srgb = true) {
  const el = document.createElement("canvas");
  el.width = w;
  el.height = h;
  draw(el.getContext("2d")!);
  const t = new THREE.CanvasTexture(el);
  t.anisotropy = 8;
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

function noise2(seed: number) {
  const r = rng(seed);
  const n = 256;
  const g = new Float32Array(n * n).map(() => r());
  const at = (x: number, y: number) => g[(y & 255) * n + (x & 255)];
  return (x: number, y: number) => {
    const xi = Math.floor(x), yi = Math.floor(y);
    let u = x - xi, v = y - yi;
    u = u * u * (3 - 2 * u);
    v = v * v * (3 - 2 * v);
    return (at(xi, yi) * (1 - u) + at(xi + 1, yi) * u) * (1 - v) + (at(xi, yi + 1) * (1 - u) + at(xi + 1, yi + 1) * u) * v;
  };
}

function perPixel(w: number, h: number, f: (x: number, y: number) => [number, number, number], srgb = true) {
  return canvasTexture(w, h, (c) => {
    const im = c.createImageData(w, h);
    for (let y = 0, i = 0; y < h; y++) {
      for (let x = 0; x < w; x++, i += 4) {
        const p = f(x, y);
        im.data[i] = p[0];
        im.data[i + 1] = p[1];
        im.data[i + 2] = p[2];
        im.data[i + 3] = 255;
      }
    }
    c.putImageData(im, 0, 0);
  }, srgb);
}

/** Oiled oak: slow cathedral figure, fine pores along the grain. */
function oak() {
  const n = noise2(17);
  const wood = (x: number, y: number) => {
    const bend = n(x * 0.0021, y * 0.006) * 26 + n(x * 0.008 + 40, y * 0.02) * 5;
    const ring = Math.pow(0.5 + 0.5 * Math.sin(y * 0.05 + bend), 2.2);
    const fibre = n(x * 0.018, y * 0.9 + 90);
    const pore = n(x * 0.045 + 9, y * 1.7) > 0.8 ? 1 : 0;
    return { ring, fibre, pore, tone: n(x * 0.003 + 7, y * 0.004 + 3) };
  };
  const map = perPixel(1536, 768, (x, y) => {
    const w = wood(x, y);
    const k = 1 - w.ring * 0.11 - w.fibre * 0.12 - w.pore * 0.12 - w.tone * 0.09;
    return [204 * k + 8, 170 * k * (0.99 - w.ring * 0.02), 131 * k * (0.98 - w.ring * 0.05)];
  });
  const rough = perPixel(768, 384, (x, y) => {
    const w = wood(x * 2, y * 2);
    const v = 118 + w.fibre * 46 + w.pore * 60;
    return [v, v, v];
  }, false);
  return { map, rough };
}

/** Lime plaster: broad trowel clouds with a fine tooth. */
function plaster() {
  const n = noise2(5);
  return perPixel(768, 768, (x, y) => {
    const v = n(x / 96, y / 96) * 0.5 + n(x / 31 + 9, y / 40) * 0.3 + n(x / 9, y / 9 + 4) * 0.13 + n(x / 1.6, y / 1.6) * 0.07;
    const k = 222 + (v - 0.5) * 44;
    return [k, k, k];
  });
}

function speckle(lo: number, hi: number, seed: number, sx = 1.3, sy = 1.3) {
  const n = noise2(seed);
  const t = perPixel(256, 256, (x, y) => {
    const v = lo + (hi - lo) * (n(x / sx, y / sy) * 0.7 + n(x / (sx * 2.7) + 5, y / (sy * 2.7)) * 0.3);
    return [v, v, v];
  }, false);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  return t;
}

function pages() {
  return canvasTexture(1024, 720, (c) => {
    c.fillStyle = "#f5f1e8";
    c.fillRect(0, 0, 1024, 720);
    c.strokeStyle = "rgba(70,90,120,.2)";
    c.lineWidth = 1.4;
    for (let y = 70; y < 690; y += 27) {
      c.beginPath(); c.moveTo(30, y); c.lineTo(994, y); c.stroke();
    }
    // a hand that writes: joined loops, irregular words, one sketch
    const r = rng(77);
    c.strokeStyle = "rgba(30,34,48,.82)";
    c.lineWidth = 2;
    c.lineJoin = "round";
    const line = (x0: number, x1: number, y: number) => {
      let x = x0;
      while (x < x1) {
        const end = Math.min(x1, x + 26 + r() * 66);
        c.beginPath();
        c.moveTo(x, y);
        while (x < end) {
          const h = r() > 0.8 ? 17 : 8;
          c.bezierCurveTo(x + 2, y - h, x + 6, y - h, x + 5, y - 1);
          x += 6 + r() * 3;
          c.lineTo(x, y - r() * 3);
        }
        c.stroke();
        x += 13;
      }
    };
    for (let i = 0; i < 15; i++) line(62, i % 5 === 4 ? 250 : 440 - r() * 40, 95 + i * 27 + (i > 9 ? 54 : 0));
    for (let i = 0; i < 6; i++) line(580, 940 - r() * 90, 95 + i * 27);
    c.beginPath();
    for (let x = 0; x <= 320; x += 4) c.lineTo(600 + x, 560 - Math.sin((x / 320) * Math.PI) * 170);
    c.stroke();
    c.beginPath(); c.moveTo(590, 562); c.lineTo(940, 562); c.stroke();
    const g = c.createLinearGradient(440, 0, 584, 0);
    g.addColorStop(0, "rgba(40,30,20,0)");
    g.addColorStop(0.5, "rgba(40,30,20,.42)");
    g.addColorStop(1, "rgba(40,30,20,0)");
    c.fillStyle = g;
    c.fillRect(440, 0, 144, 720);
  });
}

const BODY: Record<FinishId, { color: number; metalness: number; roughness: number }> = {
  graphite: { color: 0x5b5b62, metalness: 0.62, roughness: 0.46 },
  alabaster: { color: 0xe2ddd3, metalness: 0.18, roughness: 0.52 },
  sand: { color: 0xc9a274, metalness: 0.84, roughness: 0.4 },
};

export function createMaterials() {
  const std = (p: THREE.MeshStandardMaterialParameters) => new THREE.MeshStandardMaterial(p);
  const blast = speckle(196, 255, 3);
  blast.repeat.set(22, 22);
  const turnedMap = speckle(120, 255, 8, 60, 0.8);
  turnedMap.repeat.set(1, 2);
  const wood = oak();
  const wall = plaster();
  wall.wrapS = wall.wrapT = THREE.MirroredRepeatWrapping;
  wall.repeat.set(22, 2.4);

  const body = std({ roughnessMap: blast, bumpMap: blast, bumpScale: 0.12 });
  const bodyDark = std({ roughness: 0.5 });

  return {
    body,
    bodyDark,
    finish(id: FinishId) {
      const f = BODY[id];
      body.color.set(f.color);
      body.metalness = f.metalness;
      body.roughness = f.roughness;
      bodyDark.color.set(f.color).multiplyScalar(0.5);
      bodyDark.metalness = f.metalness;
    },
    brass: std({ color: 0xc89a4b, metalness: 1, roughness: 0.3, roughnessMap: turnedMap }),
    steel: std({ color: 0xb8bcc0, metalness: 1, roughness: 0.28 }),
    sink: std({ color: 0xb9bcc0, metalness: 0.9, roughness: 0.38 }),
    pcb: std({ color: 0x1d2a3a, metalness: 0.15, roughness: 0.38 }),
    pad: std({ color: 0xd8a94f, metalness: 1, roughness: 0.32 }),
    chip: std({ color: 0xe9e7df, roughness: 0.4 }),
    board: std({ color: 0x123c2c, roughness: 0.45, metalness: 0.1 }),
    rubber: std({ color: 0x151517, roughness: 0.92 }),
    black: std({ color: 0x18181b, roughness: 0.46, metalness: 0.3 }),
    cloth: std({ color: 0x2b2a2c, roughness: 0.95 }),
    lens: new THREE.MeshPhysicalMaterial({ color: 0xb4c4d4, roughness: 0.06, transparent: true, opacity: 0.42, envMapIntensity: 2.2, specularIntensity: 1, clearcoat: 1, depthWrite: false }),
    screen: std({ color: 0x08090b, roughness: 0.16, metalness: 0.1 }),
    wood: std({ map: wood.map, roughnessMap: wood.rough, roughness: 0.86 }),
    wall: std({ map: wall, color: 0xf3eadc, roughness: 0.96 }),
    floor: std({ color: 0x5a4a3b, roughness: 0.8 }),
    cyc: std({ color: 0xf1ede5, roughness: 1 }),
    page: std({ map: pages(), roughness: 0.9, side: THREE.DoubleSide }),
    paper: std({ color: 0xe9e3d6, roughness: 0.95 }),
    leather: std({ color: 0x33302e, roughness: 0.66 }),
    linenA: std({ color: 0x9a4b32, roughness: 0.9 }),
    linenB: std({ color: 0xd9d1c0, roughness: 0.92 }),
    glaze: std({ color: 0xe7e2d8, roughness: 0.34 }),
    clay: std({ color: 0x6d6a63, roughness: 0.75 }),
    coffee: std({ color: 0x1d0f08, roughness: 0.08 }),
    leaf: std({ color: 0x6f8570, roughness: 0.62, side: THREE.DoubleSide }),
    twig: std({ color: 0x6a5140, roughness: 0.85 }),
  };
}
export type Materials = ReturnType<typeof createMaterials>;

/** Three softboxes and a pale ceiling: what brushed metal wants to see. */
export function studioEnvironment(renderer: THREE.WebGLRenderer) {
  const s = new THREE.Scene();
  s.background = new THREE.Color(0x55524d);
  const lamp = (w: number, h: number, i: number, pos: [number, number, number], tint = 0xfffaf2) => {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ color: new THREE.Color(tint).multiplyScalar(i), side: THREE.DoubleSide }));
    m.position.set(...pos);
    m.lookAt(0, 0, 0);
    s.add(m);
  };
  lamp(8, 2.4, 3.4, [0, 6, 2]);
  lamp(1.6, 6, 5, [-7, 2, 3]);
  lamp(0.9, 6, 7, [7, 2.4, 1.5]);
  lamp(3, 3, 1.8, [2.5, 3, 8]);
  lamp(8, 0.6, 2.4, [0, 1.6, -7]);
  const f = new THREE.Mesh(new THREE.PlaneGeometry(30, 30), new THREE.MeshBasicMaterial({ color: 0x4a3d30 }));
  f.rotation.x = -Math.PI / 2;
  f.position.y = -1.5;
  s.add(f);
  const pm = new THREE.PMREMGenerator(renderer);
  const rt = pm.fromScene(s, 0.02);
  pm.dispose();
  return rt.texture;
}

/** The colour the ARC emits, as linear light seen by a neutral camera. */
const CCT: [number, number, number, number][] = [
  [1800, 1, 0.43, 0.115], [2400, 1, 0.55, 0.22], [3000, 1, 0.66, 0.36], [4000, 1, 0.81, 0.62],
  [5000, 1, 0.92, 0.85], [5800, 0.97, 0.96, 1], [6500, 0.88, 0.94, 1.06],
];
export function emitted(k: number, out: THREE.Color) {
  let i = 0;
  while (i < CCT.length - 2 && k > CCT[i + 1][0]) i++;
  const a = CCT[i], b = CCT[i + 1];
  const u = Math.min(1, Math.max(0, (k - a[0]) / (b[0] - a[0])));
  return out.setRGB(a[1] + (b[1] - a[1]) * u, a[2] + (b[2] - a[2]) * u, a[3] + (b[3] - a[3]) * u, THREE.LinearSRGBColorSpace);
}
