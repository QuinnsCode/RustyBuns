// The light in a cave (cave-view.ts), and the stone it falls on. The lamps never move, so what each spot of rock gets from
// them is worked out once when you walk in, with the rock's own shadows (`bake`): warm pools, black beyond, and nothing
// for a phone to add up per pixel but one lamp that goes with you. The stone (`stone`) is one material for the walls, the
// ground and what grows: its layers, its run-down flowstone, its knobs and its wet come from noise at the spot.
import * as THREE from "three";
import type { Chamber, Rock } from "./caves.ts";
import { HOLE_R, holesOf, type Cavity } from "./cavity.ts";
import type { Formation, Kit } from "./formations.ts";
import { STONE_GLSL } from "./stony.ts";

/** A lamp: where, what colour, how bright, how far it reaches; `sky` is daylight, which goes with the hour. */
export interface Lamp { x: number; y: number; z: number; r: number; g: number; b: number; power: number; reach: number; sky: boolean; shown: "lantern" | "hung" | "none"; chamber: number; down?: true }

const col = new THREE.Color();
/** Where a cave's light comes from: a lantern in each room, lamps set low behind the giants of the great room so they
 *  stand lit from one side, and the day down a hole in the roof. */
export function lampsOf(c: Rock, kit: Kit, cave: Cavity, forms: readonly Formation[], doors: boolean): Lamp[] {
  const out: Lamp[] = [], th = c.theme, rock = new THREE.Color(th.rock), pale = 0.5 * (rock.r + rock.g + rock.b) * 0.667, dim = (th.light === "glow" ? 0.8 : 1) * Math.min(3.2, Math.max(0.9, 0.2 / pale)); // dark rock takes more light to see by
  // a lamp's colour tints a cave, it does not dye it
  const white = new THREE.Color(0xfff1e0);
  const lamp = (x: number, y: number, z: number, hex: number, power: number, reach: number, chamber: number, shown: Lamp["shown"] = "none", more: Partial<Lamp> = {}) => { col.set(hex).lerp(white, th.light === "glow" ? 0.74 : 0.4); out.push({ x, y, z, r: col.r, g: col.g, b: col.b, power, reach, sky: false, shown, chamber, ...more }); };
  const seen = th.light === "lamps";
  c.chambers.forEach((h: Chamber, i) => {
    if (doors) { lamp(h.x, h.y + Math.min(3.7, h.roof - 1.2), h.z, th.lamp, 2.6 * dim, h.r * 3.2, i, seen ? "hung" : "none"); return; }
    if (h.great) return;
    // on the bank, on the side away from the way on
    const a = c.n + i * 2.4;
    for (let k = 0; k < 12; k++) { const b = a + k * 0.52, x = h.x + Math.cos(b) * (h.r + 0.35), z = h.z + Math.sin(b) * (h.r + 0.35), y = cave.ground(x, z) + 1.7; if (cave.at(x, y, z) < -0.35 && forms.every((f) => f.hangs || Math.hypot(f.x - x, f.z - z) > f.r + 0.3)) { lamp(x, y, z, th.lamp, 1.9 * dim, h.r * 3.2, i, seen ? "lantern" : "none"); break; } }
  });
  const g = c.chambers.findIndex((h) => h.great), great = c.chambers[g];
  if (great) {
    // low and off to one side of the biggest things there: their far sides stay black
    const big = forms.filter((f) => !f.hangs && f.shape !== "rock" && f.shape !== "rimstone" && Math.hypot(f.x - great.x, f.z - great.z) < great.r * 1.7).sort((a, b) => b.h * b.r - a.h * a.r), lit: Formation[] = [];
    for (const f of big) if (lit.length < 4 && lit.every((o) => Math.hypot(o.x - f.x, o.z - f.z) > great.r * 0.75)) lit.push(f);
    const cool = new THREE.Color(th.lamp).lerp(new THREE.Color(0x8ab4e0), 0.6).getHex();
    lit.forEach((f, i) => { const a = Math.atan2(great.z - f.z, great.x - f.x) + (i % 2 ? 1.05 : -1.05), d = f.r + 1.3, x = f.x + Math.cos(a) * d, z = f.z + Math.sin(a) * d; lamp(x, cave.ground(x, z) + 0.7, z, i === 2 ? cool : th.lamp, (i === 0 ? 8 : 5) * dim * (seen ? 1.7 : 1.1), great.roof * 1.3, g); });
    if (!lit.length) for (const a of [0.6, 2.7, 4.6]) { const x = great.x + Math.cos(a) * great.r * 1.1, z = great.z + Math.sin(a) * great.r * 1.1; lamp(x, cave.ground(x, z) + 1.6, z, th.lamp, 15 * dim, great.roof * 1.7, g, seen ? "lantern" : "none"); }
  }
  for (const h of holesOf(c, kit)) {
    const i = c.chambers.indexOf(h), day = 0xdfeaff;
    lamp(h.x, h.y + h.roof + 2.5, h.z, day, h.great ? 3.2 : doors ? 1.4 : 2.6, h.roof * 3, i, "none", { sky: true, down: true });
    lamp(h.x, h.y + 0.9, h.z, day, h.great ? 1.5 : 1.1, h.roof * 1.4, i, "none", { sky: true }); // what the lit floor gives back
  }
  lamp(0, 1.9, 2.4, 0xe4ecff, 3.2, 9, -1, "none", { sky: true }); // the way out
  return out;
}

const dirs = { x: 0, y: 0, z: 0 };
/** What the lamps give the spot (x, y, z) facing (nx, ny, nz): into `lit` at `i` their colour, then the day; into `dir` where most
 *  of it comes from, then how open the spot is. */
export function gather(cave: Cavity, lamps: readonly Lamp[], x: number, y: number, z: number, nx: number, ny: number, nz: number, lit: Float32Array, dir: Float32Array, i: number, soft = 0) {
  let r = 0, g = 0, b = 0, s = 0; dirs.x = nx * 0.05; dirs.y = ny * 0.05; dirs.z = nz * 0.05;
  const ox = x + nx * 0.35, oy = y + ny * 0.35, oz = z + nz * 0.35;
  for (const l of lamps) {
    const dx = l.x - ox, dy = l.y - oy, dz = l.z - oz, d = Math.hypot(dx, dy, dz);
    if (d > l.reach) continue;
    let k = (Math.max(0, (dx * nx + dy * ny + dz * nz) / (d || 1)) * (1 - soft) + 0.06 + soft * 0.55) * l.power;
    if (l.down) { const off = Math.hypot(ox - l.x, oz - l.z); k *= Math.max(0, 1 - Math.max(0, off - HOLE_R) / 1.6); if (k < 0.01) continue; }
    else k *= (1 - (d / l.reach) ** 2) / (1 + (d * d) / 6);
    if (k < 0.004) continue;
    // is there rock between them, or a near miss (a soft edge)?
    let open = 1;
    for (let q = 1; q < 9 && open > 0; q++) { const u = q / 9; open = Math.min(open, 0.5 - cave.at(ox + dx * u, oy + dy * u, oz + dz * u) * (1.4 + 2 * (1 - u))); }
    if (open <= 0) continue;
    k *= Math.min(1, open);
    if (l.sky) s += k; else { r += l.r * k; g += l.g * k; b += l.b * k; }
    dirs.x += (dx / d) * k; dirs.y += (dy / d) * k; dirs.z += (dz / d) * k;
  }
  const n = Math.hypot(dirs.x, dirs.y, dirs.z) || 1;
  // by a lamp the eye closes a little: near stone is bright, never burnt out
  const knee = 1 / (1 + 0.6 * Math.max(r, g, b)); r *= knee; g *= knee; b *= knee;
  let ao = 1;
  for (const e of [0.5, 1.3, 2.6]) ao -= Math.max(0, e + cave.at(x + nx * e, y + ny * e, z + nz * e)) / e * 0.27;
  lit[i] = r; lit[i + 1] = g; lit[i + 2] = b; lit[i + 3] = s;
  dir[i] = dirs.x / n; dir[i + 1] = dirs.y / n; dir[i + 2] = dirs.z / n; dir[i + 3] = Math.max(0.12, ao);
}
/** Lights a shape that stands still, in the cave's own metres. */
export function bake(g: THREE.BufferGeometry, cave: Cavity, lamps: readonly Lamp[]): THREE.BufferGeometry {
  const p = g.getAttribute("position"), n = g.getAttribute("normal"), lit = new Float32Array(p.count * 4), dir = new Float32Array(p.count * 4);
  for (let i = 0; i < p.count; i++) gather(cave, lamps, p.getX(i), p.getY(i), p.getZ(i), n.getX(i), n.getY(i), n.getZ(i), lit, dir, i * 4);
  g.setAttribute("aLit", new THREE.BufferAttribute(lit, 4)); g.setAttribute("aDir", new THREE.BufferAttribute(dir, 4));
  return g;
}

/** What every stone in one cave shares, changed each frame: how bright its lamps are, and the day's colour. */
export function caveUniforms(kit: Kit) {
  return {
    uLamp: { value: 1 }, uSun: { value: new THREE.Color(0xdfeaff) },
    uStone: { value: new THREE.Color(kit.stone) }, uBand: { value: new THREE.Color(kit.band) },
    uLook: { value: new THREE.Vector4(kit.layers, kit.flow, kit.knobs, kit.wet) },
  };
}
export type CaveUniforms = ReturnType<typeof caveUniforms>;

/** Dresses `mat` to take the baked light: as the cave's `wall`, its `ground`, what has `grown` on it or fallen (`rubble`), both instanced, or anything `plain`. */
export function stone(mat: THREE.MeshStandardMaterial, U: CaveUniforms, as: "wall" | "ground" | "grown" | "rubble" | "plain"): THREE.MeshStandardMaterial {
  const grown = as === "grown", rock = as !== "plain";
  mat.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, U);
    sh.vertexShader = sh.vertexShader.replace("#include <common>", `#include <common>
  varying vec3 vStone; varying vec4 vLit; varying vec4 vFrom; varying float vFlat;
  attribute vec4 aLit; attribute vec4 aDir;`)
      .replace("#include <project_vertex>", `#include <project_vertex>
  vFlat = abs(objectNormal.y);
  vStone = transformed; vLit = aLit; vFrom = vec4((modelViewMatrix * vec4(aDir.xyz, 0.0)).xyz, aDir.w);`);
    sh.fragmentShader = sh.fragmentShader.replace("#include <common>", `#include <common>
  varying vec3 vStone; varying vec4 vLit; varying vec4 vFrom; varying float vFlat;
  uniform float uLamp; uniform vec3 uSun; uniform vec3 uStone; uniform vec3 uBand; uniform vec4 uLook;
  ${STONE_GLSL}
  // the noise's own grid is turned off square, so it never shows in a flat floor
  const mat3 ASKEW = mat3(0.36, 0.48, -0.8, -0.8, 0.6, 0.0, 0.48, 0.64, 0.6);`)
      .replace("#include <map_fragment>", `#include <map_fragment>
  float cWet = 0.0, cHigh = 0.0;
  ${!rock ? "" : grown ? `
  // new stone: bands of what the water carried, and the thin runs it came down in
  float cBig = sNoise(vStone * 0.45 + 3.0), cRun = sNoise(vec3(vStone.xz * 9.0, vStone.y * 0.7)), cGrit = sNoise(vStone * 15.0);
  float cBand = smoothstep(0.45, 0.75, sNoise(vec3(vStone.x * 0.5, vStone.y * 2.3 + cBig * 3.0, vStone.z * 0.5)));
  diffuseColor.rgb *= mix(uStone, uBand, cBand * 0.5 + 0.25 * smoothstep(0.5, 0.8, cBig)) * (0.62 + 0.4 * cRun + 0.16 * cGrit);
  cHigh = 0.05 * cRun + 0.018 * cGrit + uLook.z * 0.02 * smoothstep(0.4, 0.7, sNoise(vStone * 9.0));
  cWet = uLook.w * (0.35 + 0.65 * smoothstep(0.35, 0.65, cBig));`
  : `
  ${as === "ground" ? "vec3 cAt = ASKEW * vStone; float cH = 0.5 * sNoise(cAt * 1.9) + 0.3 * sNoise(cAt * 4.7 + 3.0) + 0.2 * sNoise(cAt * 12.0);" : "float cH = 0.5 * sHigh(ASKEW * vStone * 1.3) + 0.5 * sHigh(vStone);"}
  float cBig = sNoise(vStone * 0.31 + 7.0), cFine = 0.65 * sNoise(ASKEW * vStone * 7.5) + 0.35 * sNoise(vStone * 17.0);
  float cBed = smoothstep(0.2, 0.8, sNoise(vec3(vStone.x * 0.1, vStone.y * ${as === "ground" ? "0.7" : "1.9"} + 2.4 * cBig + 0.5 * cH, vStone.z * 0.1)));
  diffuseColor.rgb = mix(diffuseColor.rgb, uBand, cBed * uLook.x * 0.55) * (0.78 + 0.3 * cH) * mix(0.86, 1.12, cBig);
  // stone run down the wall in sheets, thickest where the roof drips
  float cRun = sNoise(vec3(vStone.xz * 2.4, vStone.y * 0.2)), cThin = sNoise(vec3(vStone.xz * 8.0, vStone.y * 0.5));
  float cFlow = uLook.y * 0.85 * ${as === "ground" ? "0.3 * " : "(1.0 - smoothstep(0.35, 0.85, vFlat)) * "}smoothstep(0.44, 0.78, cRun * 0.75 + cBig * 0.3${as === "ground" ? " - 0.1" : ""});
  diffuseColor.rgb = mix(diffuseColor.rgb, mix(uStone, uBand, 0.35 * cThin) * (0.55 + 0.5 * cThin), cFlow);
  // knobs grow in patches, close together
  float cKnob = uLook.z * ${as === "ground" ? "0.2 * " : ""}smoothstep(0.38, 0.6, sNoise(vStone * 0.5 + 40.0)) * smoothstep(0.25, 0.95, cFine) * (1.0 - 0.6 * cFlow);
  diffuseColor.rgb = mix(diffuseColor.rgb, uStone * 0.8, cKnob * 0.3) * (1.0 - 0.2 * uLook.z * (1.0 - cFine) * (1.0 - cFlow));
  cHigh = ${as === "ground" ? "0.045" : "0.1"} * cH * (1.0 - 0.7 * cFlow) + 0.1 * cKnob + 0.07 * cFlow * cThin;
  cWet = uLook.w * max(smoothstep(0.45, 0.8, sNoise(vStone * 0.28 + 19.0)), cFlow * 0.8);
  diffuseColor.rgb *= 1.0 - 0.22 * cWet * (1.0 - cFlow);`}`)
      .replace("#include <roughnessmap_fragment>", "#include <roughnessmap_fragment>\n  roughnessFactor = mix(roughnessFactor, 0.3, cWet);")
      .replace("#include <normal_fragment_maps>", `#include <normal_fragment_maps>
  vec3 cFlat = normal;
  ${rock ? `{
    float far = 1.0 - smoothstep(9.0, 24.0, length(vViewPosition));
    if (far > 0.0) {
      vec3 px = dFdx(-vViewPosition), py = dFdy(-vViewPosition), r1 = cross(py, normal), r2 = cross(normal, px);
      float det = dot(px, r1);
      vec3 g = sign(det) * (dFdx(cHigh) * r1 + dFdy(cHigh) * r2);
      normal = normalize(abs(det) * normal - g * far);
    }
  }` : ""}`)
      .replace("#include <lights_fragment_end>", `#include <lights_fragment_end>
  {
    // the light that goes with you comes right up to the stone: past 0.5 it levels off, so its bands and runs still show (0.9 at most)
    float near = max(reflectedLight.directDiffuse.r, max(reflectedLight.directDiffuse.g, reflectedLight.directDiffuse.b)) / max(0.02, max(diffuseColor.r, max(diffuseColor.g, diffuseColor.b)));
    float held = near > 0.5 ? (0.5 + 0.4 * (1.0 - exp((0.5 - near) / 0.4))) / near : 1.0;
    reflectedLight.directDiffuse *= held; reflectedLight.directSpecular *= held;
    vec3 from = normalize(vFrom.xyz + vec3(1e-4)), lit = vLit.rgb * uLamp + uSun * vLit.a;
    float turn = clamp((0.3 + max(0.0, dot(normal, from))) / (0.3 + max(0.0, dot(cFlat, from))), 0.25, 2.2);
    reflectedLight.directDiffuse += lit * turn * diffuseColor.rgb;
    float shine = pow(max(0.0, dot(normal, normalize(from + normalize(vViewPosition)))), mix(8.0, 70.0, cWet));
    reflectedLight.directSpecular += lit * shine * cWet * 0.42;
    float open = vFrom.w; reflectedLight.indirectDiffuse *= open; reflectedLight.indirectSpecular *= open * 0.5;
  }`);
  };
  mat.customProgramCacheKey = () => `cave-stone-${as}`;
  return mat;
}
