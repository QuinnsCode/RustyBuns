// The anomalies on the table, the minimap and the HUD. One you have not read is a ring and a question mark; read, it is
// drawn as the thing it is, with its name over it. The cloud and the black hole are the films' own shaders
// (hazard-glsl.ts), in the table's cut. In the holo look they are the same shapes in the table's own blue.
import * as THREE from "three";
import { CircleQuestionMark, Cloud, CloudLightning, Eclipse, Ship as Wreck, Sun, ThermometerSun, type IconNode } from "lucide";
import { ANOMALY, FLARE, HOLE, NEBULA, STORM, flareClock, flareWarning, inside, live, blinded, type Anomaly, type AnomalyKind } from "../sim/anomalies.ts";
import { flagship, type World } from "../sim/world.ts";
import { CLOUD_FRAG, CLOUD_VERT, HOLE_FRAG, HOLE_VERT, LIT, NOISE } from "./hazard-glsl.ts";
import { icon as svg, tip } from "./hud.ts";
import { dotTexture } from "./models.ts";

/** Each kind's colour and symbol, everywhere it is drawn. */
export const LOOK: Record<AnomalyKind, { color: number; icon: IconNode }> = {
  nebula: { color: 0xa78bfa, icon: Cloud },
  storm: { color: 0x7ab8ff, icon: CloudLightning },
  wreck: { color: 0xb8a88f, icon: Wreck },
  thermal: { color: 0xff8f5a, icon: ThermometerSun },
  hole: { color: 0xffd9a0, icon: Eclipse },
  flare: { color: 0xffc85a, icon: Sun },
};
const ROCK = 0x9b9184, IRON = 0x8d8a88, UNKNOWN = 0xc8d4e0, HOLO = 0x3fb8dc, SALVAGE = 0x7dffb0, DANGER = 0xff6a4a;
const css = (n: number) => `#${n.toString(16).padStart(6, "0")}`;
const hash = (a: number, b: number) => { const v = Math.sin(a * 127.1 + b * 311.7) * 43758.5453; return v - Math.floor(v); };

// ---------------------------------------------------------------- a Lucide symbol on a canvas

const paths = new Map<IconNode, Path2D>();
function pathOf(node: IconNode) {
  const had = paths.get(node);
  if (had) return had;
  const p = new Path2D();
  for (const [tag, a] of node) {
    const n = (k: string) => Number(a[k] ?? 0);
    if (tag === "path") p.addPath(new Path2D(String(a["d"])));
    else if (tag === "circle") { p.moveTo(n("cx") + n("r"), n("cy")); p.arc(n("cx"), n("cy"), n("r"), 0, Math.PI * 2); }
    else if (tag === "line") { p.moveTo(n("x1"), n("y1")); p.lineTo(n("x2"), n("y2")); }
  }
  paths.set(node, p);
  return p;
}
function drawIcon(c: CanvasRenderingContext2D, node: IconNode, x: number, y: number, size: number, color: string, width = 2) {
  c.save(); c.translate(x - size / 2, y - size / 2); c.scale(size / 24, size / 24);
  c.lineCap = c.lineJoin = "round"; c.strokeStyle = "rgba(2,8,14,0.9)"; c.lineWidth = width + 2.5; c.stroke(pathOf(node));
  c.strokeStyle = color; c.lineWidth = width; c.stroke(pathOf(node)); c.restore();
}

/** What your side makes of one now: its symbol, its name and its colour. */
export function asRead(a: Anomaly) {
  if (!a.read.navy) return { icon: CircleQuestionMark, name: "Unknown contact", color: UNKNOWN };
  const l = LOOK[a.kind], k = ANOMALY[a.kind].name;
  if (!live(a)) return { icon: l.icon, name: `${k}, burnt out`, color: 0x8a96a3 };
  if (a.nature === "salvage" && !a.taken) return { icon: l.icon, name: `${k}, salvage`, color: SALVAGE };
  if (a.nature === "trap") return { icon: l.icon, name: `${k}, ambush`, color: DANGER };
  return { icon: l.icon, name: k, color: l.color };
}

// ---------------------------------------------------------------- the table

const CLOUD_LOOK: Partial<Record<AnomalyKind, { tint: number; bolt: number; puffs: number }>> = { nebula: { tint: 0xa074ff, bolt: 0xff9ad8, puffs: 16 }, storm: { tint: 0x5f8fd0, bolt: 0xbfe0ff, puffs: 14 } };
/** The table is seen from far off with no sun on the cloud: this many times the light a film's cloud has. */
const GLOW = 4.2;

/** The heat layer: bands of warm haze that thicken to an edge, so you see what you would cross. */
const HEAT_FRAG = /* glsl */ `varying vec2 vP; uniform vec3 uTint; uniform float uT;
${NOISE}
void main(){ float r = length(vP); if (r > 1.) discard;
  float n = fbm(vec3(vP * 3.2, uT * .05)), wave = .5 + .5 * sin((r + (n - .5) * .16) * 58. - uT * .5);
  float edge = smoothstep(.82, .985, r) * smoothstep(1., .99, r), a = .05 + .1 * wave * n + edge * .5;
  gl_FragColor = vec4(uTint * (.7 + n * .6 + edge * .5), a); }`;
/** Every sensor blind: warm static over the whole table, faint and slow, so it never strobes. */
const BLIND_FRAG = /* glsl */ `varying vec2 vP; uniform float uT, uK;
${NOISE}
void main(){ float s = h13(vec3(floor(gl_FragCoord.xy / 3.), floor(uT * 3.))), bar = .5 + .5 * sin(vP.y * 7. + uT * .6);
  gl_FragColor = vec4(vec3(1., .82, .52) * (.6 + s * .22), uK * (.2 + s * .07 + bar * .08)); }`;
/** The sun: boiling grains, darker at the limb, whiter as it is about to go. */
const SUN_FRAG = /* glsl */ `varying vec3 vN, vAt; uniform float uT, uSwell, uDim; uniform vec3 uTint;
${NOISE}
void main(){ vec3 q = vN * 5.; float n = fbm(q + uT * .05), g = fbm(q * 3.4 + n * 2. - uT * .08), limb = pow(clamp(dot(vN, normalize(cameraPosition - vAt)), 0., 1.), .55);
  float heat = (.35 + g * 1.1) * (.35 + limb * .8) + uSwell * .6; gl_FragColor = vec4(mix(uTint * vec3(1., .42, .16), mix(uTint, vec3(1.), .45 + uSwell * .4), clamp(heat, 0., 1.)) * (.55 + heat * .7) * uDim, 1.); }`;
const FLAT_VERT = "varying vec2 vP; void main(){ vP = uv * 2. - 1.; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }";

interface Drawn { a: Anomaly; group: THREE.Group; body: THREE.Group; ring: THREE.LineLoop<THREE.BufferGeometry, THREE.LineBasicMaterial>; label: THREE.Sprite; said: string; clouds?: { lit: THREE.Vector4[]; mat: THREE.ShaderMaterial; tint: THREE.Color }; hole?: THREE.Mesh<THREE.PlaneGeometry, THREE.ShaderMaterial>; sun?: { ball: THREE.Mesh<THREE.SphereGeometry, THREE.ShaderMaterial>; halo: THREE.Sprite }; shards?: THREE.InstancedMesh; heat?: THREE.ShaderMaterial }

const circle = (r: number, y = 5) => new THREE.BufferGeometry().setFromPoints(Array.from({ length: 96 }, (_, i) => new THREE.Vector3(Math.cos((i / 96) * Math.PI * 2) * r, y, Math.sin((i / 96) * Math.PI * 2) * r)));
const line = (color: number, opacity: number) => new THREE.LineBasicMaterial({ color, transparent: true, opacity, depthWrite: false });

/** A flat band drawn over the hole's disc, not under it. */
const band = (inner: number, outer: number, color: number, opacity: number) => { const m = new THREE.Mesh(new THREE.RingGeometry(inner, outer, 96).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color, transparent: true, opacity, depthTest: false, depthWrite: false, side: THREE.DoubleSide })); m.renderOrder = 2; return m; };

export class AnomalyView {
  private root = new THREE.Group();
  private drawn: Drawn[] = [];
  private of: World | null = null;
  private uT = { value: 0 };
  private sky = new THREE.CubeTexture();
  private blind: THREE.Mesh<THREE.PlaneGeometry, THREE.ShaderMaterial>;
  private dummy = new THREE.Object3D();
  private holo = new THREE.Color(HOLO);

  constructor(scene: THREE.Scene) {
    scene.add(this.root);
    this.blind = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({ transparent: true, depthTest: false, depthWrite: false, uniforms: { uT: this.uT, uK: { value: 0 } }, vertexShader: "varying vec2 vP; void main(){ vP = position.xy; gl_Position = vec4(position.xy, 0., 1.); }", fragmentShader: BLIND_FRAG }));
    this.blind.frustumCulled = false; this.blind.renderOrder = 9; this.blind.visible = false; scene.add(this.blind);
  }

  private clear() {
    this.root.traverse((o) => {
      if (!(o instanceof THREE.Mesh || o instanceof THREE.Sprite || o instanceof THREE.LineLoop)) return;
      if (!(o instanceof THREE.Sprite)) o.geometry.dispose();
      for (const m of [o.material].flat()) { if ("map" in m && m.map instanceof THREE.Texture) m.map.dispose(); m.dispose(); }
    });
    this.root.clear(); this.drawn = [];
  }

  private build(a: Anomaly, i: number): Drawn {
    const group = new THREE.Group(), body = new THREE.Group(), l = LOOK[a.kind], seed = i * 17 + Math.round(a.from.x);
    const ring = new THREE.LineLoop(circle(a.r), line(UNKNOWN, 0.5));
    const label = new THREE.Sprite(new THREE.SpriteMaterial({ transparent: true, depthTest: false, depthWrite: false, sizeAttenuation: false }));
    label.renderOrder = 4;
    const d: Drawn = { a, group, body, ring, label, said: "" };
    group.add(ring, label, body);
    const cloud = CLOUD_LOOK[a.kind];
    if (cloud) {
      const geo = new THREE.InstancedBufferGeometry(), quad = new THREE.PlaneGeometry(2, 2), at = new Float32Array(cloud.puffs * 4), seeds = new Float32Array(cloud.puffs);
      for (let n = 0; n < cloud.puffs; n++) {
        // A ring of them round one in the middle, so the cloud fills its circle and no more.
        const t = n * 2.4 + hash(seed, 3), r = a.r * 0.68 * Math.sqrt(n / cloud.puffs);
        at.set([Math.cos(t) * r, 60 + hash(seed, n) * 160, Math.sin(t) * r, a.r * (0.42 + hash(seed + n, 7) * 0.16)], n * 4); seeds[n] = hash(seed + n, 5);
      }
      geo.index = quad.index; geo.setAttribute("position", quad.getAttribute("position")); geo.setAttribute("aAt", new THREE.InstancedBufferAttribute(at, 4)); geo.setAttribute("aSeed", new THREE.InstancedBufferAttribute(seeds, 1)); geo.instanceCount = cloud.puffs;
      const lit = Array.from({ length: LIT }, () => new THREE.Vector4()), tint = new THREE.Color(cloud.tint);
      const mat = new THREE.ShaderMaterial({ defines: { TABLE: 1 }, transparent: true, depthTest: false, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, uniforms: { uTint: { value: tint.clone() }, uBolt: { value: new THREE.Color(cloud.bolt).multiplyScalar(a.kind === "storm" ? 2.4 : 1) }, uSun: { value: new THREE.Vector3(0.3, 0.9, 0.2) }, uLit: { value: lit }, uT: this.uT, uReach: { value: a.r } }, vertexShader: CLOUD_VERT.replace("aAt.xyz, 1.", "aAt.xyz + vec3(modelMatrix[3]), 1."), fragmentShader: CLOUD_FRAG });
      const m = new THREE.Mesh(geo, mat); m.frustumCulled = false; m.renderOrder = 1; body.add(m);
      d.clouds = { lit, mat, tint };
    }
    if (a.kind === "wreck") {
      const count = 150, geo = new THREE.IcosahedronGeometry(0.5, 1), p = geo.getAttribute("position");
      // One lump of rock and torn plate, knocked out of round: each is turned and stretched its own way.
      for (let n = 0; n < p.count; n++) { const x = p.getX(n), y = p.getY(n), z = p.getZ(n), k = 0.65 + 0.7 * hash(Math.round(x * 50) + Math.round(y * 50) * 3, Math.round(z * 50)); p.setXYZ(n, x * k, y * k, z * k); }
      geo.computeVertexNormals();
      const m = d.shards = new THREE.InstancedMesh(geo, new THREE.MeshStandardMaterial({ color: ROCK, roughness: 0.85, metalness: 0.4, flatShading: true }), count);
      m.frustumCulled = false; body.add(m);
      // Three dead hulls: a long back, broken, with her ribs showing.
      for (let n = 0; n < 3; n++) {
        const hulk = new THREE.Group(), iron = new THREE.MeshStandardMaterial({ color: IRON, roughness: 0.7, metalness: 0.35, flatShading: true }), size = 260 + hash(seed, 40 + n) * 200;
        for (const [x, len, w, bend] of [[-0.75, 1.1, 0.42, 0.1], [0.62, 0.95, 0.3, -0.22]] as const) { const part = new THREE.Mesh(new THREE.CylinderGeometry(w * 0.45, w, len, 6), iron); part.rotation.set(0, bend, Math.PI / 2); part.position.set(x, 0, bend); hulk.add(part); }
        for (let k = 0; k < 4; k++) { const rib = new THREE.Mesh(new THREE.TorusGeometry(0.36 - k * 0.03, 0.03, 4, 10, Math.PI * 1.3), iron); rib.rotation.y = Math.PI / 2; rib.position.x = -0.2 + k * 0.13; hulk.add(rib); }
        const t = n * 2.1 + hash(seed, 50), r = a.r * (0.2 + n * 0.2); hulk.position.set(Math.cos(t) * r, 0, Math.sin(t) * r); hulk.rotation.set(0.3 * n, t * 2, 0.2); hulk.scale.setScalar(size); body.add(hulk);
      }
    }
    if (a.kind === "thermal") {
      d.heat = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, uniforms: { uTint: { value: new THREE.Color(l.color) }, uT: this.uT }, vertexShader: FLAT_VERT, fragmentShader: HEAT_FRAG });
      const m = new THREE.Mesh(new THREE.PlaneGeometry(a.r * 2, a.r * 2).rotateX(-Math.PI / 2), d.heat); m.position.y = 6; body.add(m);
    }
    if (a.kind === "hole") {
      const m = d.hole = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.ShaderMaterial({ defines: { TABLE: 1 }, transparent: true, depthTest: false, depthWrite: false, uniforms: { uEye: { value: new THREE.Vector3() }, uMid: { value: new THREE.Vector3() }, uNorm: { value: new THREE.Vector3(0.22, 0.95, 0.2).normalize() }, uR: { value: HOLE.core }, uT: this.uT, uSky: { value: this.sky } }, vertexShader: HOLE_VERT, fragmentShader: HOLE_FRAG }));
      m.scale.setScalar(HOLE.core * 12); m.frustumCulled = false; m.renderOrder = 1; body.add(m);
      // Where nothing gets out, and the two rings a slingshot rides between.
      body.add(band(HOLE.lip - 24, HOLE.lip + 58, 0x120404, 0.8), band(HOLE.lip, HOLE.lip + 34, DANGER, 1), new THREE.LineLoop(circle(HOLE.berth), line(l.color, 0.4)), new THREE.LineLoop(circle(a.r * 0.66), line(l.color, 0.18)));
    }
    if (a.kind === "flare") {
      const ball = new THREE.Mesh(new THREE.SphereGeometry(a.r * 0.5, 40, 24), new THREE.ShaderMaterial({ uniforms: { uT: this.uT, uSwell: { value: 0 }, uDim: { value: 1 }, uTint: { value: new THREE.Color(0xffc070) } }, vertexShader: "varying vec3 vN, vAt; void main(){ vN = normalize(mat3(modelMatrix) * normal); vec4 w = modelMatrix * vec4(position, 1.); vAt = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }", fragmentShader: SUN_FRAG }));
      const halo = new THREE.Sprite(new THREE.SpriteMaterial({ map: dotTexture(), color: 0xff9a40, transparent: true, opacity: 0.8, depthWrite: false, blending: THREE.AdditiveBlending }));
      ball.position.y = halo.position.y = -a.r * 0.3; body.add(ball, halo); d.sun = { ball, halo };
    }
    this.root.add(group);
    return d;
  }

  /** The words over one: drawn again only when what you know of it changes. */
  private name(d: Drawn) {
    const r = asRead(d.a);
    if (d.said === r.name) return;
    d.said = r.name;
    const c = document.createElement("canvas"), x = c.getContext("2d")!, font = "600 30px system-ui, sans-serif";
    x.font = font; c.width = Math.ceil(x.measureText(r.name).width) + 74; c.height = 52;
    x.font = font; x.textBaseline = "middle"; x.lineJoin = "round"; x.lineWidth = 7; x.strokeStyle = "rgba(2,8,14,0.9)"; x.strokeText(r.name, 58, 27); x.fillStyle = css(r.color); x.fillText(r.name, 58, 27);
    drawIcon(x, r.icon, 28, 26, 38, css(r.color), 2.4);
    d.label.material.map?.dispose();
    const map = new THREE.CanvasTexture(c); map.colorSpace = THREE.SRGBColorSpace;
    d.label.material.map = map; d.label.material.needsUpdate = true;
    d.label.scale.set((c.width / c.height) * 0.026, 0.026, 1);
    d.ring.material.color.set(r.color); d.ring.material.opacity = d.a.read.navy ? 0.4 : 0.6;
    d.body.visible = d.a.read.navy;
  }

  draw(w: World, now: number, holo: boolean, camera: THREE.Camera, still: boolean) {
    const all = w.ground?.anomalies ?? [];
    if (this.of !== w) { this.of = w; this.clear(); this.drawn = all.map((a, i) => this.build(a, i)); }
    this.uT.value = still ? 0 : now;
    for (const d of this.drawn) {
      const { a } = d;
      this.name(d);
      d.group.position.set(a.x, 0, a.z);
      d.label.position.set(0, 10, a.kind === "flare" ? a.r * 0.8 : 0);
      if (a.kind === "hole") d.label.position.z = HOLE.berth * 1.15;
      if (!a.read.navy) { d.ring.scale.setScalar(still ? 0.5 : 0.5 + 0.03 * Math.sin(now * 1.6)); continue; }
      d.ring.scale.setScalar(1);
      const dim = live(a) ? 1 : 0.35;
      if (d.clouds) {
        const { lit, mat, tint } = d.clouds;
        mat.uniforms["uTint"]!.value.copy(holo ? this.holo : tint).multiplyScalar(dim * (holo ? 2 : GLOW));
        // Lightning: a slow walk of glows about the cloud. Asked for less motion, they hold still.
        lit.forEach((v, n) => {
          const every = 3.1 + n * 0.7, turn = Math.floor(now / every + n * 0.37), age = (now / every + n * 0.37 - turn) * every;
          const k = !live(a) ? 0 : a.kind === "nebula" ? (n < 2 ? 0.3 : 0) : still ? 0.25 : age < 0.7 ? Math.exp(-age * 5) * 1.3 : 0, at = still || a.kind === "nebula" ? n + 3 : turn * 7 + n;
          v.set(a.x + (hash(at, 1) - 0.5) * a.r * 1.2, 80, a.z + (hash(at, 2) - 0.5) * a.r * 1.2, k);
        });
      }
      if (d.hole) { d.hole.quaternion.copy(camera.quaternion); d.hole.material.uniforms["uEye"]!.value.copy(camera.position); d.hole.material.uniforms["uMid"]!.value.set(a.x, 0, a.z); }
      if (d.heat) d.heat.uniforms["uTint"]!.value.set(holo ? HOLO : LOOK.thermal.color).multiplyScalar(dim);
      if (d.shards) {
        const { shards } = d, turn = still ? 0 : now * 0.03;
        for (let n = 0; n < shards.count; n++) {
          const t = n * 2.4, r = a.r * Math.sqrt((n + 0.5) / shards.count), size = 20 + hash(n, 9) ** 4 * 230, plate = n % 3 === 0 ? 0.22 : 0.8;
          this.dummy.position.set(Math.cos(t) * r, (hash(n, 4) - 0.6) * 90, Math.sin(t) * r); this.dummy.rotation.set(hash(n, 1) * 6 + turn * hash(n, 5) * 2, hash(n, 2) * 6, hash(n, 3) * 6 + turn); this.dummy.scale.set(size * (0.8 + hash(n, 6)), size * plate, size); this.dummy.updateMatrix(); shards.setMatrixAt(n, this.dummy.matrix);
        }
        shards.instanceMatrix.needsUpdate = true;
      }
      if (d.sun) {
        const c = flareClock(a, w.t), swell = !live(a) ? 0 : c.blind ? 1 : Math.max(0, 1 - c.left / FLARE.warn);
        const s = d.sun.ball.material.uniforms; s["uSwell"]!.value = swell; s["uDim"]!.value = live(a) ? 1 : 0.35; s["uTint"]!.value.set(holo ? HOLO : 0xffc070); d.sun.halo.material.color.set(holo ? HOLO : 0xff9a40);
        d.sun.halo.scale.setScalar(a.r * (live(a) ? 2.6 + swell * swell * 6 : 1.4)); d.sun.halo.material.opacity = 0.7 * dim + swell * 0.3;
      }
      d.body.traverse((o) => { if (o instanceof THREE.Mesh && o.material instanceof THREE.MeshStandardMaterial) { if (o.material.wireframe !== holo) o.material.wireframe = holo; o.material.color.set(holo ? HOLO : d.shards === o ? ROCK : IRON); } });
    }
    const k = this.blind.material.uniforms["uK"]!, want = blinded(w) ? 1 : 0;
    k.value += (want - k.value) * 0.08; this.blind.visible = k.value > 0.02;
  }
}

// ---------------------------------------------------------------- the minimap and the HUD

export function mapAnomalies(c: CanvasRenderingContext2D, w: World, u: (x: number) => number, v: (z: number) => number, k: (r: number) => number, dpr: number) {
  for (const a of w.ground?.anomalies ?? []) {
    const r = asRead(a), x = u(a.x), y = v(a.z);
    if (a.read.navy) { c.globalAlpha = live(a) ? 0.28 : 0.1; c.fillStyle = css(r.color); c.beginPath(); c.arc(x, y, k(a.r), 0, Math.PI * 2); c.fill(); c.globalAlpha = 1; }
    if (a.read.navy && a.kind === "hole") { c.fillStyle = "#000"; c.strokeStyle = css(DANGER); c.lineWidth = dpr; c.beginPath(); c.arc(x, y, Math.max(3 * dpr, k(HOLE.lip)), 0, Math.PI * 2); c.fill(); c.stroke(); continue; }
    drawIcon(c, r.icon, x, y, 13 * dpr, css(r.color), 2.2);
  }
}

/** The HUD's chips: a flare counted down (or the seconds left blind), and what your flagship is in. */
export function anomalyChips(w: World) {
  const g = w.ground, fl = flagship(w);
  if (!g?.anomalies.length) return "";
  const chip = (cls: string, node: IconNode, name: string, more: string, words: string, n = "") => `<span class="odd ${cls}" ${tip(name, more)}>${svg(node, 20)}<em>${words}</em>${n && `<b class="num">${n}</b>`}</span>`;
  const sun = g.anomalies.find((a) => a.kind === "flare" && live(a)), warned = flareWarning(w, "navy");
  let html = "";
  if (sun && blinded(w)) html += chip("bad", Sun, "Sensors blind", "Theirs too. Nothing can be aimed at past point blank.", "Sensors blind", String(Math.ceil(FLARE.blind - (sun.every - flareClock(sun, w.t).left))));
  else if (warned !== null) html += chip("warn", Sun, "The sun is about to flare", "Every sensor goes blind for a few seconds, ours and theirs.", "Flare in", String(Math.ceil(warned)));
  if (!fl) return html;
  if (inside(g, "storm", fl)) html += chip("bad", CloudLightning, "In the ion storm", `Our shields are going, and orders take ${STORM.radio} times as long. So do theirs, in it.`, "Losing shields");
  if (inside(g, "nebula", fl)) html += chip("good", Cloud, "In the nebula", `Hidden until we fire. Our shields hold only ${NEBULA.keeps * 100}%.`, "Hidden, thin shields");
  if (inside(g, "wreck", fl)) html += chip("good", Wreck, "Among the wrecks", "Their guns do half through the wrecks, and so do ours. We go slowly here.", "In cover");
  return html;
}
