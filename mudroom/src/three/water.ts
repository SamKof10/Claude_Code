import * as THREE from "three";
import { DIM, NOZZLES } from "./machine";
import { rng } from "./materials";

/**
 * Every drop is a stretched quad whose whole flight is solved in the vertex
 * shader from a seed and the clock, so a few thousand of them cost the CPU
 * nothing.
 */
export function buildWater(count: number) {
  const g = new THREE.InstancedBufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute([-1, 0, 0, 1, 0, 0, 1, 1, 0, -1, 1, 0], 3));
  g.setIndex([0, 1, 2, 0, 2, 3]);
  const r = rng(5);
  const org = new Float32Array(count * 3), vel = new Float32Array(count * 3), seed = new Float32Array(count * 4);
  for (let i = 0; i < count; i++) {
    const kind = i % 10 < 6 ? 0 : i % 10 < 8 ? 1 : 2;
    if (kind === 0) {
      const [x, y, z] = NOZZLES[i % NOZZLES.length];
      org.set([x, y - 0.06, z], i * 3);
      const a = r() * Math.PI * 2, s = Math.sqrt(r()) * 1.15;
      vel.set([Math.cos(a) * s, -3.4 - r() * 1.6, Math.sin(a) * s * 0.7 - z * 1.2], i * 3);
      seed.set([r(), 2.5 + r() * 0.7, 0.0016 + r() * 0.0016, r()], i * 4);
    } else if (kind === 1) {
      org.set([-1.05 + Math.floor(r() * 8) * 0.3, 0.62, -DIM.hz + 0.15], i * 3);
      vel.set([(r() - 0.5) * 1.1, (r() - 0.35) * 1.4, 2.4 + r() * 1.4], i * 3);
      seed.set([r(), 2.8 + r(), 0.0014 + r() * 0.0014, r()], i * 4);
    } else {
      // bounce: thrown back up off the frame and the grate
      org.set([-1.2 + r() * 1.95, DIM.floor + (r() < 0.55 ? 0 : 0.2 + r() * 0.75), (r() - 0.5) * 0.55], i * 3);
      vel.set([(r() - 0.5) * 1.7, 0.7 + r() * 1.5, (r() - 0.5) * 1.5], i * 3);
      seed.set([r(), 2 + r() * 1.2, 0.0014 + r() * 0.0022, r()], i * 4);
    }
  }
  g.setAttribute("aOrg", new THREE.InstancedBufferAttribute(org, 3));
  g.setAttribute("aVel", new THREE.InstancedBufferAttribute(vel, 3));
  g.setAttribute("aSeed", new THREE.InstancedBufferAttribute(seed, 4));
  const uniforms = { uTime: { value: 0 }, uFlow: { value: 0 }, uMuddy: { value: 0 } };
  const mat = new THREE.ShaderMaterial({
    uniforms, transparent: true, depthWrite: false, side: THREE.DoubleSide,
    vertexShader: /* glsl */ `
      attribute vec3 aOrg, aVel; attribute vec4 aSeed; uniform float uTime, uFlow; varying float vA; varying vec2 vP; varying float vLow;
      void main(){
        float life = fract(uTime*aSeed.y*.62 + aSeed.x), t = life/aSeed.y*1.55;
        vec3 g = vec3(0.,-9.8,0.);
        vec3 p = aOrg + aVel*t + .5*g*t*t, v = aVel + g*t;
        float on = step(aSeed.w, uFlow) * step(${(DIM.floor - 0.01).toFixed(3)}, p.y);
        vec4 a = viewMatrix*vec4(p,1.), b = viewMatrix*vec4(p - v*.013,1.);
        vec2 d = b.xy-a.xy; float l = max(length(d),1e-5); vec2 n = vec2(-d.y,d.x)/l;
        vec4 q = mix(a,b,position.y); q.xy += n*position.x*aSeed.z*(1.+position.y*-.35);
        vA = on*(1.-life*.45); vP = position.xy; vLow = 1.-smoothstep(.2,1.1,p.y);
        gl_Position = on>.5 ? projectionMatrix*q : vec4(2.,2.,2.,1.);
      }`,
    fragmentShader: /* glsl */ `
      varying float vA; varying vec2 vP; varying float vLow; uniform float uMuddy;
      void main(){
        float e = 1.-vP.x*vP.x; float hl = smoothstep(.5,1.,1.-abs(vP.x+.25));
        vec3 c = mix(vec3(.50,.66,.73), vec3(.95,1.,1.), hl);
        c = mix(c, vec3(.30,.20,.11), vLow*uMuddy*.7);
        gl_FragColor = vec4(c, e*vA*(.34+hl*.36)*(1.-vP.y*.75));
        #include <colorspace_fragment>
      }`,
  });
  const mesh = new THREE.Mesh(g, mat);
  mesh.frustumCulled = false;
  mesh.renderOrder = 2;

  /* mist, as a handful of soft cards */
  const mist = new THREE.Group();
  const cv = document.createElement("canvas");
  cv.width = cv.height = 128;
  const c = cv.getContext("2d")!;
  const gr = c.createRadialGradient(64, 64, 0, 64, 64, 64);
  gr.addColorStop(0, "rgba(205,228,236,.5)");
  gr.addColorStop(0.5, "rgba(190,215,225,.17)");
  gr.addColorStop(1, "rgba(190,215,225,0)");
  c.fillStyle = gr;
  c.fillRect(0, 0, 128, 128);
  const tex = new THREE.CanvasTexture(cv);
  const cards: { s: THREE.Sprite; p: number; x: number; y: number; z: number }[] = [];
  for (let i = 0; i < 16; i++) {
    const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true, depthWrite: false, opacity: 0 }));
    s.scale.setScalar(0.7 + r() * 0.7);
    cards.push({ s, p: r() * 6, x: -1.15 + r() * 1.8, y: 0.3 + r() * 0.9, z: (r() - 0.5) * 0.7 });
    s.renderOrder = 3;
    mist.add(s);
  }
  const group = new THREE.Group();
  group.add(mesh, mist);
  return {
    group,
    set(flow: number, time: number, muddy: number) {
      group.visible = flow > 0.004;
      uniforms.uFlow.value = flow;
      uniforms.uTime.value = time;
      uniforms.uMuddy.value = muddy;
      for (const m of cards) {
        m.s.position.set(m.x + Math.sin(time * 0.5 + m.p) * 0.12, m.y + Math.sin(time * 0.8 + m.p * 2) * 0.09, m.z);
        (m.s.material as THREE.SpriteMaterial).opacity = flow * (0.2 + 0.09 * Math.sin(time + m.p));
      }
    },
  };
}
