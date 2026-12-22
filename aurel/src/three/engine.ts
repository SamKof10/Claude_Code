import * as THREE from "three";
import { RectAreaLightUniformsLib } from "three/examples/jsm/lights/RectAreaLightUniformsLib.js";
import { daylight, sunPath } from "@/lib/day";
import type { FinishId } from "@/lib/products";
import { buildLamp, LAMP, type Mount } from "./lamp";
import { createMaterials, emitted, rng, studioEnvironment } from "./materials";
import { buildRoom, buildStudio, buildWindow } from "./room";

export { LAMP };
export const clamp01 = (v: number) => Math.min(1, Math.max(0, v));
export const span = (t: number, a: number, b: number) => clamp01((t - a) / (b - a));
export const smooth = (v: number) => v * v * (3 - 2 * v);
export const mix = (a: number, b: number, t: number) => a + (b - a) * t;

type V3 = [number, number, number];
export interface Shot {
  pos: V3;
  look: V3;
  fov?: number;
  /** Slides the picture without moving the camera; fractions of the frame. */
  shift?: [number, number];
  roll?: number;
}

export interface SceneState {
  shot: Shot;
  set: "room" | "studio";
  mount: Mount;
  finish: FinishId;
  /** Bar length in metres. */
  len: number;
  kelvin: number;
  /** Lamp output, 0–1. */
  lum: number;
  explode: number;
  /** Rotation of the wheel on the base, radians. */
  dial: number;
  /** Rotation of the whole lamp, radians. */
  yaw: number;
  /** Hour of the waking day, 0 = 06:00, 1 = 23:00. Room only. */
  hour: number;
  /** Cold ceiling light, 0–1. Room only. */
  ceiling: number;
  /** Studio brightness, 0 night to 1 paper white. */
  studio: number;
  /** Where the studio key light stands, radians around the lamp. */
  key: number;
  time: number;
}

export const REST: SceneState = {
  shot: { pos: [0.9, 0.5, 2], look: [0, 0.24, 0], fov: 28 },
  set: "studio", mount: "stand", finish: "graphite", len: 0.84,
  kelvin: 3600, lum: 0.9, explode: 0, dial: 0, yaw: 0, hour: 0.3, ceiling: 0, studio: 1, key: 0.7, time: 0,
};

export type Draw = (dt: number, now: number) => SceneState | null;

interface View {
  canvas: HTMLCanvasElement;
  ctx: CanvasRenderingContext2D;
  draw: Draw;
  visible: boolean;
  w: number;
  h: number;
  /** The last state drawn; an unchanged one costs nothing. */
  key: string;
}

/** Hermite spline through the shots, so the camera never stops at a cut. */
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
  const v3 = (k: "pos" | "look") => [0, 1, 2].map((j) => h(a[1][k][j], b[k][j], c[k][j], d[1][k][j])) as V3;
  const s = (x: Shot, j: number) => x.shift?.[j] ?? 0;
  return {
    pos: v3("pos"), look: v3("look"),
    fov: h(a[1].fov ?? 30, b.fov ?? 30, c.fov ?? 30, d[1].fov ?? 30),
    shift: [mix(s(b, 0), s(c, 0), smooth(u)), mix(s(b, 1), s(c, 1), smooth(u))],
    roll: h(a[1].roll ?? 0, b.roll ?? 0, c.roll ?? 0, d[1].roll ?? 0),
  };
}

function aim(c: THREE.PerspectiveCamera, shot: Shot, aspect: number) {
  c.aspect = aspect;
  c.fov = shot.fov ?? 30;
  // shots are composed for 16:10; narrower frames open the lens instead of
  // cropping the subject
  if (aspect < 1.5) c.fov = (2 * Math.atan((Math.tan((c.fov * Math.PI) / 360) * Math.min(1.5 / aspect, 2.1))) * 180) / Math.PI;
  c.position.set(...shot.pos);
  c.up.set(0, 1, 0);
  c.lookAt(...shot.look);
  if (shot.roll) c.rotateZ(shot.roll);
  const [sx, sy] = shot.shift ?? [0, 0];
  if (sx || sy) c.setViewOffset(1000, 1000, -sx * 1000, sy * 1000, 1000, 1000);
  else c.clearViewOffset();
  c.updateProjectionMatrix();
  c.updateMatrixWorld();
}

const probe = new THREE.PerspectiveCamera(30, 1, 0.02, 30);
/** Where a point in the scene lands in the frame, as fractions of it. */
export function project(shot: Shot, aspect: number, p: V3): [number, number] {
  aim(probe, shot, aspect);
  const v = new THREE.Vector3(...p).project(probe);
  return [v.x / 2 + 0.5, 0.5 - v.y / 2];
}

/**
 * One WebGL context for the whole page. Sections register a 2D canvas and a
 * function that says what the scene looks like right now; the engine renders
 * only what is on screen and has changed, and copies it across.
 */
class Engine {
  readonly reduced: boolean;
  private r: THREE.WebGLRenderer;
  private scene = new THREE.Scene();
  private cam = new THREE.PerspectiveCamera(30, 1, 0.02, 30);
  private m: ReturnType<typeof createMaterials>;
  private lamp: ReturnType<typeof buildLamp>;
  private room: THREE.Group;
  private studio: THREE.Mesh;
  private window: THREE.Mesh;
  private sun: THREE.SpotLight;
  private sky: THREE.HemisphereLight;
  private rect: THREE.RectAreaLight;
  private spots: THREE.SpotLight[];
  private air: ReturnType<typeof makeAir>;
  private dust: ReturnType<typeof makeDust>;
  private contact: THREE.Mesh;
  private bg = new THREE.Color();
  private glow = new THREE.Color();
  private views = new Set<View>();
  private last = 0;
  private raf = 0;
  private dpr: number;
  private slow = 0;
  private frames = 0;

  constructor() {
    this.reduced = matchMedia("(prefers-reduced-motion: reduce)").matches;
    const small = Math.min(innerWidth, innerHeight) < 600 || matchMedia("(pointer: coarse)").matches;
    this.r = new THREE.WebGLRenderer({ antialias: true, powerPreference: "high-performance", alpha: false });
    this.dpr = Math.min(devicePixelRatio || 1, small ? 1.6 : 1.75);
    this.r.setPixelRatio(1);
    this.r.outputColorSpace = THREE.SRGBColorSpace;
    this.r.toneMapping = THREE.ACESFilmicToneMapping;
    this.r.shadowMap.enabled = true;
    this.r.shadowMap.type = THREE.PCFSoftShadowMap;
    this.r.setScissorTest(true);
    this.r.domElement.addEventListener("webglcontextlost", (e) => e.preventDefault());
    RectAreaLightUniformsLib.init();

    this.m = createMaterials();
    this.scene.background = this.bg;
    this.scene.environment = studioEnvironment(this.r);

    // a far spot, not a directional light: outside its cone there is no sun,
    // so the wall beyond the window stays in the shade
    this.sun = new THREE.SpotLight(0xffffff, 3, 0, 0.3, 0, 0);
    this.sun.castShadow = true;
    this.sun.shadow.mapSize.setScalar(small ? 1024 : 2048);
    this.sun.shadow.camera.near = 1.5;
    this.sun.shadow.camera.far = 12;
    this.sun.shadow.bias = -0.0002;
    this.sun.shadow.normalBias = 0.004;
    this.sun.shadow.radius = 3;
    this.sky = new THREE.HemisphereLight(0xffffff, 0x8a735c, 1);
    this.rect = new THREE.RectAreaLight(0xffffff, 1, 0.8, 0.036);
    this.rect.rotation.x = -Math.PI / 2;
    // the soft light is the rectangle; two spots along it carry the shadows
    this.spots = [-1, 1].map(() => {
      const s = new THREE.SpotLight(0xffffff, 1, 0, 1.36, 0.85, 2);
      s.castShadow = true;
      s.shadow.mapSize.setScalar(1024);
      s.shadow.bias = -0.0008;
      s.shadow.normalBias = 0.003;
      s.shadow.radius = 5;
      s.shadow.camera.near = 0.03;
      s.shadow.camera.far = 3;
      this.scene.add(s, s.target);
      return s;
    });
    this.scene.add(this.sun, this.sun.target, this.sky, this.rect);

    this.lamp = buildLamp(this.m);
    this.room = buildRoom(this.m);
    this.studio = buildStudio(this.m);
    this.window = buildWindow();
    this.air = makeAir();
    this.dust = makeDust(small ? 160 : 380);
    this.contact = makeContact();
    this.scene.add(this.lamp.group, this.room, this.studio, this.window, this.air.mesh, this.dust.points, this.contact);
  }

  add(canvas: HTMLCanvasElement, draw: Draw) {
    const v: View = { canvas, ctx: canvas.getContext("2d", { alpha: false })!, draw, visible: false, w: 0, h: 0, key: "" };
    const io = new IntersectionObserver(([e]) => { v.visible = e.isIntersecting; if (v.visible) this.wake(); }, { rootMargin: "15% 0px" });
    const ro = new ResizeObserver(() => {
      // layout size: a card that is still scaling in must not render small
      v.w = canvas.clientWidth;
      v.h = canvas.clientHeight;
      v.key = "";
      this.wake();
    });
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
    const real = now - this.last;
    const dt = Math.min(0.06, real / 1000);
    this.last = now;
    let any = false, drew = false;
    for (const v of this.views) {
      if (!v.visible || v.w < 2 || document.hidden) continue;
      any = true;
      const s = v.draw(dt, now / 1000);
      if (!s) continue;
      const key = JSON.stringify(s) + this.dpr;
      if (key === v.key) continue;
      v.key = key;
      drew = true;
      this.render(v, s);
    }
    if (!any) return;
    // drop resolution before dropping frames
    if (drew && real < 250 && ++this.frames > 40) {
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
    this.r.setViewport(0, 0, w, h);
    this.r.setScissor(0, 0, w, h);
    this.r.render(this.scene, this.cam);
    v.ctx.drawImage(el, 0, el.height - h, w, h, 0, 0, w, h);
    v.canvas.dataset.ready = "1";
  }

  private pose(s: SceneState, aspect: number) {
    const { m } = this;
    aim(this.cam, s.shot, aspect);
    const room = s.set === "room";
    this.room.visible = room;
    this.studio.visible = !room;
    this.contact.visible = !room;

    m.finish(s.finish);
    this.lamp.group.rotation.y = s.yaw;
    const L = this.lamp.set(s.mount, s.len, s.explode, s.dial);

    /* the lamp's own light */
    emitted(s.kelvin, this.glow);
    const day = room ? daylight(s.hour) : s.studio;
    L.bar.opal.emissive.copy(this.glow).multiplyScalar(s.lum * mix(5.2, 3.4, day));
    L.mark.color.copy(this.glow).multiplyScalar(0.25 + s.lum * 1.6);
    m.lens.emissive.copy(this.glow).multiplyScalar(s.lum * 0.07);
    const warm = 1 - span(s.kelvin, 1800, 5600);
    const drive = [1.1 - warm * 0.75, 0.35 + warm * 0.85, 0.25 + warm * 1.1, 0.15 + warm * 0.8, 0.75 - warm * 0.55];
    const tint = [0xeaf2ff, 0xffd7a0, 0xff9a1f, 0xff2a12, 0x28d8ff];
    L.bar.led.forEach((x, i) => x.color.set(tint[i]).multiplyScalar(s.lum * drive[i] * 3.6));
    const c = Math.cos(s.yaw), n = Math.sin(s.yaw);
    const at = (x: number, z: number): [number, number] => [x * c + z * n, z * c - x * n];
    const [bx, bz] = at(L.x, L.z);
    const y = L.face - 0.006;
    this.rect.color.copy(this.glow);
    this.rect.width = s.len - 0.02;
    this.rect.position.set(bx, y, bz);
    this.rect.rotation.set(-Math.PI / 2, 0, s.yaw);
    // the longer bar carries more emitters, not brighter ones
    this.rect.intensity = s.lum * 34;
    this.spots.forEach((p, i) => {
      const [x, z] = at(L.x + (i ? 1 : -1) * s.len * 0.27, L.z + 0.004);
      p.position.set(x, y, z);
      p.target.position.set(x, y - 1, z + 0.12);
      p.color.copy(this.glow);
      p.intensity = s.lum * 0.62 * (s.len / 0.84);
    });

    /* everything else that shines */
    if (room) {
      const u = sunPath(s.hour), a = u * Math.PI;
      const up = Math.max(0, Math.sin(a));
      const low = 1 - span(up, 0.15, 0.85);
      const dir = new THREE.Vector3(-Math.cos(a) * 1.25, 0.3 + up * 0.62, 1.15).normalize();
      this.sun.color.setRGB(1, mix(0.95, 0.5, low), mix(0.88, 0.2, low), THREE.LinearSRGBColorSpace);
      this.sun.intensity = u >= 1 ? 0 : 4.6 * smooth(span(up, 0, 0.4));
      this.sun.target.position.set(0, 0.22, -0.3);
      this.sun.position.copy(this.sun.target.position).addScaledVector(dir, 5.5);
      this.sun.angle = 0.29;
      this.sun.penumbra = 0;
      this.window.visible = true;
      this.window.position.copy(this.sun.target.position).addScaledVector(dir, 2.1);
      this.window.lookAt(this.sun.target.position);
      this.window.translateX(mix(-0.26, 0.26, u));
      this.window.translateY(mix(0.01, 0.1, up));
      this.sky.color.setRGB(mix(0.32, 0.9, day), mix(0.4, 0.95, day), mix(0.62, 1, day), THREE.LinearSRGBColorSpace);
      this.sky.groundColor.set(0x8a6a4c);
      this.sky.intensity = mix(0.05, 2.1, day) + s.ceiling * 1.9;
      if (s.ceiling) this.sky.color.lerp(new THREE.Color(0.72, 0.9, 1.08), s.ceiling);
      this.scene.environmentIntensity = mix(0.035, 0.62, day) + s.ceiling * 0.5;
      this.r.toneMappingExposure = mix(1.02, 0.86, Math.max(day, s.ceiling));
      this.bg.setRGB(0.55 * day + 0.004, 0.5 * day + 0.004, 0.43 * day + 0.005);
    } else {
      const k = s.studio;
      this.window.visible = false;
      this.sun.color.setRGB(1, 0.97, 0.92);
      this.sun.intensity = 3 * k;
      this.sun.target.position.set(0, 0.22, 0);
      this.sun.position.set(Math.sin(s.key) * -4.6, 5.4, Math.cos(s.key) * 4);
      this.sun.angle = 0.42;
      this.sun.penumbra = 1;
      this.sky.color.set(0xffffff);
      this.sky.groundColor.set(0xe8dfd2);
      this.sky.intensity = mix(0.02, 1.15, k);
      this.scene.environmentIntensity = mix(0.14, 0.9, k);
      this.r.toneMappingExposure = 1;
      m.cyc.color.setRGB(mix(0.1, 0.82, k), mix(0.097, 0.765, k), mix(0.095, 0.69, k), THREE.LinearSRGBColorSpace);
      this.bg.copy(m.cyc.color).multiplyScalar(mix(0.05, 1, k));
      (this.contact.material as THREE.MeshBasicMaterial).opacity = 0.55 * (0.4 + 0.6 * k);
      const [cx, cz] = at(s.mount === "arch" ? -0.36 : 0, 0);
      const cs = s.mount === "arch" ? 1.28 : s.mount === "clip" ? 1.45 : 1;
      this.contact.position.set(cx, 0.0012, cz);
      this.contact.scale.setScalar(cs);
    }

    /* light you can see in the air */
    const dark = 1 - Math.max(day, s.ceiling);
    this.air.set(this.cam, [bx, y, bz], s.len, s.yaw, this.glow, s.lum * mix(0.12, 1, dark) * (1 - s.explode * 0.6));
    this.dust.set([bx, y, bz], s.len, this.glow, s.lum * dark * dark, s.time);
  }
}

/** Halo round the bar and the faint curtain below it, on one quad. */
function makeAir() {
  const mat = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    uniforms: { uColor: { value: new THREE.Color() }, uGain: { value: 1 }, uHalf: { value: 0.4 } },
    vertexShader: `varying vec2 q; void main(){ q = position.xy; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.); }`,
    fragmentShader: `
      varying vec2 q; uniform vec3 uColor; uniform float uGain, uHalf;
      void main(){
        vec2 d = vec2(max(abs(q.x)-uHalf, 0.), q.y);
        float r = length(d);
        float halo = exp(-r*46.)*.5 + exp(-r*13.)*.13;
        float drop = max(-q.y, 0.);
        float w = uHalf + drop*.42;
        float edge = smoothstep(w, w-.05-drop*.55, abs(q.x));
        float beam = step(q.y, 0.) * edge * exp(-drop*5.2) * .075;
        float fade = smoothstep(.62, .3, r);
        gl_FragColor = vec4(uColor * (halo+beam) * uGain * fade, 1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(2.4, 1.5), mat);
  mesh.renderOrder = 5;
  const e = new THREE.Vector3();
  return {
    mesh,
    set(cam: THREE.Camera, at: V3, len: number, yaw: number, color: THREE.Color, gain: number) {
      mesh.visible = gain > 0.01;
      mesh.position.set(...at);
      // turn round the bar's own axis until it faces the camera
      e.copy(cam.position).sub(mesh.position).applyAxisAngle(new THREE.Vector3(0, 1, 0), -yaw);
      mesh.rotation.set(0, yaw, 0);
      mesh.rotateX(-Math.atan2(e.y, e.z) * 0.85);
      mat.uniforms.uColor.value.copy(color);
      mat.uniforms.uGain.value = gain;
      mat.uniforms.uHalf.value = len / 2 - 0.02;
    },
  };
}

function makeDust(n: number) {
  const r = rng(9);
  const pos = new Float32Array(n * 3), seed = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    pos.set([r() * 2 - 1, r(), r() * 2 - 1], i * 3);
    seed[i] = r();
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.BufferAttribute(pos, 3));
  g.setAttribute("seed", new THREE.BufferAttribute(seed, 1));
  const mat = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    uniforms: { uColor: { value: new THREE.Color() }, uGain: { value: 1 }, uTime: { value: 0 }, uHalf: { value: 0.4 }, uAt: { value: new THREE.Vector3() } },
    vertexShader: `
      attribute float seed; uniform float uTime, uHalf; uniform vec3 uAt; varying float vA;
      void main(){
        float y = fract(position.y - uTime*(.006+seed*.012));
        float drop = y*.42;
        vec3 p = vec3(position.x*(uHalf+drop*.35), -drop, position.z*(.03+drop*.45));
        p.x += sin(uTime*.23+seed*40.)*.02; p.z += cos(uTime*.19+seed*70.)*.02;
        vA = smoothstep(0.,.1,y)*smoothstep(1.,.7,y)*(1.-y*.6)*(.35+.65*abs(sin(uTime*(.4+seed)+seed*30.)));
        vec4 mv = modelViewMatrix * vec4(p+uAt, 1.);
        gl_Position = projectionMatrix * mv;
        gl_PointSize = min((.7+seed*1.3)*1.5/max(.25,-mv.z), 5.);
      }`,
    fragmentShader: `varying float vA; uniform vec3 uColor; uniform float uGain;
      void main(){ float d = length(gl_PointCoord-.5); gl_FragColor = vec4(uColor*smoothstep(.5,.05,d)*vA*uGain*.38, 1.);
        #include <colorspace_fragment>
      }`,
  });
  const points = new THREE.Points(g, mat);
  points.frustumCulled = false;
  points.renderOrder = 6;
  return {
    points,
    set(at: V3, len: number, color: THREE.Color, gain: number, time: number) {
      points.visible = gain > 0.05;
      const u = mat.uniforms;
      u.uAt.value.set(...at);
      u.uColor.value.copy(color);
      u.uGain.value = gain;
      u.uTime.value = time;
      u.uHalf.value = len / 2;
    },
  };
}

/** The dark line right where the base meets the ground. */
function makeContact() {
  const c = document.createElement("canvas");
  c.width = c.height = 256;
  const x = c.getContext("2d")!;
  const g = x.createRadialGradient(128, 128, 0, 128, 128, 128);
  g.addColorStop(0, "rgba(40,30,20,1)");
  g.addColorStop(0.56, "rgba(40,30,20,.85)");
  g.addColorStop(0.72, "rgba(40,30,20,.28)");
  g.addColorStop(1, "rgba(40,30,20,0)");
  x.fillStyle = g;
  x.fillRect(0, 0, 256, 256);
  const m = new THREE.Mesh(new THREE.PlaneGeometry(0.29, 0.29).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(c), transparent: true, depthWrite: false }));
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
