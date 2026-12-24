// A coat you can see the edge of: the furred parts of a beast drawn again in a few layers, each a little further off the
// skin, with only the strands left standing (beasts.ts puts it on). The strands sit in the model's rest pose, so they stay
// put on the body as it moves. All the layers of a part are one instanced draw. Near, a coat is full; further off it has
// fewer layers and lies shorter, until only the painted fur is left.
import * as THREE from "three";
import type { Surface } from "./hide.ts";

/** How long the strands are (of the beast's height), how many fit along that height, and how far they lie down. */
export interface Coat { long: number; dense: number; lie: number;
  /** The share of strands missing (0 to 1), so the skin shows between them, and how strongly each hair is banded dark below a pale tip, as a hare's is. */
  thin: number; band: number;
  /** Bare skin out to the first distance from the eyes, nose, mouth and claws, the full length at the second (of the height). */
  bare: readonly [number, number] }
const LONG: Coat = { long: 0.036, dense: 95, lie: 0.75, thin: 0, band: 0, bare: [0.012, 0.12] };
/** The coat of a beast that has one of its own, after the animal it is most like. */
const OWN: Readonly<Record<string, Coat>> = {
  hodag: { long: 0.03, dense: 75, lie: 1.0, thin: 0.72, band: 0, bare: [0.05, 0.2] }, // wiry bristles over ox hide
  squonk: { long: 0.03, dense: 60, lie: 0.5, thin: 0.93, band: 0, bare: [0.02, 0.1] }, // a few stray hairs on toad skin
  agropelter: { long: 0.07, dense: 85, lie: 1.0, thin: 0, band: 0, bare: [0.055, 0.15] }, // an orangutan's shag, its face bare
  jackalope: { long: 0.036, dense: 125, lie: 0.8, thin: 0, band: 1, bare: [0.012, 0.16] }, // a hare's soft agouti
};
const FURRED = /fur|mane|hair|shag|ruff|fluff|^tail$/;

export function coatFor(beast: string, part: string, surface: Surface): Coat | null {
  const id = beast.replace(/\.(lod\d|glb).*$/, ""), own = OWN[id];
  if (own && /^(hide|skin)$/.test(part)) return own;
  if (!FURRED.test(part) || (surface !== "fur" && !own)) return null;
  const coat = own ?? LONG;
  return /mane|ruff/.test(part) ? { ...coat, long: coat.long * 1.5, thin: 0 } : coat;
}

const LAYERS = 14, SHAGGY = 24; // long hair in few layers comes apart into dots
/** How much of the coat the quality tier draws, 0 to 1 (main.ts). */
export const FUR = { share: 1 };
/** Layers drawn, and how far the coat stands (0 to 1), for a beast `away` times its own height from the eye. */
export function coatAt(away: number, share = FUR.share, most = LAYERS): { layers: number; stand: number } {
  const near = 1 - Math.min(1, Math.max(0, (away - 5) / 17));
  const layers = Math.round(most * share * near);
  return layers < 2 ? { layers: 0, stand: 0 } : { layers, stand: Math.min(1, near * 2.5) };
}

/** How long each vertex's strands are, 0 to 1: bare at the eyes, nose, mouth and claws, short on the face round them. */
export function lengths(skin: THREE.BufferAttribute | THREE.InterleavedBufferAttribute, bare: readonly (THREE.BufferAttribute | THREE.InterleavedBufferAttribute)[], top: number, [from, to]: Coat["bare"] = LONG.bare): Float32Array {
  const spots: number[] = [];
  for (const b of bare) { const step = Math.max(1, Math.floor(b.count / 60)); for (let i = 0; i < b.count; i += step) spots.push(b.getX(i), b.getY(i), b.getZ(i)); }
  const out = new Float32Array(skin.count);
  for (let i = 0; i < skin.count; i++) {
    const x = skin.getX(i), y = skin.getY(i), z = skin.getZ(i);
    let d = Infinity;
    for (let k = 0; k < spots.length; k += 3) { const a = x - spots[k]!, b = y - spots[k + 1]!, c = z - spots[k + 2]!; d = Math.min(d, a * a + b * b + c * c); }
    out[i] = THREE.MathUtils.smoothstep(Math.sqrt(d) / top, from, to);
  }
  return out;
}
export const BARE = /eye|pupil|nose|nostril|mouth|lip|dark|tooth|teeth|fang|claw|tongue|white|ring|inner|antler|horn/;

export interface CoatUniforms { uFurN: { value: number }; uFurStand: { value: number }; uFurLong: { value: number }; uFurDense: { value: number }; uFurLie: { value: number }; uFurThin: { value: number }; uFurBand: { value: number } }
export const coatUniforms = (c: Coat, top: number): CoatUniforms => ({ uFurN: { value: 1 }, uFurStand: { value: 0 }, uFurLong: { value: c.long * top }, uFurDense: { value: c.dense / top }, uFurLie: { value: c.lie }, uFurThin: { value: c.thin }, uFurBand: { value: c.band } });

/** After begin_vertex, on a layer: off the skin, and lying back and down toward the tips. */
export const FUR_VERT_PARS = "attribute float aFur;\nuniform float uFurN, uFurStand, uFurLong, uFurLie;\nvarying vec3 vFurP;\nvarying float vFurF, vFurL;\n";
export const FUR_VERT = `
  vFurP = position; vFurL = aFur;
  vFurF = ( float( gl_InstanceID ) + 1.0 ) / uFurN;
  transformed += ( normal * vFurF + vec3( -1.0, -0.9, 0.0 ) * uFurLie * vFurF * vFurF ) * uFurLong * uFurStand * aFur;`;
/** The skin under a coat: its roots are in shadow. */
export const ROOT_VERT_PARS = "attribute float aFur;\nvarying float vFurL;\n";
export const ROOT_VERT = "\n  vFurL = aFur;";
export const ROOT_FRAG_PARS = "varying float vFurL;\nuniform float uFurStand, uFurThin;\n";
export const ROOT_COLOR = "\n  diffuseColor.rgb *= 1.0 - 0.45 * vFurL * uFurStand * ( 1.0 - uFurThin );";

export const FUR_FRAG_PARS = `varying vec3 vFurP;
varying float vFurF, vFurL;
uniform float uFurDense, uFurThin, uFurBand;
float furHash( vec3 p ) { p = fract( p * 0.1031 ); p += dot( p, p.zyx + 31.32 ); return fract( ( p.x + p.y ) * p.z ); }
float furNoise( vec3 x ) {
  vec3 i = floor( x ), f = fract( x ); f = f * f * ( 3.0 - 2.0 * f );
  return mix( mix( mix( furHash( i ), furHash( i + vec3( 1, 0, 0 ) ), f.x ), mix( furHash( i + vec3( 0, 1, 0 ) ), furHash( i + vec3( 1, 1, 0 ) ), f.x ), f.y ),
              mix( mix( furHash( i + vec3( 0, 0, 1 ) ), furHash( i + vec3( 1, 0, 1 ) ), f.x ), mix( furHash( i + vec3( 0, 1, 1 ) ), furHash( i + vec3( 1, 1, 1 ) ), f.x ), f.y ), f.z );
}
`;
/** After color_fragment, on a layer: keep the strands that reach this far, dark at the root and light at the tip. */
export const FUR_COLOR = `{
  if ( vFurL < 0.05 ) discard;
  vec3 q = vFurP * uFurDense, cell = floor( q );
  float strand = furHash( cell ), clump = furNoise( q * 0.14 ), off = length( fract( q ) - 0.5 );
  if ( furHash( cell + 7.7 ) < uFurThin ) discard;
  if ( strand * ( 0.55 + 0.9 * clump ) < vFurF * 0.7 || off > 0.72 * ( 1.0 - 0.6 * vFurF ) ) discard;
  diffuseColor.rgb *= mix( 0.6, 1.2, vFurF ) * ( 0.78 + 0.34 * clump + 0.16 * strand );
  float band = smoothstep( 0.45, 0.6, vFurF ) * ( 1.0 - smoothstep( 0.72, 0.86, vFurF ) );
  diffuseColor.rgb *= 1.0 - 0.45 * band * uFurBand * ( 0.5 + clump );
}`;

const eye = new THREE.Vector3(), here = new THREE.Vector3(), size = new THREE.Vector3();
/** The layers of one part, over its own skin: `skin` keeps its geometry and skeleton. */
export function coatMesh(skin: THREE.SkinnedMesh, material: THREE.Material, u: CoatUniforms, top: number, coat: Coat): THREE.SkinnedMesh {
  const g = new THREE.InstancedBufferGeometry();
  g.index = skin.geometry.index;
  for (const [k, a] of Object.entries(skin.geometry.attributes)) g.setAttribute(k, a);
  const most = coat.long > 0.05 ? SHAGGY : LAYERS;
  g.instanceCount = most;
  const m = new THREE.SkinnedMesh(g, material);
  m.bind(skin.skeleton, new THREE.Matrix4());
  m.frustumCulled = false;
  m.castShadow = false;
  m.onBeforeRender = (_r, _s, camera) => {
    const tall = top * size.setFromMatrixScale(m.matrixWorld).y;
    const at = coatAt(eye.setFromMatrixPosition(camera.matrixWorld).distanceTo(here.setFromMatrixPosition(m.matrixWorld)) / Math.max(tall, 1e-3), FUR.share, most);
    g.instanceCount = at.layers; u.uFurN.value = Math.max(1, at.layers); u.uFurStand.value = at.stand;
  };
  return m;
}
