import * as THREE from "three";
import type { BikeId } from "@/lib/bikes";
import { buildBike, type BikeModel } from "./bike";
import { buildMachine, DIM, type MachineState } from "./machine";
import { createMaterials, displayFont, repaintLettering, monoFont, mud, studioEnvironment } from "./materials";
import { buildWater } from "./water";

const BG = 0x0b0d0e;
export const clamp01 = (v: number) => Math.min(1, Math.max(0, v));
export const span = (t: number, a: number, b: number) => clamp01((t - a) / (b - a));
export const smooth = (v: number) => v * v * (3 - 2 * v);
export const mix = (a: number, b: number, t: number) => a + (b - a) * t;

export interface Shot {
  pos: [number, number, number];
  look: [number, number, number];
  fov?: number;
  /** Slides the picture without moving the camera; fractions of the frame. */
  shift?: [number, number];
  roll?: number;
}

export interface SceneState extends MachineState {
  shot: Shot;
  bike: BikeId | null;
  bikeX: number;
  bikeYaw: number;
  /** Extra wheel rotation on top of what the distance implies, radians. */
  wheel: number;
  steer: number;
  dirt: number;
  wipe: number;
  wet: number;
  flow: number;
  machine: boolean;
  /** Brushes on their own, without the cabinet. */
  rigOnly: boolean;
  shell: string;
  time: number;
}

export const REST: SceneState = {
  shot: { pos: [2.6, 1.5, 5.4], look: [0, 0.95, 0], fov: 30 },
  bike: "enduro", bikeX: DIM.park, bikeYaw: 0, wheel: 0, steer: 0,
  dirt: 1, wipe: -99, wet: 0, flow: 0,
  door: 0, brushX: -1.24, brushIn: 0, spin: 0, explode: 0, wetGlass: 0, led: 1, progress: 0, running: false,
  machine: true, rigOnly: false, shell: "#20252a", time: 0,
};

export type Draw = (dt: number, now: number) => SceneState | null;

interface View {
  canvas: HTMLCanvasElement;
  ctx: CanvasRenderingContext2D;
  draw: Draw;
  visible: boolean;
  w: number;
  h: number;
  painted: boolean;
}

/** Catmull-Rom through the shots, so the camera never stops at a cut. */
export function path(keys: [number, Shot][], t: number): Shot {
  let i = 0;
  while (i < keys.length - 2 && t > keys[i + 1][0]) i++;
  const [t1, b] = keys[i], [t2, c] = keys[i + 1];
  const a = keys[Math.max(0, i - 1)], d = keys[Math.min(keys.length - 1, i + 2)];
  const u = clamp01((t - t1) / (t2 - t1));
  const h = (p0: number, p1: number, p2: number, p3: number) => {
    // tangents scaled by the real key spacing; uneven keys overshoot otherwise
    const m1 = ((p2 - p0) / Math.max(1e-4, t2 - a[0])) * (t2 - t1);
    const m2 = ((p3 - p1) / Math.max(1e-4, d[0] - t1)) * (t2 - t1);
    const u2 = u * u, u3 = u2 * u;
    return (2 * u3 - 3 * u2 + 1) * p1 + (u3 - 2 * u2 + u) * m1 + (-2 * u3 + 3 * u2) * p2 + (u3 - u2) * m2;
  };
  const v3 = (k: "pos" | "look") => [0, 1, 2].map((j) => h(a[1][k][j], b[k][j], c[k][j], d[1][k][j])) as [number, number, number];
  const s = (x: Shot, j: number) => x.shift?.[j] ?? 0;
  return {
    pos: v3("pos"), look: v3("look"),
    fov: h(a[1].fov ?? 32, b.fov ?? 32, c.fov ?? 32, d[1].fov ?? 32),
    shift: [mix(s(b, 0), s(c, 0), smooth(u)), mix(s(b, 1), s(c, 1), smooth(u))],
    roll: h(a[1].roll ?? 0, b.roll ?? 0, c.roll ?? 0, d[1].roll ?? 0),
  };
}

/** Height of the ground under a wheel: flat, ramp, bay floor, ramp, flat. */
function ground(x: number) {
  const d = Math.abs(x) - DIM.hx;
  return d <= 0 ? DIM.floor : d >= DIM.ramp ? 0 : DIM.floor * (1 - d / DIM.ramp);
}

/**
 * One WebGL context for the whole page. Sections register a 2D canvas and a
 * function that says what the scene looks like right now; the engine renders
 * only what is on screen and copies it across. Browsers cap live contexts,
 * and a bike per section would mean paying for the geometry four times.
 */
class Engine {
  readonly reduced: boolean;
  private r: THREE.WebGLRenderer;
  private scene = new THREE.Scene();
  private cam = new THREE.PerspectiveCamera(32, 1, 0.05, 60);
  private mirrorCam = new THREE.PerspectiveCamera();
  private mirror: THREE.WebGLRenderTarget | null = null;
  private mirrorMatrix = new THREE.Matrix4();
  private mats: ReturnType<typeof createMaterials>;
  private machine: ReturnType<typeof buildMachine>;
  private water: ReturnType<typeof buildWater>;
  private bikes = new Map<BikeId, BikeModel>();
  private bay: THREE.SpotLight;
  private fill: THREE.PointLight;
  private key: THREE.DirectionalLight;
  private floor: THREE.Mesh;
  private contact: THREE.Mesh;
  private views = new Set<View>();
  private last = 0;
  private raf = 0;
  private dpr: number;
  private slow = 0;
  private frames = 0;
  private readonly small: boolean;

  constructor() {
    this.reduced = matchMedia("(prefers-reduced-motion: reduce)").matches;
    this.small = Math.min(innerWidth, innerHeight) < 600 || matchMedia("(pointer: coarse)").matches;
    this.r = new THREE.WebGLRenderer({ antialias: true, powerPreference: "high-performance", alpha: false });
    this.dpr = Math.min(devicePixelRatio || 1, this.small ? 1.6 : 1.75);
    this.r.setPixelRatio(1);
    this.r.outputColorSpace = THREE.SRGBColorSpace;
    this.r.toneMapping = THREE.ACESFilmicToneMapping;
    this.r.toneMappingExposure = 1.12;
    this.r.shadowMap.enabled = true;
    this.r.shadowMap.type = THREE.PCFSoftShadowMap;
    this.r.localClippingEnabled = true;
    this.r.setScissorTest(true);
    this.r.domElement.addEventListener("webglcontextlost", (e) => e.preventDefault());

    this.mats = createMaterials();
    this.scene.background = new THREE.Color(BG);
    this.scene.fog = new THREE.Fog(BG, 5.5, 13);
    this.scene.environment = studioEnvironment(this.r);
    this.scene.environmentIntensity = 0.62;

    this.key = new THREE.DirectionalLight(0xfff4e6, 1.7);
    this.key.castShadow = true;
    this.key.shadow.mapSize.setScalar(this.small ? 1024 : 2048);
    Object.assign(this.key.shadow.camera, { left: -2.6, right: 2.6, top: 2.6, bottom: -2.2, near: 0.5, far: 12 });
    this.key.shadow.bias = -0.0004;
    this.key.shadow.normalBias = 0.012;
    this.scene.add(this.key, this.key.target);

    this.bay = new THREE.SpotLight(0xeaf4f8, 20, 4.4, 1.3, 0.9, 1.2);
    this.bay.position.set(DIM.park, 1.7, 0.08);
    this.bay.target.position.set(DIM.park, 0, 0);
    this.bay.castShadow = true;
    this.bay.shadow.mapSize.setScalar(1024);
    this.bay.shadow.bias = -0.0006;
    this.bay.shadow.normalBias = 0.01;
    this.fill = new THREE.PointLight(0xdcebf0, 1.3, 3.4, 1.3);
    this.fill.position.set(DIM.park, 1.1, 0.42);
    this.scene.add(this.bay, this.bay.target, this.fill);

    this.machine = buildMachine(this.mats);
    this.water = buildWater(this.small ? 1500 : 3600);
    this.floor = this.makeFloor();
    this.contact = makeContact();
    this.scene.add(this.machine.group, this.water.group, this.floor, this.contact);

    // canvas text falls back silently until the webfonts are really there
    const fam = displayFont().split(",")[0], mono = monoFont().split(",")[0];
    Promise.all([document.fonts.load(`800 40px ${fam}`), document.fonts.load(`800 40px ${mono}`)])
      .then(() => { this.machine.repaint(); repaintLettering(); }).catch(() => {});
  }

  private makeFloor() {
    const useMirror = !this.small;
    if (useMirror) this.mirror = new THREE.WebGLRenderTarget(960, 600, { type: THREE.HalfFloatType, samples: 2, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter });
    const mat = new THREE.MeshStandardMaterial({ color: 0x131618, roughness: 0.75, roughnessMap: this.mats.concrete, metalness: 0.1, envMapIntensity: 0.35 });
    if (this.mirror) {
      const rt = this.mirror;
      mat.onBeforeCompile = (s) => {
        s.uniforms.tMirror = { value: rt.texture };
        s.uniforms.uMirror = { value: this.mirrorMatrix };
        s.vertexShader = s.vertexShader.replace("#include <common>", "#include <common>\nuniform mat4 uMirror; varying vec4 vMir;")
          .replace("#include <begin_vertex>", "#include <begin_vertex>\nvMir = uMirror * modelMatrix * vec4(position,1.);");
        s.fragmentShader = s.fragmentShader.replace("#include <common>", "#include <common>\nuniform sampler2D tMirror; varying vec4 vMir;")
          .replace("#include <opaque_fragment>", `
            {
              vec2 q = vMir.xy/vMir.w; float rr = texture2D(roughnessMap, vRoughnessMapUv).g;
              q += (rr-.55)*.012;
              vec3 m = vec3(0.); float lod = 1.4+rr*3.2;
              m += textureLod(tMirror, q, lod).rgb*.4;
              m += textureLod(tMirror, q+vec2(.004,.006), lod).rgb*.2 + textureLod(tMirror, q+vec2(-.004,.009), lod).rgb*.2 + textureLod(tMirror, q+vec2(0.,-.006), lod).rgb*.2;
              float fr = pow(1.-saturate(dot(normalize(vViewPosition), normal)), 2.2);
              outgoingLight += min(m, vec3(2.5))*(.09+fr*.5);
            }
            #include <opaque_fragment>`);
      };
    }
    const f = new THREE.Mesh(new THREE.CircleGeometry(18, 64), mat);
    f.rotation.x = -Math.PI / 2;
    f.receiveShadow = true;
    return f;
  }

  private bike(id: BikeId) {
    let b = this.bikes.get(id);
    if (!b) {
      b = buildBike(id, this.mats);
      this.bikes.set(id, b);
      this.scene.add(b.group);
    }
    return b;
  }

  /** Builds a model ahead of time, when nothing else is going on. */
  warm(id: BikeId) {
    this.bike(id).group.visible = false;
  }

  add(canvas: HTMLCanvasElement, draw: Draw) {
    const v: View = { canvas, ctx: canvas.getContext("2d", { alpha: false })!, draw, visible: false, w: 0, h: 0, painted: false };
    const io = new IntersectionObserver(([e]) => { v.visible = e.isIntersecting; if (v.visible) this.wake(); }, { rootMargin: "15% 0px" });
    const size = () => {
      const b = canvas.getBoundingClientRect();
      v.w = b.width;
      v.h = b.height;
      v.painted = false;
      this.wake();
    };
    const ro = new ResizeObserver(size);
    io.observe(canvas);
    ro.observe(canvas);
    this.views.add(v);
    return () => { io.disconnect(); ro.disconnect(); this.views.delete(v); };
  }

  wake() {
    if (!this.raf) this.raf = requestAnimationFrame(this.tick);
  }

  private tick = (now: number) => {
    this.raf = 0;
    const dt = Math.min(0.06, (now - this.last) / 1000);
    const real = now - this.last;
    this.last = now;
    let any = false;
    for (const v of this.views) {
      if (!v.visible || v.w < 2 || document.hidden) continue;
      any = true;
      const s = v.draw(dt, now / 1000);
      if (s) this.render(v, s);
    }
    if (!any) return;
    // drop resolution before dropping frames
    if (real < 250 && ++this.frames > 40) {
      this.slow = this.slow * 0.95 + real * 0.05;
      if (this.slow > 27 && this.dpr > 0.8) {
        this.dpr = Math.max(0.8, this.dpr * 0.84);
        this.slow = 16;
        this.frames = 0;
      }
    }
    this.raf = requestAnimationFrame(this.tick);
  };

  private render(v: View, s: SceneState) {
    const w = Math.round(v.w * this.dpr), h = Math.round(v.h * this.dpr);
    if (v.canvas.width !== w || v.canvas.height !== h) {
      v.canvas.width = w;
      v.canvas.height = h;
    }
    const el = this.r.domElement;
    if (el.width < w || el.height < h) this.r.setSize(Math.max(el.width, w), Math.max(el.height, h), false);
    this.pose(s, w / h);

    if (this.mirror) this.reflect();
    this.r.setRenderTarget(null);
    this.r.setViewport(0, 0, w, h);
    this.r.setScissor(0, 0, w, h);
    this.r.render(this.scene, this.cam);
    this.r.shadowMap.autoUpdate = true;
    v.ctx.drawImage(el, 0, el.height - h, w, h, 0, 0, w, h);
    if (!v.painted) {
      v.painted = true;
      v.canvas.dataset.ready = "1";
    }
  }

  private pose(s: SceneState, aspect: number) {
    const { shot } = s;
    const c = this.cam;
    c.aspect = aspect;
    c.fov = shot.fov ?? 32;
    // shots are composed for 16:10; narrower frames open the lens instead
    // of cropping the subject
    if (aspect < 1.5) c.fov = (2 * Math.atan((Math.tan((c.fov * Math.PI) / 360) * Math.min(1.5 / aspect, 2.7))) * 180) / Math.PI;
    c.position.set(...shot.pos);
    c.up.set(0, 1, 0);
    c.lookAt(...shot.look);
    if (shot.roll) c.rotateZ(shot.roll);
    const [sx, sy] = shot.shift ?? [0, 0];
    if (sx || sy) c.setViewOffset(1000, 1000, -sx * 1000, sy * 1000, 1000, 1000);
    else c.clearViewOffset();
    c.updateProjectionMatrix();
    c.updateMatrixWorld();

    let model: BikeModel | null = null;
    if (s.bike) model = this.bike(s.bike);
    for (const b of this.bikes.values()) b.group.visible = b === model;
    if (model) {
      const g = model.group;
      const half = model.wheelbase / 2;
      const yr = s.machine ? ground(s.bikeX - half) : 0, yf = s.machine ? ground(s.bikeX + half) : 0;
      g.position.set(s.bikeX, (yr + yf) / 2, 0);
      g.rotation.set(0, s.bikeYaw, Math.atan2(yf - yr, half * 2));
      model.roll(s.bikeX / model.wheelR + s.wheel);
      model.steer(s.steer);
    }
    this.contact.visible = !!model && (!s.machine || s.bikeX > DIM.hx + DIM.ramp + 0.3);
    this.contact.position.set(s.bikeX, 0.004, 0);
    this.contact.rotation.set(0, s.bikeYaw, 0);
    (this.floor.material as THREE.MeshStandardMaterial).color.set(s.machine ? 0x131618 : 0x090b0c);
    mud.uDirt.value = s.dirt;
    mud.uWipe.value = s.wipe;
    mud.uWet.value = s.wet;

    this.mats.shell.color.set(s.shell);
    const M = this.machine;
    M.group.visible = s.machine || s.rigOnly;
    if (M.group.visible) {
      const px = s.bikeX;
      M.set(s, (x) => { const d = x - px; return s.bike ? DIM.floor + (d > 0.18 ? 1.12 : d > -0.45 ? 1.03 : 0.78) - Math.max(0, Math.abs(d) - 0.72) : 0.9; });
      const p = M.parts;
      for (const g of [p.front, p.back, p.roof, p.base, p.lining, ...p.ends]) g.visible = !s.rigOnly;
      p.rig.position.y = s.rigOnly ? -DIM.floor : 0;
    }
    this.bay.visible = this.fill.visible = s.machine;
    this.bay.intensity = 20 * s.led;
    this.fill.intensity = 1.3 * s.led;
    this.key.position.set(shot.look[0] + 2.2, 4.6, 4.2);
    this.key.target.position.set(s.bike && !s.machine ? s.bikeX : 0, 0.6, 0);
    this.key.intensity = s.machine ? 1.5 : 3.1;
    this.scene.environmentIntensity = s.machine ? 0.85 : 1.25;
    this.water.group.position.y = s.rigOnly ? -DIM.floor : 0;
    this.water.set(s.flow, s.time, s.dirt * 0.8);
  }

  private reflect() {
    const c = this.cam, m = this.mirrorCam;
    // mirror the camera itself in y = 0, keep its exact projection
    const e = new THREE.Vector3(), t = new THREE.Vector3(), u = new THREE.Vector3();
    e.setFromMatrixPosition(c.matrixWorld);
    c.getWorldDirection(t).add(e);
    u.set(0, 1, 0).applyQuaternion(c.quaternion);
    m.position.set(e.x, -e.y, e.z);
    m.up.set(-u.x, u.y, -u.z);
    m.lookAt(t.x, -t.y, t.z);
    m.updateMatrixWorld();
    m.projectionMatrix.copy(c.projectionMatrix);
    m.projectionMatrixInverse.copy(c.projectionMatrixInverse);
    this.mirrorMatrix.set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1).multiply(m.projectionMatrix).multiply(m.matrixWorldInverse);
    this.floor.visible = false;
    this.r.setRenderTarget(this.mirror);
    this.r.render(this.scene, m);
    this.floor.visible = true;
    // the shadow maps are still good for the main pass
    this.r.shadowMap.autoUpdate = false;
  }
}

/** The soft dark patch under two tyres that a shadow map never resolves. */
function makeContact() {
  const c = document.createElement("canvas");
  c.width = 512;
  c.height = 128;
  const x = c.getContext("2d")!;
  const blob = (cx: number, rx: number, ry: number, a: number) => {
    x.save();
    x.translate(cx, 64);
    x.scale(rx, ry);
    const g = x.createRadialGradient(0, 0, 0, 0, 0, 1);
    g.addColorStop(0, `rgba(0,0,0,${a})`);
    g.addColorStop(1, "rgba(0,0,0,0)");
    x.fillStyle = g;
    x.fillRect(-1, -1, 2, 2);
    x.restore();
  };
  blob(256, 250, 58, 0.55);
  blob(110, 62, 20, 0.95);
  blob(402, 62, 20, 0.95);
  const g = new THREE.PlaneGeometry(2.1, 0.52).rotateX(-Math.PI / 2);
  const m = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(c), transparent: true, depthWrite: false }));
  m.renderOrder = 1;
  return m;
}

let engine: Engine | null | undefined;
/** null when the browser has no WebGL; callers keep their drawn fallback. */
export function getEngine(): Engine | null {
  if (engine === undefined) {
    try {
      engine = new Engine();
    } catch {
      engine = null;
    }
  }
  return engine;
}
export type { Engine };
