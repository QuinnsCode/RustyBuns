// What more than one film's set has in it: still water with rings on it, and the lantern you carry.
import * as THREE from "three";
import { Reflector } from "three/examples/jsm/objects/Reflector.js";
import { group, type Kit, post, solid } from "./kit.ts";

/** Still water with the world in it upside down. `ring(i, x, z, age, size)` sends a ring over it, metres of the world. */
export function water(g: THREE.BufferGeometry, px: number, o: { deep: number; chop: number; scale: number; fog: THREE.Color; far: number }) {
  const rings = Array.from({ length: 4 }, () => new THREE.Vector4(0, 0, -1, 0)), uTime = { value: 0 }, uChop = { value: o.chop };
  const w = new Reflector(g, { textureWidth: px, textureHeight: px, clipBias: 0.001, shader: {
    name: "film-water", uniforms: { color: { value: null }, tDiffuse: { value: null }, textureMatrix: { value: null } },
    vertexShader: `uniform mat4 textureMatrix; varying vec4 vUv; varying vec3 vW;
      #include <common>
      #include <logdepthbuf_pars_vertex>
      void main() { vUv = textureMatrix * vec4(position, 1.0); vW = (modelMatrix * vec4(position, 1.0)).xyz; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        #include <logdepthbuf_vertex>
      }`,
    fragmentShader: `uniform sampler2D tDiffuse; uniform float uTime, uChop, uScale, uFar; uniform vec3 uDeep, uFog; uniform vec4 uRing[4]; varying vec4 vUv; varying vec3 vW;
      #include <common>
      #include <logdepthbuf_pars_fragment>
      void main() {
        #include <logdepthbuf_fragment>
        vec2 p = vW.xz / uScale, n = vec2(0.0); float a = 0.0;
        for (int i = 0; i < 6; i++) { a += 2.4; float f = 1.0 + float(i) * 0.83; vec2 d = vec2(cos(a), sin(a)); n += d * cos(dot(p, d) * f * 2.0 + uTime * (0.7 + 0.25 * float(i))) / (1.0 + float(i) * 0.5); }
        n *= uChop;
        for (int i = 0; i < 4; i++) { vec4 r = uRing[i]; if (r.z < 0.0) continue; vec2 d = vW.xz - r.xy; float l = max(length(d), 1e-4), front = (l - r.z * r.w * 0.55) / (r.w * 0.1), live = exp(-r.z * 0.95) * exp(-0.5 * max(-front, 0.0) * 0.35) * smoothstep(1.2, -0.4, front);
          n += d / l * sin(front * 3.1) * live * 0.62; }
        vec3 eye = normalize(cameraPosition - vW); float away = length(cameraPosition - vW), fres = 0.12 + 0.88 * pow(1.0 - clamp(eye.y - dot(n, eye.xz) * 0.35, 0.0, 1.0), 2.6);
        vec4 uv = vUv; uv.xy += n * 0.075 * uv.w; vec3 sky = texture2DProj(tDiffuse, uv).rgb;
        vec3 col = mix(uDeep, sky, fres) + sky * 0.35 * clamp(dot(n, vec2(0.3, -0.9)), 0.0, 1.0);
        gl_FragColor = vec4(mix(col, uFog, 0.75 * smoothstep(0.25, 1.0, away / uFar)), 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }` } });
  if (w.material instanceof THREE.ShaderMaterial) Object.assign(w.material.uniforms, { uTime, uChop, uScale: { value: o.scale }, uFar: { value: o.far }, uDeep: { value: new THREE.Color(o.deep) }, uFog: { value: o.fog }, uRing: { value: rings } });
  w.rotation.x = -Math.PI / 2;
  return Object.assign(w, { /** The water at second `t`, no rings on it; `chop` is how rough it is. */
    still(t: number, chop = o.chop) { uTime.value = t; uChop.value = chop; for (const r of rings) r.z = -1; }, ring(i: number, x: number, z: number, age: number, size: number) { rings[i]!.set(x, z, age, size); } });
}

/** A lantern, lit: its light and its glow. */
export function lantern(kit: Kit) {
  const iron = 0x2a2624, g = group(post(0.075, 0.03, iron), post(0.055, 0.17, 0xffc46a, [0, 0.03, 0], 0.05), post(0.075, 0.03, iron, [0, 0.2, 0]), solid(new THREE.ConeGeometry(0.06, 0.06, 12).translate(0, 0.26, 0), iron, { metalness: 0.6, roughness: 0.5 }), solid(new THREE.TorusGeometry(0.075, 0.006, 6, 20).translate(0, 0.33, 0), iron));
  for (let i = 0; i < 4; i++) { const a = (i / 4) * 6.283; g.add(post(0.005, 0.18, iron, [Math.cos(a) * 0.068, 0.03, Math.sin(a) * 0.068])); }
  const glass = g.children[1]; if (glass instanceof THREE.Mesh && glass.material instanceof THREE.MeshStandardMaterial) { glass.material.emissive.setHex(0xffa040); glass.material.emissiveIntensity = 2.6; }
  const light = new THREE.PointLight(0xffb060, 5, 14, 1.7), halo = kit.glow(0xffb060, 0.9, 0.55); light.position.y = halo.position.y = 0.12; g.add(light, halo);
  return Object.assign(kit.prop(g), { shine(power: number, size: number) { light.intensity = power; halo.scale.setScalar(size); } });
}
