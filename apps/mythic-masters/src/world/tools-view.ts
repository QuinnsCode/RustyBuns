// The tools of the road (tools.ts), drawn: the lamp in your hand (on the bow when you paddle) with the one light it casts,
// the marks it shows on the ground, and the canoe under you with its paddle. Nothing is built until you have the tool.
import * as THREE from "three";
import { clamp } from "@rustybuns/util";
import { Eased, wrap } from "./ease.ts";
import { eveningProp } from "./evening-props.ts";
import type { Seat } from "./paddler.ts";
import { kit, type Kit } from "./road-view.ts";
import { LAMP_R, marksTo, type Mark } from "./tools.ts";

const WARM = 0xffa845, MARKS = 24;
/** The canoe's rim is this far over the water (metres), and its boards this far under the rim: dry. */
const RIM = 0.3, BOARDS = 0.24;
/** The paddle's grip is this far up it, and a hand's hold on the shaft this far under the grip. */
const GRIP = 0.62;

/** A lantern's light to look at: a warm bead with a glow round it, unfogged and drawn through the brush, so it shows from far off in the dark. */
export function handLamp() {
  const cv = document.createElement("canvas"); cv.width = cv.height = 64;
  const c = cv.getContext("2d"), g = c?.createRadialGradient(32, 32, 0, 32, 32, 32);
  if (c && g) { g.addColorStop(0, "rgba(255,214,150,1)"); g.addColorStop(0.25, "rgba(255,170,80,0.55)"); g.addColorStop(1, "rgba(255,140,40,0)"); c.fillStyle = g; c.fillRect(0, 0, 64, 64); }
  const group = new THREE.Group(), bead = new THREE.MeshBasicMaterial({ color: 0xffc56e, fog: false }),
    halo = new THREE.SpriteMaterial({ map: new THREE.CanvasTexture(cv), fog: false, transparent: true, opacity: 0.6, blending: THREE.AdditiveBlending, depthWrite: false, depthTest: false });
  const glow = new THREE.Sprite(halo); glow.scale.setScalar(1.2);
  group.add(new THREE.Mesh(new THREE.SphereGeometry(0.09, 8, 6), bead), glow);
  return { group, /** 1 lit, 0 out. */ dim(k: number) { bead.color.setHex(0xffc56e).multiplyScalar(k); halo.opacity = 0.6 * k; } };
}
/** One mesh of parts coloured by vertex. */
function built(make: (k: Kit) => void) {
  const k = kit(); make(k);
  const g = k.done(); g.computeVertexNormals();
  return new THREE.Mesh(g, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.8, side: THREE.DoubleSide }));
}
/** A Lamplighters' mark, flat on the ground and pointing along +x: an arrowhead and the dot of a flame behind it. */
function mark() {
  const s = new THREE.Shape([[0.42, 0], [-0.12, 0.38], [-0.3, 0.26], [0.1, 0], [-0.3, -0.26], [-0.12, -0.38]].map(([x, y]) => new THREE.Vector2(x, y)));
  const dot = new THREE.Path(); dot.absarc(-0.42, 0, 0.1, 0, Math.PI * 2);
  return new THREE.ShapeGeometry([s, new THREE.Shape(dot.getPoints(10))]).rotateX(-Math.PI / 2);
}

export interface ToolsNow {
  x: number; y: number; z: number; /** 0 is +x. */ facing: number; speed: number;
  lamp: boolean; /** 0 day, 1 night. */ night: number; /** The nearest lit ground, off the lit paths after dark. */ way: { x: number; z: number } | null;
  afloat: boolean;
}
/** `ground` is the drawn height at (x, z), `wet` whether water covers it. `light` puts the lamp's light in the world. */
export function toolsView(parent: THREE.Object3D, ground: (x: number, z: number) => number, wet: (x: number, z: number) => boolean, light: (l: THREE.Light, to: THREE.Object3D) => void) {
  let hand: (ReturnType<typeof handLamp> & { light: THREE.PointLight }) | null = null, boat: { root: THREE.Group; paddle: THREE.Object3D; seat: Seat } | null = null, marks: THREE.InstancedMesh | null = null;
  let laid: Mark[] = [], laidAt = { x: NaN, z: NaN }, to = { x: NaN, z: NaN }, ink = 0, shown = 0, t = 0, stroke = 0, again = 0;
  const turn = new Eased(), m = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), v = new THREE.Vector3(), one = new THREE.Vector3(1, 1, 1), col = new THREE.Color();

  function drawMarks(s: ToolsNow, on: number, dt: number) {
    shown = 0;
    if (!marks) return;
    if (s.way && on > 0.01) {
      // laid again once you have walked on, or the nearest light is another one: then they come up out of the dark afresh
      const swung = !(Math.hypot(s.way.x - to.x, s.way.z - to.z) < 7);
      if (swung || t > again || !(Math.hypot(s.x - laidAt.x, s.z - laidAt.z) < 6)) {
        again = t + 1; // and once a second: finer ground may have come in under them
        if (swung) { to = { ...s.way }; ink = 0; }
        laidAt = { x: s.x, z: s.z }; laid = marksTo(s, to).filter((p) => !wet(p.x, p.z)).slice(0, MARKS);
        laid.forEach((p, i) => {
          const c = Math.cos(p.yaw) * 0.4, n = Math.sin(p.yaw) * 0.4, pitch = Math.atan2(ground(p.x + c, p.z + n) - ground(p.x - c, p.z - n), 0.8);
          // clear of the bumps under any of it
          let y = ground(p.x, p.z);
          for (const f of [-1, 0, 1]) for (const r of [-0.9, 0.9]) y = Math.max(y, ground(p.x + c * f - n * r, p.z + n * f + c * r) - f * 0.4 * Math.tan(pitch));
          marks!.setMatrixAt(i, m.compose(v.set(p.x, y + 0.07, p.z), q.setFromEuler(e.set(0, -p.yaw, pitch, "YXZ")), one));
        });
        marks.instanceMatrix.needsUpdate = true;
      }
      ink = Math.min(1, ink + dt * 1.6);
      laid.forEach((p, i) => {
        const near = clamp(1.25 * (1 - Math.hypot(p.x - s.x, p.z - s.z) / LAMP_R), 0, 1), run = 0.75 + 0.25 * Math.sin(t * 3 + i * 0.9); // a slow run of light toward the path
        if (near > 0.05) shown++;
        marks!.setColorAt(i, col.setHex(WARM).multiplyScalar(near * run * ink * on));
      });
      if (marks.instanceColor) marks.instanceColor.needsUpdate = true;
    } else { to.x = laidAt.x = NaN; ink = 0; }
    marks.count = shown ? laid.length : 0; marks.visible = shown > 0;
  }

  return {
    update(dt: number, s: ToolsNow) {
      t += dt;
      const on = s.lamp ? clamp((s.night - 0.25) / 0.35, 0, 1) : 0;
      if (s.lamp && !hand) {
        // made once and kept lit at nothing by day: adding a light makes every material here compile again
        const glow = new THREE.PointLight(WARM, 0, 26, 1.2);
        hand = { ...handLamp(), light: glow };
        hand.group.add(built((k) => { for (const y of [-0.15, 0.15]) k.tube(0.1, 0.12, 0.04, 0x4a3a20, [0, y, 0]); for (const a of [0, 1, 2]) k.limb([Math.cos(a * 2.1) * 0.1, -0.15, Math.sin(a * 2.1) * 0.1], [Math.cos(a * 2.1) * 0.1, 0.15, Math.sin(a * 2.1) * 0.1], 0.009, 0x4a3a20); k.ring(0.08, 0.01, 0x4a3a20, [0, 0.24, 0]); }));
        parent.add(hand.group); light(glow, parent);
        marks = new THREE.InstancedMesh(mark(), new THREE.MeshBasicMaterial({ transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, fog: false, toneMapped: false, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }), MARKS);
        marks.frustumCulled = false; parent.add(marks);
      }
      if (dt > 0) turn.to(turn.x + wrap(s.facing - turn.x), 7, dt);
      const fx = Math.cos(turn.x), fz = Math.sin(turn.x), sway = Math.sin(t * 2.2) * 0.03;
      if (hand) {
        // in the hand without the Book; on the bow in the canoe
        const [f, side, up] = s.afloat ? [2.1, 0, RIM + 0.42] : [0.28, -0.42, 1.02];
        hand.group.visible = on > 0.01;
        hand.group.position.set(s.x + fx * f - fz * side, s.y + up + sway, s.z + fz * f + fx * side);
        hand.dim(on);
        // ahead of you and over your head, so it is the ground it lights: you stay a shadow
        hand.light.position.set(s.x + fx * (f + 2) - fz * side, s.y + 3.6, s.z + fz * (f + 2) + fx * side);
        hand.light.intensity = 36 * on * (0.95 + 0.05 * Math.sin(t * 9) * Math.sin(t * 3.7));
      }
      drawMarks(s, on, dt);
      if (s.afloat && !boat) {
        const root = new THREE.Group(), hull = built((k) => eveningProp(k, "canoe")), paddle = new THREE.Group();
        hull.rotation.z = Math.PI; // the portage's canoe, the right way up
        const blade = built((k) => { k.limb([0, -0.45, 0], [0, 0.6, 0], 0.022, 0x9a7448); k.box(0.17, 0.46, 0.03, 0xc8a878, [0, -0.66, 0]); k.box(0.16, 0.04, 0.05, 0x9a7448, [0, GRIP, 0]); });
        // boards to kneel on, a crook on the bow for the lamp, and the Book put down where you can see it
        const inside = built((k) => {
          for (let i = -8; i <= 8; i++) { const t = i / 10, w = (Math.pow(1 - t * t, 0.6) * 0.44 + 0.03) * Math.sqrt(1 - Math.pow(BOARDS / (0.34 + t * t * 0.12), 2)); k.box(w * 1.66, 0.03, 0.235, i % 2 ? 0xb08a58 : 0x9c7848, [0, -BOARDS, t * 2.5]); }
          k.limb([0, 0, 2.38], [0, 0.6, 2.3], 0.018, 0x4a3a20); k.limb([0, 0.6, 2.3], [0, 0.66, 2.1], 0.018, 0x4a3a20);
          k.box(0.24, 0.02, 0.3, 0x3a1410, [0.02, -0.21, 0.85], [0, 0.3, 0]); k.box(0.22, 0.05, 0.28, 0xe8d8b0, [0.02, -0.18, 0.85], [0, 0.3, 0]); k.box(0.24, 0.02, 0.3, 0x3a1410, [0.02, -0.145, 0.85], [0, 0.3, 0]);
        });
        hull.castShadow = true; paddle.add(blade); root.add(hull, inside, paddle); parent.add(root);
        boat = { root, paddle, seat: { boat: root, low: new THREE.Vector3(), top: new THREE.Vector3(), reach: 0 } };
      }
      if (!boat) return;
      boat.root.visible = s.afloat;
      if (!s.afloat) return;
      stroke += dt * (s.speed > 0.1 ? 2.4 + s.speed * 0.35 : 0);
      boat.root.position.set(s.x, s.y + RIM + sway * 0.6, s.z);
      boat.root.rotation.set(0, Math.PI / 2 - turn.x, Math.sin(t * 1.7) * 0.02 + Math.sin(stroke) * 0.03, "YXZ");
      // dug in ahead, drawn back, lifted clear and forward again: the hands go round, and the paddle lies between them
      const { low, top } = boat.seat, reach = (boat.seat.reach = Math.cos(stroke)), up = Math.max(0, -Math.sin(stroke));
      low.set(0.5 + up * 0.05, 0.1 + up * 0.18, 0.34 + reach * 0.16); top.set(0.18 - up * 0.06, 0.5 + up * 0.04, 0.4 + reach * 0.06);
      v.subVectors(top, low).normalize(); // up the shaft
      const wide = new THREE.Vector3(0, 0, 1).addScaledVector(v, -v.z).normalize();
      boat.paddle.quaternion.setFromRotationMatrix(m.makeBasis(new THREE.Vector3().crossVectors(v, wide), v, wide));
      boat.paddle.position.copy(top).addScaledVector(v, -GRIP);
      boat.root.updateWorldMatrix(true, true);
    },
    /** Where you kneel, while you are in the canoe. */
    seat: () => (boat?.root.visible ? boat.seat : null),
    /** Marks lit now, whether the lamp is, and whether you are in the canoe. */
    state: () => ({ lit: !!hand?.group.visible, marks: shown, afloat: !!boat?.root.visible }),
  };
}
