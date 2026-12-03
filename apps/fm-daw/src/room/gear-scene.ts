// The sesh's gear drawn in three.js, for both pages that have it: the gear room (/studio.html, main.ts) and the gear wall
// in every studio (/jam.html, ../studio/gear-wall.ts). One group in the gear room's own frame holds the rack, the pedal
// wall, every box where it stands now (or in someone's hands), the cables sagging between their jacks, and what tells
// you what a click will do: a ghost where the box you carry would land, and the jacks a cable in your hand can go into.
import * as THREE from "three";
import { type Aim, type Room, type Vec3, gearOf, hand, handAt, heldId, item, jackAt, knobValue, landingPose, openJacks, placedNow, sag, theirLeads } from "./room.ts";
import { type GearModel, caseModel, gearModel, pedalWallModel, rackModel, turnKnob } from "./models.ts";

/** Dots in the lesson guide's cable path. */
const DOTS = 28;
const cableMat = new THREE.MeshStandardMaterial({ color: 0x161616, roughness: 0.6 });
const ghostMat = new THREE.MeshBasicMaterial({ color: 0xffb46b, transparent: true, opacity: 0.22, depthWrite: false });
const ghostEdge = new THREE.LineBasicMaterial({ color: 0xffb46b, transparent: true, opacity: 0.9 });
const pickEdge = new THREE.LineBasicMaterial({ color: 0xffb46b, depthTest: false, transparent: true });

export class GearScene {
  /** Everything here, in the gear room's frame: the page stands it where the gear is (the gear room's middle, or a studio's gear wall). */
  readonly group = new THREE.Group();
  /** Each box's model, by id (the gear room's glow reads its tubes and cones). */
  readonly models = new Map<string, GearModel>();
  private cables = new Map<string, { mesh: THREE.Mesh; ends: string }>();
  private lit = new Set<THREE.Mesh>();
  private ghost: { gear: string; box: THREE.Group } | null = null;
  /** The setup lesson's marker over the gear its next step is about: a small cone pointing down, bobbing. */
  private marker = markerModel();
  /** Where the marker points now (null: hidden), for the harness. */
  marked: Vec3 | null = null;
  /** The outline and name tag over the box you look at (any box you can pick up), and which one it is, for the harness. */
  private pick: { id: string; gear: string; edge: THREE.LineSegments; tag: THREE.Sprite | null } | null = null;
  picked: string | null = null;
  /** The lesson guide on the marked gear: a light over it, and for a cable step a dashed line from the jack the cable
   *  starts at to where it goes, as a row of dots that shows through whatever is in the way. */
  private spot = new THREE.PointLight(0xbffff4, 2.5, 1.6, 1.5);
  private path = new THREE.InstancedMesh(new THREE.SphereGeometry(0.009, 8, 6), new THREE.MeshBasicMaterial({ color: 0x2dd4bf, depthTest: false, transparent: true, opacity: 0.95 }), DOTS);
  private pathKey = "";

  constructor() {
    this.spot.intensity = 0; // dark rather than hidden: a light coming and going rebuilds every material
    this.path.visible = false;
    this.path.renderOrder = 10;
    this.path.frustumCulled = false; // its dots are set far from where its one sphere sits
    this.group.add(rackModel(), pedalWallModel(), caseModel(), this.marker, this.spot, this.path);
  }

  /** Point the lesson's marker at `at` (the gear room's frame), or hide it; `t` in seconds bobs it. `from`: a cable
   *  step's other end, drawn to `at` as an arc of dots. */
  mark(at: Vec3 | null, t: number, from: Vec3 | null = null) {
    this.marked = at;
    this.marker.visible = !!at;
    this.spot.intensity = at ? 2.5 : 0;
    this.path.visible = !!at && !!from;
    if (!at) return;
    this.spot.position.set(at[0], at[1] + 0.25, at[2]);
    if (from) this.arc(from, at);
    this.marker.position.set(at[0], at[1] + 0.02 + 0.015 * Math.sin(t * 4), at[2]);
    this.marker.rotation.y = t * 1.5;
  }

  private arc(a: Vec3, b: Vec3) {
    const key = [...a, ...b].map((v) => v.toFixed(3)).join();
    if (key === this.pathKey) return;
    this.pathKey = key;
    const lift = 0.12 + 0.15 * Math.hypot(b[0] - a[0], b[2] - a[2]), m = new THREE.Matrix4();
    for (let i = 0; i < DOTS; i++) {
      const k = (i + 0.5) / DOTS;
      this.path.setMatrixAt(i, m.makeTranslation(a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k + Math.sin(Math.PI * k) * lift, a[2] + (b[2] - a[2]) * k));
    }
    this.path.instanceMatrix.needsUpdate = true;
  }

  /** Draw the room's patch as it is now, and light what `aim` points at. */
  sync(room: Room, aim: Aim | null) {
    this.boxes(room);
    this.wires(room);
    this.light(room, aim);
    this.outline(room, aim);
    this.shadow(room);
  }

  private boxes(room: Room) {
    const ids = new Set(room.studio.patch.placed.map((p) => p.id));
    for (const [id, m] of this.models) if (!ids.has(id)) { this.group.remove(m.group); this.models.delete(id); }
    for (const p of room.studio.patch.placed) {
      const g = gearOf(p);
      if (!g) continue;
      let m = this.models.get(p.id);
      if (!m) { m = gearModel(g); this.models.set(p.id, m); this.group.add(m.group); }
      const now = placedNow(room, p);
      m.group.position.set(now.at[0], now.at[1], now.at[2]);
      m.group.rotation.y = now.turn;
      for (const k of g.knobs) { const km = m.knobs.get(k.name); if (km) turnKnob(km, knobValue(room.studio.patch, p.id, k)); }
    }
  }

  /** Cables: a tube along the sagging curve, rebuilt only when an end moves. */
  private wires(room: Room) {
    const seen = new Set<string>();
    const draw = (key: string, a: number[] | null, b: number[] | null) => {
      if (!a || !b) return;
      seen.add(key);
      const ends = [...a, ...b].map((v) => v.toFixed(3)).join(","), had = this.cables.get(key);
      if (had?.ends === ends) return;
      if (had) { this.group.remove(had.mesh); had.mesh.geometry.dispose(); }
      const pts = sag([a[0], a[1], a[2]], [b[0], b[1], b[2]]).map((p) => new THREE.Vector3(...p));
      const mesh = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 40, 0.0045, 6), cableMat);
      this.group.add(mesh);
      this.cables.set(key, { mesh, ends });
    };
    for (const c of room.studio.patch.cables) draw(c.from.join(":") + ">" + c.to.join(":"), jackAt(room, c.from), jackAt(room, c.to));
    const h = hand(room);
    if (h && "lead" in h) draw("hand", jackAt(room, h.lead), handAt(room));
    for (const l of theirLeads(room)) draw(`hand-${l.peer}`, jackAt(room, l.from), l.hand);
    for (const [k, c] of this.cables) if (!seen.has(k)) { this.group.remove(c.mesh); c.mesh.geometry.dispose(); this.cables.delete(k); }
  }

  /** The jack you look at glows hot; with a cable in your hand, every jack it can go into glows softly. */
  private light(room: Room, aim: Aim | null) {
    const want = new Map<THREE.Mesh, number>();
    for (const [id, jack] of openJacks(room)) { const ring = this.models.get(id)?.jacks.get(jack); if (ring) want.set(ring, 0.55); }
    if (aim?.t === "jack") { const ring = this.models.get(aim.end[0])?.jacks.get(aim.end[1]); if (ring) want.set(ring, 1.4); }
    for (const ring of this.lit) if (!want.has(ring)) glow(ring, 0);
    for (const [ring, v] of want) glow(ring, v);
    this.lit = new Set(want.keys());
  }

  /** An outline round the box you look at (or at one of its knobs or jacks) and its name over it: built when the aim moves to another box, moved with it,
   * nothing while you hold something. */
  private outline(room: Room, aim: Aim | null) {
    const id = !aim || heldId(room) ? null : aim.t === "jack" ? aim.end[0] : aim.id, p = id ? item(room, id) : undefined, g = p && gearOf(p), m = id ? this.models.get(id) : undefined;
    if (!id || !p || !g || !m) { if (this.pick) { this.pick.edge.visible = false; if (this.pick.tag) this.pick.tag.visible = false; } this.picked = null; return; }
    if (this.pick?.id !== id || this.pick.gear !== g.id) {
      if (this.pick) { this.group.remove(this.pick.edge, ...(this.pick.tag ? [this.pick.tag] : [])); this.pick.edge.geometry.dispose(); this.pick.tag?.material.map?.dispose(); this.pick.tag?.material.dispose(); }
      const [w, h, d] = g.size, pad = 0.012, geo = new THREE.EdgesGeometry(new THREE.BoxGeometry(w + pad, h + pad, d + pad).translate(0, h / 2, 0));
      const edge = new THREE.LineSegments(geo, pickEdge), tag = nameTag(g.name);
      edge.renderOrder = 9;
      if (tag) tag.position.set(0, h + 0.06, 0);
      this.group.add(edge, ...(tag ? [tag] : []));
      this.pick = { id, gear: g.id, edge, tag };
    }
    const at = m.group.position;
    this.pick.edge.visible = true;
    this.pick.edge.position.copy(at);
    this.pick.edge.rotation.y = m.group.rotation.y;
    if (this.pick.tag) { this.pick.tag.visible = true; this.pick.tag.position.set(at.x, at.y + g.size[1] + 0.06, at.z); }
    this.picked = id;
  }

  /** A see-through box where the one you carry would land: on the floor, a shelf, or the top of another box. */
  private shadow(room: Room) {
    const id = heldId(room), p = id ? item(room, id) : undefined, g = p && gearOf(p), to = landingPose(room);
    if (!p || !g || !to) { if (this.ghost) this.ghost.box.visible = false; return; }
    if (this.ghost?.gear !== g.id) {
      if (this.ghost) this.group.remove(this.ghost.box);
      const [w, h, d] = g.size, geo = new THREE.BoxGeometry(w, h, d), box = new THREE.Group();
      const body = new THREE.Mesh(geo, ghostMat), edge = new THREE.LineSegments(new THREE.EdgesGeometry(geo), ghostEdge);
      body.position.y = edge.position.y = h / 2;
      box.add(body, edge);
      this.group.add(box);
      this.ghost = { gear: g.id, box };
    }
    this.ghost.box.visible = true;
    this.ghost.box.position.set(to.at[0], to.at[1] + 0.002, to.at[2]);
    this.ghost.box.rotation.y = to.turn;
  }
}

/** A warm cone, tip down at its origin, drawn over everything so a jack behind a cable still shows it. */
function markerModel(): THREE.Group {
  const mat = new THREE.MeshBasicMaterial({ color: 0xffb46b, depthTest: false, transparent: true, opacity: 0.95 });
  const cone = new THREE.Mesh(new THREE.ConeGeometry(0.04, 0.1, 12), mat);
  cone.rotation.x = Math.PI;
  cone.position.y = 0.05;
  cone.renderOrder = 10;
  const g = new THREE.Group();
  g.add(cone);
  g.visible = false;
  return g;
}

/** A box's name on a dark pill, always facing you, drawn over the room (none without a DOM). */
function nameTag(name: string): THREE.Sprite | null {
  if (typeof document === "undefined") return null;
  const c = document.createElement("canvas"), x = c.getContext("2d");
  if (!x) return null;
  const font = "600 40px 'Exo 2', sans-serif";
  x.font = font;
  c.width = Math.ceil(x.measureText(name).width) + 48; c.height = 64;
  x.font = font;
  x.fillStyle = "rgba(20,21,24,0.85)"; x.beginPath(); x.roundRect(0, 0, c.width, 64, 32); x.fill();
  x.fillStyle = "#ffd9b0"; x.textAlign = "center"; x.textBaseline = "middle"; x.fillText(name, c.width / 2, 34);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: t, depthTest: false, transparent: true }));
  s.scale.set(0.05 * (c.width / 64), 0.05, 1);
  s.renderOrder = 10;
  return s;
}

function glow(ring: THREE.Mesh, v: number) {
  if (ring.material instanceof THREE.MeshStandardMaterial) ring.material.emissiveIntensity = v;
}
