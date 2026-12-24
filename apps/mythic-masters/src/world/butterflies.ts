// The butterflies of an open field by day (life.ts lays them out): four that a walker in the pines would know, each with
// its own wing cut and pattern, painted once on a small canvas. A pair of wings is hinged at the body and beats in the
// vertex shader, in bursts with a glide between them, as a real one flies.
import * as THREE from "three";

/** Wing tip to wing tip, metres: about three times life, so they read from walking height. */
const SPAN = 0.3, CELL = 256;
type Paint = (g: CanvasRenderingContext2D, fore: Path2D, hind: Path2D) => void;

/** The right pair of wings in a 1 x 1 cell: the body runs down the left edge, the head is at the top. */
const FORE = "M0 .43 C.10 .22 .42 .02 .90 .05 C.99 .07 .95 .20 .86 .34 C.78 .46 .55 .53 0 .55 Z";
const HIND = "M0 .47 C.30 .48 .62 .47 .72 .60 C.80 .74 .62 .90 .42 .92 C.22 .92 .06 .76 0 .60 Z";
const TAILED = "M0 .47 C.30 .48 .62 .47 .70 .60 C.76 .72 .66 .80 .58 .84 C.58 .90 .62 .97 .55 .99 C.48 .99 .49 .90 .46 .87 C.24 .90 .06 .76 0 .60 Z";
/** Veins fan from the root of each wing to its edge. */
function veins(g: CanvasRenderingContext2D, colour: string, w: number) {
  g.strokeStyle = colour; g.lineWidth = w; g.beginPath();
  for (const [x, y] of [[0.86, 0.12], [0.9, 0.22], [0.84, 0.33], [0.72, 0.42]] as const) { g.moveTo(0, 0.47); g.quadraticCurveTo(0.34, 0.24, x, y); }
  for (const [x, y] of [[0.7, 0.6], [0.7, 0.74], [0.56, 0.86], [0.36, 0.9], [0.18, 0.82]] as const) { g.moveTo(0, 0.52); g.quadraticCurveTo(0.26, 0.58, x, y); }
  g.stroke();
}
const fill = (g: CanvasRenderingContext2D, fore: Path2D, hind: Path2D, a: string, b: string) => { const c = g.createRadialGradient(0, 0.5, 0.05, 0, 0.5, 0.95); c.addColorStop(0, a); c.addColorStop(1, b); g.fillStyle = c; g.fill(hind); g.fill(fore); };
const edge = (g: CanvasRenderingContext2D, p: Path2D, colour: string, w: number) => { g.save(); g.clip(p); g.strokeStyle = colour; g.lineWidth = w; g.stroke(p); g.restore(); };
const dots = (g: CanvasRenderingContext2D, colour: string, at: readonly (readonly [number, number])[], r: number) => { g.fillStyle = colour; for (const [x, y] of at) { g.beginPath(); g.arc(x, y, r, 0, 7); g.fill(); } };
const RIM = [[0.88, 0.1], [0.9, 0.16], [0.87, 0.23], [0.83, 0.3], [0.77, 0.37], [0.69, 0.42], [0.71, 0.62], [0.72, 0.69], [0.68, 0.76], [0.6, 0.83], [0.5, 0.875], [0.39, 0.89], [0.28, 0.865]] as const;

const PAINT: readonly { hind: string; paint: Paint }[] = [
  { hind: HIND, paint: (g, f, h) => { fill(g, f, h, "#f7a02c", "#d9580f"); veins(g, "#1c0f0a", 0.014); edge(g, h, "#1c0f0a", 0.15); edge(g, f, "#1c0f0a", 0.14); dots(g, "#fbf3e2", RIM, 0.011); dots(g, "#fbf3e2", [[0.72, 0.13], [0.76, 0.18], [0.68, 0.2]], 0.017); } }, // monarch
  { hind: TAILED, paint: (g, f, h) => { fill(g, f, h, "#ffe27a", "#f0bd2c"); g.save(); g.clip(f); g.strokeStyle = "#17110c"; g.lineCap = "round"; for (const [x, w] of [[0.16, 0.05], [0.34, 0.045], [0.5, 0.04], [0.64, 0.035]] as const) { g.lineWidth = w; g.beginPath(); g.moveTo(x + 0.12, 0); g.lineTo(x - 0.03, 0.5); g.stroke(); } g.restore(); edge(g, h, "#17110c", 0.14); edge(g, f, "#17110c", 0.11); dots(g, "#ffd968", RIM, 0.012); dots(g, "#4a7fd0", [[0.6, 0.72], [0.52, 0.79], [0.42, 0.83]], 0.022); dots(g, "#d8502a", [[0.29, 0.83]], 0.024); } }, // tiger swallowtail
  { hind: HIND, paint: (g, f, h) => { fill(g, f, h, "#a9c4f4", "#5b83dc"); veins(g, "#3f5fae66", 0.007); edge(g, h, "#f3f1ea", 0.05); edge(g, f, "#f3f1ea", 0.045); edge(g, h, "#2b3a68", 0.022); edge(g, f, "#2b3a68", 0.03); dots(g, "#2b3a68", [[0.6, 0.7], [0.52, 0.78], [0.41, 0.83]], 0.012); } }, // azure
  { hind: HIND, paint: (g, f, h) => { fill(g, f, h, "#fffdf4", "#ece6d2"); veins(g, "#a9a58a77", 0.007); g.save(); g.clip(f); g.fillStyle = "#39352e"; g.beginPath(); g.moveTo(0.7, 0); g.quadraticCurveTo(0.8, 0.14, 0.99, 0.2); g.lineTo(1, 0); g.fill(); g.restore(); dots(g, "#39352e", [[0.58, 0.26], [0.5, 0.4]], 0.03); } }, // cabbage white
];
export const KINDS = PAINT.length;

function wings(): THREE.Texture {
  const cv = document.createElement("canvas"); cv.width = CELL * KINDS; cv.height = CELL;
  const g = cv.getContext("2d")!;
  PAINT.forEach(({ hind, paint }, k) => { g.setTransform(CELL, 0, 0, CELL, k * CELL, 0); g.save(); g.beginPath(); g.rect(0, 0, 1, 1); g.clip(); paint(g, new Path2D(FORE), new Path2D(hind)); g.restore(); });
  const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  return t;
}

/** Both wings and a body, flying along +x: `aSide` is which wing a corner is on (0 on the body). */
function shape(): THREE.BufferGeometry {
  const pos: number[] = [], uv: number[] = [], side: number[] = [], half = SPAN / 2, long = SPAN * 0.62;
  const put = (x: number, y: number, z: number, u: number, v: number, s: number) => { pos.push(x, y, z); uv.push(u, v); side.push(s); };
  for (const s of [1, -1]) for (const [a, b] of [[0, 0], [1, 0], [0, 1], [1, 0], [1, 1], [0, 1]] as const) put((0.5 - b) * long, 0, s * a * half, a, 1 - b, s);
  // a tapered body of four sides, and two feelers
  const ring: [number, number][] = [[0.3, 0], [0.2, 0.026], [0.05, 0.03], [-0.3, 0.012], [-0.42, 0]];
  for (let i = 0; i < ring.length - 1; i++) for (let j = 0; j < 4; j++) {
    const [x0, r0] = ring[i]!, [x1, r1] = ring[i + 1]!, a = (j * Math.PI) / 2, b = a + Math.PI / 2, c = (x: number, r: number, t: number) => put(x * long, Math.cos(t) * r * SPAN, Math.sin(t) * r * SPAN, 0, 0, 0);
    c(x0, r0, a); c(x1, r1, a); c(x0, r0, b); c(x0, r0, b); c(x1, r1, a); c(x1, r1, b);
  }
  for (const s of [1, -1]) { put(0.28 * long, 0, 0, 0, 0, 0); put(0.55 * long, 0.03, s * 0.036, 0, 0, 0); put(0.54 * long, 0.03, s * 0.042, 0, 0, 0); }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2)); g.setAttribute("aSide", new THREE.Float32BufferAttribute(side, 1));
  g.computeVertexNormals();
  return g;
}

/** How high the wings are held (radians) `t` seconds into its flight: five or six beats, then a glide on a shallow V. */
export const beat = (t: number) => { const u = ((t % 2.6) + 2.6) % 2.6, on = Math.min(1, Math.max(0, (1.9 - u) * 5)) * Math.min(1, u * 5); return 0.28 + on * 0.85 * Math.sin(u * 19); };

export function butterflies(cap: number) {
  const geo = shape(), pose = new THREE.InstancedBufferAttribute(new Float32Array(cap * 2), 2); // wing angle, kind
  pose.setUsage(THREE.DynamicDrawUsage); geo.setAttribute("aPose", pose);
  const mat = new THREE.MeshStandardMaterial({ map: wings(), alphaTest: 0.5, side: THREE.DoubleSide, roughness: 0.75 });
  mat.onBeforeCompile = (s) => {
    s.vertexShader = "attribute float aSide; attribute vec2 aPose; varying float vWing;\n" + s.vertexShader
      .replace("#include <uv_vertex>", `#include <uv_vertex>\n  vWing = abs(aSide); vMapUv.x = (vMapUv.x * 0.98 + 0.01 + aPose.y) / ${KINDS}.0;`)
      .replace("#include <beginnormal_vertex>", "vec3 objectNormal = aSide == 0.0 ? normal : vec3(0.0, cos(aPose.x), -aSide * sin(aPose.x));")
      .replace("#include <begin_vertex>", "vec3 transformed = position;\n  if (aSide != 0.0) transformed.yz = vec2(sin(aPose.x) * abs(position.z), cos(aPose.x) * position.z);");
    s.fragmentShader = "varying float vWing;\n" + s.fragmentShader.replace("#include <map_fragment>", "if (vWing > 0.5) {\n#include <map_fragment>\n} else diffuseColor.rgb = vec3(0.02, 0.014, 0.01);");
  };
  const mesh = new THREE.InstancedMesh(geo, mat, cap), m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(0, 0, 0, "YZX"), one = new THREE.Vector3(1, 1, 1);
  mesh.count = 0; mesh.frustumCulled = false;
  const pace = (v: number) => (Number.isFinite(v) ? v : 0);
  return {
    mesh,
    clear() { mesh.count = 0; },
    /** One more this frame, at `a` and on its way to `b`, `t` seconds into its flight. */
    add(kind: number, a: THREE.Vector3, b: THREE.Vector3, t: number) {
      if (mesh.count >= cap) return;
      const dx = b.x - a.x, dy = b.y - a.y, dz = b.z - a.z;
      e.set(Math.sin(t * 1.9) * 0.25, Math.atan2(-dz, dx), Math.max(-0.6, Math.min(0.6, pace(Math.atan2(dy, Math.hypot(dx, dz)))))); q.setFromEuler(e);
      pose.setXY(mesh.count, beat(t), kind % KINDS);
      mesh.setMatrixAt(mesh.count++, m4.compose(a, q, one));
    },
    done() { mesh.instanceMatrix.needsUpdate = true; pose.needsUpdate = true; },
  };
}
