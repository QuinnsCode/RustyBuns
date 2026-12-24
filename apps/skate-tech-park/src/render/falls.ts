// A park's waterfall: a sheet laid over the real ground, white and streaked where it drops and blue-green where it
// runs, with ragged edges, and spray standing where it lands. Two draw calls. `flow` moves the water on.
import * as THREE from "three";

type Pt = { x: number; z: number };
type Falls = { from: Pt; to: Pt; width: number };
const ACROSS = 16, ALONG = 96, SPRAY = 26;
const time = { value: 0 };

/** The water's clock, in seconds. */
export const flow = (seconds: number) => { time.value = seconds; };

const NOISE = `float hash(vec2 p) { p = fract(p * vec2(0.1031, 0.1130)); p += dot(p, p.yx + 33.33); return fract((p.x + p.y) * p.x); }
float noise(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x), mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), f.x), f.y); }`;
/** Drawn a little nearer than it is, more so far off, where the ground under it is a coarser mesh than the one it was laid on. */
const NEARER = "mvPosition.xyz *= 1.0 - min(0.04, 5.0 / max(1.0, length(mvPosition.xyz)));\ngl_Position = projectionMatrix * mvPosition;";

/** Lit and fogged like the ground it lies on; the pattern is three looks at one noise. */
function water() {
  const m = new THREE.MeshLambertMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide });
  m.onBeforeCompile = (s) => {
    s.uniforms.time = time;
    s.vertexShader = `attribute vec4 run; attribute float end; varying vec4 vRun; varying float vEnd;\n${s.vertexShader}`.replace("#include <project_vertex>", `#include <project_vertex>\nvRun = run; vEnd = end;\n${NEARER}`);
    // run: metres across from the middle, the half width there, seconds down the fall, how steep it is
    s.fragmentShader = `uniform float time; varying vec4 vRun; varying float vEnd;\n${NOISE}\n${s.fragmentShader}`.replace("#include <color_fragment>", `
      float t = vRun.z - time, drop = vRun.w, off = abs(vRun.x) / vRun.y;
      float strands = noise(vec2(vRun.x * 0.55, t * 0.9)), fine = noise(vec2(vRun.x * 2.1 + 40.0, t * 2.6)), rag = noise(vec2(vRun.x * 0.18 + 9.0, vRun.z * 1.7));
      float foam = smoothstep(0.42, 0.78, strands * 0.6 + fine * 0.4);
      vec3 falling = mix(vec3(0.42, 0.58, 0.68), vec3(1.0), smoothstep(0.25, 0.62, strands * 0.6 + fine * 0.4));
      vec3 running = mix(vec3(0.07, 0.2, 0.25), vec3(0.85, 0.94, 0.96), foam * 0.8);
      diffuseColor.rgb = mix(running, falling, drop);
      float body = mix(0.9, 0.62 + 0.38 * smoothstep(0.2, 0.55, strands), drop);
      float wet = 1.0 - smoothstep(0.4, 0.68, off + (rag + strands - 1.0) * 0.35), bank = 1.0 - smoothstep(0.68, 0.98, off + (rag - 0.5) * 0.3);
      diffuseColor.rgb = mix(vec3(0.13, 0.12, 0.09), diffuseColor.rgb, wet); // dark wet ground either side: a bed for it to run in
      diffuseColor.a = max(body * wet, bank * 0.8) * vEnd;`);
  };
  return m;
}

/** Soft puffs that rise off where the water lands, thin and go, each on its own beat. */
function spray(at: { p: THREE.Vector3; r: number }[]) {
  const pos: number[] = [], beat: number[] = [];
  at.forEach(({ p, r }, k) => {
    for (let i = 0; i < SPRAY / at.length; i++) {
      const a = i * 2.4 + k, d = Math.sqrt((i + 0.5) / (SPRAY / at.length)) * r;
      pos.push(p.x + Math.cos(a) * d, p.y + 1, p.z + Math.sin(a) * d);
      beat.push((i * 0.618 + k * 0.3) % 1, r);
    }
  });
  const geo = new THREE.BufferGeometry().setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)).setAttribute("beat", new THREE.Float32BufferAttribute(beat, 2));
  geo.computeBoundingSphere(); geo.boundingSphere!.radius += 30;
  const mat = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, fog: true, uniforms: { ...THREE.UniformsUtils.clone(THREE.UniformsLib.fog), time },
    vertexShader: `#include <fog_pars_vertex>
      attribute vec2 beat; uniform float time; varying float vThin;
      void main() { float k = fract(time * 0.16 + beat.x); vThin = smoothstep(0.0, 0.2, k) * (1.0 - k);
        vec4 mvPosition = modelViewMatrix * vec4(position + vec3(k * 3.0, k * beat.y * 0.9, 0.0), 1.0);
        gl_PointSize = projectionMatrix[1][1] * beat.y * (1.0 + 1.4 * k) * 540.0 / -mvPosition.z;
        ${NEARER}
        #include <fog_vertex>
      }`,
    fragmentShader: `#include <common>
      #include <fog_pars_fragment>
      varying float vThin;
      void main() { float d = 1.0 - length(gl_PointCoord - 0.5) * 2.0; if (d <= 0.0) discard;
        gl_FragColor = vec4(vec3(0.9, 0.95, 1.0), d * d * vThin * 0.75);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
        #include <fog_fragment>
      }`,
  });
  return new THREE.Points(geo, mat);
}

/** The fall from `from` to `to` over the ground `height` gives. */
export function waterfall(height: (x: number, z: number) => number, l: Falls): THREE.Group {
  const dx = l.to.x - l.from.x, dz = l.to.z - l.from.z, len = Math.hypot(dx, dz), px = -dz / len, pz = dx / len, step = len / ALONG;
  const pos: number[] = [], run: number[] = [], end: number[] = [], idx: number[] = [], mid: { x: number; z: number; y: number; drop: number; half: number }[] = [];
  let secs = 0;
  for (let i = 0; i <= ALONG; i++) {
    const t = i / ALONG, sway = Math.sin(t * 9) * l.width * 0.07 * t, x = l.from.x + dx * t + px * sway, z = l.from.z + dz * t + pz * sway, y = height(x, z);
    const fall = Math.max(0, (height(x - dx / len * 4, z - dz / len * 4) - height(x + dx / len * 4, z + dz / len * 4)) / 8), drop = THREE.MathUtils.smoothstep(fall, 0.45, 1.3);
    const half = l.width * (0.24 + 0.22 * t); // a thread at the lip that spreads as it comes down
    secs += step * Math.hypot(1, fall) / (5 + 13 * drop); // it runs at a walk and drops fast
    mid.push({ x, z, y, drop, half });
    for (let j = 0; j <= ACROSS; j++) {
      const off = (j / ACROSS * 2 - 1) * half, vx = x + px * off, vz = z + pz * off;
      pos.push(vx, height(vx, vz) + 0.35, vz);
      run.push(off, half, secs, drop);
      end.push(Math.min(1, (1 - t) / 0.1)); // it thins away into the spray at its foot
      const v = i * (ACROSS + 1) + j;
      if (i < ALONG && j < ACROSS) idx.push(v, v + 1, v + ACROSS + 1, v + 1, v + ACROSS + 2, v + ACROSS + 1);
    }
  }
  const geo = new THREE.BufferGeometry().setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)).setAttribute("run", new THREE.Float32BufferAttribute(run, 4)).setAttribute("end", new THREE.Float32BufferAttribute(end, 1)).setIndex(idx);
  geo.computeVertexNormals();
  // Spray stands where a drop ends, and at the foot.
  const lands = mid.filter((m, i) => i > 0 && mid[i - 1]!.drop >= 0.5 && m.drop < 0.5).slice(-2), foot = mid.at(-1)!;
  const g = new THREE.Group();
  g.name = "falls";
  return g.add(new THREE.Mesh(geo, water()), spray([...lands, foot].map((m) => ({ p: new THREE.Vector3(m.x, m.y, m.z), r: m.half }))));
}
