// The opening film's scenes: who says what for how long, and a set for each, built from the game's own models in the
// game's own light (light.ts on the ground, orbit.ts above it). A set is laid out in its own frame: x right, y up from
// the ground, the camera looking towards -z, and the moon behind the cast so it rims them. Every set's builder hands
// back a function that poses it at a time in seconds.
import * as THREE from "three";
import SCRIPT from "../../content/cutscenes.json";
import type { Faction } from "./contract.ts";
import { buildOrbit } from "./orbit.ts";
import { DAY, NIGHT, groundLight } from "./light.ts";
import { cabin, crystals, flames, stump } from "./film-sets.ts";
import { animate, cruiser, dropship, fighter, fire, hut, marine, wooka } from "./models.ts";
import { startBattle, type Trooper, type WookaRole } from "./sim.ts";
import { buildWorld } from "./terrain.ts";
import { DOREN_NIGHT, DOREN_STORM, type Look } from "./worlds.ts";

export interface Studio { renderer: THREE.WebGLRenderer; scene: THREE.Scene; camera: THREE.PerspectiveCamera }
type Pose = (t: number) => void;
export interface Shot { id: string; faction: Faction; dur: number; still: number; who: string; line: string; title?: string; build: (s: Studio) => Pose }
type V3 = readonly [number, number, number];

const S = SCRIPT.opening;
const BACK = Math.PI; // the yaw that faces the camera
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
/** A doorway full of light: white in the middle, falling off to cold blue at its edges. */
function glare() {
  const c = document.createElement("canvas"), g = c.getContext("2d")!, r = g.createRadialGradient(64, 74, 6, 64, 70, 84);
  c.width = c.height = 128;
  r.addColorStop(0, "#fff"), r.addColorStop(0.45, "#cfe6f4"), r.addColorStop(1, "#4a6c84");
  g.fillStyle = r, g.fillRect(0, 0, 128, 128);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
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
  const lamp = halo(color, 0.7, 0.9);
  lamp.position.set(...from);
  on.add(spot, spot.target, cone, lamp);
}
function lit(on: THREE.Object3D, color: number, power: number, reach: number, at: V3, casts = false) {
  const l = new THREE.PointLight(color, power, reach, 1.8);
  l.position.set(...at), l.castShadow = casts, l.shadow.mapSize.set(1024, 1024), l.shadow.bias = -0.002, l.shadow.normalBias = 0.03;
  on.add(l);
}
/** A key light on somebody, from the squad's lamps or the sky. */
function key(on: THREE.Object3D, color: number, power: number, angle: number, from: V3, target: THREE.Object3D) {
  const l = new THREE.SpotLight(color, power, 60, angle, 0.9, 1.5);
  l.position.set(...from), l.target = target, l.castShadow = true, l.shadow.mapSize.set(2048, 2048), l.shadow.bias = -0.0008;
  on.add(l);
}

// --- The cast ---
const joint = (g: THREE.Object3D, name: string) => g.getObjectByName(name);
/** Turns a joint to an angle of its own, whatever the walk cycle put there. */
const bend = (g: THREE.Object3D, name: string, x: number, y = 0, z = 0) => joint(g, name)?.rotation.set(x, y, z);
const hide = (g: THREE.Object3D, name: string) => { const j = joint(g, name); if (j) j.visible = false; };
const stand = (on: THREE.Object3D, g: THREE.Group, x: number, y: number, z: number, yaw: number, scale = 1) => {
  g.position.set(x, y, z), g.rotation.set(0, yaw, 0), g.scale.setScalar(scale);
  on.add(g);
  return g;
};
const still = (g: THREE.Object3D, t: number, call = 9) => animate(g, { t, dt: 0.5, moved: 0, since: 9, call });
/** Eyes that hand the light back, over the black ones, for a Wooka that is only eyes yet. */
function shine(g: THREE.Object3D, k: number) {
  const head = joint(g, "head");
  for (const s of [-1, 1]) {
    const e = new THREE.Mesh(new THREE.SphereGeometry(0.066, 14, 10), new THREE.MeshBasicMaterial({ color: new THREE.Color(0xffb648).multiplyScalar(k), fog: false }));
    e.position.set(s * 0.14, 0.05, -0.36), e.scale.set(1, 1.15, 0.45);
    const h = halo(0xffa838, 0.6, 0.3 * k);
    h.position.set(s * 0.14, 0.05, -0.42);
    head?.add(e, h);
  }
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
  scene.add(at);
  return {
    at,
    y: (x: number, z: number) => world.heightAt(-x, -z),
    /** Points the camera, in the set's frame; the wind, the moon's shadow and the motes follow it. */
    shoot(t: number, from: V3, to: V3, fov: number) {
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
    id: "quiet-moon", faction: "marines", dur: 6, still: 0.7, who: S.who1, line: S.line1,
    build({ renderer, scene, camera }) {
      const { planet, clouds, air, glowTex } = buildOrbit(renderer, scene, 7), at = new THREE.Group(), fleet = new THREE.Group(), r = seeded(3);
      // Seen with the sun over the shoulder, so the moon is in daylight and green.
      const K = 0.62, R = 1420 * K;
      planet.scale.setScalar(K), air.scale.setScalar(K), planet.rotation.z = 0.35, planet.rotation.y = 2.2;
      planet.position.set(-420, -330, 3000), air.position.copy(planet.position);
      // The one storm, wound up on its face: three arms of cloud on a sheet bent to the moon's curve.
      const c = document.createElement("canvas"), g = c.getContext("2d")!;
      c.width = c.height = 512;
      for (let arm = 0; arm < 3; arm++) for (let i = 0; i < 420; i++) {
        const k = i / 420, a = arm * 2.094 + k * 7.5 + (r() - 0.5) * 0.5, d = 14 + k * 225 + (r() - 0.5) * 26;
        g.fillStyle = `rgba(255,255,255,${0.2 * (1 - k) + 0.03})`;
        g.beginPath(), g.ellipse(256 + Math.cos(a) * d, 256 + Math.sin(a) * d, 8 + r() * 20, 4 + r() * 9, a + 1.4, 0, 7), g.fill();
      }
      g.globalCompositeOperation = "destination-out", g.beginPath(), g.arc(256, 256, 9, 0, 7), g.fill();
      const storm = new THREE.Mesh(new THREE.PlaneGeometry(1050 * K, 1050 * K, 40, 40), new THREE.MeshLambertMaterial({ map: new THREE.CanvasTexture(c), transparent: true, depthWrite: false }));
      const p = storm.geometry.attributes.position as THREE.BufferAttribute;
      for (let i = 0; i < p.count; i++) p.setZ(i, Math.sqrt(Math.max(0, R * R - p.getX(i) ** 2 - p.getY(i) ** 2)) - R);
      storm.geometry.computeVertexNormals();
      const out = new THREE.Vector3(-0.28, 0.5, -0.82).normalize(), face = new THREE.Group();
      face.position.copy(planet.position).addScaledVector(out, R), face.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), out);
      face.add(storm), at.rotation.y = Math.PI, at.add(fleet), scene.add(face, at);
      // Left to right: the flagship across half the sky, the line behind it, and fighters off its bow.
      const COURSE = -1.78;
      const ships = ([[-16, 13, -92, 1.3], [-150, 58, -250, 1.2], [40, 104, -400, 1.2], [-330, 20, -470, 1.2], [-250, 150, -640, 1.2]] as const).map(([x, y, z, s]) => {
        const ship = stand(fleet, cruiser("marines"), x, y, z, COURSE, s), glow = halo(0x5ab8ff, 36, 0.7);
        ship.rotation.order = "YXZ", ship.rotation.z = -0.5; // banked, to show its deck
        glow.material.map = glowTex, joint(ship, "flame")?.add(glow);
        return ship;
      });
      const wing = ([[44, 2, -92], [36, -4, -98], [54, -6, -108], [40, 10, -116]] as const).map(([x, y, z]) => stand(fleet, fighter("marines"), x, y, z, COURSE, 1.3));
      return (t) => {
        camera.fov = 42, camera.near = 1, camera.updateProjectionMatrix();
        camera.position.set(0, 0, 0), camera.lookAt(-20, 20, 1000);
        const slide = (4.2 - t) * 26;
        fleet.position.set(Math.sin(COURSE) * slide, 0, Math.cos(COURSE) * slide);
        storm.rotation.z = -t * 0.04, clouds.rotation.y = t * 0.0025;
        for (const s of [...ships, ...wing]) still(s, t);
      };
    },
  },
  {
    id: "drop-two", faction: "marines", dur: 7, still: 0.45, who: S.who2, line: S.line2,
    build({ renderer, scene, camera }) {
      scene.background = new THREE.Color(0x07090b);
      scene.fog = new THREE.FogExp2(0x1a0c0a, 0.05);
      const moon = new THREE.DirectionalLight(0xa8ccff, 0.25);
      moon.position.set(0.4, 1, 0.5);
      groundLight(renderer, scene, moon, NIGHT);
      scene.add(moon, new THREE.HemisphereLight(0x8a9cb0, 0x3a2a24, 1.1), cabin());
      for (const z of [0.4, -2.2, -4.8]) lit(scene, 0xff4a30, 9, 6, [0, 2.6, z]);
      lit(scene, 0xbfe2ff, 16, 7, [0, 1.8, -5.7]);
      const kits: Trooper[] = ["assault", "engineer", "sniper", "heavy"];
      const bench = [-1, 1].flatMap((s) => kits.map((kit, i) => ({ s, i, g: stand(scene, marine(false, kit), s * 1.28, 0, -1.35 - i * 1.22 - (s < 0 ? 0.55 : 0), s * Math.PI / 2) })));
      key(scene, 0xffe2bc, 34, 0.55, [-0.9, 2.5, 0.9], bench[kits.length]!.g);
      return (t) => {
        camera.fov = 44, camera.updateProjectionMatrix();
        camera.position.set(-0.8, 1.5, 1.6), camera.lookAt(0.42, 1.14, -2);
        for (const { s, i, g } of bench) {
          sit(g, t, Math.sin(t * 2.4 - i * 0.5) * 0.05 * s);
          // Everybody is looking at Okafor, first on the right, who has both hands out: that big.
          if (s > 0 && i === 0) {
            bend(g, "torso", -0.3, 0.62, 0), bend(g, "head", 0.1, 0.3, 0.1);
            bend(g, "armL", 0.75, 0, -1.45), bend(g, "elbowL", 0.9, 0, -0.35);
            bend(g, "armR", 0.75, 0, 1.45), bend(g, "elbowR", 0.9, 0, 0.35);
          } else bend(g, "head", 0.02, s * Math.min(0.95, 0.35 + i * 0.22), 0.05 * s);
        }
      };
    },
  },
  {
    id: "into-the-gale", faction: "marines", dur: 5, still: 0.5, who: S.who3, line: S.line3,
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
      at.add(bolt, flash, rain);
      return (t) => {
        still(ship, t);
        shoot(t, [-1, TOP + 3, 0], [-3, TOP + 6.5, -30], 50);
      };
    },
  },
  {
    id: "bedtime", faction: "wooka", dur: 8, still: 0.55, who: S.who4, line: S.line4, title: S.title4,
    build(studio) {
      const { at, y, shoot } = woods(studio, DOREN_NIGHT, GROVE, CLEARING), g0 = y(0, 0);
      const hearth = stand(at, fire(), 0, g0, 0, 0, 0.95), warm = halo(0xff8a30, 6, 0.34), blaze = flames();
      hide(hearth, "flame"), blaze.position.set(0, g0 + 0.16, 0), at.add(blaze);
      lit(at, 0xffa05a, 46, 24, [0, g0 + 1.3, 0.1], true);
      lit(at, 0xffc890, 16, 12, [0.3, g0 + 2.2, 4.6]);
      warm.position.set(0, g0 + 0.8, 0), at.add(warm);
      field(at, y, [[-5.6, -3.4, 1.15], [6, -4.4, 1.3], [-9.5, -9, 1.5], [3.6, -10.5, 1.1], [11.5, -11, 1.4], [-4, -14, 1.2]], 7);
      // Huts up the trunks, somebody in.
      for (const [x, z, h, a] of [[-7.5, -8, 9.5, 2.2], [8.2, -9.5, 11.5, 0.8], [2.5, -17, 13, 2.6]] as const) stand(at, hut(), x, y(x, z) + h, z, a, 0.8);
      const ring: [WookaRole, number, number, number][] = [["chub", 2.55, -0.9, 1], ["fodder", -2.5, -0.75, 1], ["sticky", 1.5, -2.1, 1], ["fodder", -1.6, -2.15, 0.95], ["fodder", -2.75, 1.0, 0.62], ["fodder", -3.6, 0.1, 0.66], ["fodder", 3.7, 0.2, 0.6]];
      const kin = ring.map(([role, x, z, s]) => stand(at, wooka(false, role), x, y(x, z), z, Math.atan2(x, z), s));
      const elder = stand(at, wooka(false, "shanti"), 0, g0 + 0.74, -2.0, BACK, 1.15);
      stand(at, stump(), 0, g0, -2.0, 0.9);
      // The one who will not go to bed, off the ground, and the one who has been asking.
      const small = stand(at, wooka(), 1.15, g0 + 0.36, 1.7, BACK - 0.35, 0.55), mum = stand(at, wooka(), 2.35, g0, 2.1, BACK + 0.05 - 1.1 + 2.2, 0.95);
      small.rotation.z = 0.12;
      return (t) => {
        still(hearth, t), blaze.userData.lick(t);
        for (const [i, g] of kin.entries()) still(g, t + i * 0.7);
        still(elder, t, 0.75), still(small, t), still(mum, t);
        bend(elder, "armR", 2.5, 0, 0.75), bend(elder, "armL", 2.1, 0, -0.9), bend(elder, "head", 0.12, 0.12, 0.08);
        bend(small, "armL", 2.7, 0, -0.4), bend(small, "armR", 2.7, 0, 0.4), bend(mum, "armR", 1.4, 0, -0.1);
        shoot(t, [0.25, g0 + 1.75, 7.2], [0, g0 + 1.5, -2], 40);
      };
    },
  },
  {
    id: "the-noise", faction: "wooka", dur: 5, still: 0.7, who: S.who5, line: S.line5,
    build(studio) {
      const { at, y, shoot } = woods(studio, DOREN_NIGHT, GROVE, CLEARING), g0 = y(0, 0), r = seeded(9);
      // The fire is covered: embers, and a little smoke.
      const embers = stand(at, fire(), -2.6, y(-2.6, -2.2), -2.2, 0.4, 1.1), smoke = halo(0x8aa0a4, 2.6, 0.12);
      hide(embers, "flame");
      lit(at, 0xff5a20, 3, 4, [-2.6, g0 + 0.5, -2.2]);
      smoke.position.set(-2.5, g0 + 1.7, -2.4), at.add(smoke);
      field(at, y, [[2.5, -2.2, 0.75], [-4.6, -4.2, 1.2], [4.6, -5.2, 1.4], [-1.2, -8.5, 1.2], [8, -9, 1.5], [-9, -8, 1.4]], 9);
      const small = stand(at, wooka(), 0, g0, 0.9, BACK - 0.28, 0.6);
      // What it hears is above it: a cold light through the leaves, on its face and in its eyes.
      key(at, 0xcfe8ff, 46, 0.5, [1.6, g0 + 5, 5], small);
      const eyes: THREE.Group[] = [];
      for (let i = 0; i < 15; i++) {
        const x = (i / 14 - 0.5) * 13 + (r() - 0.5), z = -2.6 - r() * 5, turn = (r() - 0.5) * 0.5, size = 0.75 + r() * 0.35;
        if (Math.abs(x) < 0.5) continue; // nobody right behind its head
        const g = stand(at, wooka(false, i % 5 === 2 ? "chub" : "fodder"), x, y(x, z), z, BACK + turn, size);
        shine(g, 0.85), eyes.push(g);
      }
      const leaf = new THREE.PlaneGeometry(0.07, 0.035), green = new THREE.MeshStandardMaterial({ color: 0x6a9a4a, side: THREE.DoubleSide });
      for (let i = 0; i < 16; i++) {
        const l = new THREE.Mesh(leaf, green);
        l.position.set((r() - 0.5) * 4, g0 + r() * 2.2, 1.2 + r() * 1.4), l.rotation.set(r() * 6, r() * 6, r() * 6);
        at.add(l);
      }
      return (t) => {
        still(small, t);
        for (const g of eyes) still(g, 1);
        bend(small, "head", 0.42, 0.1, 0.1), bend(small, "armL", 0.5, 0, 0.1), bend(small, "armR", 0.3, 0, -0.1);
        shoot(t, [0.1, g0 + 0.62, 3.35], [0.12, g0 + 0.74, 0], 34);
      };
    },
  },
  {
    id: "ramp-down", faction: "marines", dur: 6, still: 0.75, who: S.who6, line: S.line6,
    build(studio) {
      const { at, y, shoot } = woods(studio, DOREN_NIGHT, GROVE.filter(([x, z]) => Math.abs(x) > 6 || z > -5 || z < -30), [[0, 0], [0, -8], [0, -14], [0, 4]]), g0 = y(0, -10), K = 2.1;
      const ship = stand(at, dropship(), 0, g0 + 1.98 * K, -17, 0, K);
      // The hold: white, and spilling out over the ramp and into the mist.
      const hold = new THREE.Mesh(new THREE.PlaneGeometry(2.3, 2.1), new THREE.MeshBasicMaterial({ map: glare(), color: new THREE.Color(0xeaf8ff).multiplyScalar(2.2), fog: false })), wash = halo(0xd8f0ff, 17, 0.55);
      // It opens on the underside of the tail, which slopes up and back.
      hold.position.set(0, -0.84, 4.62), hold.rotation.x = 0.72, ship.add(hold);
      wash.position.set(0, g0 + 2.9, -6.6);
      const back = new THREE.SpotLight(0xe4f4ff, 420, 40, 0.75, 0.7, 1.5);
      back.position.set(0, g0 + 2.9, -6.9), back.target.position.set(0, g0, 3), back.castShadow = true, back.shadow.mapSize.set(2048, 2048), back.shadow.bias = -0.001;
      at.add(wash, back, back.target);
      const squad = ([["heavy", -2.15, -0.6, 0.12], ["assault", 2.0, -0.3, -0.14], ["engineer", 3.9, -2.4, -0.3], ["sniper", -3.9, -2.8, 0.25], ["assault", 0.1, -4.4, 0]] as const).map(([kit, x, z, a]) => stand(at, marine(false, kit), x, y(x, z), z, BACK + a, 1.05));
      torch(at, [-1.95, g0 + 1.75, 0.1], [-9, g0 + 2.6, 7], 0xeaf6ff, 260, 0.13, 0.5, 16);
      torch(at, [2.1, g0 + 1.5, 0.5], [0.6, g0 + 0.2, 9], 0xeaf6ff, 260, 0.14, 0.5, 14);
      torch(at, [3.8, g0 + 1.6, -1.6], [11, g0 + 4.5, 6], 0xeaf6ff, 260, 0.13, 0.5, 16);
      lit(at, 0xa8c8dc, 26, 14, [0.4, g0 + 2.2, 4.6]);
      field(at, y, [[-5.4, 0.2, 0.9], [5.6, -0.6, 1]], 6);
      return (t) => {
        still(ship, t), bend(ship, "ramp", 0.115);
        for (const [i, g] of squad.entries()) for (let k = 0; k < 4; k++) animate(g, { t: t + i, dt: 0.12, moved: k < 3 ? 0.27 : 0.12 + i * 0.09, since: 9 });
        shoot(t, [-0.5, g0 + 0.55, 5.1], [0.15, g0 + 1.85, -4], 46);
      };
    },
  },
  {
    id: "little-face", faction: "marines", dur: 7, still: 0.6, who: S.who7, line: S.line7,
    build(studio) {
      const { at, y, shoot } = woods(studio, DOREN_NIGHT, GROVE, CLEARING), g0 = y(0, 0);
      stand(at, stump(), 0.85, g0, 0, 0.4);
      const small = stand(at, wooka(), 0.85, g0 + 0.74, 0, BACK - 0.55, 0.66), hale = stand(at, marine(false, "assault"), -0.36, g0, -0.32, -1.95);
      const squad = ([["heavy", -2.9, -2.6, 0.5], ["engineer", 2.9, -3.4, -0.5], ["sniper", -0.7, -4.4, 0.1]] as const).map(([kit, x, z, a]) => stand(at, marine(false, kit), x, y(x, z), z, BACK + a));
      // The squad's torches meet on the little face.
      torch(at, [-2.7, g0 + 1.6, -2.1], [0.85, g0 + 1.2, 0.1], 0xeaf6ff, 50, 0.13, 0.22, 7);
      key(at, 0xfff0dc, 62, 0.5, [0.2, g0 + 3.2, 4.2], small);
      lit(at, 0x9fd0ff, 5, 6, [2.6, g0 + 2, -1.4]);
      field(at, y, [[3.7, -1.9, 0.9], [-5, -5, 1.2], [5.5, -7, 1.3]], 8);
      return (t) => {
        for (const [i, g] of squad.entries()) still(g, t + i);
        still(hale, t), still(small, t), hide(hale, "gun");
        bend(hale, "torso", -0.52), bend(hale, "head", 0.02, 0.2, 0.05);
        bend(hale, "armL", 1.75, 0, 0.25), bend(hale, "elbowL", 0.12), bend(hale, "armR", 0.5, 0, 0.1), bend(hale, "elbowR", 0.9);
        bend(hale, "legL", 0.5), bend(hale, "kneeL", -0.75), bend(hale, "legR", -0.1), bend(hale, "kneeR", -0.45);
        bend(small, "head", 0.2, 0.3, 0.2), bend(small, "armL", 0.4, 0, 0.1), bend(small, "armR", 0.2, 0, -0.1);
        shoot(t, [0.6, g0 + 1.42, 3.2], [0.3, g0 + 1.4, 0], 38);
      };
    },
  },
  {
    id: "eyes", faction: "marines", dur: 6, still: 0.7, who: S.who8, line: S.line8, title: S.title8,
    build(studio) {
      const { at, y, shoot } = woods(studio, DOREN_NIGHT, GROVE, CLEARING), g0 = y(0, 0), r = seeded(21);
      stand(at, stump(), 0, g0, 0.4, 0.4);
      const small = stand(at, wooka(), 0, g0 + 0.74, 0.4, BACK, 0.62), kin: THREE.Group[] = [];
      key(at, 0xfff0dc, 34, 0.3, [-1, g0 + 2.6, 4.6], small);
      field(at, y, [[-5, -3.5, 0.9], [5.6, -4.6, 1.1]], 5);
      // Row on row of them back into the trees, and more up on the limbs.
      for (let row = 0; row < 8; row++) for (let i = 0, n = 9 + row * 2; i < n; i++) {
        const x = (i / (n - 1) - 0.5) * (7 + row * 3.4) + (r() - 0.5) * 0.7, z = -1.8 - row * 2.1 - r() * 1.2;
        if (Math.abs(x) < 0.55 && row < 1) continue;
        const role: WookaRole = r() < 0.16 ? "chub" : r() < 0.2 ? "sticky" : "fodder", up = row > 3 && r() < 0.45 ? 1.2 + r() * 3.6 : 0;
        const g = stand(at, wooka(false, role), x, y(x, z) + up, z, BACK + (r() - 0.5) * 0.3, 0.8 + r() * 0.4);
        shine(g, 1), kin.push(g);
        // Up on the limbs, too far into the dark for anything but eyes.
        if (up) g.traverse((o) => { if (o instanceof THREE.Mesh && o.material.fog !== false) o.visible = false; });
      }
      return (t) => {
        for (const [i, g] of kin.entries()) still(g, i * 0.37);
        still(small, t), bend(small, "head", 0.1, 0, 0.1);
        shoot(t, [0, g0 + 1.35, 5.4], [0, g0 + 1.62, -2], 42);
      };
    },
  },
];
