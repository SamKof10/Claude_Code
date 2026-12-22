import * as THREE from "three";

/* ── the mud ──────────────────────────────────────────────────────────
   One set of uniforms drives every surface on the bike. Mud is a layer in
   the shader, not a texture: it is lifted by noise anchored to the part it
   sits on, so it turns with the wheel, and `uWipe` is a plane in world
   space, so whatever the brush has passed is actually clean.            */
export const mud = {
  uDirt: { value: 1 },
  /** Everything with world x below this has been washed. */
  uWipe: { value: -99 },
  uWet: { value: 0 },
};

const NOISE = /* glsl */ `
  float h31(vec3 p){ p = fract(p*.1031); p += dot(p, p.zyx+31.32); return fract((p.x+p.y)*p.z); }
  float vn(vec3 p){
    vec3 i=floor(p), f=fract(p); f=f*f*(3.-2.*f);
    return mix(mix(mix(h31(i),h31(i+vec3(1,0,0)),f.x),mix(h31(i+vec3(0,1,0)),h31(i+vec3(1,1,0)),f.x),f.y),
               mix(mix(h31(i+vec3(0,0,1)),h31(i+vec3(1,0,1)),f.x),mix(h31(i+vec3(0,1,1)),h31(i+vec3(1,1,1)),f.x),f.y),f.z);
  }
  float fbm(vec3 p){ return vn(p)*.55 + vn(p*2.1+7.)*.3 + vn(p*4.3+3.)*.15; }
`;

export function muddy<T extends THREE.MeshStandardMaterial>(mat: T): T {
  mat.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, mud);
    s.vertexShader = s.vertexShader
      .replace("#include <common>", `#include <common>
        attribute float aMud; varying float vMud; varying vec3 vObj; varying vec3 vWP;`)
      .replace("#include <begin_vertex>", `#include <begin_vertex>
        vMud = aMud; vObj = position; vWP = (modelMatrix * vec4(position,1.)).xyz;`);
    s.fragmentShader = s.fragmentShader
      .replace("#include <common>", `#include <common>
        uniform float uDirt, uWipe, uWet; varying float vMud; varying vec3 vObj; varying vec3 vWP;
        ${NOISE}
        float gMud, gFilm, gH, gWet;`)
      .replace("#include <color_fragment>", `#include <color_fragment>
        {
          float n = fbm(vObj*13.), f = fbm(vObj*70.+4.);
          float edge = uWipe + (fbm(vWP*9.)-.5)*.16;
          float keep = smoothstep(edge-.05, edge+.06, vWP.x) * uDirt;
          float v = vMud*.95 + (n-.5)*1.25 + (f-.5)*.55;
          float cover = v - (1.-keep)*1.6 - .1;
          float aa = max(fwidth(cover), .035);
          gMud = smoothstep(.5-aa, .5+aa, cover);
          gFilm = keep * smoothstep(.12,.95, vMud*.8+n*.4) * .5;
          gH = smoothstep(.4,.78,cover)*(.4+f*.9);
          gWet = uWet*(1.-keep);
          vec3 dust = vec3(.088,.066,.046)*(.7+f*.6);
          vec3 clay = mix(vec3(.022,.0145,.009), vec3(.094,.064,.038), smoothstep(.28,.8,f*.65+n*.45));
          diffuseColor.rgb = mix(diffuseColor.rgb, dust, gFilm);
          diffuseColor.rgb = mix(diffuseColor.rgb, clay, gMud);
        }`)
      .replace("#include <roughnessmap_fragment>", `#include <roughnessmap_fragment>
        float bead = smoothstep(.62,.74, vn(vWP*210.));
        roughnessFactor = mix(roughnessFactor, mix(roughnessFactor*.55, .05, bead), gWet*(1.-gMud));
        roughnessFactor = mix(roughnessFactor, .82, gFilm);
        roughnessFactor = mix(roughnessFactor, mix(.95,.5,smoothstep(.55,.3,gH)), gMud);`)
      .replace("#include <metalnessmap_fragment>", `#include <metalnessmap_fragment>
        metalnessFactor *= (1.-gMud)*(1.-gFilm*.85);`)
      .replace("#include <normal_fragment_maps>", `#include <normal_fragment_maps>
        {
          float hh = gH*.0042 + bead*gWet*(1.-gMud)*.0007;
          vec3 sx = dFdx(-vViewPosition), sy = dFdy(-vViewPosition);
          vec3 r1 = cross(sy, normal), r2 = cross(normal, sx);
          float det = dot(sx, r1);
          vec3 gr = sign(det)*(dFdx(hh)*r1 + dFdy(hh)*r2);
          normal = normalize(abs(det)*normal - gr);
        }`);
  };
  mat.customProgramCacheKey = () => "mud";
  return mat;
}

/* ── canvas textures ──────────────────────────────────────────────── */

export function canvasTexture(w: number, h: number, draw: (c: CanvasRenderingContext2D) => void, srgb = true) {
  const el = document.createElement("canvas");
  el.width = w;
  el.height = h;
  const ctx = el.getContext("2d")!;
  draw(ctx);
  const t = new THREE.CanvasTexture(el);
  t.anisotropy = 8;
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

/** Lettering is drawn again once the webfonts have arrived. */
const lettering: (() => void)[] = [];
export function textTexture(w: number, h: number, draw: (c: CanvasRenderingContext2D) => void) {
  const t = canvasTexture(w, h, draw);
  lettering.push(() => {
    const c = (t.image as HTMLCanvasElement).getContext("2d")!;
    c.clearRect(0, 0, w, h);
    draw(c);
    t.needsUpdate = true;
  });
  return t;
}
export const repaintLettering = () => lettering.forEach((f) => f());

/** Deterministic, so two loads of the page look the same. */
export function rng(seed: number) {
  let s = seed;
  return () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };
}

function grain(w: number, h: number, sx: number, sy: number, lo: number, hi: number, seed: number) {
  return canvasTexture(w, h, (c) => {
    const r = rng(seed);
    c.fillStyle = `rgb(${(lo + hi) / 2},${(lo + hi) / 2},${(lo + hi) / 2})`;
    c.fillRect(0, 0, w, h);
    for (let i = 0; i < (w * h) / (sx * sy) / 0.6; i++) {
      const v = lo + r() * (hi - lo);
      c.fillStyle = `rgba(${v},${v},${v},.5)`;
      c.fillRect(r() * w, r() * h, sx * (0.4 + r()), sy * (0.4 + r()));
    }
  }, false);
}

/** Fractal cloud, by stretching ever finer random grids over each other. */
function clouds(size: number, seed: number) {
  return canvasTexture(size, size, (c) => {
    const r = rng(seed);
    c.fillStyle = "#8a8a8a";
    c.fillRect(0, 0, size, size);
    c.imageSmoothingQuality = "high";
    for (const [n, a] of [[5, 0.5], [11, 0.42], [27, 0.34], [70, 0.26], [190, 0.2], [512, 0.16]]) {
      const g = document.createElement("canvas");
      g.width = g.height = n;
      const d = g.getContext("2d")!;
      const im = d.createImageData(n, n);
      for (let i = 0; i < n * n; i++) {
        const v = r() * 255;
        im.data.set([v, v, v, 255], i * 4);
      }
      d.putImageData(im, 0, 0);
      c.globalAlpha = a;
      c.drawImage(g, 0, 0, size, size);
    }
    c.globalAlpha = 1;
    for (let i = 0; i < 90; i++) {
      c.strokeStyle = `rgba(255,255,255,${0.03 + r() * 0.06})`;
      c.beginPath();
      const x = r() * size, y = r() * size, a = r() * 6.3, l = 20 + r() * 130;
      c.moveTo(x, y);
      c.lineTo(x + Math.cos(a) * l, y + Math.sin(a) * l);
      c.stroke();
    }
  }, false);
}

export function displayFont() {
  const v = getComputedStyle(document.documentElement).getPropertyValue("--font-archivo").trim();
  return `${v || "Archivo"}, Arial, sans-serif`;
}
export function monoFont() {
  const v = getComputedStyle(document.documentElement).getPropertyValue("--font-mono-face").trim();
  return v ? `${v}, monospace` : "monospace";
}

/** MUD in one colour, ROOM in the other. Returns the drawn width. */
export function wordmark(c: CanvasRenderingContext2D, x: number, y: number, size: number, a = "#e9eae5", b = "#c8f249") {
  c.font = `800 ${size}px ${displayFont()}`;
  c.fillStyle = a;
  c.fillText("MUD", x, y);
  const w = c.measureText("MUD").width;
  c.fillStyle = b;
  c.fillText("ROOM", x + w, y);
  return w + c.measureText("ROOM").width;
}

function std(p: THREE.MeshStandardMaterialParameters) {
  return new THREE.MeshStandardMaterial(p);
}

export function createMaterials() {
  const brushed = grain(512, 512, 3, 160, 70, 175, 7);
  brushed.wrapS = brushed.wrapT = THREE.RepeatWrapping;
  brushed.repeat.set(1.4, 1);
  const powder = grain(256, 256, 1.6, 1.6, 120, 200, 11);
  powder.wrapS = powder.wrapT = THREE.RepeatWrapping;
  powder.repeat.set(6, 6);
  const concrete = clouds(1024, 23);
  concrete.wrapS = concrete.wrapT = THREE.MirroredRepeatWrapping;
  concrete.repeat.set(4, 4);

  const decal = textTexture(1024, 128, (c) => {
    c.clearRect(0, 0, 1024, 128);
    c.textBaseline = "middle";
    const w = wordmark(c, 0, 0, 104);
    c.clearRect(0, 0, 1024, 128);
    wordmark(c, (1024 - w) / 2, 68, 104);
  });
  const tyreText = textTexture(2048, 64, (c) => {
    c.clearRect(0, 0, 2048, 64);
    c.textBaseline = "middle";
    c.fillStyle = "rgba(233,234,229,.82)";
    for (const x of [90, 1114]) {
      c.font = `800 46px ${displayFont()}`;
      c.fillText("MUDROOM", x, 34);
      c.font = `500 24px ${displayFont()}`;
      c.fillText("ALL-MOUNTAIN  ·  TUBELESS READY", x + 270, 34);
    }
  });

  return {
    /* bike */
    paint: muddy(new THREE.MeshPhysicalMaterial({ color: 0x1d2125, metalness: 0.45, roughness: 0.36, clearcoat: 1, clearcoatRoughness: 0.16, envMapIntensity: 1.7 })),
    alloy: muddy(std({ color: 0x23272b, metalness: 0.9, roughness: 0.42, envMapIntensity: 1.3 })),
    dark: muddy(std({ color: 0x15181a, metalness: 0.6, roughness: 0.4, envMapIntensity: 1.6 })),
    steel: muddy(std({ color: 0xa9b0b5, metalness: 1, roughness: 0.27, envMapIntensity: 1.25 })),
    cog: muddy(std({ color: 0x6d7378, metalness: 1, roughness: 0.34, envMapIntensity: 1.2 })),
    gold: muddy(std({ color: 0xb98436, metalness: 1, roughness: 0.2, envMapIntensity: 1.4 })),
    stanchion: muddy(std({ color: 0x1b1d20, metalness: 0.95, roughness: 0.13, envMapIntensity: 1.7 })),
    rubber: muddy(std({ color: 0x17181a, metalness: 0, roughness: 0.8 })),
    grip: muddy(std({ color: 0x16181a, metalness: 0, roughness: 0.62 })),
    hivis: muddy(std({ color: 0xc8f249, metalness: 0.1, roughness: 0.4 })),
    decal: muddy(std({ map: decal, transparent: true, roughness: 0.4, polygonOffset: true, polygonOffsetFactor: -2, depthWrite: false })),
    tyreText: muddy(std({ map: tyreText, transparent: true, roughness: 0.85, polygonOffset: true, polygonOffsetFactor: -2, depthWrite: false })),
    /* machine */
    shell: new THREE.MeshPhysicalMaterial({ color: 0x20252a, metalness: 0.45, roughness: 0.5, roughnessMap: powder, clearcoat: 0.4, clearcoatRoughness: 0.42, envMapIntensity: 2.1 }),
    trim: std({ color: 0x0c0e10, metalness: 0.7, roughness: 0.42, envMapIntensity: 1.2 }),
    inox: std({ color: 0xa3abb0, metalness: 0.6, roughness: 0.72, roughnessMap: brushed, envMapIntensity: 0.9 }),
    chrome: std({ color: 0xc4cacd, metalness: 1, roughness: 0.18, envMapIntensity: 1.2 }),
    grate: std({ color: 0x33393d, metalness: 0.9, roughness: 0.45 }),
    led: new THREE.MeshBasicMaterial({ color: new THREE.Color(2.4, 2.5, 2.55) }),
    strip: new THREE.MeshBasicMaterial({ color: new THREE.Color(0xc8f249).multiplyScalar(1.5) }),
    glass: new THREE.MeshPhysicalMaterial({ color: 0x000000, metalness: 0, roughness: 0.03, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, envMapIntensity: 1.1, specularIntensity: 1 }),
    concrete,
  };
}
export type Materials = ReturnType<typeof createMaterials>;

/** A photo studio in the dark: long softboxes, nothing else. */
export function studioEnvironment(renderer: THREE.WebGLRenderer) {
  const s = new THREE.Scene();
  s.background = new THREE.Color(0x07090a);
  const lamp = (w: number, h: number, i: number, pos: P, tint = 0xf2f6f8) => {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ color: new THREE.Color(tint).multiplyScalar(i), side: THREE.DoubleSide }));
    m.position.set(...pos);
    m.lookAt(0, 0.6, 0);
    s.add(m);
  };
  type P = [number, number, number];
  lamp(9, 1.6, 9, [0, 6, 1.5]);
  lamp(1.2, 5, 7, [-7, 2.6, 3.5]);
  lamp(0.8, 5, 11, [7, 2.4, 2.5]);
  lamp(8, 0.5, 6, [0, 2.2, -7]);
  lamp(7, 1.4, 2.6, [1.5, 4.6, 8]);
  lamp(1.1, 4, 4.5, [5.5, 2, 7]);
  lamp(1.1, 4, 3, [-5.5, 2, 7]);
  lamp(4, 0.4, 1.6, [-3, 0.4, 7], 0xdfe9c0);
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(30, 30), new THREE.MeshBasicMaterial({ color: 0x0c0e0f }));
  floor.rotation.x = -Math.PI / 2;
  floor.position.y = -1;
  s.add(floor);
  const pm = new THREE.PMREMGenerator(renderer);
  const rt = pm.fromScene(s, 0.02);
  pm.dispose();
  return rt.texture;
}
