// What more than one film's set has in it: still water with rings on it, and the lantern you carry.
import * as THREE from "three";
import { Reflector } from "three/examples/jsm/objects/Reflector.js";
import { group, joined, type Kit, post, solid } from "./kit.ts";

const bow = (x: number) => 5 * Math.sin(x * 0.031 + 1) + 2.4 * Math.sin(x * 0.083), crest = (x: number) => 0.9 + 0.1 * Math.sin(x * 0.047 + 2) + 0.06 * Math.sin(x * 0.12);
/** How far the water stands up at (x, z): `s` a round swell (its middle, its reach, its height), `w` a wall across the whole sea,
 *  steep on the side it is going (+z): where it is, how thick, how high. The shader has the same sum. */
const heave = (s: THREE.Vector4, w: THREE.Vector3, a: THREE.Vector2, x: number, z: number) => { const off = (x - a.x) ** 2, k = (z - w.x - bow(x) + 0.0015 * off) / w.y; return s.w * Math.exp(-((x - s.x) ** 2 + (z - s.y) ** 2) / (s.z * s.z)) + w.z * crest(x) * Math.exp(-off / a.y ** 2) * Math.exp(-k * k * (k > 0 ? 5 : 0.7)); };
/** The long low swell of an open sea, metres: three trains of it, no two the same way. The shader has the same sum. */
const ROLL = [[0.105, 0.045, 0.62, 0.34], [-0.06, 0.13, 0.74, 0.22], [0.19, -0.11, 1.05, 0.12]] as const, roll = (x: number, z: number, t: number) => ROLL.reduce((h, [a, b, w, k]) => h + k * Math.sin(a * x + b * z + w * t), 0);
const SEA = `uniform float uSea, uSeaTime; float roll(vec2 p) { return uSea * (${ROLL.map(([a, b, w, k]) => `${k} * sin(dot(p, vec2(${a}, ${b})) + ${w} * uSeaTime)`).join(" + ")}); }`;
const HEAVE = "uniform vec4 uSwell; uniform vec3 uWall; uniform vec2 uAim; float heave(vec2 p) { vec2 d = p - uSwell.xy; float off = (p.x - uAim.x) * (p.x - uAim.x), k = (p.y - uWall.x - 5.0 * sin(p.x * 0.031 + 1.0) - 2.4 * sin(p.x * 0.083) + 0.0015 * off) / uWall.y; return uSwell.w * exp(-dot(d, d) / (uSwell.z * uSwell.z)) + uWall.z * (0.9 + 0.1 * sin(p.x * 0.047 + 2.0) + 0.06 * sin(p.x * 0.12)) * exp(-off / (uAim.y * uAim.y)) * exp(-k * k * (k > 0.0 ? 5.0 : 0.7)); }";

/** Still water with the world in it upside down. `ring(i, x, z, age, size)` sends a ring over it, metres of the world. It can
 *  stand up as well (`swell`, `wall`), if its plane has enough corners to. */
export function water(g: THREE.BufferGeometry, px: number, o: { deep: number; chop: number; scale: number; fog: THREE.Color; far: number;
  /** An open sea, not a pond: it rolls, it is broken up small, and what it mirrors is smeared down it. The moon's way, for the light on it. */ moon?: THREE.Vector3 }) {
  const rings = Array.from({ length: 4 }, () => new THREE.Vector4(0, 0, -1, 0)), uTime = { value: 0 }, uChop = { value: o.chop }, uSwell = { value: new THREE.Vector4(0, 0, 1, 0) }, uWall = { value: new THREE.Vector3(0, 1, 0) }, uAim = { value: new THREE.Vector2(0, 1e4) }, sea = o.moon ? 1 : 0, uMoon = { value: (o.moon ?? new THREE.Vector3(0, 1, 0)).clone().normalize() };
  const w = new Reflector(g, { textureWidth: px, textureHeight: px, clipBias: 0.001, shader: {
    name: "film-water", uniforms: { color: { value: null }, tDiffuse: { value: null }, textureMatrix: { value: null } },
    vertexShader: `uniform mat4 textureMatrix; varying vec4 vUv; varying vec3 vW; ${HEAVE} ${SEA}
      #include <common>
      #include <logdepthbuf_pars_vertex>
      void main() { vUv = textureMatrix * vec4(position, 1.0); vec4 at = modelMatrix * vec4(position, 1.0); at.y += heave(at.xz) + roll(at.xz); vW = at.xyz; gl_Position = projectionMatrix * viewMatrix * at;
        #include <logdepthbuf_vertex>
      }`,
    fragmentShader: `uniform sampler2D tDiffuse; uniform float uTime, uChop, uScale, uFar; uniform vec3 uDeep, uFog; uniform vec4 uRing[4]; varying vec4 vUv; varying vec3 vW; uniform vec3 uMoon; ${HEAVE} ${SEA}
      // no sin(): a corner has to come out the same from each of the cells that share it, or the sea tears along the seam
      float dot_(vec2 p) { vec3 q = fract(vec3(p.xyx) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
      float lump(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(dot_(i), dot_(i + vec2(1.0, 0.0)), f.x), mix(dot_(i + vec2(0.0, 1.0)), dot_(i + 1.0), f.x), f.y); }
      // which way a small patch of open sea leans: chop on chop, each finer, faster and across the last, and none finer than can be seen
      vec2 lean(vec2 p, float px) { vec2 n = vec2(0.0); float f = 0.11, k = 0.55, a = 0.6; for (int i = 0; i < 7; i++) { vec2 d = vec2(cos(a), sin(a)), e = vec2(-d.y, d.x), q = vec2(dot(p, d) * 1.7, dot(p, e) * 0.62) * f + vec2(uTime * (0.5 + 0.22 * float(i)), float(i) * 7.3);
        float here = lump(q), on = 1.0 - smoothstep(0.25, 0.9, px * f * 2.0); n += (d * (lump(q + vec2(0.18, 0.0)) - here) * 1.7 + e * (lump(q + vec2(0.0, 0.18)) - here) * 0.62) / 0.18 * k * on; f *= 2.05; k *= 0.74; a += 2.2; } return n; }
      #include <common>
      #include <logdepthbuf_pars_fragment>
      void main() {
        #include <logdepthbuf_fragment>
        vec2 p = vW.xz / uScale, n = vec2(0.0); float a = 0.0;
        for (int i = 0; i < 6; i++) { a += 2.4; float f = 1.0 + float(i) * 0.83; vec2 d = vec2(cos(a), sin(a)); n += d * cos(dot(p, d) * f * 2.0 + uTime * (0.7 + 0.25 * float(i))) / (1.0 + float(i) * 0.5); }
        float px = length(fwidth(vW.xz)), gust = 0.6 + 0.8 * lump(vW.xz * 0.013 + uTime * 0.03);
        if (uSea > 0.5) { n = lean(vW.xz, px) * (0.35 + 0.65 * gust); n += 4.0 * vec2(roll(vW.xz + vec2(1.0, 0.0)) - roll(vW.xz), roll(vW.xz + vec2(0.0, 1.0)) - roll(vW.xz)); n *= 0.4 + 2.2 * uChop; } else n *= uChop;
        for (int i = 0; i < 4; i++) { vec4 r = uRing[i]; if (r.z < 0.0) continue; vec2 d = vW.xz - r.xy; float l = max(length(d), 1e-4), front = (l - r.z * r.w * 0.55) / (r.w * 0.1), live = exp(-r.z * 0.95) * exp(-0.5 * max(-front, 0.0) * 0.35) * smoothstep(1.2, -0.4, front);
          n += d / l * sin(front * 3.1) * live * 0.62; }
        float up = heave(vW.xz); vec2 slope = vec2(heave(vW.xz + vec2(1.0, 0.0)) - up, heave(vW.xz + vec2(0.0, 1.0)) - up); n -= clamp(slope, -1.2, 1.2) * 0.5;
        vec3 eye = normalize(cameraPosition - vW); float away = length(cameraPosition - vW), fres = 0.12 + 0.88 * pow(1.0 - clamp(eye.y - dot(n, eye.xz) * 0.35, 0.0, 1.0), 2.6);
        vec4 uv = vUv; uv.xy += n * 0.075 * uv.w; vec3 sky = texture2DProj(tDiffuse, uv).rgb;
        if (uSea > 0.5) { // rough water mirrors each thing many times over, one above another: a light is a broken path of itself
          float smear = (0.012 + 0.05 * uChop) * uv.w * (0.55 + 0.45 * smoothstep(20.0, 160.0, away)); vec3 all = sky * 0.24; float w = 0.24;
          for (int i = 1; i < 5; i++) { float k = float(i), g = exp(-k * k * 0.12) * 0.24; vec2 j = vec2(lump(vW.xz * 0.9 + k * 3.1 + uTime) - 0.5, 0.0) * smear * 0.5; all += (texture2DProj(tDiffuse, vec4(uv.xy + j + vec2(0.0, smear * k), uv.zw)).rgb + texture2DProj(tDiffuse, vec4(uv.xy - j - vec2(0.0, smear * k * 0.7), uv.zw)).rgb) * g; w += 2.0 * g; }
          sky = all / w;
        }
        // a wall stands between this water and the sky behind it, so what the water in front shows is the wall
        sky = mix(sky, vec3(0.006, 0.03, 0.038), smoothstep(2.0, 14.0, uWall.z) * exp(-pow((vW.x - uAim.x) / uAim.y, 2.0)) * smoothstep(-2.0, 4.0, vW.z - uWall.x));
        vec3 col = mix(uDeep, sky, fres) + sky * 0.35 * clamp(dot(n, vec2(0.3, -0.9)), 0.0, 1.0);
        if (uSea > 0.5) {
          vec3 up3 = normalize(vec3(-n.x * 0.55, 1.0, -n.y * 0.55)); float f2 = 0.03 + 0.97 * pow(1.0 - clamp(dot(up3, eye), 0.0, 1.0), 4.0), wide = clamp(px * 0.12, 0.0, 1.0);
          col = mix(uDeep * (0.55 + 0.5 * lump(vW.xz * 0.05)), sky, clamp(f2, 0.0, 0.8));
          float glint = pow(max(dot(reflect(-eye, up3), uMoon), 0.0), mix(520.0, 60.0, wide)) * mix(smoothstep(0.42, 0.78, lump(vW.xz * vec2(1.3, 3.4) + vec2(uTime * 0.7, -uTime * 0.5))), 0.6, wide); col += vec3(0.55, 0.66, 0.84) * glint * mix(0.95, 0.35, wide); // the moon's road
          float cap = smoothstep(0.7, 0.86, lump(vW.xz * vec2(0.16, 0.34) + uTime * 0.12) * gust) * smoothstep(0.12, 0.2, uChop) * (1.0 - smoothstep(0.2, 2.0, up)); col += vec3(0.1, 0.12, 0.14) * cap * smoothstep(0.4, 0.75, lump(vW.xz * 1.9 + uTime * 0.4));
        }
        // stood up it is dark glass, a little green where it is thin at the top, and it breaks white along its edge
        if (up > 0.3) {
          bool wall = uWall.z > 0.5; float tall = clamp(up / (wall ? max(uWall.z, 9.0) : uSwell.w), 0.0, 1.0), steep = clamp(length(slope), 0.0, 1.0);
          vec2 q = wall ? vec2(vW.x * 0.34, up * 0.22 - uTime * 1.6) : vec2(vW.x * 0.5, vW.z * 0.5 - uTime); float froth = 0.55 * lump(q) + 0.3 * lump(q * 2.7 + 5.0) + 0.15 * lump(q * 6.1 + 9.0);
          vec3 glass = mix(vec3(0.004, 0.016, 0.026), vec3(0.012, 0.075, 0.085), tall * tall) * (0.7 + 0.6 * lump(vec2(vW.x * 0.12, up * 0.5)));
          col = mix(col, glass + sky * 0.12, smoothstep(0.25, 0.7, steep) * smoothstep(0.5, 4.0, up));
          float edge = wall ? smoothstep(0.62, 1.02, tall + 0.42 * (froth - 0.5)) : smoothstep(0.35, 0.8, tall + 0.8 * (froth - 0.6)) * smoothstep(0.0, 0.25, -slope.y) * 0.4;
          col += vec3(0.3, 0.37, 0.43) * edge * (0.45 + 0.9 * froth);
        }
        gl_FragColor = vec4(mix(col, uFog, 0.75 * smoothstep(0.25, 1.0, away / uFar)), 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }` } });
  if (w.material instanceof THREE.ShaderMaterial) Object.assign(w.material.uniforms, { uTime, uSeaTime: uTime, uSea: { value: sea }, uMoon, uChop, uSwell, uWall, uAim, uScale: { value: o.scale }, uFar: { value: o.far }, uDeep: { value: new THREE.Color(o.deep) }, uFog: { value: o.fog }, uRing: { value: rings } });
  w.rotation.x = -Math.PI / 2;
  return Object.assign(w, { /** The water at second `t`, no rings on it; `chop` is how rough it is. */
    still(t: number, chop = o.chop) { uTime.value = t; uChop.value = chop; for (const r of rings) r.z = -1; uSwell.value.w = uWall.value.z = 0; },
    swell(x: number, z: number, reach: number, high: number) { uSwell.value.set(x, z, reach, high); }, /** A wall of it across the whole sea, or thrown at `x`: highest there, its middle leading, gone `wide` metres to each side. */
    wall(z: number, thick: number, high: number, x = 0, wide = 1e4) { uWall.value.set(z, thick, high); uAim.value.set(x, wide); },
    /** How high it stands at (x, z) now. */ up: (x: number, z: number) => heave(uSwell.value, uWall.value, uAim.value, x, z) + sea * roll(x, z, uTime.value), ring(i: number, x: number, z: number, age: number, size: number) { rings[i]!.set(x, z, age, size); } });
}

/** A lantern, lit: its light and its glow. */
export function lantern(kit: Kit) {
  const iron = 0x2a2624, g = group(post(0.075, 0.03, iron), post(0.055, 0.17, 0xffc46a, [0, 0.03, 0], 0.05), post(0.075, 0.03, iron, [0, 0.2, 0]), solid(new THREE.ConeGeometry(0.06, 0.06, 12).translate(0, 0.26, 0), iron, { metalness: 0.6, roughness: 0.5 }), solid(new THREE.TorusGeometry(0.075, 0.006, 6, 20).translate(0, 0.33, 0), iron));
  for (let i = 0; i < 4; i++) { const a = (i / 4) * 6.283; g.add(post(0.005, 0.18, iron, [Math.cos(a) * 0.068, 0.03, Math.sin(a) * 0.068])); }
  const glass = g.children[1]; if (glass instanceof THREE.Mesh && glass.material instanceof THREE.MeshStandardMaterial) { glass.material.emissive.setHex(0xffa040); glass.material.emissiveIntensity = 2.6; }
  joined(g);
  const light = new THREE.PointLight(0xffb060, 5, 14, 1.7), halo = kit.glow(0xffb060, 0.9, 0.55); light.position.y = halo.position.y = 0.12; g.add(light, halo);
  return Object.assign(kit.prop(g), { shine(power: number, size: number) { light.intensity = power; halo.scale.setScalar(size); } });
}
