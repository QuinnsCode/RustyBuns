// Where one land ends and the next begins, on the galaxy's map: a straight cut. A world may be built past its own edge;
// here everything past it is sliced off (clipping planes, on the graphics card), a hill shows its earth at the cut, and
// water that reaches the edge stands there as a wall you walk through, rippling round you. No DOM.
import * as THREE from "three";
import { type Land, type Part, PLOT } from "./land.ts";

/** The cut faces stand this far inside the edge, so two neighbours' never share one plane and flicker. */
const EDGE = PLOT / 2 - 0.05;
/** How far down the earth goes at the cut: under any neighbour's lower ground. */
const DEEP = -60;

/** The four planes round the plot centred on (x, z): what is outside any of them isn't drawn. */
export const borderAt = (x: number, z: number) => [
  new THREE.Plane(new THREE.Vector3(1, 0, 0), PLOT / 2 - x), new THREE.Plane(new THREE.Vector3(-1, 0, 0), PLOT / 2 + x),
  new THREE.Plane(new THREE.Vector3(0, 0, 1), PLOT / 2 - z), new THREE.Plane(new THREE.Vector3(0, 0, -1), PLOT / 2 + z),
];

/** Slice this at the border, its shadow too. */
export const cut = (o: THREE.Object3D, border: THREE.Plane[]) => o.traverse((c) => {
  if (c instanceof THREE.Mesh) for (const m of [c.material].flat()) { m.clippingPlanes = border; m.clipShadows = true; }
});

/** Where you stand, for the ripples in a wall of water. */
export const walker = { value: new THREE.Vector3(0, -1e4, 0) };

const water = (color: string) => new THREE.ShaderMaterial({
  transparent: true, depthWrite: false, side: THREE.DoubleSide, fog: true,
  uniforms: { ...THREE.UniformsUtils.clone(THREE.UniformsLib.fog), color: { value: new THREE.Color(color) }, time: { value: 0 }, walker },
  vertexShader: `attribute float below; varying float vBelow; varying vec3 at;
#include <fog_pars_vertex>
void main() {
  vBelow = below; at = (modelMatrix * vec4(position, 1.)).xyz;
  vec4 mvPosition = viewMatrix * vec4(at, 1.);
  gl_Position = projectionMatrix * mvPosition;
#include <fog_vertex>
}`,
  fragmentShader: `uniform vec3 color, walker; uniform float time; varying float vBelow; varying vec3 at;
#include <common>
#include <fog_pars_fragment>
void main() {
  float along = at.x + at.z;
  float light = sin(along * .35 + sin(at.y * .5 + time * .9) * 1.6 + time * .5) * sin(at.y * .42 - along * .11 - time * .7);
  float far = distance(at, walker + vec3(0., 3., 0.));
  float ring = sin(far * 1.7 - time * 7.) * exp(-far * .16);
  float skin = 1. - smoothstep(.1, .9, vBelow);
  float shine = smoothstep(.45, 1., light) * .3 + max(ring, 0.) * .8 + skin * .55;
  gl_FragColor = vec4(mix(color * 1.15, vec3(.85, .97, 1.), clamp(shine, 0., 1.)), clamp(.55 + shine * .4 + min(vBelow, 30.) * .006, 0., .95));
#include <tonemapping_fragment>
#include <colorspace_fragment>
#include <fog_fragment>
}`,
});

type Segment = [along0: number, y0: number, along1: number, y1: number];

/** Where a ground meets one side of the plot: a segment for each of its faces that crosses there. `axis` 0 is the sides
 *  east and west, 2 those north and south. */
function crossing({ p, i }: Part, axis: 0 | 2, side: number): Segment[] {
  const found: Segment[] = [], other = axis ? 0 : 2, n = i?.length ?? p.length / 3;
  for (let f = 0; f + 2 < n; f += 3) {
    const hit: number[] = [];
    for (let e = 0; e < 3; e++) {
      const a = (i ? i[f + e]! : f + e) * 3, b = (i ? i[f + ((e + 1) % 3)]! : f + ((e + 1) % 3)) * 3, from = p[a + axis]! - side, to = p[b + axis]! - side;
      if (from < 0 === to < 0) continue;
      const k = from / (from - to), mid = (o: number) => p[a + o]! + (p[b + o]! - p[a + o]!) * k;
      hit.push(mid(other), mid(1));
    }
    if (hit.length !== 4) continue;
    const [a0, y0, a1, y1] = hit as Segment;
    // Only as long as the side is.
    const at = (v: number) => (a1 === a0 ? y0 : y0 + ((y1 - y0) * (v - a0)) / (a1 - a0)), keep = (v: number) => Math.max(-EDGE, Math.min(EDGE, v));
    const from = keep(a0), to = keep(a1);
    if (from !== to) found.push([from, at(from), to, at(to)]);
  }
  return found;
}

/** The land's faces at the cut: earth under its ground, and its water standing from the bed to the surface. */
export function faces(land: Land, grounds: readonly Part[], grass: string): { group: THREE.Group; tick: ((t: number) => void) | null } {
  const group = new THREE.Group(), earth: number[] = [], wet: number[] = [], below: number[] = [], sea = land.sea;
  for (const axis of [0, 2] as const) for (const side of [-EDGE, EDGE]) {
    const wall = (to: number[], a0: number, low0: number, high0: number, a1: number, low1: number, high1: number) => {
      const v = (a: number, y: number) => (axis ? [a, y, side] : [side, y, a]);
      to.push(...v(a0, low0), ...v(a1, low1), ...v(a1, high1), ...v(a0, low0), ...v(a1, high1), ...v(a0, high0));
    };
    let line = grounds.flatMap((g) => crossing(g, axis, side));
    if (!line.length) line = [[-EDGE, 0, EDGE, 0]]; // no ground of its own here: grass
    for (const [a0, y0, a1, y1] of line) {
      wall(earth, a0, DEEP, y0, a1, DEEP, y1);
      if (!sea || (y0 >= sea.y && y1 >= sea.y)) continue;
      const mid = (a0 + a1) / 2, inside = (v: number, c: number, wide: number) => Math.abs(v - c) <= wide / 2;
      if (!inside(axis ? mid : side, sea.x, sea.w) || !inside(axis ? side : mid, sea.z, sea.d)) continue;
      const b0 = Math.min(y0, sea.y), b1 = Math.min(y1, sea.y);
      wall(wet, a0, b0, sea.y, a1, b1, sea.y);
      below.push(sea.y - b0, sea.y - b1, 0, sea.y - b0, 0, 0);
    }
  }
  const add = (at: number[], material: THREE.Material) => {
    const g = new THREE.BufferGeometry().setAttribute("position", new THREE.Float32BufferAttribute(at, 3));
    g.computeVertexNormals();
    const m = new THREE.Mesh(g, material);
    group.add(m);
    return m;
  };
  const soil = new THREE.Color(grounds[0]?.c ?? grass).multiplyScalar(0.55);
  add(earth, new THREE.MeshStandardMaterial({ color: soil, roughness: 1, side: THREE.DoubleSide })).receiveShadow = true;
  if (!sea || !wet.length) return { group, tick: null };
  const material = water(sea.c), sheet = add(wet, material);
  sheet.name = "water wall";
  sheet.geometry.setAttribute("below", new THREE.Float32BufferAttribute(below, 1));
  return { group, tick: (t) => { material.uniforms.time!.value = t; } };
}
