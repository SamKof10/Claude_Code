import * as THREE from "three";
import { extrudeX, loft, Part, rrect, slab, thrown, turned, type P3 } from "./geo";
import { rng, type Materials } from "./materials";

/** The desk by the window, and what somebody left on it. */
export function buildRoom(m: Materials) {
  const g = new THREE.Group();
  const top = extrudeX(rrect(-0.42, -0.034, 0.56, 0, 0.006) as THREE.Shape, 2.6);
  // grain runs along the desk
  const p = top.attributes.position, uv = top.attributes.uv;
  for (let i = 0; i < p.count; i++) uv.setXY(i, p.getX(i) / 1.9 + 0.5, (p.getZ(i) + p.getY(i)) / 0.95 + 0.5);
  const parts = new Part().add(m.wood, top);

  const wall = new THREE.Mesh(new THREE.PlaneGeometry(40, 4.2), m.wall);
  wall.position.set(0, 1.2, -0.62);
  wall.receiveShadow = true;
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(40, 5), m.floor);
  floor.rotation.x = -Math.PI / 2;
  floor.position.set(0, -0.74, 1.8);
  floor.receiveShadow = true;

  // open notebook: two leaves falling away from the spine
  const book = new THREE.Group();
  const leaf = new THREE.PlaneGeometry(0.3, 0.21, 60, 1).rotateX(-Math.PI / 2);
  const lp = leaf.attributes.position;
  for (let i = 0; i < lp.count; i++) {
    const a = Math.abs(lp.getX(i)) / 0.15;
    lp.setY(i, 0.0035 + 0.0085 * Math.sin(Math.min(1, a * 1.7) * Math.PI * 0.5) * (1 - a * a * 0.72));
  }
  leaf.computeVertexNormals();
  const pageM = new THREE.Mesh(leaf, m.page);
  pageM.castShadow = pageM.receiveShadow = true;
  const cover = new Part().add(m.leather, slab(0.306, 0.0024, 0.216, 0, 0.0012, 0)).add(m.paper, slab(0.297, 0.002, 0.208, 0, 0.0034, 0)).build();
  book.add(pageM, cover);
  book.position.set(0.02, 0, 0.255);
  book.rotation.y = 0.1;

  const pen = new Part()
    .add(m.black, new THREE.CylinderGeometry(0.0043, 0.0043, 0.112, 24).rotateZ(Math.PI / 2))
    .add(m.steel, new THREE.CylinderGeometry(0.0043, 0.0009, 0.018, 24).rotateZ(Math.PI / 2).translate(-0.065, 0, 0), slab(0.036, 0.0008, 0.0024, 0.036, 0.0052, 0))
    .build();
  pen.position.set(0.1, 0.0148, 0.272);
  pen.rotation.set(0, 0.62, -0.02);

  // stoneware mug
  const mug = new Part()
    .add(m.glaze, turned([[0, 0.002], [0.028, 0], [0.034, 0.004], [0.0385, 0.02], [0.0395, 0.082], [0.0388, 0.084], [0.0375, 0.084], [0.0366, 0.082], [0.0355, 0.02], [0.028, 0.008], [0, 0.007]], 96))
    .add(m.glaze, loft([[0.038, 0.068, 0], [0.058, 0.066, 0], [0.066, 0.046, 0], [0.056, 0.026, 0], [0.037, 0.022, 0]] as P3[], [0.0038, 0.0062], { seg: 40, rad: 16 }))
    .add(m.coffee, new THREE.CylinderGeometry(0.0362, 0.0362, 0.0006, 64).translate(0, 0.07, 0))
    .build();
  mug.position.set(0.44, 0, 0.13);
  mug.rotation.y = -0.6;

  const books = new Part();
  let y = 0;
  for (const [w, h, d, r, mat] of [[0.235, 0.026, 0.165, 0.05, m.linenB], [0.215, 0.02, 0.15, -0.1, m.linenA], [0.2, 0.014, 0.135, 0.16, m.leather]] as const) {
    const put = (b: THREE.BufferGeometry) => b.rotateY(r).translate(-0.68, y, -0.24);
    books.add(mat, put(slab(w, 0.0022, d, 0, 0.0011, 0)), put(slab(w, 0.0022, d, 0, h - 0.0011, 0)), put(slab(0.003, h, d, -w / 2, h / 2, 0)));
    books.add(m.paper, put(slab(w - 0.008, h - 0.0044, d - 0.008, 0, h / 2, 0)));
    y += h;
  }

  // eucalyptus in a clay vase — mostly there for the shadow it throws
  const vx = 0.7, vz = -0.3;
  const plant = new Part().add(m.clay, turned([[0, 0], ...thrown([[0.034, 0], [0.05, 0.02], [0.057, 0.06], [0.047, 0.105], [0.024, 0.14], [0.02, 0.165], [0.026, 0.178]]), [0.022, 0.178], [0.016, 0.165], [0, 0.15]], 72).translate(vx, 0, vz));
  const r = rng(41);
  const disc = new THREE.CircleGeometry(1, 14);
  const dp = disc.attributes.position;
  for (let i = 0; i < dp.count; i++) dp.setZ(i, dp.getX(i) * dp.getX(i) * 0.24);
  disc.computeVertexNormals();
  for (const [dx, dy, dz] of [[-0.17, 0.5, 0.05], [0.03, 0.58, -0.05], [0.19, 0.42, 0.09], [-0.07, 0.4, 0.13], [0.11, 0.52, 0.02]]) {
    const pts: P3[] = [[vx, 0.12, vz], [vx + dx * 0.24, 0.12 + dy * 0.42, vz + dz * 0.3], [vx + dx * 0.62, 0.12 + dy * 0.78, vz + dz * 0.7], [vx + dx, 0.12 + dy, vz + dz]];
    plant.add(m.twig, loft(pts, [0.0021, 0.0021, 0.0016, 0.0009] as unknown as number[], { seg: 26, rad: 7 }));
    const c = new THREE.CatmullRomCurve3(pts.map((q) => new THREE.Vector3(...q)));
    for (let i = 0; i < 17; i++) {
      const u = 0.34 + (i / 17) * 0.66;
      const at = c.getPoint(u);
      const s = 0.024 * (1.12 - u * 0.62) * (0.8 + r() * 0.4);
      const side = (i % 2 ? 1 : -1) * (0.7 + r() * 0.5);
      const q = new THREE.Quaternion().setFromEuler(new THREE.Euler(-0.5 + r() * 0.9, side * 0.8 + r() * 0.5, side * 0.5));
      plant.add(m.leaf, disc.clone().scale(s, s * 0.92, s).translate(0, s, 0).applyQuaternion(q).translate(at.x, at.y, at.z));
    }
  }
  g.add(parts.build(), wall, floor, book, pen, mug, books.build(), plant.build());
  return g;
}

/** Seamless paper: a floor that bends up into the background. */
export function buildStudio(m: Materials) {
  const pts: [number, number][] = [[4, 0], [-0.9, 0]];
  for (let i = 1; i <= 14; i++) {
    const a = (i / 14) * (Math.PI / 2);
    pts.push([-0.9 - Math.sin(a) * 0.8, 0.8 - Math.cos(a) * 0.8]);
  }
  pts.push([-1.7, 40]);
  const pos: number[] = [], idx: number[] = [], uv: number[] = [];
  pts.forEach(([z, y], i) => {
    pos.push(-40, y, z, 40, y, z);
    uv.push(0, i / pts.length, 1, i / pts.length);
    if (i) idx.push(i * 2 - 2, i * 2 - 1, i * 2, i * 2 - 1, i * 2 + 1, i * 2);
  });
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  g.computeVertexNormals();
  const mesh = new THREE.Mesh(g, m.cyc);
  mesh.receiveShadow = true;
  return mesh;
}

/** Never drawn, only casts: the window the sun comes through. */
export function buildWindow() {
  const s = new THREE.Shape();
  s.moveTo(-6, -6);
  s.lineTo(6, -6);
  s.lineTo(6, 6);
  s.lineTo(-6, 6);
  s.closePath();
  const pw = 0.36, ph = 0.46, gap = 0.045;
  for (let i = 0; i < 3; i++) {
    for (let j = 0; j < 2; j++) {
      const x = (i - 1.5) * (pw + gap) + gap / 2, y = (j - 1) * (ph + gap) + gap / 2;
      s.holes.push(rrect(x, y, x + pw, y + ph, 0.002, new THREE.Path()));
    }
  }
  const mesh = new THREE.Mesh(new THREE.ShapeGeometry(s), new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false, side: THREE.DoubleSide }));
  mesh.castShadow = true;
  mesh.scale.setScalar(0.62);
  return mesh;
}
