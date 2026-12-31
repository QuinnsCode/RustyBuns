// The study's paint and its camera. The paint is worked out in metres on each plate: panel lines with real depth, wear
// at the plate's own edges, fasteners, streaks, pits, heat staining. The camera adds up many frames, each with the sun
// and one patch of the sky moved a little and both casting shadows, so crevices go dark the way they do in a photograph.
import * as THREE from "three";
import type { Coat } from "./kit.ts";

export const NOISE = /* glsl */ `
  float h1(vec2 p){ vec3 q = fract(vec3(p.xyx) * .1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
  float h3(vec3 p){ p = fract(p * .1031); p += dot(p, p.zyx + 31.32); return fract((p.x + p.y) * p.z); }
  float n2(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(h1(i), h1(i + vec2(1, 0)), f.x), mix(h1(i + vec2(0, 1)), h1(i + 1.), f.x), f.y); }
  float n3(vec3 p){ vec3 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f);
    return mix(mix(mix(h3(i), h3(i + vec3(1,0,0)), f.x), mix(h3(i + vec3(0,1,0)), h3(i + vec3(1,1,0)), f.x), f.y), mix(mix(h3(i + vec3(0,0,1)), h3(i + vec3(1,0,1)), f.x), mix(h3(i + vec3(0,1,1)), h3(i + vec3(1,1,1)), f.x), f.y), f.z); }
  float f2(vec2 p){ return .5 * n2(p) + .27 * n2(p * 2.1 + 7.) + .15 * n2(p * 4.3 + 3.) + .08 * n2(p * 8.7 + 5.); }
  float f3(vec3 p){ return .5 * n3(p) + .27 * n3(p * 2.1 + 7.) + .15 * n3(p * 4.3 + 3.) + .08 * n3(p * 8.7 + 5.); }`;

const SURFACE = /* glsl */ `
  varying vec4 vRect; varying vec3 vTone; varying vec3 vHull; varying vec2 vM;
  ${NOISE}
  float gPanel, gLine, gBolt;
  /* The height of the skin at a point, in metres: two sizes of panel, their lines, fasteners along them. */
  float skin(vec2 p, float px){
    if (vRect.z <= 0.) { gPanel = .5; gLine = 0.; gBolt = 0.; return 0.; }
    p += vTone.x * 311.; float h = 0., d = 1e3, d2 = 1e3;
    /* A panel is cut in two, one way or the other, until chance says stop: never the same size twice in a row, never brick. */
    vec2 s = vec2(46., 23.), c = floor(p / s), o = p - c * s; float id = h1(c + 1.7);
    for (int i = 0; i < 6; i++) { float r = h1(vec2(id * 91.7, float(i) * 3.1 + 1.)); if (i > 1 && r < .3) break;
      bool along = s.x > s.y * (.8 + 1.6 * h1(vec2(id * 37., float(i)))); float k = r > .66 ? .5 : r > .48 ? .3 : .7, w = along ? s.x : s.y, x = along ? o.x : o.y, m = w * k; bool hi = x > m;
      float e = abs(x - m); if (i < 3) d = min(d, e); else d2 = min(d2, e);
      if (along) { o.x = hi ? x - m : x; s.x = hi ? w - m : m; } else { o.y = hi ? x - m : x; s.y = hi ? w - m : m; }
      id = h1(vec2(id * 53.3 + float(i), hi ? 7.1 : 2.3)); }
    vec2 e = min(o, s - o); gPanel = id;
    float w = .1 + px * .5, line = 1. - smoothstep(w * .4, w, d), w2 = .05 + px * .5, fine = 1. - smoothstep(w2 * .4, w2, d2);
    line *= clamp(.42 / px, .1, 1.); fine *= clamp(.16 / px, 0., .75); gLine = max(line, fine * .6);
    h += (gPanel - .5) * .1 * clamp(1. - px, 0., 1.) - line * .16 - fine * .07;
    vec2 b = vec2(abs(e.x - .36), fract(p.y / 1.1) * 1.1 - .55), b2 = vec2(fract(p.x / 1.1) * 1.1 - .55, abs(e.y - .36));
    gBolt = (1. - smoothstep(.05, .11, min(length(b), length(b2)))) * clamp(1.4 - px * 8., 0., 1.); h += gBolt * .04;
    return h;
  }`;

type Look = { color: number; rough: number; metal: number; wear: number; grime: number; /** How dark the gap round each plate is. */ seam?: number };
const LOOKS: { readonly [C in Coat]?: Look } = {
  armour: { color: 0x707c8b, rough: 0.52, metal: 0.24, wear: 1, grime: 1 },
  band: { color: 0x141f39, rough: 0.5, metal: 0.18, wear: 1.15, grime: 0.8 },
  dark: { color: 0x33373c, rough: 0.6, metal: 0.55, wear: 0.4, grime: 1 },
  metal: { color: 0x8a8580, rough: 0.38, metal: 0.95, wear: 0.2, grime: 0.8 },
  radiator: { color: 0x17181a, rough: 0.78, metal: 0.1, wear: 0.25, grime: 0.5 },
  // The civilian's: new paint, polished trim, planked decks, a garden.
  cream: { color: 0xa8a294, rough: 0.4, metal: 0.04, wear: 0, grime: 0.04, seam: 0 },
  brass: { color: 0xb8893f, rough: 0.3, metal: 0.95, wear: 0, grime: 0.2, seam: 0 },
  teak: { color: 0x5f3f2a, rough: 0.7, metal: 0, wear: 0, grime: 0.2, seam: 0 },
  leaf: { color: 0x33602a, rough: 0.9, metal: 0, wear: 0, grime: 0.2, seam: 0 },
  burn: { color: 0x6b625a, rough: 0.42, metal: 0.9, wear: 0, grime: 0.6 },
};
const GLOW: { readonly [C in Coat]?: [number, number] } = { port: [0xffd9a0, 5], lamp: [0xe8f1ff, 14], drive: [0x9fc8ff, 9], bay: [0xffe2b8, 2.2], window: [0xffdba6, 3.4], pool: [0x49c4dc, 1.1] };

/** One coat's material. `wake`: how far aft the drive heat is felt from (x, metres). */
export function coat(c: Coat): THREE.Material {
  const glow = GLOW[c];
  if (glow) return glowing(new THREE.Color(glow[0]).multiplyScalar(glow[1]), c === "port" ? 1 : c === "window" ? 0.4 : 0);
  if (c === "glass") return new THREE.MeshStandardMaterial({ color: 0xbfd8e6, roughness: 0.08, metalness: 0.1, transparent: true, opacity: 0.16, depthWrite: false });
  if (c === "blind") return new THREE.MeshStandardMaterial({ color: 0x07090c, roughness: 0.18, metalness: 0.4 });
  const l = LOOKS[c]!, m = new THREE.MeshStandardMaterial({ color: l.color, roughness: l.rough, metalness: l.metal, side: THREE.FrontSide, shadowSide: THREE.DoubleSide });
  m.onBeforeCompile = (sh) => {
    sh.vertexShader = sh.vertexShader.replace("#include <common>", "#include <common>\nattribute vec4 aRect; attribute vec3 aTone; varying vec4 vRect; varying vec3 vTone; varying vec3 vHull; varying vec2 vM;")
      .replace("#include <begin_vertex>", "#include <begin_vertex>\nvRect = aRect; vTone = aTone; /* Dirt falls differently on each pod, though the pods are one pod. */ vHull = position + modelMatrix[3].xyz * vec3(3.7, 2.3, 1.9); vM = uv;");
    sh.fragmentShader = sh.fragmentShader.replace("#include <common>", `#include <common>\n${SURFACE}`)
      .replace("#include <color_fragment>", /* glsl */ `#include <color_fragment>
        float px = max(length(dFdx(vM)), length(dFdy(vM)));
        float h0 = skin(vM, px), panel = gPanel, line = gLine, bolt = gBolt;
        float edge = min(min(vRect.x, vRect.z - vRect.x), min(vRect.y, vRect.w - vRect.y));
        float big = f3(vHull * vec3(.0042, .011, .011) + 4.), mid = f3(vHull * vec3(.03, .06, .06)), fine = f2(vM * .9 + vTone.x * 50.);
        /* Paint gone at the edges, more where the noise says so, and in scuffs on the flat. */
        float ragged = f2(vM * .55 + vTone.y * 90.) * 1.5 + f2(vM * 2.3) * .6;
        float worn = ${l.wear.toFixed(2)} * (smoothstep(1.1 + px * .4, 0., edge - (ragged - 1.02) * 1.5) * .8 * clamp(1.3 - px * .28, .25, 1.) + smoothstep(.79, .9, f3(vHull * vec3(.045, .16, .16) + 9.) + fine * .18) * .7);
        worn = clamp(worn, 0., 1.);
        /* Streaks run aft from the seams and vents: dust and spent propellant blown back along the ship. */
        float across = abs(normalize(cross(dFdx(vHull), dFdy(vHull))).y) > .6 ? vHull.z : vHull.y;
        float streak = n2(vec2(vHull.x * .012, across * .23)) * n2(vec2(vHull.x * .05 + 9., across * .7 + 4.));
        float dirt = ${l.grime.toFixed(2)} * clamp(smoothstep(.38, .75, big) * .5 + smoothstep(.3, .65, streak) * .24 + smoothstep(.55, .75, mid) * .3, 0., 1.);
        float seam = smoothstep(3., 0., edge) * ${(l.seam ?? 0.22).toFixed(2)};
        vec3 paint = diffuseColor.rgb * (.93 + vTone.x * .13) * (.95 + panel * .09) * (.93 + fine * .14);
        /* A few plates are replacements, in primer or an older coat. */
        paint = mix(paint, vec3(.24, .2, .165) * (.8 + vTone.x * .5), step(.982, vTone.y) * ${c === "armour" ? ".55" : "0."});
        paint = mix(paint, paint * vec3(1.05, 1.01, .95), step(.8, panel) * .4);
        vec3 bare = vec3(.36, .37, .385) * (.7 + fine * .6);
        diffuseColor.rgb = mix(paint, bare, worn);
        diffuseColor.rgb *= (1. - line * .6) * (1. - dirt * .52) * (1. - seam * (1. - worn));
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.034, .035, .038), dirt * .3);
        /* Pits: old hits, a dark star round a bright nick. */
        float pit = 0., nick = 0.; { vec2 g = vM / 34. + vTone.x * 31., i = floor(g); if (h1(i) > ${l.seam === 0 ? "2." : ".8"}) { vec2 o = (fract(g) - .5 - (vec2(h1(i + 3.), h1(i + 5.)) - .5) * .5) * 34.; float R = .6 + 3.2 * pow(h1(i + 9.), 4.), d = length(o) / R; float a = atan(o.y, o.x);
          pit = smoothstep(3.4 + n2(vec2(a * 5., i.x)) * 3., .7, d); nick = smoothstep(.75, .45, d); } }
        diffuseColor.rgb = mix(diffuseColor.rgb * (1. - pit * .65), vec3(.5, .48, .46), nick * .8);
        /* Heat: soot, then straw, violet and blue temper on what paint is left. */
        float hot = ${c === "radiator" ? "0." : "1."} * clamp(vTone.z * 1.25 - .15 + (big - .5) * .7 + (fine - .5) * .25, 0., 1.);
        vec3 temper = mix(vec3(.42, .3, .16), mix(vec3(.26, .15, .24), vec3(.13, .19, .3), smoothstep(.55, .85, hot)), smoothstep(.3, .6, hot));
        diffuseColor.rgb = mix(diffuseColor.rgb, temper * (.45 + fine * .6), smoothstep(.12, .55, hot) * .8);
        float eps = max(.04, px * .75);`)
      .replace("#include <roughnessmap_fragment>", `float roughnessFactor = clamp(roughness + (panel - .5) * .14 + (vTone.y - .5) * .16 + dirt * .2 - worn * .14 + (fine - .5) * .22 - hot * .1, .24, .95);`)
      .replace("#include <metalnessmap_fragment>", `float metalnessFactor = clamp(mix(metalness, .92, max(worn, max(nick, smoothstep(.2, .6, hot) * .8))) - dirt * .2, 0., 1.);`)
      .replace("#include <normal_fragment_maps>", /* glsl */ `
        { vec3 dpx = dFdx(-vViewPosition), dpy = dFdy(-vViewPosition); vec2 dux = dFdx(vM), duy = dFdy(vM); float det = dux.x * duy.y - dux.y * duy.x;
          if (abs(det) > 1e-12) { vec3 T = normalize((dpx * duy.y - dpy * dux.y) / det), B = normalize((dpy * dux.x - dpx * duy.x) / det);
            float hx = skin(vM + vec2(eps, 0.), px), hy = skin(vM + vec2(0., eps), px);
            float dent = f2(vM * .11 + vTone.x * 20.), dx = f2((vM + vec2(1., 0.)) * .11 + vTone.x * 20.), dy = f2((vM + vec2(0., 1.)) * .11 + vTone.x * 20.);
            normal = normalize(normal - T * ((hx - h0) / eps * .8 + (dx - dent) * .35) - B * ((hy - h0) / eps * .8 + (dy - dent) * .35)); } }`)
      .replace("#include <emissivemap_fragment>", c === "radiator" ? /* glsl */ `
        /* Radiators run hottest at the root (tone.z) and cool toward the tip: a dull cherry, never bright. */
        { float q = vTone.z * (.75 + .5 * f2(vHull.xy * .02 + vTone.x * 9.)); totalEmissiveRadiance += vec3(1.25, .2, .035) * pow(q, 3.) * .3 * (1. - line * .7); }` : "");
  };
  m.customProgramCacheKey = () => `study-${c}`;
  return m;
}

/** The stencils: ten rows of white-on-clear words, one under another. */
export const SIGNS = ["SOVEREIGN", "DN 01", "KEEP CLEAR OF DRIVE", "MAGAZINE 3", "LOCK 14", "NO TETHER", "HEAT PORT", "LIFT POINT", "DUSKWING FLEET", "RESOLUTE"] as const;
export function signs(): THREE.Material {
  const c = document.createElement("canvas"), g = c.getContext("2d")!; c.width = 2048; c.height = 2560; g.fillStyle = "#fff"; g.textBaseline = "middle";
  SIGNS.forEach((w, i) => { g.font = "700 200px 'Helvetica Neue', Arial, sans-serif"; const k = Math.min(1, 2000 / g.measureText(w).width); g.save(); g.translate(20, 128 + i * 256); g.scale(k, 1); g.fillText(w, 0, 0); g.restore(); });
  g.globalCompositeOperation = "destination-out"; let s = 5; const r = () => (s = (s * 16807) % 2147483647) / 2147483647; for (let i = 0; i < 5200; i++) { g.globalAlpha = r(); g.fillRect(r() * 2048, r() * 2560, 2 + r() * 18, 1 + r() * 5); }
  const t = new THREE.CanvasTexture(c); t.anisotropy = 16; t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter;
  return new THREE.MeshStandardMaterial({ map: t, transparent: true, color: 0xb9c2cc, roughness: 0.6, metalness: 0.1, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2, depthWrite: false });
}

/** Something lit. Ports differ one from the next: some warm, some cool, some nearly out. */
function glowing(c: THREE.Color, vary: number): THREE.Material {
  return new THREE.ShaderMaterial({
    uniforms: { c: { value: c } }, side: THREE.DoubleSide,
    vertexShader: "attribute vec3 aTone; varying vec3 vT; void main(){ vT = aTone; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }",
    fragmentShader: `uniform vec3 c; varying vec3 vT; void main(){ vec3 k = c; ${vary ? "vec3 all = k; k *= .12 + 1.2 * vT.x * vT.x; k = mix(k, dot(k, vec3(.33)) * vec3(.85, .97, 1.12), step(.86, vT.y));" + (vary < 1 ? `k = mix(all * .62, k, ${vary});` : "") : ""} gl_FragColor = vec4(k, 1.); }`,
  });
}

const PLATE = "varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0., 1.); }";
export type Shot = {
  /** Where the camera is and what it looks at, metres. */ from: THREE.Vector3; at: THREE.Vector3; fov: number;
  /** Toward the sun, and toward the lit planet that fills the shadows. */ sun: THREE.Vector3; fill: THREE.Vector3;
  /** What the shadows must cover: a middle and a radius. */ focus: THREE.Vector3; reach: number;
  frames: number; exposure?: number; sunPower?: number; fillPower?: number;
  sky?: "dusk" | "none"; bloom?: number;
  /** A world behind her: which way its middle is, and how big it looks (radians). */ world?: [x: number, y: number, z: number, size: number];
};

/** A still, added up from many frames. */
export class Camera {
  readonly gl: THREE.WebGLRenderer;
  private quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2));
  private flat = new THREE.Scene();
  private ortho = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  constructor(readonly canvas: HTMLCanvasElement) {
    this.gl = new THREE.WebGLRenderer({ canvas, antialias: false, preserveDrawingBuffer: true, powerPreference: "high-performance" });
    this.gl.shadowMap.enabled = true; this.gl.shadowMap.type = THREE.PCFShadowMap; this.gl.toneMapping = THREE.NoToneMapping;
    this.gl.outputColorSpace = THREE.LinearSRGBColorSpace; this.quad.frustumCulled = false; this.flat.add(this.quad);
  }
  private pass(m: THREE.ShaderMaterial, to: THREE.WebGLRenderTarget | null, clear = true) {
    this.quad.material = m; this.gl.setRenderTarget(to); this.gl.autoClear = clear; this.gl.render(this.flat, this.ortho); this.gl.autoClear = true;
  }

  /** `behind`: what stands far off in the same light, taken by itself (its own shadows, its own depths) and laid under `scene`. */
  async take(scene: THREE.Scene, s: Shot, w: number, h: number, behind?: { scene: THREE.Scene; focus: THREE.Vector3; reach: number; near: number }) {
    if (behind) { const far = new THREE.WebGLRenderTarget(w, h, { type: THREE.FloatType, depthBuffer: false }), front = new THREE.WebGLRenderTarget(w, h, { type: THREE.FloatType, depthBuffer: false }), both = new THREE.WebGLRenderTarget(w, h, { type: THREE.FloatType, depthBuffer: false });
      await this.gather(behind.scene, { ...s, focus: behind.focus, reach: behind.reach }, w, h, far, behind.near); const cam = await this.gather(scene, s, w, h, front);
      this.pass(new THREE.ShaderMaterial({ uniforms: { a: { value: front.texture }, b: { value: far.texture }, n: { value: s.frames } }, vertexShader: PLATE, depthTest: false, blending: THREE.NoBlending, fragmentShader: "uniform sampler2D a, b; uniform float n; varying vec2 vUv; void main(){ vec4 p = texture2D(a, vUv), q = texture2D(b, vUv); gl_FragColor = p + q * (1. - clamp(p.a / n, 0., 1.)); }" }), both);
      this.develop(both, cam, s, w, h); for (const t of [far, front, both]) t.dispose(); return; }
    const sum = new THREE.WebGLRenderTarget(w, h, { type: THREE.FloatType, depthBuffer: false }), cam = await this.gather(scene, s, w, h, sum); this.develop(sum, cam, s, w, h); sum.dispose();
  }

  /** Adds up the frames of one scene in `sum`: light, and how much of each pixel it covers. */
  private async gather(scene: THREE.Scene, s: Shot, w: number, h: number, sum: THREE.WebGLRenderTarget, near = 0) {
    const { gl } = this; gl.setPixelRatio(1); gl.setSize(w, h, false);
    const rt = new THREE.WebGLRenderTarget(w, h, { type: THREE.HalfFloatType, samples: 4 });
    const dist = s.from.distanceTo(s.at), cam = new THREE.PerspectiveCamera(s.fov, w / h, near || Math.max(0.5, dist * 0.02), near ? near * 200 : Math.max(3000, dist * 40)); cam.position.copy(s.from); cam.lookAt(s.at); cam.updateMatrixWorld();
    const lamp = (size: number) => { const l = new THREE.DirectionalLight(0xffffff, 1); l.castShadow = true; l.shadow.mapSize.set(size, size); const c = l.shadow.camera; c.left = c.bottom = -s.reach; c.right = c.top = s.reach; c.near = 10; c.far = 16000; l.shadow.normalBias = (s.reach * 2 / size) * 1.1; l.shadow.bias = -0.00004; scene.add(l, l.target); return l; };
    const sun = lamp(4096), sky = lamp(2048), basis = new THREE.Matrix4(), v = new THREE.Vector3(), q = new THREE.Quaternion();
    let seed = 11; const r = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
    const aim = (l: THREE.DirectionalLight, to: THREE.Vector3, spread: number) => {
      const z = 1 - r() * (1 - Math.cos(spread)), a = r() * Math.PI * 2, k = Math.sqrt(1 - z * z);
      v.set(k * Math.cos(a), k * Math.sin(a), z).applyQuaternion(q.setFromUnitVectors(new THREE.Vector3(0, 0, 1), to.clone().normalize()));
      basis.identity(); const t = s.focus.clone().add(new THREE.Vector3(r() - 0.5, r() - 0.5, r() - 0.5).multiplyScalar((s.reach * 4) / 2048));
      l.target.position.copy(t); l.position.copy(t).addScaledVector(v, 8000); l.target.updateMatrixWorld();
    };
    const add = new THREE.ShaderMaterial({ uniforms: { t: { value: rt.texture } }, vertexShader: PLATE, fragmentShader: "uniform sampler2D t; varying vec2 vUv; void main(){ vec4 s = texture2D(t, vUv); gl_FragColor = vec4(min(s.rgb, vec3(40.)), s.a); }", blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, depthTest: false, depthWrite: false });
    gl.setRenderTarget(sum); gl.setClearColor(0, 0); gl.clear(); 
    for (let i = 0; i < s.frames; i++) {
      aim(sun, s.sun, 0.012); sun.color.setHex(0xfff3e4); sun.intensity = s.sunPower ?? 6.4;
      // Two patches of the sky in three are the planet's light; the rest is the faint glow of everywhere else.
      if (i % 3 < 2) { aim(sky, s.fill, 1.15); sky.color.setHex(0x8fb4e6); sky.intensity = (s.fillPower ?? 1) * 0.8; } else { aim(sky, s.fill, Math.PI); sky.color.setHex(0xa9b0c4); sky.intensity = (s.fillPower ?? 1) * 1.1; }
      cam.setViewOffset(w, h, r() - 0.5, r() - 0.5, w, h);
      gl.setRenderTarget(rt); gl.render(scene, cam); this.pass(add, sum, false);
      if (i % 12 === 11) await new Promise((f) => setTimeout(f));
    }
    scene.remove(sun, sun.target, sky, sky.target); sun.dispose(); sky.dispose();
    rt.dispose(); return cam;
  }

  /** Divides, blooms, grades and shows it. */
  private develop(sum: THREE.WebGLRenderTarget, cam: THREE.PerspectiveCamera, s: Shot, w: number, h: number) {
    const half = () => new THREE.WebGLRenderTarget(w >> 1, h >> 1, { type: THREE.HalfFloatType, depthBuffer: false }), a = half(), b = half();
    const blur = (t: THREE.Texture, dir: [number, number], cut: number) => new THREE.ShaderMaterial({ uniforms: { t: { value: t }, d: { value: new THREE.Vector2(...dir) }, n: { value: cut } }, vertexShader: PLATE, depthTest: false,
      fragmentShader: "uniform sampler2D t; uniform vec2 d; uniform float n; varying vec2 vUv; void main(){ vec3 c = vec3(0.); float k = 0.; for (int i = -24; i <= 24; i++) { float w = exp(-float(i * i) / 120.); vec3 s = texture2D(t, vUv + d * float(i)).rgb; if (n > 0.) s = max(s / n - 1.1, 0.); c += s * w; k += w; } gl_FragColor = vec4(c / k, 1.); }" });
    this.pass(blur(sum.texture, [1.6 / w, 0], s.frames), a); this.pass(blur(a.texture, [0, 1.6 / h], 0), b);
    cam.clearViewOffset(); cam.updateMatrixWorld();
    this.pass(new THREE.ShaderMaterial({
      uniforms: { t: { value: sum.texture }, g: { value: b.texture }, n: { value: s.frames }, e: { value: s.exposure ?? 1 }, k: { value: s.bloom ?? 0.5 }, inv: { value: cam.matrixWorld.clone().multiply(cam.projectionMatrixInverse) }, eye: { value: cam.position }, sky: { value: s.sky === "none" ? 0 : 1 }, sun: { value: s.sun.clone().normalize() }, world: { value: s.world ? new THREE.Vector4(...new THREE.Vector3(...s.world.slice(0, 3) as [number, number, number]).normalize().toArray(), s.world[3]) : new THREE.Vector4(0, -1, 0, 0) } },
      vertexShader: PLATE, depthTest: false,
      fragmentShader: `uniform sampler2D t, g; uniform float n, e, k, sky; uniform mat4 inv; uniform vec3 eye, sun; uniform vec4 world; varying vec2 vUv; ${NOISE}
        vec3 aces(vec3 x){ return clamp((x * (2.51 * x + .03)) / (x * (2.43 * x + .59) + .14), 0., 1.); }
        void main(){ vec4 a = texture2D(t, vUv); vec3 c = a.rgb / n; float ship = clamp(a.a / n, 0., 1.);
          vec4 f = inv * vec4(vUv * 2. - 1., 1., 1.); vec3 d = normalize(f.xyz / f.w - eye);
          float cloud = f3(d * 2.6 + 3.) * f3(d * 6. + 11.), glow = pow(max(0., dot(d, sun)), 6.);
          vec3 back = vec3(.0016, .0021, .0034) + vec3(.0085, .0115, .018) * smoothstep(-.55, .8, dot(d, normalize(vec3(-.6, -.35, -.7)))) * (.55 + .9 * cloud) + vec3(.03, .022, .018) * glow;
          vec3 sg = d * 190., si = floor(sg); float st = h3(si); if (st > .9965) { vec3 o = fract(sg) - .5; back += vec3(.9, .95, 1.) * smoothstep(.16, .02, length(o)) * (.15 + pow(h3(si + 5.), 6.) * 1.6); }
          if (world.w > 0.) { float b = dot(d, world.xyz), r = sin(world.w), q = b * b - 1. + r * r, off = acos(clamp(b, -1., 1.)) - world.w;
            if (b > 0. && q > 0.) { vec3 n = normalize(d * (b - sqrt(q)) - world.xyz); float day = smoothstep(-.12, .45, dot(n, sun)) * max(.05, dot(n, sun) + .1); vec3 m = n * 5.; m += vec3(f3(m * 1.4), f3(m * 1.4 + 9.), f3(m * 1.4 + 17.)) * 1.1;
              float cl = smoothstep(.46, .72, f3(m * vec3(1., 2.2, 1.))) , land = smoothstep(.5, .56, f3(n * 3.1 + 20.)), rim = pow(1. - max(0., -dot(n, d)), 3.);
              back = mix(mix(vec3(.012, .035, .07), vec3(.07, .06, .045), land), vec3(.42, .45, .48), cl * .8) * day * .2 + vec3(.10, .22, .42) * rim * day * .5; }
            else back += vec3(.08, .18, .36) * exp(-max(0., off) * 70.) * smoothstep(-.3, .5, dot(normalize(d - world.xyz * b), sun)) * .8; }
          c += back * sky * (1. - ship);
          c += texture2D(g, vUv).rgb * k; c *= e;
          float v = 1. - .28 * dot(vUv - .5, vUv - .5) * 2.; c = aces(c * v * .82);
          c = mix(c * 12.92, 1.055 * pow(max(c, 1e-5), vec3(1. / 2.4)) - .055, step(.0031308, c));
          c += (h1(vUv * vec2(${w}., ${h}.)) - .5) * .008; gl_FragColor = vec4(c, 1.); }`,
    }), null);
    a.dispose(); b.dispose();
  }
}
