// What the opening film stands its cast on and beside, built from the same materials as the models: the inside of
// Drop Two, the crystals that hum in the dark, and a stump. Pure scenery: nothing here is in the sim.
import * as THREE from "three";
import { Kit, M, W, cloneOf, cone, cyl, rbox, ring } from "./models.ts";

/** Drop Two's hold: two benches face each other down x = ±1.3, the cockpit door at -z, open towards +z. */
function buildCabin() {
  const k = new Kit(), g = k.root, len = 8.4, mid = -2.4;
  k.add(g, rbox(5, 0.12, len, 0.02), M.gun, { y: -0.06, z: mid });
  for (let i = 0; i < 14; i++) k.add(g, rbox(1.2, 0.03, 0.07, 0.01), M.dark, { y: 0.015, z: 1.5 - i * 0.6 });  // the floor's grip strips
  for (const s of [-1, 1]) {
    k.add(g, rbox(0.12, 2.9, len, 0.03), M.pack, { x: s * 2.42, y: 1.4, z: mid });
    k.add(g, rbox(0.75, 0.1, len - 0.6, 0.03), M.armour, { x: s * 1.25, y: 0.44, z: mid });                    // the bench
    k.add(g, rbox(0.06, 0.05, len - 0.6, 0.02), M.trim, { x: s * 0.88, y: 0.44, z: mid });
    for (let i = 0; i < 6; i++) {
      const z = 1.3 - i * 1.4;
      k.add(g, rbox(0.2, 2.9, 0.16, 0.04), M.armour, { x: s * 2.3, y: 1.4, z });                                 // ribs, leaning in
      k.add(g, rbox(1.5, 0.18, 0.16, 0.04), M.armour, { x: s * 1.75, y: 2.72, z, rz: -s * 0.35 });
      k.add(g, rbox(0.1, 0.36, 0.1, 0.02), M.trim, { x: s * 2.17, y: 1.95, z });
      k.rod(g, [s * 1.15, 2.86, z], [s * 1.1, 2.35, z + 0.04], 0.012, M.rubber, 5);                               // a strap to hold on by
      k.add(g, ring(0.09, 0.018, 12), M.orange, { x: s * 1.1, y: 2.27, z: z + 0.04, ry: 0.5 });
    }
    for (let i = 0; i < 3; i++) k.add(g, rbox(0.05, 0.5, 0.8, 0.02), M.orange, { x: s * 2.34, y: 2.05, z: 0.6 - i * 2.8 }); // lockers
    k.rod(g, [s * 0.55, 2.86, 1.7], [s * 0.55, 2.86, -6.4], 0.045, M.gun);                                        // pipes along the roof
  }
  k.add(g, rbox(5, 0.12, len, 0.02), M.pack, { y: 2.96, z: mid });
  k.add(g, rbox(5, 3, 0.14, 0.02), M.pack, { y: 1.4, z: -6.55 });
  k.add(g, rbox(1.3, 2.1, 0.12, 0.06), M.armour, { y: 1.05, z: -6.44 });                                         // the cockpit door
  k.add(g, rbox(1.44, 0.08, 0.16, 0.02), M.trim, { y: 2.14, z: -6.42 });
  k.add(g, rbox(0.62, 0.3, 0.04, 0.03), M.lens, { y: 1.6, z: -6.37 });
  for (let i = 0; i < 4; i++) k.add(g, rbox(0.5, 0.05, 0.14, 0.02), M.red, { y: 2.88, z: 0.6 - i * 2 });          // drop lights
  return k.bake("cabin");
}
export const cabin = () => cloneOf("cabin", buildCabin);

/** A clump of crystal out of the crystal fields, a metre and a half high. */
function buildCrystals() {
  const k = new Kit(), g = k.root;
  for (const [x, z, h, rx, rz, r] of [[0, 0, 1.5, 0.05, 0.08, 0.2], [0.28, 0.1, 1.05, 0.15, -0.4, 0.15], [-0.3, 0.06, 0.95, 0.1, 0.45, 0.14], [0.08, 0.28, 0.7, 0.5, -0.1, 0.12], [-0.12, -0.26, 0.8, -0.4, 0.15, 0.13], [0.5, -0.06, 0.45, -0.1, -0.8, 0.09]] as const) {
    k.add(g, cyl(r * 0.86, r, h, 6).translate(0, h / 2, 0), W.crystal, { x, z, rx, rz });
    k.add(g, cone(r * 0.86, h * 0.3, 6).translate(0, h * 1.15, 0), W.crystal, { x, z, rx, rz });
    k.add(g, cyl(r * 0.3, r * 0.4, h * 0.95, 5).translate(0, h / 2, 0), W.crystalCore, { x, z, rx, rz });
  }
  return k.bake("crystals");
}
export const crystals = () => cloneOf("crystals", buildCrystals);

/** A sawn stump, the rings on top showing, three quarters of a metre high. */
function buildStump() {
  const k = new Kit(), g = k.root;
  k.add(g, cyl(0.62, 0.8, 0.72, 18), W.bark, { y: 0.36 });
  k.add(g, cyl(0.58, 0.6, 0.04, 18), W.cut, { y: 0.73 });
  for (const r of [0.16, 0.3, 0.44]) k.add(g, ring(r, 0.008, 24), W.wood, { y: 0.752, rx: Math.PI / 2 });
  for (let i = 0; i < 6; i++) { const a = i * 1.05 + 0.3; k.add(g, cone(0.2, 0.9, 6), W.bark, { x: Math.cos(a) * 0.85, y: 0.08, z: Math.sin(a) * 0.85, rz: Math.PI / 2 - 0.35, ry: Math.PI - a }); }
  return k.bake("stump");
}
export const stump = () => cloneOf("stump", buildStump);

/** A fire's flames: tongues that taper from white-hot to red and lick upwards. `userData.lick(t)` moves them. */
export function flames() {
  const g = new THREE.Group(), tongues: { m: THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>; h: number; i: number }[] = [];
  const mat = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, uniforms: { t: { value: 0 } },
    vertexShader: `uniform float t; varying vec2 vU; varying float vS; void main() { vU = uv; vec4 o = modelMatrix * vec4(0.0, 0.0, 0.0, 1.0); vS = o.x * 9.0 + o.z * 5.0; vec3 p = position; float k = uv.y * uv.y; p.x += k * 0.13 * sin(t * 7.0 + vS + uv.y * 4.0); p.z += k * 0.1 * cos(t * 6.0 + vS * 1.7); gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0); }`,
    fragmentShader: `uniform float t; varying vec2 vU; varying float vS; void main() { float y = vU.y, w = 0.5 * pow(1.0 - y, 0.75) * smoothstep(-0.12, 0.2, y); float x = abs(vU.x - 0.5 + 0.05 * sin(y * 11.0 - t * 9.0 + vS)); float a = 1.0 - smoothstep(w * 0.35, w, x); float hot = clamp(1.25 - y * 1.25 - x * 2.2, 0.0, 1.0); vec3 c = mix(vec3(0.85, 0.1, 0.01), vec3(1.0, 0.42, 0.06), smoothstep(0.0, 0.45, hot)); c = mix(c, vec3(1.0, 0.85, 0.45), smoothstep(0.45, 1.0, hot)); gl_FragColor = vec4(c * a * 0.85, 1.0); }`,
  });
  for (let i = 0; i < 9; i++) {
    const a = i * 2.4, d = i ? 0.1 + (i % 3) * 0.09 : 0, h = i ? 0.75 + ((i * 7) % 5) * 0.12 : 1.35;
    const m = new THREE.Mesh(new THREE.PlaneGeometry(i ? 0.42 : 0.62, 1, 1, 12).translate(0, 0.5, 0), mat);
    m.position.set(Math.cos(a) * d, 0, Math.sin(a) * d), m.rotation.y = i ? Math.sin(i * 5) * 0.7 : 0;
    g.add(m), tongues.push({ m, h, i });
  }
  g.userData.lick = (t: number) => {
    mat.uniforms.t!.value = t;
    for (const { m, h, i } of tongues) m.scale.y = h * (1 + 0.16 * Math.sin(t * 11 + i * 2.1));
  };
  return g;
}
