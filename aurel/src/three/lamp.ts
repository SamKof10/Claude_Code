import * as THREE from "three";
import { extrudeX, loft, Part, rrect, slab, turned, type P3 } from "./geo";
import type { Materials } from "./materials";

export type Mount = "stand" | "clip" | "arch";

/** Metres. The bar's underside hangs at `drop`, its centre over the base. */
export const LAMP = { drop: 0.44, w: 0.046, h: 0.032, base: 0.088 };

/** How far each layer travels when the lamp comes apart. */
const APART = { shell: 0.17, sink: 0.105, board: 0.05, optics: -0.095, diffuser: -0.16, cap: 0.07, top: 0.062, dial: 0.115, weight: 0.026 };

/** The bar: extruded housing, heatsink, LED board, optics, diffuser. */
function buildBar(m: Materials, len: number) {
  const { w, h } = LAMP;
  const t = 0.0024, r = 0.012, hw = w / 2;
  const g = new THREE.Group();

  // U profile, open downwards
  const u = new THREE.Shape();
  u.moveTo(-hw, 0);
  u.lineTo(-hw, h - r);
  u.absarc(-hw + r, h - r, r, Math.PI, Math.PI / 2, true);
  u.lineTo(hw - r, h);
  u.absarc(hw - r, h - r, r, Math.PI / 2, 0, true);
  u.lineTo(hw, 0);
  u.lineTo(hw - t, 0);
  u.lineTo(hw - t, h - r);
  u.absarc(hw - r, h - r, r - t, 0, Math.PI / 2, false);
  u.lineTo(-hw + r, h - t);
  u.absarc(-hw + r, h - r, r - t, Math.PI / 2, Math.PI, false);
  u.lineTo(-hw + t, 0);
  u.closePath();
  const shell = new Part().add(m.body, extrudeX(u, len)).build();

  const cap = (s: number) => {
    const o = new THREE.Shape();
    o.moveTo(-hw + 0.0008, 0.0008);
    o.lineTo(-hw + 0.0008, h - r);
    o.absarc(-hw + r, h - r, r - 0.0008, Math.PI, Math.PI / 2, true);
    o.lineTo(hw - r, h - 0.0008);
    o.absarc(hw - r, h - r, r - 0.0008, Math.PI / 2, 0, true);
    o.lineTo(hw - 0.0008, 0.0008);
    o.closePath();
    const p = new Part().add(m.body, extrudeX(o, 0.0062, 0.0009));
    for (const z of [-0.0135, 0.0135]) {
      p.add(m.steel, new THREE.CylinderGeometry(0.0026, 0.0026, 0.001, 20).rotateZ(Math.PI / 2).translate(s * 0.0033, h * 0.5, z));
      p.add(m.black, new THREE.CylinderGeometry(0.0013, 0.0013, 0.0004, 6).rotateZ(Math.PI / 2).translate(s * 0.004, h * 0.5, z));
    }
    return p.build();
  };
  const caps = [cap(-1), cap(1)];

  const L = len - 0.008;
  const sink = new Part().add(m.sink, slab(L, 0.0026, 0.037, 0, 0.0128, 0));
  for (let i = 0; i < 9; i++) sink.add(m.sink, slab(L, 0.0095, 0.0011, 0, 0.0185, -0.0164 + i * 0.0041));
  const sinkG = sink.build();

  // five channels, repeated along the board
  const led = [0, 1, 2, 3, 4].map(() => new THREE.MeshBasicMaterial({ toneMapped: true }));
  const board = new Part().add(m.pcb, slab(L, 0.0016, 0.036, 0, 0.0106, 0));
  const n = Math.floor(L / 0.0145);
  for (let i = 0; i < n; i++) {
    const x = (i - (n - 1) / 2) * 0.0145;
    for (let j = 0; j < 3; j++) {
      const z = (j - 1) * 0.0104;
      const x2 = x + (j % 2) * 0.0072;
      if (x2 > L / 2 - 0.006) continue;
      board.add(m.chip, slab(0.0048, 0.0011, 0.0048, x2, 0.0093, z));
      board.add(led[(i * 3 + j * 2) % 5], new THREE.CylinderGeometry(0.0018, 0.0018, 0.0005, 18).translate(x2, 0.0086, z));
      board.add(m.pad, slab(0.0012, 0.0004, 0.0036, x2 + 0.0034, 0.0097, z), slab(0.0012, 0.0004, 0.0036, x2 - 0.0034, 0.0097, z));
    }
    if (i % 4 === 1) board.add(m.black, slab(0.0034, 0.0014, 0.0022, x + 0.007, 0.0092, -0.0162));
  }
  board.add(m.black, slab(0.016, 0.006, 0.008, L / 2 - 0.016, 0.0145, 0.008));
  const boardG = board.build();

  // a lens over every emitter, carried on a clear strip
  const optics = new Part().add(m.lens, slab(L, 0.0012, 0.037, 0, 0.0072, 0));
  for (let i = 0; i < n; i++) {
    for (let j = 0; j < 3; j++) {
      const x = (i - (n - 1) / 2) * 0.0145 + (j % 2) * 0.0072;
      if (x > L / 2 - 0.006) continue;
      optics.add(m.lens, new THREE.SphereGeometry(0.0052, 14, 7, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2).scale(1, 0.78, 1).translate(x, 0.0068, (j - 1) * 0.0104));
    }
  }
  const opticsG = optics.build(false);

  // the emitting face, dimmer towards the ends as a real diffuser is
  const d = new THREE.Shape();
  const dw = hw - t - 0.0004;
  d.moveTo(-dw, 0.0045);
  d.lineTo(-dw, 0.0002);
  d.quadraticCurveTo(-dw, -0.0026, -dw + 0.005, -0.003);
  d.quadraticCurveTo(0, -0.0044, dw - 0.005, -0.003);
  d.quadraticCurveTo(dw, -0.0026, dw, 0.0002);
  d.lineTo(dw, 0.0045);
  d.closePath();
  const dg = new THREE.ExtrudeGeometry(d, { depth: L, bevelEnabled: false, curveSegments: 10, steps: 40 }).translate(0, 0, -L / 2).rotateY(Math.PI / 2);
  const pos = dg.attributes.position;
  const col = new Float32Array(pos.count * 3);
  for (let i = 0; i < pos.count; i++) {
    const e = Math.min(1, (L / 2 - Math.abs(pos.getX(i))) / 0.05);
    const side = 1 - Math.pow(Math.abs(pos.getZ(i)) / dw, 4) * 0.35;
    const v = (0.42 + 0.58 * Math.sqrt(Math.max(0, e))) * side;
    col.set([v, v, v], i * 3);
  }
  dg.setAttribute("color", new THREE.BufferAttribute(col, 3));
  const opal = new THREE.MeshStandardMaterial({ color: 0xe9e6df, roughness: 0.5, emissive: 0xffffff });
  // vertex colours should scale the emission, not the surface
  opal.vertexColors = true;
  opal.onBeforeCompile = (s) => {
    s.fragmentShader = s.fragmentShader
      .replace("#include <color_fragment>", "")
      .replace("#include <emissivemap_fragment>", "totalEmissiveRadiance *= vColor;");
  };
  const diffuser = new THREE.Mesh(dg, opal);

  g.add(shell, ...caps, sinkG, boardG, opticsG, diffuser);
  return {
    group: g, len, led, opal,
    pull(x: number) {
      shell.position.y = x * APART.shell;
      sinkG.position.y = x * APART.sink;
      boardG.position.y = x * APART.board;
      opticsG.position.y = x * APART.optics;
      diffuser.position.y = x * APART.diffuser;
      caps.forEach((c, i) => c.position.set((i ? 1 : -1) * (len / 2 + 0.0026 + x * APART.cap), x * APART.shell, 0));
      // nobody can see the insides of a closed lamp
      sinkG.visible = boardG.visible = opticsG.visible = x > 0.004;
    },
  };
}

function knurled(r: number, h: number, teeth: number) {
  const s = new THREE.Shape();
  for (let i = 0; i <= teeth * 2; i++) {
    const a = (i / (teeth * 2)) * Math.PI * 2, rr = i % 2 ? r : r - 0.0007;
    if (i) s.lineTo(Math.cos(a) * rr, Math.sin(a) * rr);
    else s.moveTo(rr, 0);
  }
  return new THREE.ExtrudeGeometry(s, { depth: h, bevelEnabled: true, bevelSize: 0.0006, bevelThickness: 0.0006, bevelSegments: 2 }).rotateX(-Math.PI / 2);
}

function buildStand(m: Materials) {
  const g = new THREE.Group();
  const R = LAMP.base;
  const foot = new Part()
    .add(m.rubber, turned([[0, 0], [R - 0.006, 0], [R - 0.005, 0.0012], [R - 0.005, 0.003], [0, 0.003]]))
    .add(m.steel, turned([[0, 0.003], [R - 0.004, 0.003], [R - 0.004, 0.0046], [0, 0.0046]]))
    .build();
  const weight = new Part().add(m.brass, turned([
    [0.0085, 0.0046], [0.066, 0.0046], [0.068, 0.0056], [0.068, 0.0134], [0.067, 0.0146], [0.06, 0.0146], [0.0595, 0.0138], [0.0575, 0.0138],
    [0.057, 0.0146], [0.03, 0.0146], [0.0295, 0.0138], [0.0275, 0.0138], [0.027, 0.0146], [0.0085, 0.0146], [0.0085, 0.0046],
  ], 128)).build();
  const top = new Part()
    .add(m.body, turned([
      [0, 0.0205], [0.034, 0.0205], [R - 0.006, 0.0202], [R - 0.0024, 0.0192], [R - 0.0004, 0.0165], [R, 0.0145], [R, 0.0055], [R - 0.0006, 0.0046],
      [R - 0.0028, 0.0046], [R - 0.0028, 0.0165], [0, 0.0178],
    ], 128))
    .build();
  // the wheel, forward of the stem
  const dz = 0.036;
  const wheel = new THREE.Group();
  const wp = new Part()
    .add(m.body, knurled(0.0262, 0.0112, 96))
    .add(m.body, turned([[0, 0.0126], [0.0205, 0.0126], [0.0212, 0.0131], [0.0236, 0.0131], [0.0248, 0.0118]], 96))
    .add(m.bodyDark, turned([[0.0254, -0.0009], [0.0268, -0.0009], [0.0268, 0.0002], [0.0254, 0.0002]], 96))
    .build();
  const mark = new THREE.Mesh(new THREE.CylinderGeometry(0.0013, 0.0013, 0.0004, 20).translate(0, 0.0129, 0.0165), new THREE.MeshBasicMaterial());
  wheel.add(wp, mark);
  wheel.position.z = dz;
  const encoder = new Part()
    .add(m.board, new THREE.CylinderGeometry(0.022, 0.022, 0.0014, 48))
    .add(m.steel, new THREE.CylinderGeometry(0.0034, 0.0034, 0.012, 24).translate(0, 0.006, 0))
    .add(m.black, slab(0.011, 0.004, 0.011, 0, 0.0024, 0), slab(0.005, 0.0016, 0.004, 0.0135, 0.0014, 0.004), slab(0.004, 0.0014, 0.006, -0.013, 0.0013, -0.003))
    .build();
  encoder.position.z = dz;

  const sz = -0.036;
  const stem = new Part()
    .add(m.body, new THREE.CylinderGeometry(0.0062, 0.0062, LAMP.drop + 0.012, 40).translate(0, (LAMP.drop + 0.012) / 2 + 0.012, sz))
    .add(m.bodyDark, turned([[0.0063, 0], [0.0094, 0], [0.0094, 0.0026], [0.0086, 0.0034], [0.0063, 0.0034]], 48).translate(0, 0.0203, sz))
    // the friction joint behind the bar
    .add(m.body, new THREE.CylinderGeometry(0.0098, 0.0098, 0.03, 40).rotateZ(Math.PI / 2).translate(0, LAMP.drop + 0.018, sz))
    .add(m.bodyDark, new THREE.CylinderGeometry(0.0088, 0.0088, 0.0322, 40).rotateZ(Math.PI / 2).translate(0, LAMP.drop + 0.018, sz))
    .add(m.steel, new THREE.CylinderGeometry(0.0034, 0.0034, 0.0332, 6).rotateZ(Math.PI / 2).translate(0, LAMP.drop + 0.018, sz))
    .add(m.body, slab(0.018, 0.013, 0.012, 0, LAMP.drop + 0.018, -0.0265))
    .build();
  const cable = new Part().add(m.cloth, loft([[0.02, 0.006, -0.083], [0.03, 0.0032, -0.13], [0.09, 0.0028, -0.24], [0.06, 0.0028, -0.36], [0.16, 0.0028, -0.5]] as P3[], 0.0027, { seg: 60, rad: 10 })).build();
  g.add(foot, weight, top, wheel, encoder, stem, cable);
  return {
    group: g, wheel, mark: mark.material as THREE.MeshBasicMaterial,
    pull(x: number) {
      weight.position.y = x * APART.weight;
      top.position.y = x * APART.top;
      wheel.position.y = 0.0212 + x * APART.dial;
      encoder.position.y = 0.0145 + x * (APART.dial - 0.028);
      encoder.visible = x > 0.01;
    },
  };
}

function buildClip(m: Materials) {
  const p = new Part();
  const top = 0.5;
  // the screen
  p.add(m.black, extrudeX(rrect(-0.006, 0.142, 0.006, top, 0.004) as THREE.Shape, 0.63, 0.001));
  p.add(m.screen, slab(0.614, 0.342, 0.0006, 0, top - 0.179, 0.0073));
  p.add(m.black, slab(0.075, 0.3, 0.014, 0, 0.155, -0.026), slab(0.13, 0.12, 0.018, 0, 0.32, -0.014));
  p.add(m.black, extrudeX(rrect(-0.12, 0, 0.07, 0.009, 0.004) as THREE.Shape, 0.24, 0.001));
  // over the edge, with the counterweight hanging behind
  p.add(m.body, slab(0.052, 0.0045, 0.05, 0, top + 0.0032, -0.009));
  p.add(m.body, slab(0.052, 0.011, 0.003, 0, top - 0.001, 0.0098));
  p.add(m.rubber, slab(0.048, 0.0012, 0.03, 0, top + 0.0005, -0.004));
  p.add(m.body, slab(0.03, 0.06, 0.0045, 0, top - 0.026, -0.034));
  p.add(m.body, new THREE.CylinderGeometry(0.0145, 0.0145, 0.072, 40).rotateZ(Math.PI / 2).translate(0, top - 0.06, -0.041));
  p.add(m.brass, new THREE.CylinderGeometry(0.0122, 0.0122, 0.0736, 40).rotateZ(Math.PI / 2).translate(0, top - 0.06, -0.041));
  p.add(m.body, new THREE.CylinderGeometry(0.0095, 0.0095, 0.034, 36).rotateZ(Math.PI / 2).translate(0, top + 0.013, 0.004));
  p.add(m.steel, new THREE.CylinderGeometry(0.0034, 0.0034, 0.0372, 6).rotateZ(Math.PI / 2).translate(0, top + 0.013, 0.004));
  p.add(m.body, slab(0.02, 0.01, 0.016, 0, top + 0.013, 0.014));
  return { group: p.build(), bar: [0, top + 0.002, 0.042] as P3 };
}

function buildArch(m: Materials) {
  const p = new Part();
  const x0 = -0.36, y = 0.64;
  p.add(m.body, turned([[0, 0.016], [0.1, 0.0155], [0.108, 0.0138], [0.11, 0.011], [0.11, 0.003], [0.108, 0.002], [0, 0.002]], 128).translate(x0, 0, 0));
  p.add(m.rubber, turned([[0, 0.002], [0.106, 0.002], [0.106, 0], [0, 0]], 96).translate(x0, 0, 0));
  p.add(m.body, loft([[x0, 0.014, 0], [x0, 0.2, 0], [x0, 0.42, 0], [x0 + 0.012, 0.52, 0], [x0 + 0.062, 0.6, 0], [x0 + 0.15, y + 0.012, 0], [x0 + 0.27, y + 0.02, 0], [0.01, y + 0.02, 0]] as P3[], 0.0078, { seg: 90, rad: 28 }));
  // height collar and the drop onto the bar
  p.add(m.bodyDark, new THREE.CylinderGeometry(0.0118, 0.0118, 0.024, 40).translate(x0, 0.31, 0));
  p.add(m.body, new THREE.CylinderGeometry(0.0062, 0.0062, 0.016, 24).rotateX(Math.PI / 2).translate(x0, 0.31, 0.016));
  p.add(m.body, new THREE.SphereGeometry(0.0118, 32, 20).translate(0.01, y + 0.02, 0));
  p.add(m.body, new THREE.CylinderGeometry(0.0062, 0.0062, 0.03, 28).translate(0.01, y + 0.004, 0));
  return { group: p.build(), bar: [0.01, y - 0.042, 0] as P3 };
}

/** One lamp in the scene; it changes shape for whoever is looking. */
export function buildLamp(m: Materials) {
  const group = new THREE.Group();
  const bars = new Map<number, ReturnType<typeof buildBar>>();
  const mounts: { stand: ReturnType<typeof buildStand>; clip?: ReturnType<typeof buildClip>; arch?: ReturnType<typeof buildArch> } = { stand: buildStand(m) };
  group.add(mounts.stand.group);
  const holder = new THREE.Group();
  group.add(holder);

  const set = (mount: Mount, len: number, explode: number, dial: number) => {
    let bar = bars.get(len);
    if (!bar) {
      bar = buildBar(m, len);
      bars.set(len, bar);
      holder.add(bar.group);
    }
    if (mount === "clip" && !mounts.clip) group.add((mounts.clip = buildClip(m)).group);
    if (mount === "arch" && !mounts.arch) group.add((mounts.arch = buildArch(m)).group);
    mounts.stand.group.visible = mount === "stand";
    if (mounts.clip) mounts.clip.group.visible = mount === "clip";
    if (mounts.arch) mounts.arch.group.visible = mount === "arch";
    for (const b of bars.values()) b.group.visible = b === bar;
    holder.position.set(...(mount === "stand" ? ([0, LAMP.drop, 0] as P3) : mounts[mount]!.bar));
    bar.pull(explode);
    mounts.stand.pull(explode);
    mounts.stand.wheel.rotation.y = dial;
    return { bar, face: holder.position.y + explode * APART.diffuser, x: holder.position.x, z: holder.position.z, mark: mounts.stand.mark };
  };
  return { group, set };
}
