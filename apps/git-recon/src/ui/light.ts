// The one light everything is seen in: the levels and the films both take it from here, so a film's shot and the game
// it cuts to are the same picture. Two parts of it are baked once instead of worked out every frame: the room that
// clay, paint and glass reflect, and the soft dark where a building meets the ground.
import * as THREE from "three";
import type { Quality } from "@rustybuns/util/quality";

/** Daylight: how bright the sky's fill and the sun are, and how much of the room shows in a shine. */
export const DAY = { fill: 1.2, sun: 2.6, room: 0.6 } as const;

let room: THREE.DataTexture | undefined;
/**
 * A photographer's room, painted once: a white ceiling with a long soft light in it, a tall window either side, a dark
 * band at the horizon for them to stand out against, and paper below. three blurs it for each roughness the first time it's used.
 */
function bakeRoom(): THREE.DataTexture {
  if (room) return room;
  const W = 256, H = 128, px = new Float32Array(W * H * 4);
  const soft = (d: number, half: number, blur: number) => THREE.MathUtils.smoothstep(half + blur - Math.abs(d), 0, blur * 2);
  for (let j = 0; j < H; j++) {
    const up = ((j + 0.5) / H - 0.5) * Math.PI;
    for (let i = 0; i < W; i++) {
      const round = ((i + 0.5) / W) * Math.PI * 2 - Math.PI, turn = (to: number) => Math.atan2(Math.sin(round - to), Math.cos(round - to));
      const wall = up < 0 ? 0.2 - 0.08 * Math.exp(up * 9) : 0.26 + 0.6 * THREE.MathUtils.smoothstep(up, 0.05, 1.1);
      const over = 7 * soft(up - 1.02, 0.17, 0.06) * soft(turn(2.3), 0.75, 0.12);
      const sides = 3.4 * soft(up - 0.5, 0.34, 0.05) * (soft(turn(0.55), 0.16, 0.04) + 0.7 * soft(turn(-2.2), 0.24, 0.04));
      const v = wall + over + sides;
      px.set([v * 1.01, v, v * (up < 0 ? 0.97 : 1.02), 1], (j * W + i) * 4);
    }
  }
  room = new THREE.DataTexture(px, W, H, THREE.RGBAFormat, THREE.FloatType);
  room.mapping = THREE.EquirectangularReflectionMapping, room.colorSpace = THREE.LinearSRGBColorSpace;
  room.minFilter = room.magFilter = THREE.LinearFilter, room.wrapS = THREE.RepeatWrapping;
  room.needsUpdate = true;
  return room;
}

/** Lights a scene: fill from the sky, a sun that casts, and (but on the low tier) the room in every shine. */
export function daylight(scene: THREE.Scene, quality: Quality = "high") {
  const hemi = new THREE.HemisphereLight(0xffffff, 0xcdc6bb, DAY.fill), sun = new THREE.DirectionalLight(0xfffaf2, DAY.sun);
  sun.castShadow = true, sun.shadow.mapSize.set(2048, 2048), sun.shadow.bias = -0.0004;
  if (quality !== "low") scene.environment = bakeRoom(), scene.environmentIntensity = DAY.room;
  scene.add(hemi, sun, sun.target);
  return { hemi, sun };
}

/** Sprayed metal under a coat of lacquer: a machine's hull and trim. `rough` is the paint's own, under the lacquer. */
export const paint = (color: number, rough = 0.5) => new THREE.MeshPhysicalMaterial({ color, roughness: rough, metalness: 0.05, clearcoat: 1, clearcoatRoughness: 0.12, ior: 1.35 });
/** A machine's dark glass: a tinted mirror, so what it shows is the room. */
export const glaze = (color = 0x4a5157) => new THREE.MeshStandardMaterial({ color, roughness: 0.06, metalness: 1 });

/** Makes an instanced material darken toward each instance's foot, where the ground keeps the sky off it. */
export function footed<M extends THREE.Material>(mat: M): M {
  mat.onBeforeCompile = (sh) => {
    sh.vertexShader = sh.vertexShader.replace("#include <common>", "#include <common>\nvarying float vFoot;")
      .replace("#include <begin_vertex>", `#include <begin_vertex>
        #ifdef USE_INSTANCING
          vFoot = (position.y + 0.5) * length(instanceMatrix[1].xyz);
        #else
          vFoot = 9.0;
        #endif`);
    sh.fragmentShader = sh.fragmentShader.replace("#include <common>", "#include <common>\nvarying float vFoot;")
      .replace("#include <dithering_fragment>", "#include <dithering_fragment>\ngl_FragColor.rgb *= 1.0 - 0.3 * exp(-max(vFoot, 0.0) * 1.1);");
  };
  mat.customProgramCacheKey = () => "footed";
  return mat;
}

/**
 * The dark round the foot of everything standing on a level, painted once from above: white open ground, soft grey
 * against the walls. `span` metres across, centred on the origin.
 */
function bakeFeet(boxes: readonly { x: number; z: number; w: number; d: number; h: number }[], span: number, quality: Quality): THREE.CanvasTexture {
  const c = document.createElement("canvas"), g = c.getContext("2d")!, N = quality === "high" ? 2048 : quality === "mid" ? 1024 : 512, k = N / span, away = N * 2;
  c.width = c.height = N;
  g.fillStyle = "#fff", g.fillRect(0, 0, N, N), g.fillStyle = "#000";
  // Only each box's blurred shadow lands on the sheet: the box itself is drawn off the side of it.
  g.shadowOffsetX = away;
  for (const [reach, dark] of [[1.1, 0.5], [3.2, 0.32]] as const) {
    g.shadowColor = `rgba(0, 0, 0, ${dark})`, g.shadowBlur = reach * k * 2;
    for (const b of boxes) if (b.h > 0.4) g.fillRect((b.x - b.w / 2 + span / 2) * k - away, (b.z - b.d / 2 + span / 2) * k, b.w * k, b.d * k);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.flipY = false, tex.anisotropy = 4;
  return tex;
}

/**
 * Lays the baked dark round `boxes` on a ground material, after the tone curve: under this much daylight the curve
 * would press it flat. Set the answer's `value` to 0 to lift it, for a shot with the buildings struck.
 */
export function shadeFeet(mat: THREE.Material, boxes: Parameters<typeof bakeFeet>[0], span: number, quality: Quality): { value: number } {
  const on = { value: 1 }, first = mat.onBeforeCompile, key = mat.customProgramCacheKey();
  let feet: THREE.CanvasTexture | undefined;
  mat.onBeforeCompile = (sh, renderer) => {
    first.call(mat, sh, renderer);
    sh.vertexShader = sh.vertexShader.replace("#include <common>", "#include <common>\nvarying vec2 vFeet;")
      .replace("#include <begin_vertex>", `#include <begin_vertex>\nvFeet = (modelMatrix * vec4(position, 1.0)).xz / ${span.toFixed(1)} + 0.5;`);
    sh.fragmentShader = sh.fragmentShader.replace("#include <common>", "#include <common>\nvarying vec2 vFeet;\nuniform sampler2D uFeet;\nuniform float uFeetOn;")
      .replace("#include <dithering_fragment>", "#include <dithering_fragment>\ngl_FragColor.rgb *= mix(1.0, texture2D(uFeet, vFeet).r, 0.75 * uFeetOn);");
    sh.uniforms.uFeet = { value: (feet ??= bakeFeet(boxes, span, quality)) }, sh.uniforms.uFeetOn = on;
  };
  mat.customProgramCacheKey = () => `feet:${span}:${key}`;
  mat.addEventListener("dispose", () => feet?.dispose());
  return on;
}
