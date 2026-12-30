// The opening film's scenes: who says what for how long, and a set for each, built from the game's own models in the
// game's own light (light.ts on the ground, orbit.ts above it). A set is laid out in its own frame: x right, y up from
// the ground, the camera looking towards -z, and the moon behind the cast so it rims them. Every set's builder hands
// back a function that poses it at a time in seconds. Each scene passes through the still the owner approved at `still`
// (a share of its length): the framing and the poses there are fixed points, so move what comes before and after.
import * as THREE from "three";
import SCRIPT from "../../content/cutscenes.json";
import type { Faction } from "./contract.ts";
import { buildOrbit } from "./orbit.ts";
import { DAY, NIGHT, groundLight } from "./light.ts";
import { flames } from "./film-sets.ts";
import { animate, hut } from "./models.ts";
import { dress, mist, undergrowth } from "../film/forest.ts";
import type { Lens } from "../film/grade.ts";
import { marine } from "../film/marine.ts";
import { moon } from "../film/moon.ts";
import { cabin, crystals, hearth as fire, holdMap, sparks, stump } from "../film/sets.ts";
import { cruiser, dropship, fighter } from "../film/ships.ts";
import { wooka } from "../film/wooka.ts";
import { startBattle, type Trooper, type WookaRole } from "./sim.ts";
import { buildWorld } from "./terrain.ts";
import { DOREN_NIGHT, DOREN_STORM, type Look } from "./worlds.ts";

export interface Studio { renderer: THREE.WebGLRenderer; scene: THREE.Scene; camera: THREE.PerspectiveCamera }
type Pose = (t: number) => void;
/** `say` and `name` are when the line and the title show, in seconds; `black` is how black the picture is, 0 to 1. */
export interface Shot { id: string; faction: Faction; dur: number; still: number; who: string; line: string; title?: string; say: readonly [number, number]; name?: readonly [number, number]; black?: (t: number) => number; build: (s: Studio) => Pose }
type V3 = readonly [number, number, number];

const S = SCRIPT.opening;
const BACK = Math.PI; // the yaw that faces the camera
const clamp01 = (k: number) => Math.min(1, Math.max(0, k));
const mix = (a: number, b: number, k: number) => a + (b - a) * k;
/** 0 before `a`, 1 after `b`, and a soft start and stop between. */
const over = (t: number, a: number, b: number) => { const k = clamp01((t - a) / (b - a)); return k * k * (3 - 2 * k); };
/** A knock at `at` that rings off in about half a second. */
const jolt = (t: number, at: number) => (t < at ? 0 : Math.exp((at - t) * 6) * Math.sin((t - at) * 34));
/** The small nods of somebody talking between `a` and `b`. */
const talk = (t: number, a: number, b: number) => over(t, a, a + 0.2) * (1 - over(t, b - 0.2, b)) * (Math.sin(t * 10.5) + 0.6 * Math.sin(t * 17.3)) * 0.05;
const seeded = (s: number) => () => ((s = (Math.imul(s, 1103515245) + 12345) >>> 0) / 4294967296);

// --- Light you can see ---
let softMap: THREE.CanvasTexture | undefined;
function soft() {
  if (softMap) return softMap;
  const c = document.createElement("canvas"), g = c.getContext("2d")!, r = g.createRadialGradient(64, 64, 0, 64, 64, 64);
  c.width = c.height = 128;
  r.addColorStop(0, "rgba(255,255,255,1)"), r.addColorStop(0.25, "rgba(255,255,255,0.45)"), r.addColorStop(0.6, "rgba(255,255,255,0.1)"), r.addColorStop(1, "rgba(255,255,255,0)");
  g.fillStyle = r, g.fillRect(0, 0, 128, 128);
  return (softMap = new THREE.CanvasTexture(c));
}
const halo = (color: number, size: number, opacity: number) => {
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: soft(), color, transparent: true, opacity, depthWrite: false, blending: THREE.AdditiveBlending, fog: false }));
  s.scale.setScalar(size);
  return s;
};
/** A torch: a spot, and the beam it cuts in the damp air, brightest at the lamp and along its middle. */
function torch(on: THREE.Object3D, from: V3, to: V3, color: number, power: number, angle: number, beam: number, len: number) {
  const spot = new THREE.SpotLight(color, power, 60, angle, 0.5, 1.6);
  spot.position.set(...from), spot.target.position.set(...to);
  const cone = new THREE.Mesh(new THREE.CylinderGeometry(0.06, Math.tan(angle) * len, len, 40, 1, true).translate(0, -len / 2, 0), new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending,
    uniforms: { color: { value: new THREE.Color(color) }, k: { value: beam }, len: { value: len } },
    vertexShader: `varying float vD; varying vec3 vN; varying vec3 vV; uniform float len; void main() { vD = -position.y / len; vec4 mv = modelViewMatrix * vec4(position, 1.0); vN = normalize(normalMatrix * normal); vV = normalize(-mv.xyz); gl_Position = projectionMatrix * mv; }`,
    fragmentShader: `uniform vec3 color; uniform float k; varying float vD; varying vec3 vN; varying vec3 vV; void main() { float mid = pow(abs(dot(normalize(vN), normalize(vV))), 2.0); gl_FragColor = vec4(color * k * mid * pow(1.0 - vD, 2.2), 1.0); }`,
  }));
  cone.position.set(...from);
  cone.quaternion.setFromUnitVectors(new THREE.Vector3(0, -1, 0), new THREE.Vector3(...to).sub(cone.position).normalize());
  const lamp = halo(color, 0.3, 0.9);
  lamp.position.set(...from);
  on.add(spot, spot.target, cone, lamp);
}
function lit(on: THREE.Object3D, color: number, power: number, reach: number, at: V3, casts = false) {
  const l = new THREE.PointLight(color, power, reach, 1.8);
  l.position.set(...at), l.castShadow = casts, l.shadow.mapSize.set(1024, 1024), l.shadow.bias = -0.002, l.shadow.normalBias = 0.03;
  on.add(l);
  return l;
}
/** A key light on somebody, from the squad's lamps or the sky. */
function key(on: THREE.Object3D, color: number, power: number, angle: number, from: V3, target: THREE.Object3D) {
  const l = new THREE.SpotLight(color, power, 60, angle, 0.9, 1.5);
  l.position.set(...from), l.target = target, l.castShadow = true, l.shadow.mapSize.set(2048, 2048), l.shadow.bias = -0.0008;
  on.add(l);
  return l;
}

// --- The cast ---
const joint = (g: THREE.Object3D, name: string) => g.getObjectByName(name);
/** Turns a joint to an angle of its own, whatever the walk cycle put there; `k` is how much of the way. */
const bend = (g: THREE.Object3D, name: string, x: number, y = 0, z = 0, k = 1) => { const q = joint(g, name)?.rotation; q?.set(mix(q.x, x, k), mix(q.y, y, k), mix(q.z, z, k)); };
const hide = (g: THREE.Object3D, name: string) => { const j = joint(g, name); if (j) j.visible = false; };
const stand = (on: THREE.Object3D, g: THREE.Group, x: number, y: number, z: number, yaw: number, scale = 1) => {
  g.position.set(x, y, z), g.rotation.set(0, yaw, 0), g.scale.setScalar(scale);
  on.add(g);
  return g;
};
const still = (g: THREE.Object3D, t: number, call = 9) => animate(g, { t, dt: 0.5, moved: 0, since: 9, call });
/** Walks somebody `far` metres along by `t`, feet and all. Called frame after frame: the player steps up to a jump. */
function walk(g: THREE.Object3D, t: number, far: number) {
  const was = (g.userData.walked ?? { t: t - 0.03, far }) as { t: number; far: number };
  g.userData.walked = { t, far };
  animate(g, { t, dt: Math.max(0.01, Math.abs(t - was.t)), moved: far - was.far, since: 9 });
}
/** Light coming back out of an eye: hottest in the middle, deep orange at the rim, and a slip of dark down the pupil. */
const eyeshine = (k: number) => new THREE.ShaderMaterial({
  uniforms: { k: { value: k } },
  vertexShader: `varying vec3 vP; void main() { vP = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
  fragmentShader: `uniform float k; varying vec3 vP; void main() { float d = length(vP.xy), iris = 0.75 + 0.25 * sin(atan(vP.y, vP.x) * 26.0); vec3 c = mix(vec3(2.6, 1.35, 0.32), vec3(0.75, 0.16, 0.015), smoothstep(0.15, 0.95, d)) * mix(1.0, iris, smoothstep(0.25, 0.6, d)); float slit = smoothstep(0.10, 0.17, length(vP.xy * vec2(1.0, 0.24))); gl_FragColor = vec4(c * k * mix(0.12, 1.0, slit), 1.0); }`,
});
/** Eyes that hand the light back, over the black ones, for a Wooka that is only eyes yet. Hands back their lids: 0 shut, 1 open. */
function shine(g: THREE.Object3D, k: number, asleep = true) {
  const head = joint(g, "head"), pairs: [THREE.Mesh, THREE.Sprite][] = [], lids: THREE.Mesh[] = [];
  for (const s of [-1, 1]) {
    const e = new THREE.Mesh(new THREE.SphereGeometry(0.066, 24, 16), eyeshine(k));
    e.position.set(s * 0.14, 0.05, -0.36), e.scale.set(1, 1.15, 0.45);
    const h = halo(0xffa838, 0.6, 0.3 * k);
    h.position.set(s * 0.14, 0.05, -0.42);
    head?.add(e, h), pairs.push([e, h]);
    if (!asleep) continue;
    // Shut, the black eyes under them mustn't catch the light either: a lid of fur over each.
    const lid = new THREE.Mesh(new THREE.SphereGeometry(0.155, 14, 10), new THREE.MeshStandardMaterial({ color: 0x24160e, roughness: 1 }));
    lid.position.set(s * 0.14, 0.05, -0.3), lid.scale.set(1, 1.15, 0.85), head?.add(lid), lids.push(lid);
  }
  return (open: number) => {
    for (const l of lids) l.visible = open <= 0.02;
    for (const [e, h] of pairs) e.visible = h.visible = open > 0.02, e.scale.y = 1.15 * open, h.material.opacity = 0.3 * k * open;
  };
}
/** Sat on a bench half a metre up, hands on knees, antennas folded against the roof. */
function sit(g: THREE.Object3D, t: number, lean: number) {
  still(g, t);
  const hips = joint(g, "hips");
  if (hips) hips.position.y = 0.66;
  hide(g, "gun");
  for (const [s, k] of [["L", -1], ["R", 1]] as const) {
    bend(g, `leg${s}`, Math.PI / 2 - 0.06, 0, k * 0.1), bend(g, `knee${s}`, -Math.PI / 2 + 0.02);
    bend(g, `arm${s}`, 0.62, 0, k * 0.12), bend(g, `elbow${s}`, 0.75, 0, -k * 0.2);
  }
  bend(g, "torso", -0.08, 0, lean);
  for (let i = 0; i < 3; i++) bend(g, `ant${i}`, -0.75 - i * 0.12, 0, (i - 1) * 0.35), bend(g, `ant${i}b`, 1.5 + Math.sin(t * 9 + i) * 0.08, 0, 0.2);
}

// --- The forest ---
/** Doren as the battle draws it, with a clearing where the set goes and big trunks where the frame wants them. */
function woods({ renderer, scene, camera }: Studio, look: Look, trunks: readonly V3[], clear: readonly (readonly [number, number])[]) {
  const b = startBattle({
    id: "film", turn: 1, system: "Doren", sector: "shield", factions: { attacker: "marines", defender: "wooka" }, hero: "attacker", heroLevel: 1,
    armies: { attacker: 0, defender: 0 }, tickets: { attacker: 1, defender: 1 }, vehicles: { attacker: {}, defender: {} }, strikes: { attacker: 0, defender: 0 },
    reinforcements: { attacker: { cap: 0, perMinute: 0 }, defender: { cap: 0, perMinute: 0 } }, turrets: 0, seed: 11,
  });
  // The set's frame looks along the world's +z, so everything in it is turned half round.
  const post = b.posts[0]!;
  b.posts = [...clear.map(([x, z]) => ({ ...post, x: -x, z: -z })), { ...post, x: 60, z: -170 }];
  b.blocks = [], b.crates = [], b.caches = [];
  b.trees = [...b.trees.filter((t) => Math.hypot(t.x, t.z) > 46), ...trunks.map(([x, z, r]) => ({ x: -x, z: -z, r }))];
  const world = buildWorld(scene, b, look), at = new THREE.Group(), v = new THREE.Vector3();
  world.sun.position.set(0.42, 0.8, 0.43);
  groundLight(renderer, scene, world.sun, look.night ? NIGHT : DAY);
  at.rotation.y = Math.PI;
  scene.add(at), dress(scene);
  const y = (x: number, z: number) => world.heightAt(-x, -z);
  // Something growing underfoot, wherever nobody has to stand on it.
  if (look.night) undergrowth(at, y, (x, z) => Math.hypot(x, z) < 1.45 || Math.hypot(x, z + 2) < 1.2 || Math.hypot(x + 2.6, z + 2.2) < 1.3);
  const drift = look.night ? mist(at, soft(), 0x6f98a0, 0.055, [[-5, 0.7, -6, 11], [5, 0.9, -8, 13], [0, 1.1, -12, 16], [-9, 1.4, -14, 18], [9, 1.2, -13, 17]]) : undefined;
  return {
    at, y,
    /** Points the camera, in the set's frame, and says what is sharp; the wind, the moon's shadow and the motes follow it. */
    shoot(t: number, from: V3, to: V3, fov: number, lens?: Lens) {
      camera.userData.lens = lens, drift?.(t);
      at.updateMatrixWorld();
      camera.fov = fov, camera.updateProjectionMatrix();
      camera.position.copy(at.localToWorld(v.set(...from)));
      camera.lookAt(at.localToWorld(v.set(...to)));
      world.update(t, camera.position, { x: -to[0], z: -to[2] });
    },
  };
}
// The grove the last five scenes share: x, z and girth of each trunk, and the open ground between them.
const GROVE: readonly V3[] = [[-7.5, -8, 2.4], [8.2, -9.5, 2.8], [-14, -15, 3.2], [2.5, -17, 2.6], [15, -19, 3], [-5.5, -24, 2.8], [9, -28, 3.2], [-19, -27, 3], [21, -31, 2.8], [-1, -36, 3], [-12, -41, 3], [16, -43, 3.2], [-13, -4, 2.2], [14, -3, 2.4], [-26, -14, 3], [27, -15, 3], [5, -48, 3], [-24, -46, 3], [29, -44, 3], [-9, 16, 2.6], [10, 17, 2.6]];
const CLEARING = [[0, 0], [0, 5], [0, -4], [4, 3], [-4, 3]] as const;

/** The crystal fields: clumps of it (x, z, size), the first few lighting the ferns round them. */
function field(on: THREE.Object3D, y: (x: number, z: number) => number, at: readonly V3[], power: number) {
  for (const [i, [x, z, s]] of at.entries()) {
    const c = stand(on, crystals(), x, y(x, z) - 0.08, z, i * 1.7, s), h = halo(0x3fe0c8, 5 * s, 0.22);
    h.position.set(x, y(x, z) + 0.8 * s, z);
    on.add(h);
    if (i < 5) lit(on, 0x6fdcf0, power * 0.6 * s, 9, [x, y(x, z) + 1.1 * s, z + 0.5]);
    c.traverse((o) => { o.castShadow = false; });
  }
}

export const OPENING: Shot[] = [
  {
    id: "quiet-moon", faction: "marines", dur: 6, still: 0.7, who: S.who1, line: S.line1, say: [0.9, 5.7], black: (t) => 1 - over(t, 0, 1.1),
    build({ renderer, scene, camera }) {
      const { planet, clouds, air, glowTex } = buildOrbit(renderer, scene, 7), at = new THREE.Group(), fleet = new THREE.Group();
      // Seen with the sun over the shoulder, so the moon is in daylight and green.
      const K = 0.62;
      planet.scale.setScalar(K), air.scale.setScalar(K), planet.rotation.z = 0.35, planet.rotation.y = 2.2;
      planet.position.set(-420, -330, 3000), air.position.copy(planet.position);
      // The one storm, wound up on its face.
      const out = new THREE.Vector3(-0.28, 0.5, -0.82).normalize();
      planet.updateMatrixWorld();
      const globe = moon(new THREE.Vector3(-0.35, 0.62, -0.7).normalize(), out.clone().applyQuaternion(planet.quaternion.clone().invert()));
      Object.assign(planet, { material: globe }), clouds.visible = air.visible = false;
      at.rotation.y = Math.PI, at.add(fleet), scene.add(at);
      // Left to right: the flagship across half the sky, the line behind it, and fighters off its bow.
      const COURSE = -1.78;
      const ships = ([[-16, 13, -92, 1.3], [-150, 58, -250, 1.2], [40, 104, -400, 1.2], [-330, 20, -470, 1.2], [-250, 150, -640, 1.2]] as const).map(([x, y, z, s]) => {
        const ship = stand(fleet, cruiser(), x, y, z, COURSE, s), glow = halo(0x5ab8ff, 36, 0.7);
        ship.rotation.order = "YXZ", ship.rotation.z = -0.5; // banked, to show its deck
        glow.material.map = glowTex, joint(ship, "flame")?.add(glow);
        return ship;
      });
      const WING = [[44, 2, -92], [36, -4, -98], [54, -6, -108], [40, 10, -116]] as const;
      const wing = WING.map(([x, y, z]) => stand(fleet, fighter(), x, y, z, COURSE, 1.3));
      return (t) => {
        camera.userData.lens = undefined;
        camera.fov = 42, camera.near = 1, camera.updateProjectionMatrix();
        camera.position.set(0, 0, 0), camera.lookAt(-20 - (t - 4.2) * 9, 20 - (t - 4.2) * 5, 1000);
        const slide = (4.2 - t) * 26;
        fleet.position.set(Math.sin(COURSE) * slide, 0, Math.cos(COURSE) * slide);
        globe.uniforms.t!.value = t;
        for (const s of [...ships, ...wing]) still(s, t);
        // The fighters pull ahead of the flagship, each rocking in its own time, and tip over towards the moon.
        for (const [i, s] of wing.entries()) {
          const ahead = (t - 4.2) * (5 + i * 1.5), dive = over(t, 4.4, 6.4);
          s.position.set(WING[i]![0] - Math.sin(COURSE) * ahead, WING[i]![1] + Math.sin(t * 1.3 + i * 2) * 0.7 * clamp01(Math.abs(t - 4.2)) - dive * (5 + i), WING[i]![2] - Math.cos(COURSE) * ahead);
          s.rotation.set(-dive * 0.35, COURSE, Math.sin(t * 1.1 + i * 1.9) * 0.16 - dive * 0.7, "YXZ");
        }
      };
    },
  },
  {
    id: "drop-two", faction: "marines", dur: 7, still: 0.45, who: S.who2, line: S.line2, say: [0.4, 6.6],
    build({ renderer, scene, camera }) {
      scene.background = new THREE.Color(0x07090b);
      scene.fog = new THREE.FogExp2(0x1a0c0a, 0.05);
      const moon = new THREE.DirectionalLight(0xa8ccff, 0.25);
      moon.position.set(0.4, 1, 0.5);
      groundLight(renderer, scene, moon, NIGHT);
      scene.add(moon, new THREE.HemisphereLight(0x8a9cb0, 0x3a2a24, 1.1), cabin());
      const red = [0.4, -2.2, -4.8].map((z) => lit(scene, 0xff4a30, 9, 6, [0, 2.6, z]));
      lit(scene, 0xbfe2ff, 16, 7, [0, 1.8, -5.7]);
      const kits: Trooper[] = ["assault", "engineer", "sniper", "heavy"];
      const bench = [-1, 1].flatMap((s) => kits.map((kit, i) => ({ s, i, g: stand(scene, marine(kit), s * 1.28, 0, -1.35 - i * 1.22 - (s < 0 ? 0.55 : 0), s * Math.PI / 2) })));
      key(scene, 0xffe2bc, 34, 0.55, [-0.9, 2.5, 0.9], bench[kits.length]!.g);
      return (t) => {
        camera.fov = 44, camera.updateProjectionMatrix();
        // The gale outside: always a tremble, and two good knocks that dim the lamps and lift everybody off the bench.
        const bump = jolt(t, 1.5) * 0.6 + jolt(t, 5.7), hum = Math.sin(t * 31) * 0.003 + Math.sin(t * 23) * 0.003;
        const push = (t - 3.15) * 0.035;
        camera.position.set(-0.8 + push, 1.5 + hum + bump * 0.05, 1.6 - push), camera.lookAt(0.42 + bump * 0.02, 1.14 + hum - bump * 0.03, -2);
        for (const [i, l] of red.entries()) l.intensity = 9 * (1 + Math.sin(t * 3 + i) * 0.08) * (1 - 0.7 * clamp01(Math.abs(bump) * 1.6));
        for (const { s, i, g } of bench) {
          sit(g, t, Math.sin(t * 2.4 - i * 0.5) * 0.05 * s + bump * 0.06 * (i % 2 ? 1 : -1));
          g.position.y = Math.abs(bump) * 0.06;
          // Everybody is looking at Okafor, first on the right, who has both hands out: that big.
          if (s > 0 && i === 0) {
            const big = over(t, 1.7, 2.7), teeth = over(t, 4.5, 5.1), say = talk(t, 0.4, 6.3), measure = Math.sin(t * 5) * 0.06 * big * clamp01(Math.abs(t - 3.15) * 2);
            bend(g, "torso", -0.3 - teeth * 0.08, mix(0.35, 0.62, big), 0), bend(g, "head", 0.1 + say, 0.3, 0.1 + say * 0.8);
            bend(g, "armL", 0.75, 0, -1.45 - measure, big), bend(g, "elbowL", 0.9, 0, -0.35, big);
            bend(g, "armR", 0.75, 0, 1.45 + measure, big), bend(g, "elbowR", 0.9, 0, 0.35, big);
            // And its teeth: two gloves up at the mouth, chewing.
            const chew = Math.sin(t * 13) * 0.12;
            bend(g, "armL", 1.25 + chew, 0, 0.1, teeth), bend(g, "elbowL", 1.5, 0, 0.3, teeth);
            bend(g, "armR", 1.25 - chew, 0, -0.1, teeth), bend(g, "elbowR", 1.5, 0, -0.3, teeth);
          } else {
            // Heads come round one after another, and at the teeth they come round to each other.
            const hear = over(t, 0.7 + i * 0.35 + (s < 0 ? 0.2 : 0), 1.5 + i * 0.35), doubt = over(t, 5.9 + i * 0.12, 6.5 + i * 0.12);
            bend(g, "head", 0.02 - doubt * 0.12, s * mix(0.05, Math.min(0.95, 0.35 + i * 0.22), hear) * (1 - doubt * 1.1), 0.05 * s);
          }
        }
      };
    },
  },
  {
    id: "into-the-gale", faction: "marines", dur: 5, still: 0.5, who: S.who3, line: S.line3, say: [0.3, 4.8],
    build(studio) {
      const r = seeded(5), TOP = 98;
      const trunks = Array.from({ length: 70 }, (_, i): V3 => [(r() - 0.5) * 120, -14 - r() * 110 + (i % 5), 2 + r() * 1.6]).filter(([x, z]) => Math.abs(x) > 9 || z < -46);
      const { at, shoot } = woods(studio, DOREN_STORM, trunks, CLEARING);
      const ship = stand(at, dropship(), 1.5, TOP + 6, -25, 0);
      ship.rotation.set(-0.3, 0.95, 0.24, "YXZ");
      torch(ship, [0, -1.2, -4.2], [0, -14, -26], 0xe8f6ff, 900, 0.2, 0.5, 34);
      key(at, 0xb8dcf0, 900, 0.5, [-6, TOP + 14, -4], ship);
      // Lightning: forked down behind the trees, and the whole cloud lit from inside by it.
      const bolt = new THREE.Group(), white = new THREE.MeshBasicMaterial({ color: new THREE.Color(0xdff2ff).multiplyScalar(2), fog: false }), UP = new THREE.Vector3(0, 1, 0);
      const fork = (x: number, y: number, z: number, n: number, lean: number, w: number) => {
        for (let i = 0; i < n; i++) {
          const a = new THREE.Vector3(x, y, z), b = new THREE.Vector3(x + (r() - 0.5) * 7 + lean * 2.2, y - 4 - r() * 4, z);
          const m = new THREE.Mesh(new THREE.CylinderGeometry(w, w, a.distanceTo(b) + 0.2, 5), white);
          m.position.copy(a).add(b).multiplyScalar(0.5), m.quaternion.setFromUnitVectors(UP, b.clone().sub(a).normalize());
          bolt.add(m), x = b.x, y = b.y;
          if (n > 6 && r() < 0.3) fork(x, y, z, 5, r() < 0.5 ? -1.6 : 1.6, w * 0.5);
        }
      };
      fork(-52, TOP + 74, -104, 17, 0.35, 0.34);
      const cloud = halo(0xbfe0f4, 210, 0.75), inner = halo(0xd6ecfa, 120, 0.35);
      cloud.position.set(-36, TOP + 38, -116), inner.position.set(-40, TOP + 50, -108);
      bolt.add(cloud, inner);
      const flash = new THREE.DirectionalLight(0xd4ecff, 5);
      flash.position.set(-30, TOP + 60, -90), flash.target = ship;
      // Rain, driven across the lens.
      const drops: number[] = [];
      for (let i = 0; i < 2600; i++) { const x = (r() - 0.5) * 60, y = TOP - 14 + r() * 44, z = 4 - r() * 60, l = 0.5 + r() * 0.9; drops.push(x, y, z, x - 0.32 * l, y - l, z); }
      const rain = new THREE.LineSegments(new THREE.BufferGeometry().setAttribute("position", new THREE.Float32BufferAttribute(drops, 3)), new THREE.LineBasicMaterial({ color: 0xcfe6f2, transparent: true, opacity: 0.32, fog: false }));
      const above = new THREE.LineSegments(rain.geometry, rain.material), fall = new THREE.Group();
      above.position.set(0.32 * 44, 44, 0), fall.add(rain, above);
      at.add(bolt, flash, fall);
      // What was, in fact, a tree: fronds off the top of it, thrown out behind the ship.
      const HIT = 3.55, chips = Array.from({ length: 46 }, () => {
        const m = new THREE.Mesh(new THREE.CircleGeometry(0.5 + r() * 0.6, 4).scale(0.22, 1, 1), new THREE.MeshStandardMaterial({ color: r() < 0.3 ? 0x6a4a30 : 0x3f7a4a, side: THREE.DoubleSide }));
        at.add(m);
        return { m, v: new THREE.Vector3((r() - 0.35) * 11, 1 + r() * 8, 2 + r() * 11), spin: new THREE.Vector3(r() * 9, r() * 9, r() * 9), off: new THREE.Vector3((r() - 0.5) * 3, -2 - r(), (r() - 0.5) * 4) };
      });
      const SPEED = 8.5, way = (t: number) => new THREE.Vector3(1.5 - Math.sin(0.95) * SPEED * (t - 2.5), TOP + 6 - 0.9 * (t - 2.5), -25 - Math.cos(0.95) * SPEED * (t - 2.5));
      const hit = way(HIT);
      /** Three strikes, each a stutter and a fade; the middle one is lit when the still was shot. */
      const strike = (t: number) => Math.max(...[0.35, 2.32, 4.2].map((a) => (t < a ? 0 : t < a + 0.07 ? 1 : t < a + 0.12 ? 0.25 : t < a + 0.3 ? 1 : Math.exp((a + 0.3 - t) * 7))));
      return (t) => {
        still(ship, t);
        const knock = jolt(t, HIT), gust = clamp01(Math.abs(t - 2.5) * 3), k = strike(t);
        ship.position.copy(way(t));
        ship.position.y += (Math.sin(t * 2.3) * 0.5 + knock * 0.7) * gust;
        ship.rotation.set(-0.3 + (Math.sin(t * 3.1) * 0.05 + knock * 0.12) * gust, 0.95 + knock * 0.1, 0.24 + (Math.sin(t * 2.1 + 1) * 0.1 + knock * 0.3) * gust, "YXZ");
        bolt.visible = k > 0.1, flash.intensity = 5 * k, cloud.material.opacity = 0.75 * k, inner.material.opacity = 0.35 * k;
        white.color.set(0xdff2ff).multiplyScalar(2 * Math.min(1, k * 1.5));
        const down = ((t - 2.5) * 40 % 44 + 44) % 44;
        fall.position.set(-0.32 * down, -down, 0);
        const age = t - HIT;
        for (const { m, v, spin, off } of chips) {
          m.visible = age > 0;
          m.position.copy(hit).add(off).addScaledVector(v, Math.max(0, age)), m.position.y -= 5 * age * age;
          m.rotation.set(spin.x * age, spin.y * age, spin.z * age);
        }
        // The camera is up in it too, and pans a little after the ship.
        const shake = Math.sin(t * 19) * 0.02 + Math.sin(t * 27) * 0.015, pan = (t - 2.5) * 0.3;
        shoot(t, [-1, TOP + 3 + shake, 0], [-3 - Math.sin(0.95) * SPEED * pan, TOP + 6.5 - 0.9 * pan + shake * 3, -30], 50);
      };
    },
  },
  {
    id: "bedtime", faction: "wooka", dur: 8, still: 0.55, who: S.who4, line: S.line4, title: S.title4, say: [1.1, 7.7], name: [0.2, 5],
    build(studio) {
      const { at, y, shoot } = woods(studio, DOREN_NIGHT, GROVE, CLEARING), g0 = y(0, 0);
      const hearth = stand(at, fire(), 0, g0, 0, 0, 0.95), warm = halo(0xff8a30, 6, 0.34), blaze = flames();
      hide(hearth, "flame"), blaze.position.set(0, g0 + 0.16, 0), at.add(blaze);
      const glow = lit(at, 0xffa05a, 46, 24, [0, g0 + 1.3, 0.1], true), front = lit(at, 0xffc890, 16, 12, [0.3, g0 + 2.2, 4.6]);
      warm.position.set(0, g0 + 0.8, 0), at.add(warm);
      const fly = sparks(at, 170, [0, g0 + 0.1, 0]), after_ = (t: number) => clamp01((t - 4.4) * 3);
      field(at, y, [[-5.6, -3.4, 1.15], [6, -4.4, 1.3], [-9.5, -9, 1.5], [3.6, -10.5, 1.1], [11.5, -11, 1.4], [-4, -14, 1.2]], 7);
      // Huts up the trunks, somebody in.
      for (const [x, z, h, a] of [[-7.5, -8, 9.5, 2.2], [8.2, -9.5, 11.5, 0.8], [2.5, -17, 13, 2.6]] as const) stand(at, hut(), x, y(x, z) + h, z, a, 0.8);
      const ring: [WookaRole, number, number, number][] = [["chub", 2.55, -0.9, 1], ["fodder", -2.5, -0.75, 1], ["sticky", 1.5, -2.1, 1], ["fodder", -1.6, -2.15, 0.95], ["fodder", -2.75, 1.0, 0.62], ["fodder", -3.6, 0.1, 0.66], ["fodder", 3.7, 0.2, 0.6]];
      const kin = ring.map(([role, x, z, s]) => stand(at, wooka(role), x, y(x, z), z, Math.atan2(x, z), s));
      const elder = stand(at, wooka("shanti", 2), 0, g0 + 0.74, -2.0, BACK, 1.15);
      stand(at, stump(), 0, g0, -2.0, 0.9);
      // The one who will not go to bed, off the ground, and the one who has been asking.
      const small = stand(at, wooka("fodder", 2), 1.15, g0 + 0.36, 1.7, BACK - 0.35, 0.55), mum = stand(at, wooka("fodder", 2), 2.35, g0, 2.1, BACK + 0.05 - 1.1 + 2.2, 0.95);
      small.rotation.z = 0.12;
      return (t) => {
        still(hearth, t), blaze.userData.lick(t), hearth.userData.glow(t), fly(t, 1 + after_(t));
        // "And box became...": up go the arms, up goes the fire, and everybody small goes back a step.
        const angry = over(t, 3.7, 4.3), after = clamp01((t - 4.4) * 3), say = talk(t, 1.1, 3.7);
        // Five letters, five shakes.
        const letters = after * (1 - over(t, 7.1, 7.5)) * Math.sin(Math.max(0, t - 4.4) * 2 * Math.PI * 1.85);
        const flare = 1 + angry * 0.12 + after * (0.3 + letters * 0.18) * (1 - over(t, 6.9, 7.8)), flick = Math.sin(t * 13) * 0.05 + Math.sin(t * 21.7) * 0.04;
        blaze.scale.set(1 + (flare - 1) * 0.4, flare / 1.12, 1 + (flare - 1) * 0.4);
        glow.intensity = 41 * (flare + flick), front.intensity = 14.3 * (flare + flick * 0.7), warm.material.opacity = 0.3 * (flare + flick);
        for (const [i, g] of kin.entries()) {
          still(g, t + i * 0.7);
          const [, x, z] = ring[i]!, back = after * (i > 3 ? 0.22 : 0.1) * (1 + 0.15 * Math.max(0, letters));
          g.position.x = x * (1 + back / Math.hypot(x, z)), g.position.z = z * (1 + back / Math.hypot(x, z));
          bend(g, "body", back * 0.9, 0, 0, after);
          if (i > 3) bend(g, "armL", 1.9, 0, 0.3, after), bend(g, "armR", 1.9, 0, -0.3, after); // paws over their faces
        }
        still(elder, t, 0.75 * angry || 9), still(small, t), still(mum, t);
        // First quietly, leaning in over the fire, the bread going in the box; then not quietly.
        const lay = Math.sin(clamp01((t - 1.3) / 1.4) * Math.PI);
        bend(elder, "body", -0.22 * (1 - angry) + letters * 0.05, 0, letters * 0.04, 1 - angry * 0.6);
        bend(elder, "armR", mix(0.9 + lay * 0.7, 2.5 + letters * 0.16, angry), 0, mix(0.1 - lay * 0.3, 0.75, angry));
        bend(elder, "armL", mix(0.8, 2.1 - letters * 0.16, angry), 0, mix(-0.2, -0.9, angry));
        bend(elder, "head", 0.12 + say, 0.12 + (1 - angry) * Math.sin(t * 0.9) * 0.25, 0.08 + say);
        // The one who will not go to bed bounces until the box gets angry, then stands there with its arms up.
        small.position.y = g0 + 0.36 + Math.abs(Math.sin(t * 5.2)) * 0.13 * (1 - over(t, 3.6, 3.9));
        const wave = Math.sin(t * 10.4) * 0.3 * (1 - angry);
        bend(small, "armL", 2.7 + wave, 0, -0.4), bend(small, "armR", 2.7 - wave, 0, 0.4), bend(small, "head", 0.1, after * 0.5, 0.15, after);
        bend(mum, "armR", 1.4 + Math.sin(t * 2.6) * 0.15 * (1 - angry), 0, -0.1);
        const near = (t - 4.4) * 0.16;
        shoot(t, [0.25, g0 + 1.75, 7.2 - near], [0, g0 + 1.5, -2], 40, { focus: 7.6, open: 0.4 });
      };
    },
  },
  {
    id: "the-noise", faction: "wooka", dur: 5, still: 0.7, who: S.who5, line: S.line5, say: [2.3, 4.7],
    build(studio) {
      const { at, y, shoot } = woods(studio, DOREN_NIGHT, GROVE, CLEARING), g0 = y(0, 0), r = seeded(9);
      // The fire is covered: embers, and a little smoke.
      const embers = stand(at, fire(), -2.6, y(-2.6, -2.2), -2.2, 0.4, 1.1), smoke = halo(0x8aa0a4, 2.6, 0.12);
      hide(embers, "flame");
      lit(at, 0xff5a20, 3, 4, [-2.6, g0 + 0.5, -2.2]);
      smoke.position.set(-2.5, g0 + 1.7, -2.4), at.add(smoke);
      const fly = sparks(at, 26, [-2.6, g0, -2.2], 2.2);
      field(at, y, [[2.5, -2.2, 0.75], [-4.6, -4.2, 1.2], [4.6, -5.2, 1.4], [-1.2, -8.5, 1.2], [8, -9, 1.5], [-9, -8, 1.4]], 9);
      const small = stand(at, wooka("fodder", 2), 0, g0, 0.9, BACK - 0.28, 0.6);
      // What it hears is above it: a cold light through the leaves, on its face and in its eyes.
      const beam = key(at, 0xcfe8ff, 46, 0.5, [1.6, g0 + 5, 5], small), eyes: { g: THREE.Group; lids: (open: number) => void; wake: number }[] = [];
      for (let i = 0; i < 15; i++) {
        const x = (i / 14 - 0.5) * 13 + (r() - 0.5), z = -2.6 - r() * 5, turn = (r() - 0.5) * 0.5, size = 0.75 + r() * 0.35;
        if (Math.abs(x) < 0.5) continue; // nobody right behind its head
        const g = stand(at, wooka(i % 5 === 2 ? "chub" : "fodder"), x, y(x, z), z, BACK + turn, size);
        eyes.push({ g, lids: shine(g, 0.85), wake: 1.3 + ((i * 7) % 15) * 0.09 });
      }
      const leaves: { l: THREE.Mesh; x: number; y: number; z: number }[] = [];
      const leaf = new THREE.PlaneGeometry(0.07, 0.035), green = new THREE.MeshStandardMaterial({ color: 0x6a9a4a, side: THREE.DoubleSide });
      for (let i = 0; i < 16; i++) {
        const l = new THREE.Mesh(leaf, green);
        l.position.set((r() - 0.5) * 4, g0 + r() * 2.2, 1.2 + r() * 1.4), l.rotation.set(r() * 6, r() * 6, r() * 6);
        at.add(l), leaves.push({ l, x: l.position.x, y: l.position.y, z: l.position.z });
      }
      return (t) => {
        still(small, t), embers.userData.glow(t), fly(t, 0.7);
        // Asleep by the embers. Then something big goes over: the light comes down through the leaves, the little one
        // looks up at it, and behind it, one after another, so does everybody else.
        const hear = over(t, 1.0, 1.5), up = over(t, 1.5, 2.6), nod = Math.sin(t * 1.9) * 0.05 * (1 - hear), say = talk(t, 2.5, 3.4);
        for (const { g, lids, wake } of eyes) still(g, 1), lids(over(t, wake, wake + 0.16) * (1 - Math.sin(clamp01((t - wake - 2.2) / 0.2) * Math.PI))), bend(g, "head", 0.2, 0, 0, over(t, 3.6, 4.4));
        beam.intensity = 46 * (0.1 + 0.9 * up) * (1 + 0.35 * over(t, 3.7, 5)), beam.position.x = 1.6 + (t - 3.5) * 0.9;
        bend(small, "head", mix(-0.38 + nod, 0.42, up) + say, mix(0.5, 0.1, hear), 0.1 + hear * (1 - up) * 0.25 + over(t, 3.8, 4.5) * 0.14);
        bend(small, "armL", 0.5, 0, 0.1), bend(small, "armR", 0.3, 0, -0.1);
        // Its ears go up before it does.
        bend(small, "earL", 0, 0, mix(0.5, -0.1, hear), 1 - up), bend(small, "earR", 0, 0, mix(-0.5, 0.1, hear), 1 - up);
        for (const [i, { l, x, y: h, z }] of leaves.entries()) {
          const d = (t - 3.5) * 0.55, y0 = g0 + 2.6 - ((g0 + 2.6 - h + d + 5.2) % 2.6);
          l.visible = t > 1.2 + (i % 5) * 0.2;
          l.position.set(x + Math.sin(t * 1.6 + i) * 0.14, y0, z), l.rotation.x = t * 1.7 + i, l.rotation.y = i * 2 + t;
        }
        shoot(t, [0.1, g0 + 0.62, 3.35 - (t - 3.5) * 0.07], [0.12, g0 + 0.74, 0], 34, { focus: 2.25, open: 0.95 });
      };
    },
  },
  {
    id: "ramp-down", faction: "marines", dur: 6, still: 0.75, who: S.who6, line: S.line6, say: [1.0, 5.8],
    build(studio) {
      const { at, y, shoot } = woods(studio, DOREN_NIGHT, GROVE.filter(([x, z]) => Math.abs(x) > 6 || z > -5 || z < -30), [[0, 0], [0, -8], [0, -14], [0, 4]]), g0 = y(0, -10), K = 2.1;
      const ship = stand(at, dropship(), 0, g0 + 1.98 * K, -17, 0, K);
      // The hold: white, and spilling out over the ramp and into the mist.
      const hold = new THREE.Mesh(new THREE.PlaneGeometry(2.3, 2.1), new THREE.MeshBasicMaterial({ map: holdMap(), color: 0xeaf8ff, fog: false })), wash = halo(0xd8f0ff, 15, 0.26);
      // It opens on the underside of the tail, which slopes up and back.
      hold.position.set(0, -0.84, 4.62), hold.rotation.x = 0.72, ship.add(hold);
      wash.position.set(0, g0 + 2.4, -4.6);
      const back = new THREE.SpotLight(0xe4f4ff, 420, 40, 0.75, 0.7, 1.5);
      back.position.set(0, g0 + 2.9, -6.9), back.target.position.set(0, g0, 3), back.castShadow = true, back.shadow.mapSize.set(2048, 2048), back.shadow.bias = -0.001;
      at.add(wash, back, back.target);
      // Each one's kit, where they are when the still was shot, which way they face, and when they step out.
      const squad = ([["heavy", -2.15, -0.6, 0.12, 1.35], ["assault", 2.0, -0.3, -0.14, 1.2], ["engineer", 3.9, -2.4, -0.3, 1.75], ["sniper", -3.9, -2.8, 0.25, 1.95], ["assault", 0.1, -4.4, 0, 2.7]] as const).map(([kit, x, z, a, go]) => {
        const lamp = new THREE.Group(), g = stand(at, marine(kit), x, y(x, z), z, BACK + a, 1.05);
        at.add(lamp);
        return { g, x, z, a, go, lamp };
      });
      // The torches walk with whoever holds them.
      torch(squad[0]!.lamp, [-2.27, g0 + 1.69, 0.1], [-9, g0 + 2.6, 7], 0xeaf6ff, 260, 0.13, 0.34, 16);
      torch(squad[1]!.lamp, [1.85, g0 + 1.42, 0.5], [0.6, g0 + 0.2, 9], 0xeaf6ff, 260, 0.14, 0.3, 14);
      torch(squad[2]!.lamp, [3.78, g0 + 1.48, -1.6], [11, g0 + 4.5, 6], 0xeaf6ff, 260, 0.13, 0.34, 16);
      // Down the ramp from the hold's sill, out to where the still has them, and a few steps more.
      const SILL = -8.2, SHOT = 4.5;
      const gone = (z: number, go: number, t: number) => { const v = (z - SILL) / (SHOT - go); return t < SHOT ? Math.max(0, t - go) * v : z - SILL + 0.8 * (1 - Math.exp((SHOT - t) * v / 0.8)); };
      lit(at, 0xa8c8dc, 46, 14, [0.4, g0 + 2.2, 4.6]);
      field(at, y, [[-5.4, 0.2, 0.9], [5.6, -0.6, 1]], 6);
      return (t) => {
        // The ramp drops, lands with a thump, and the light comes out ahead of them.
        const open = clamp01((t - 0.2) / 1.0) ** 2, thump = jolt(t, 1.2);
        still(ship, t), bend(ship, "ramp", mix(-0.5, 0.115, open) - Math.abs(thump) * 0.05);
        hold.material.color.set(0xeaf8ff).multiplyScalar(2.6 * mix(0.02, 1, open)), wash.material.opacity = 0.26 * open, back.intensity = 420 * open;
        for (const { g, x, z, a, go, lamp } of squad) {
          const d = gone(z, go, t), k = clamp01(d / (z - SILL)), px = mix(x * 0.4, x, over(k, 0.15, 1)) + (d > z - SILL ? (d - z + SILL) * -Math.sin(a) : 0), pz = SILL + d;
          // Boots on the ramp while there is ramp, on the moss after.
          const up = Math.abs(px) < 2.6 ? clamp01((-2.1 - pz) / 5.5) * 0.75 * clamp01(Math.abs(z - pz) * 2) : 0;
          g.position.set(px, y(px, pz) + up, pz), g.visible = d > 0.05;
          walk(g, t, d);
          bend(g, "head", 0, Math.sin(t * 1.4 + x) * 0.4, 0, over(t, 3.2, 3.8) * clamp01(Math.abs(t - SHOT) * 2) * 0.8);
          lamp.visible = g.visible, lamp.position.set(px - x, g.position.y - y(x, z), pz - z);
        }
        shoot(t, [-0.5, g0 + 0.55 + thump * 0.03, 5.1 + (SHOT - t) * 0.06], [0.15, g0 + 1.85 + thump * 0.04, -4], 46, { focus: 5.6, open: 0.5 });
      };
    },
  },
  {
    id: "little-face", faction: "marines", dur: 7, still: 0.6, who: S.who7, line: S.line7, say: [0.5, 6.6],
    build(studio) {
      const { at, y, shoot } = woods(studio, DOREN_NIGHT, GROVE, CLEARING), g0 = y(0, 0);
      stand(at, stump(), 0.85, g0, 0, 0.4);
      const small = stand(at, wooka("fodder", 2), 0.85, g0 + 0.74, 0, BACK - 0.55, 0.66), hale = stand(at, marine("assault"), -0.36, g0, -0.32, -1.95);
      const squad = ([["heavy", -2.9, -2.6, 0.5], ["engineer", 2.9, -3.4, -0.5], ["sniper", -0.7, -4.4, 0.1]] as const).map(([kit, x, z, a]) => stand(at, marine(kit), x, y(x, z), z, BACK + a));
      // The squad's torches meet on the little face.
      torch(at, [-2.76, g0 + 2.0, -2.0], [0.85, g0 + 1.2, 0.1], 0xeaf6ff, 50, 0.13, 0.22, 7);
      key(at, 0xfff0dc, 62, 0.5, [0.2, g0 + 3.2, 4.2], small);
      lit(at, 0x9fd0ff, 5, 6, [2.6, g0 + 2, -1.4]);
      field(at, y, [[3.7, -1.9, 0.9], [-5, -5, 1.2], [5.5, -7, 1.3]], 8);
      return (t) => {
        for (const [i, g] of squad.entries()) still(g, t + i);
        still(hale, t), still(small, t), hide(hale, "gun");
        // Hale stands there, then goes down to it, then puts a hand out. Then there is no stopping them.
        const down = over(t, 1.5, 3.1), reach = over(t, 2.8, 3.9), pet = clamp01((t - 4.2) * 2) * (1 - over(t, 6.3, 6.7)), rub = Math.sin((t - 4.2) * 9) * pet, say = talk(t, 0.5, 6.2);
        bend(hale, "torso", -0.52 * down), bend(hale, "head", 0.02 + say, 0.2 - (1 - down) * 0.3, 0.05 + say);
        bend(hale, "armL", mix(0.25, 1.75 + rub * 0.07, reach), 0, mix(-0.1, 0.25 + rub * 0.06, reach)), bend(hale, "elbowL", mix(0.35, 0.12, reach));
        bend(hale, "armR", 0.5 - (1 - down) * 0.25, 0, 0.1), bend(hale, "elbowR", 0.9 - (1 - down) * 0.5);
        bend(hale, "legL", 0.5 * down), bend(hale, "kneeL", -0.75 * down), bend(hale, "legR", -0.1 * down), bend(hale, "kneeR", -0.45 * down);
        // The little one looks the glove over, leans into it, and then, slowly, looks at us.
        const look = over(t, 0.6, 1.6), us = over(t, 6.0, 6.6);
        bend(small, "head", mix(mix(0.05, 0.2, look), 0.02, us), mix(mix(-0.5, 0.3, look), 0.5, us), mix(0.2 * down + pet * 0.14 + rub * 0.05, 0, us));
        bend(small, "body", 0, 0, pet * 0.05 + rub * 0.02, pet);
        bend(small, "earL", 0, 0, 0.15 + rub * 0.25, pet), bend(small, "earR", 0, 0, -0.15 + rub * 0.2, pet);
        bend(small, "armL", 0.4, 0, 0.1), bend(small, "armR", 0.2, 0, -0.1);
        const near = (t - 4.2) * 0.09;
        shoot(t, [0.6, g0 + 1.42, 3.2 - near], [0.3 + near * 0.3, g0 + 1.4, 0], 38, { focus: 3.1 - near, open: 0.75 });
      };
    },
  },
  {
    id: "eyes", faction: "marines", dur: 6, still: 0.7, who: S.who8, line: S.line8, title: S.title8, say: [0.8, 4.9], name: [3.7, 6], black: (t) => (t < 5 ? 0 : 1),
    build(studio) {
      const { at, y, shoot } = woods(studio, DOREN_NIGHT, GROVE, CLEARING), g0 = y(0, 0), r = seeded(21);
      stand(at, stump(), 0, g0, 0.4, 0.4);
      const small = stand(at, wooka("fodder", 2), 0, g0 + 0.74, 0.4, BACK, 0.62), kin: { g: THREE.Group; lids: (open: number) => void; wake: number; close: boolean }[] = [];
      const lamp = key(at, 0xfff0dc, 34, 0.3, [-1, g0 + 2.6, 4.6], small), stare = shine(small, 1, false);
      field(at, y, [[-5, -3.5, 0.9], [5.6, -4.6, 1.1]], 5);
      // Row on row of them back into the trees, and more up on the limbs.
      for (let row = 0; row < 8; row++) for (let i = 0, n = 9 + row * 2; i < n; i++) {
        const x = (i / (n - 1) - 0.5) * (7 + row * 3.4) + (r() - 0.5) * 0.7, z = -1.8 - row * 2.1 - r() * 1.2;
        if (Math.abs(x) < 0.55 && row < 1) continue;
        const role: WookaRole = r() < 0.16 ? "chub" : r() < 0.2 ? "sticky" : "fodder", limb = row > 3 && r() < 0.45 ? 1.2 + r() * 3.6 : 0, up = Math.abs(x) < 1.6 ? 0 : limb; // none behind the title
        const g = stand(at, wooka(role, row < 2 ? 1 : 0), x, y(x, z) + up, z, BACK + (r() - 0.5) * 0.3, 0.8 + r() * 0.4);
        still(g, kin.length * 0.37);
        kin.push({ g, lids: shine(g, 1), wake: 0.9 + row * 0.3 + (up ? 0.25 : 0) + ((i * 5) % 7) * 0.08, close: row < 2 });
        // Up on the limbs, too far into the dark for anything but eyes.
        if (up) g.traverse((o) => { if (o instanceof THREE.Mesh && o.material.fog !== false) o.visible = false; });
      }
      return (t) => {
        // A pair, then a row, then the whole forest, back into the trees and up. Once it is all open, it blinks, together.
        const blink = 1 - Math.sin(clamp01((t - 4.42) / 0.2) * Math.PI);
        for (const [i, { g, lids, wake, close }] of kin.entries()) {
          if (close) still(g, i * 0.37 + (t - 4.2) * 0.8);
          lids(over(t, wake, wake + 0.14) * blink);
        }
        still(small, t), bend(small, "head", 0.1, Math.sin((t - 4.2) * 1.5) * 0.35 * clamp01((4.2 - t) * 1.5), 0.1);
        // The torch on the little one fails at the end, and its eyes are the same as theirs.
        const out = over(t, 4.55, 4.7);
        lamp.intensity = 34 * (1 - out) * (1 - 0.25 * clamp01(Math.sin(t * 9) * 4 - 3) * clamp01(4 - t)), stare(out);
        shoot(t, [0, g0 + 1.35, 5.4 + (t - 4.2) * 0.12], [0, g0 + 1.62, -2], 42, { focus: 5, open: 0.6 });
      };
    },
  },
];
