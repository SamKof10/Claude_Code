import * as THREE from "three";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";
import { box, disc, loft, Part, rrect } from "./geo";
import { canvasTexture, textTexture, monoFont, rng, wordmark, type Materials } from "./materials";

/* Metres. The bay is a drive-through: portals at both ends, one long
   window on the front, controls beside it. */
export const DIM = {
  hx: 1.45, hz: 0.6, top: 2.0, floor: 0.15,
  win: [-1.3, 0.24, 0.78, 1.62] as const,
  pan: [0.93, 0.44, 1.31, 1.54] as const,
  portal: { hz: 0.45, y1: 1.56 },
  /** Where the bike parks: middle of the window. */
  park: -0.26,
  ramp: 0.75,
};

export interface MachineState {
  door: number;
  /** World x of the brush gantry. */
  brushX: number;
  /** 0 parked against the walls, 1 pressed onto the bike. */
  brushIn: number;
  spin: number;
  explode: number;
  /** Beads on the inside of the window. */
  wetGlass: number;
  led: number;
  progress: number;
  running: boolean;
}

export function buildMachine(m: Materials) {
  const { hx, hz, top, floor, win, pan, portal } = DIM;
  const group = new THREE.Group();
  const rounded = (w: number, h: number, d: number, r: number, x: number, y: number, z: number) => new RoundedBoxGeometry(w, h, d, 4, r).translate(x, y, z);

  /* front: one pressed panel, holes for the window and the screen */
  const face = rrect(-hx, 0.02, hx, top, 0.075) as THREE.Shape;
  face.holes.push(rrect(win[0], win[1], win[2], win[3], 0.07, new THREE.Path()));
  face.holes.push(rrect(pan[0], pan[1], pan[2], pan[3], 0.035, new THREE.Path()));
  const front = new Part();
  front.add(m.shell, new THREE.ExtrudeGeometry(face, { depth: 0.035, bevelEnabled: true, bevelSize: 0.012, bevelThickness: 0.012, bevelSegments: 4, curveSegments: 14 }).translate(0, 0, hz - 0.035));
  const frameRing = (a: readonly number[], g: number, r: number, depth: number, z: number) => {
    const s = rrect(a[0] - g, a[1] - g, a[2] + g, a[3] + g, r + g) as THREE.Shape;
    s.holes.push(rrect(a[0] + 0.012, a[1] + 0.012, a[2] - 0.012, a[3] - 0.012, r, new THREE.Path()));
    return new THREE.ExtrudeGeometry(s, { depth, bevelEnabled: true, bevelSize: 0.004, bevelThickness: 0.004, bevelSegments: 2, curveSegments: 14 }).translate(0, 0, z);
  };
  front.add(m.trim, frameRing(win, 0.012, 0.062, 0.03, hz - 0.012), frameRing(pan, 0.004, 0.03, 0.012, hz + 0.002));
  front.add(m.trim, box(hx * 2 - 0.03, 0.004, 0.004, 0, 1.745, hz + 0.012, 0), box(hx * 2 - 0.03, 0.004, 0.004, 0, 0.165, hz + 0.012, 0));
  const frontG = front.build();
  const strip = new THREE.Mesh(rounded(hx * 2 - 0.1, 0.013, 0.012, 0.005, 0, 0.1, hz + 0.013), m.strip);
  const badge = new THREE.Mesh(new THREE.PlaneGeometry(0.62, 0.0775), new THREE.MeshStandardMaterial({ transparent: true, roughness: 0.4, map: textTexture(1024, 128, (c) => { c.textBaseline = "middle"; wordmark(c, 4, 68, 112); }), emissive: 0xffffff, emissiveIntensity: 0.35 }));
  (badge.material as THREE.MeshStandardMaterial).emissiveMap = (badge.material as THREE.MeshStandardMaterial).map;
  badge.position.set(win[0] + 0.33, 1.845, hz + 0.0135);
  const pane = new THREE.Mesh(new THREE.PlaneGeometry(win[2] - win[0], win[3] - win[1]), m.glass);
  pane.position.set((win[0] + win[2]) / 2, (win[1] + win[3]) / 2, hz + 0.004);
  pane.renderOrder = 5;

  const beads = new THREE.Mesh(pane.geometry, new THREE.MeshStandardMaterial({
    color: 0xcfe3ea, transparent: true, opacity: 0, depthWrite: false, roughness: 0.08, metalness: 0.2, envMapIntensity: 1.6,
    alphaMap: canvasTexture(1024, 700, (c) => {
      c.fillStyle = "#000";
      c.fillRect(0, 0, 1024, 700);
      const r = rng(31);
      for (let i = 0; i < 1500; i++) {
        const x = r() * 1024, y = r() * 700, s = 0.8 + Math.pow(r(), 4) * 6;
        const g = c.createRadialGradient(x - s * 0.3, y - s * 0.4, 0, x, y, s);
        g.addColorStop(0, "#fff");
        g.addColorStop(0.55, "#777");
        g.addColorStop(1, "#000");
        c.fillStyle = g;
        c.beginPath();
        c.ellipse(x, y, s, s * (1 + r() * 0.5), 0, 0, 7);
        c.fill();
      }
      for (let i = 0; i < 38; i++) {
        const x = r() * 1024, y = r() * 380, l = 90 + r() * 260;
        const g = c.createLinearGradient(0, y, 0, y + l);
        g.addColorStop(0, "rgba(120,120,120,0)");
        g.addColorStop(1, "rgba(170,170,170,.75)");
        c.fillStyle = g;
        c.fillRect(x, y, 1.6 + r() * 1.6, l);
      }
    }, false),
  }));
  beads.position.copy(pane.position).setZ(hz - 0.004);
  beads.renderOrder = 4;

  /* screen */
  const cv = document.createElement("canvas");
  cv.width = 384;
  cv.height = 1110;
  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  const screen = new THREE.Mesh(new THREE.PlaneGeometry(pan[2] - pan[0] - 0.004, pan[3] - pan[1] - 0.004), new THREE.MeshPhysicalMaterial({ color: 0x050607, roughness: 0.12, clearcoat: 1, clearcoatRoughness: 0.04, emissive: 0xffffff, emissiveMap: tex, emissiveIntensity: 1.15 }));
  screen.position.set((pan[0] + pan[2]) / 2, (pan[1] + pan[3]) / 2, hz + 0.003);
  let key = "";
  const paint = (progress: number, running: boolean) => {
    const pct = Math.round(progress * 100);
    const k = `${pct}${running}`;
    if (k === key) return;
    key = k;
    drawScreen(cv.getContext("2d")!, pct, running);
    tex.needsUpdate = true;
  };
  frontG.add(strip, badge, pane, beads, screen);

  /* back, roof, base, ends */
  const back = new Part().add(m.shell, rounded(hx * 2, top - 0.02, 0.045, 0.02, 0, top / 2 + 0.01, -hz + 0.01)).build();
  const roof = new Part().add(m.shell, rounded(hx * 2 - 0.03, 0.05, hz * 2 - 0.05, 0.02, 0, top - 0.028, 0))
    .add(m.trim, rounded(0.7, 0.1, 0.5, 0.02, -0.6, top + 0.045, -0.12), rounded(0.32, 0.06, 0.32, 0.02, 0.6, top + 0.025, -0.1))
    .add(m.grate, ...Array.from({ length: 11 }, (_, i) => box(0.02, 0.012, 0.42, -0.86 + i * 0.052, top + 0.1, -0.12))).build();
  const base = new Part()
    .add(m.trim, rounded(hx * 2 - 0.06, 0.1, hz * 2 - 0.06, 0.02, 0, 0.055, 0))
    .add(m.inox, box(hx * 2 - 0.02, 0.012, hz * 2 - 0.08, 0, floor - 0.03, 0))
    .add(m.grate, ...Array.from({ length: 94 }, (_, i) => box(0.011, 0.026, hz * 2 - 0.12, -hx + 0.05 + i * 0.0302, floor - 0.013, 0)), ...[-0.3, 0, 0.3].map((z) => box(hx * 2 - 0.06, 0.012, 0.012, 0, floor - 0.012, z)))
    .add(m.trim, ...[1, -1].map((s) => rampPlate(s, hx, floor, DIM.ramp)))
    .add(m.strip, ...[1, -1].flatMap((s) => [0.43, -0.43].map((z) => {
      const L = Math.hypot(DIM.ramp, floor);
      return new THREE.BoxGeometry(L, 0.006, 0.012).rotateZ(-s * Math.atan2(floor, DIM.ramp)).translate(s * (hx + DIM.ramp / 2), floor / 2 + 0.006, z);
    })))
    .build();

  const portalShape = () => {
    const s = rrect(-hz + 0.012, 0.03, hz - 0.022, top - 0.03, 0.05) as THREE.Shape;
    s.holes.push(rrect(-portal.hz, floor - 0.01, portal.hz, portal.y1, 0.05, new THREE.Path()));
    return s;
  };
  const ends = [1, -1].map((s) => {
    const p = new Part();
    p.add(m.shell, new THREE.ExtrudeGeometry(portalShape(), { depth: 0.04, bevelEnabled: true, bevelSize: 0.01, bevelThickness: 0.01, bevelSegments: 3, curveSegments: 12 }).rotateY(Math.PI / 2).translate(s > 0 ? hx - 0.04 : -hx, 0, 0));
    p.add(m.strip, box(0.006, 0.008, portal.hz * 1.7, s * (hx + 0.012), portal.y1 + 0.05, 0));
    return p.build();
  });

  /* bay lining: brushed stainless with pressed seams */
  const lining = new Part();
  const inZ = hz - 0.075;
  lining.add(m.inox, wall(hx * 2 - 0.1, top - 0.35, 0, floor + (top - 0.35) / 2, -inZ));
  for (let i = 0; i <= 9; i++) {
    const x = -hx + 0.09 + i * ((hx * 2 - 0.18) / 9);
    lining.add(m.inox, box(0.016, top - 0.36, 0.012, x, floor + (top - 0.36) / 2, -inZ + 0.004));
  }
  lining.add(m.trim, box(hx * 2 - 0.1, 0.03, hz * 2 - 0.12, 0, 1.79, 0));
  lining.add(m.inox, rounded(hx * 2 - 0.14, 0.05, 0.12, 0.02, 0, 1.75, 0.3), rounded(hx * 2 - 0.14, 0.05, 0.12, 0.02, 0, 1.75, -0.3));
  lining.add(m.chrome, disc(0.016, 0.001, 0, 0), loft([[-hx + 0.12, 1.68, 0.18], [hx - 0.12, 1.68, 0.18]], 0.013, { seg: 2, rad: 14 }), loft([[-hx + 0.12, 1.68, -0.18], [hx - 0.12, 1.68, -0.18]], 0.013, { seg: 2, rad: 14 }), loft([[-hx + 0.12, 0.62, -inZ + 0.03], [hx - 0.12, 0.62, -inZ + 0.03]], 0.01, { seg: 2, rad: 12 }));
  for (const [x, y, z] of NOZZLES) lining.add(m.chrome, new THREE.CylinderGeometry(0.02, 0.012, 0.05, 16).translate(x, y - 0.02, z), new THREE.CylinderGeometry(0.009, 0.013, 0.02, 16).translate(x, y - 0.052, z));
  for (let i = 0; i < 8; i++) lining.add(m.chrome, new THREE.CylinderGeometry(0.008, 0.012, 0.04, 14).rotateX(Math.PI / 2).translate(-1.05 + i * 0.3, 0.62, -inZ + 0.055));
  // gantry rails the brushes ride on
  lining.add(m.grate, box(hx * 2 - 0.12, 0.035, 0.03, 0, 1.64, 0.46), box(hx * 2 - 0.12, 0.035, 0.03, 0, 1.64, -0.46));
  const liningG = lining.build();
  const led = m.led.clone();
  const leds = new THREE.Mesh(new Part().add(led, box(hx * 2 - 0.3, 0.012, 0.035, 0, 1.722, 0.3), box(hx * 2 - 0.3, 0.012, 0.035, 0, 1.722, -0.3)).build(undefined, false).children.map((c) => (c as THREE.Mesh).geometry)[0], led);
  liningG.add(leds);

  /* shutters */
  const slat = shutter(portal.hz * 2 + 0.05, portal.y1 - floor + 0.03);
  const cut = new THREE.Plane(new THREE.Vector3(0, -1, 0), portal.y1 + 0.02);
  const doorMat = m.shell.clone();
  doorMat.clippingPlanes = [cut];
  const edgeMat = m.strip.clone();
  edgeMat.clippingPlanes = [cut];
  const doors = [1, -1].map((s) => {
    const g = new THREE.Group();
    const a = new THREE.Mesh(slat, doorMat);
    a.castShadow = a.receiveShadow = true;
    const b = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.02, portal.hz * 2 + 0.02), edgeMat);
    b.position.y = 0.01;
    g.add(a, b);
    g.position.x = s * (hx - 0.055);
    return g;
  });

  /* brushes */
  const v1 = brush(m, 0.86, 0.17), v2 = brush(m, 0.86, 0.17), h1 = brush(m, 0.74, 0.15);
  const rig = new THREE.Group();
  const posts = new Part().add(m.chrome, new THREE.CylinderGeometry(0.012, 0.012, 0.6, 14).translate(0, 1.35, 0)).add(m.trim, rounded(0.09, 0.07, 0.07, 0.015, 0, 1.6, 0));
  const a1 = posts.build();
  const a2 = a1.clone();
  h1.group.rotation.x = Math.PI / 2;
  const hArm = new Part().add(m.chrome, new THREE.CylinderGeometry(0.01, 0.01, 0.5, 12).translate(0, 0.25, 0.4), new THREE.CylinderGeometry(0.01, 0.01, 0.5, 12).translate(0, 0.25, -0.4)).build();
  rig.add(v1.group, v2.group, h1.group, a1, a2, hArm);

  group.add(frontG, back, roof, base, ...ends, liningG, ...doors, rig);

  const set = (s: MachineState, bikeTop: (x: number) => number) => {
    const x = s.explode;
    frontG.position.set(0, 0, x * 1.15);
    back.position.z = -x * 0.95;
    roof.position.y = x * 0.75;
    ends[0].position.x = x * 0.8;
    ends[1].position.x = -x * 0.8;
    liningG.position.set(0, x * 0.24, -x * 0.28);
    base.position.y = 0;
    doors.forEach((d, i) => {
      const open = portal.y1 - floor + 0.06;
      d.position.y = floor + (1 - s.door) * open;
      d.visible = s.door > 0.002;
      d.position.x = (i ? -1 : 1) * (hx - 0.055 + x * 0.8);
    });
    rig.position.x = s.brushX;
    const z = 0.43 - s.brushIn * 0.235 + x * 0.12;
    v1.group.position.set(0, floor + 0.5, z);
    v2.group.position.set(0, floor + 0.5, -z);
    a1.position.set(0, x * 0.2, z);
    a2.position.set(0, x * 0.2, -z);
    v1.spin(s.spin);
    v2.spin(-s.spin);
    h1.spin(s.spin * 1.1);
    const hy = 1.5 + x * 0.3 - s.brushIn * (1.5 - Math.min(1.5, bikeTop(s.brushX + 0.3) + 0.1));
    h1.group.position.set(0.3, hy, 0);
    hArm.position.set(0.3, hy, 0);
    (beads.material as THREE.MeshStandardMaterial).opacity = s.wetGlass * 0.75;
    beads.visible = s.wetGlass > 0.01;
    led.color.setRGB(2.4, 2.5, 2.55).multiplyScalar(s.led);
    paint(s.progress, s.running);
  };

  return { group, set, parts: { front: frontG, back, roof, ends, lining: liningG, rig, base }, repaint: () => { key = ""; } };
}

export const NOZZLES: [number, number, number][] = [-1.02, -0.64, -0.26, 0.12, 0.5].flatMap((x) => [[x, 1.67, 0.18], [x + 0.19, 1.67, -0.18]] as [number, number, number][]);

function wall(w: number, h: number, x: number, y: number, z: number) {
  return new THREE.BoxGeometry(w, h, 0.02).translate(x, y, z - 0.01);
}

function rampPlate(s: number, hx: number, h: number, len: number) {
  const sh = new THREE.Shape();
  sh.moveTo(s * hx, 0.01);
  sh.lineTo(s * hx, h);
  sh.lineTo(s * (hx + len), 0.012);
  sh.lineTo(s * (hx + len), 0.002);
  return new THREE.ExtrudeGeometry(sh, { depth: 0.88, bevelEnabled: false }).translate(0, 0, -0.44);
}

function shutter(width: number, h: number) {
  const n = 15, p = h / n;
  const s = new THREE.Shape();
  s.moveTo(-0.008, 0);
  for (let i = 0; i < n; i++) {
    const y = i * p;
    s.lineTo(0.004, y + p * 0.06);
    s.quadraticCurveTo(0.02, y + p * 0.5, 0.004, y + p * 0.92);
    s.lineTo(-0.002, y + p);
  }
  s.lineTo(-0.008, h);
  return new THREE.ExtrudeGeometry(s, { depth: width, bevelEnabled: false, curveSegments: 5 }).translate(0, 0, -width / 2);
}

/** Real filaments, set in spirals, so rotation is visible as rotation. */
function brush(m: Materials, len: number, r: number) {
  const group = new THREE.Group();
  const inner = new THREE.Group();
  const core = new Part().add(m.chrome, new THREE.CylinderGeometry(0.013, 0.013, len + 0.14, 16)).add(m.trim, new THREE.CylinderGeometry(0.036, 0.036, len, 24), new THREE.CylinderGeometry(0.06, 0.06, 0.014, 28).translate(0, len / 2 + 0.01, 0), new THREE.CylinderGeometry(0.06, 0.06, 0.014, 28).translate(0, -len / 2 - 0.01, 0)).build();
  const rows = 10, per = 170;
  const fil = new THREE.CylinderGeometry(0.0009, 0.0021, r - 0.03, 4, 3).translate(0, (r - 0.03) / 2 + 0.03, 0);
  const p = fil.attributes.position;
  for (let i = 0; i < p.count; i++) p.setX(i, p.getX(i) + Math.pow(p.getY(i) / r, 3) * 0.022);
  const mat = new THREE.MeshStandardMaterial({ roughness: 0.55, metalness: 0.05, envMapIntensity: 1.2 });
  const tufts = 3;
  const mesh = new THREE.InstancedMesh(fil, mat, rows * per * tufts);
  const o = new THREE.Object3D();
  const rnd = rng(17);
  const c = new THREE.Color();
  let i = 0;
  for (let a = 0; a < rows; a++)
    for (let j = 0; j < per; j++)
      for (let t = 0; t < tufts; t++) {
        const f = j / per;
        o.position.set(0, (f - 0.5) * len + (rnd() - 0.5) * 0.006, 0);
        o.rotation.set((rnd() - 0.5) * 0.16, (a / rows) * Math.PI * 2 + f * Math.PI * 2.2 + (rnd() - 0.5) * 0.3, 0);
        o.rotation.order = "YXZ";
        o.rotateX(Math.PI / 2);
        o.scale.setScalar(1).setY(0.92 + rnd() * 0.1);
        o.updateMatrix();
        mesh.setMatrixAt(i, o.matrix);
        mesh.setColorAt(i, a === 0 ? c.setHex(0x9fc832).multiplyScalar(0.4 + rnd() * 0.3) : c.setHex(0x1b1e21).multiplyScalar(0.7 + rnd() * 0.7));
        i++;
      }
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  mesh.frustumCulled = false;
  inner.add(core, mesh);
  group.add(inner);
  return { group, spin: (a: number) => { inner.rotation.y = a; } };
}

function drawScreen(c: CanvasRenderingContext2D, pct: number, running: boolean) {
  const W = 384, H = 1110, x = 34, w = W - 68;
  const mono = monoFont();
  const hv = "#c8f249", fg = "#e9eae5";
  c.fillStyle = "#070909";
  c.fillRect(0, 0, W, H);
  c.textBaseline = "alphabetic";
  c.textAlign = "left";
  wordmark(c, x, 78, 42);
  const label = (t: string, y: number, col = "rgba(233,234,229,.5)", size = 17, xx = x, align: CanvasTextAlign = "left") => {
    c.font = `500 ${size}px ${mono}`;
    c.fillStyle = col;
    c.textAlign = align;
    c.fillText(t, xx, y);
    c.textAlign = "left";
  };
  label("CLEANING PROGRAM", 122);
  const cy = 238, r = 88;
  c.lineWidth = 9;
  c.strokeStyle = "#1c2123";
  c.beginPath();
  c.arc(W / 2, cy + 20, r, 0, 7);
  c.stroke();
  c.strokeStyle = running ? "#7fd4e8" : hv;
  c.beginPath();
  c.arc(W / 2, cy + 20, r, -Math.PI / 2, -Math.PI / 2 + Math.max(0.02, pct / 100) * Math.PI * 2);
  c.stroke();
  c.textAlign = "center";
  c.font = `800 58px ${mono}`;
  c.fillStyle = fg;
  c.fillText(running || pct ? `${pct}` : "GO", W / 2, cy + 38);
  c.textAlign = "left";
  label(running ? "WASHING" : pct >= 100 ? "CLEAN" : "READY", cy + 72, running ? "#7fd4e8" : hv, 17, W / 2, "center");
  [["QUICK WASH", "3 MIN"], ["MUD MODE", "5 MIN"], ["DEEP CLEAN", "6 MIN"], ["E-BIKE MODE", "4 MIN"]].forEach(([n, t], i) => {
    const y = 396 + i * 76, on = i === 1;
    c.fillStyle = on ? "rgba(200,242,73,.16)" : "#121618";
    c.beginPath();
    c.roundRect(x, y, w, 62, 7);
    c.fill();
    if (on) {
      c.strokeStyle = hv;
      c.lineWidth = 2.5;
      c.stroke();
    }
    label(n, y + 39, on ? hv : "rgba(233,234,229,.72)", 21, x + 16);
    label(t, y + 39, on ? hv : "rgba(233,234,229,.42)", 18, x + w - 16, "right");
  });
  [["WATER", "34 L"], ["PRESSURE", "55 BAR"]].forEach(([n, v], i) => {
    const bx = x + i * (w / 2 + 5);
    c.fillStyle = "#121618";
    c.beginPath();
    c.roundRect(bx, 712, w / 2 - 5, 104, 7);
    c.fill();
    label(n, 746, "rgba(233,234,229,.45)", 15, bx + 14);
    label(v, 790, "#7fd4e8", 27, bx + 14);
  });
  ["DRY", "RECLAIM", "BRUSH"].forEach((t, i) => {
    const bx = x + (i * (w + 10)) / 3, on = i < 2 || running;
    c.fillStyle = "#121618";
    c.beginPath();
    c.roundRect(bx, 832, (w - 20) / 3, 84, 7);
    c.fill();
    label(t, 864, "rgba(233,234,229,.45)", 14, bx + 10);
    label(on ? "ON" : "OFF", 898, on ? hv : "rgba(233,234,229,.3)", 20, bx + 10);
  });
  c.fillStyle = running ? "#1a2210" : hv;
  c.beginPath();
  c.roundRect(x, 958, w, 104, 9);
  c.fill();
  c.textAlign = "center";
  c.font = `800 36px ${mono}`;
  c.fillStyle = running ? hv : "#0d0f11";
  c.fillText(running ? "RUNNING" : "START", W / 2, 1023);
  c.textAlign = "left";
}
