// The faction people on the open ground (posts.ts), drawn: the towns' own people (people.ts) in each faction's clothes.
// The Office wears a grey suit and a dark tie, the Institute a white coat, the Lamplighters a brown coat with a small
// amber lamp in hand. Someone a quest step waits with has a diamond bobbing over their head; a beaten post, resting,
// has none and stands bent. Far off (NEAR_R) each is a plain body and head in their coat's colour, from one pool.
// Within TAG_R metres each has a name tag over them, as the wild ones do: who they are, and of which faction. A tag's
// markup is written when its words change, not every frame.
// The believers round their camp fires (believers.ts `campers`) are drawn the same way, in their own looks: the
// Hatters in tin-foil hats, the Porchlight Vigil in moth-wing capes and dark glasses, the Backwards Lodge with mirrors
// on headbands (sitting with their backs to the fire), the Blurry Society in smeared goggles with a camera at the chest,
// the Frog Watch in green waders with a torch in hand, the Antler Choir in antlered cowboy hats, the Thirteen Counters
// with thirteen beads round the neck and a jar of beans, the Howl-Back Club in earmuffs with a tin cup at the mouth.
import * as THREE from "three";
import type { FactionId } from "../factions/model.ts";
import type { Spot } from "./posts.ts";
import type { BelieverId } from "../believers.ts";
import type { LadderWear } from "../ladder.ts";
import { esc } from "@rustybuns/util";
import { icon } from "../icons.ts";
import { folkSoon, type Folk } from "./people.ts";
import { hash } from "./poi.ts";

/** Whose clothes a figure wears: a faction's, a believers' group's, or a leader's on the rival ladder. */
export type Wear = FactionId | BelieverId | LadderWear;

export interface Figure extends Spot {
  id: string; faction: Wear; /** How high it stands, where that is not the open ground (down a cave). */ y?: number; /** Which way it faces (its front is +z); else its own way, from its id. */ yaw?: number; /** A quest step waits here. */ quest?: boolean; /** A beaten post, resting. */ resting?: boolean;
  /** The tag's two lines: who ("Agent Pell"), and of what ("The Office · Form 9-C"). */ name?: string; sub?: string;
}

/** Which way a figure faces: the way it was given, else its own, the same every time. */
export const facing = (f: Pick<Figure, "id" | "yaw">) => {
  if (f.yaw !== undefined) return f.yaw;
  let h = 7; for (let i = 0; i < f.id.length; i++) h = (h * 31 + f.id.charCodeAt(i)) >>> 0;
  return ((h % 360) / 180) * Math.PI;
};
/** Metres: closer than this, a figure's name tag shows. */
export const TAG_R = 40;
/** The colour each faction's coat is, for its tag's border and its pin on the map. */
export const COAT_CSS: Record<Wear, string> = {
  office: "#7d828c", institute: "#e9ecee", lamplighters: "#b07a44",
  hatters: "#c9ccd1", porchlight: "#b8a888", backwards: "#c7d4dc", blurry: "#7d93a3",
  frogwatch: "#6f9a4a", antlers: "#c49a6a", counters: "#a8846a", howlback: "#b06a6a",
  hellos: "#e88a3a",
  opinion: "#4a7ab0", trade: "#a8603a", deepcut: "#e0a020", underkin: "#8aa06a",
};

/** The most figures drawn at once: three factions' posts in a region, their quest people and a camp's believers. */
const MAX = 36;
const COAT: Record<Wear, number> = {
  office: 0x7d828c, institute: 0xe9ecee, lamplighters: 0x8a5a2e,
  hatters: 0x5b6b4a, porchlight: 0x4a4038, backwards: 0x7a3e30, blurry: 0x3d5566,
  frogwatch: 0x5a6a58, antlers: 0x8a5a3a, counters: 0x4a5a48, howlback: 0x6a3a3a,
  hellos: 0x2f6a7a,
  opinion: 0x2c4a7a, trade: 0x8a4a34, deepcut: 0xc8901c, underkin: 0x5a6a4a,
};
const SKIN = 0xc89a78, TIE = 0x22252b;
/** Metres: nearer than this someone is a whole person; farther, a body and a head. */
const NEAR_R = 55;
/** Different people under the clothes: few, for each one's body takes a moment to make the first time. */
const FACES = 6;
/** How much of its colour a resting figure keeps. */
const DIM = 0.5;

interface Slot { group: THREE.Group; body: THREE.Mesh; head: THREE.Mesh; mark: THREE.Mesh; tag: HTMLElement; words: string }

/** `tags` is the element the name tags go in (the world's HUD); `camera` the one that draws the world. */
export function rivalsView(scene: THREE.Scene, groundY: (x: number, z: number) => number, camera?: THREE.Camera, tags?: HTMLElement): { update(figures: readonly Figure[], clock: number, me?: Spot): void; hide(): void } {
  const at = new THREE.Vector3();
  const group = new THREE.Group();
  group.name = "rivals";
  group.visible = false;
  scene.add(group);

  // shared by every figure: about 1.8 m from the feet to the top of the head
  const bodyGeo = new THREE.CapsuleGeometry(0.27, 0.95, 4, 10), headGeo = new THREE.SphereGeometry(0.18, 12, 10);
  const tieGeo = new THREE.BoxGeometry(0.07, 0.42, 0.03), tailsGeo = new THREE.CylinderGeometry(0.17, 0.27, 0.66, 16, 1, true, 0.3, Math.PI * 2 - 0.6).scale(1, 1, 0.92).translate(0, -0.33, 0), markGeo = new THREE.OctahedronGeometry(0.16);
  const cloth = (color: number, dim: boolean) => new THREE.MeshStandardMaterial({ color: new THREE.Color(color).multiplyScalar(dim ? DIM : 1), roughness: 0.8 });
  const coats = new Map<string, THREE.Material>(), marks = new Map<Wear, THREE.Material>();
  const coat = (f: Wear, dim: boolean) => { const key = `${f}:${dim}`; let m = coats.get(key); if (!m) coats.set(key, (m = cloth(COAT[f], dim))); return m; };
  const mark = (f: Wear) => { let m = marks.get(f); if (!m) marks.set(f, (m = new THREE.MeshBasicMaterial({ color: COAT[f] }))); return m; };
  const skin = [cloth(SKIN, false), cloth(SKIN, true)] as const;
  const tieMat = cloth(TIE, false);
  const coatMats = new Map<Wear, THREE.Material>(), coatMat = (f: Wear) => { let c = coatMats.get(f); if (!c) coatMats.set(f, (c = new THREE.MeshStandardMaterial({ color: COAT[f], roughness: 0.85, side: THREE.DoubleSide }))); return c; };
  // the believers' kit, shared too
  const hatGeo = new THREE.ConeGeometry(0.2, 0.42, 7), wingGeo = new THREE.CircleGeometry(0.55, 14, 0, Math.PI);
  const shadesGeo = new THREE.BoxGeometry(0.3, 0.07, 0.05), mirrorGeo = new THREE.CircleGeometry(0.075, 14);
  const gogglesGeo = new THREE.BoxGeometry(0.32, 0.11, 0.08), camGeo = new THREE.BoxGeometry(0.2, 0.13, 0.1);
  const foilMat = new THREE.MeshStandardMaterial({ color: 0xd8dce2, metalness: 0.9, roughness: 0.3, flatShading: true });
  const wingMat = new THREE.MeshStandardMaterial({ color: 0x9c8f78, roughness: 0.95, side: THREE.DoubleSide });
  const darkMat = new THREE.MeshStandardMaterial({ color: 0x141518, roughness: 0.25 });
  const mirrorMat = new THREE.MeshStandardMaterial({ color: 0xe6eef2, metalness: 1, roughness: 0.05, side: THREE.DoubleSide });
  const smearMat = new THREE.MeshStandardMaterial({ color: 0x8c9a86, roughness: 0.9, transparent: true, opacity: 0.75 });
  const rodGeo = new THREE.CylinderGeometry(0.035, 0.03, 0.22, 8);
  const tipGeo = new THREE.SphereGeometry(0.045, 8, 6), brimGeo = new THREE.CylinderGeometry(0.32, 0.32, 0.025, 14);
  const crownGeo = new THREE.CylinderGeometry(0.13, 0.16, 0.16, 10), antlerGeo = new THREE.ConeGeometry(0.025, 0.2, 5);
  const beadGeo = new THREE.SphereGeometry(0.04, 8, 6), jarGeo = new THREE.CylinderGeometry(0.07, 0.07, 0.15, 10);
  const muffGeo = new THREE.SphereGeometry(0.08, 10, 8), bandGeo = new THREE.TorusGeometry(0.19, 0.015, 6, 12, Math.PI);
  const cupGeo = new THREE.CylinderGeometry(0.05, 0.04, 0.1, 10);
  const beltGeo = new THREE.TorusGeometry(0.36, 0.1, 10, 24), bandsGeo = new THREE.TorusGeometry(0.36, 0.107, 10, 4, 0.4), hornGeo = new THREE.CylinderGeometry(0.13, 0.035, 0.34, 14, 1, true).rotateX(Math.PI / 2);
  const beltMat = new THREE.MeshStandardMaterial({ color: 0xf0702a, roughness: 0.6 }), whiteMat = new THREE.MeshStandardMaterial({ color: 0xf4f0e6, roughness: 0.6 });
  const glowMat = new THREE.MeshBasicMaterial({ color: 0xfff2c4 });
  const feltMat = new THREE.MeshStandardMaterial({ color: 0xb08a5a, roughness: 0.95 });
  const hornMat = new THREE.MeshStandardMaterial({ color: 0xe8dcc0, roughness: 0.7 });
  const beadMat = new THREE.MeshStandardMaterial({ color: 0xd8a040, roughness: 0.35 });
  const glassMat = new THREE.MeshStandardMaterial({ color: 0xc8dcd0, roughness: 0.1, transparent: true, opacity: 0.55 });
  const fluffMat = new THREE.MeshStandardMaterial({ color: 0xe8b0b8, roughness: 1 });
  const tinMat = new THREE.MeshStandardMaterial({ color: 0xa8acb0, metalness: 0.8, roughness: 0.4 });
  /** Hangs what group `f` wears on a person: on the head (where it is measured from the head's middle), in the hands, or round the body. */
  function wear(f: Wear, p: Folk) {
    const b = p.bones, onHead = new THREE.Group();
    // the kit was cut for a head 0.18 m round; theirs is 0.11, a little back from the bone
    onHead.position.set(0, 0.09, 0.012); onHead.scale.setScalar(0.64); b.head.add(onHead);
    const put = (to: THREE.Object3D, o: THREE.Object3D, x: number, y: number, z: number) => { o.position.set(x, y, z); to.add(o); return o; };
    const m = (g: THREE.BufferGeometry, mat: THREE.Material) => new THREE.Mesh(g, mat);
    // a coat has tails: long on the Institute and the Lamplighters, short on a suit
    const tails = f === "office" ? 0.42 : f === "institute" || f === "lamplighters" ? 1 : 0;
    if (tails) put(b.hips, m(tailsGeo, coatMat(f)), 0, 0.1, 0).scale.y = tails;
    if (f === "office") put(b.chest, m(tieGeo, tieMat), 0, 0.02, 0.135);
    else if (f === "hatters") put(onHead, m(hatGeo, foilMat), 0, 0.27, -0.02).rotation.z = 0.12;
    else if (f === "porchlight") {
      put(onHead, m(shadesGeo, darkMat), 0, 0.03, 0.17);
      // two moth wings hung from the shoulders down the back, spread a little
      for (const side of [-1, 1]) put(b.chest, m(wingGeo, wingMat), side * 0.04, 0.05, -0.17).rotation.set(0, side * 0.35, side * -Math.PI / 2);
    } else if (f === "backwards") put(onHead, m(mirrorGeo, mirrorMat), 0, 0.12, 0.19);
    else if (f === "blurry") { put(onHead, m(gogglesGeo, smearMat), 0, 0.03, 0.16); put(b.chest, m(camGeo, darkMat), 0, -0.02, 0.18); }
    else if (f === "frogwatch") {
      const torch = new THREE.Group(), rod = m(rodGeo, darkMat);
      rod.rotation.x = Math.PI / 2; put(torch, m(tipGeo, glowMat), 0, 0, 0.12); torch.add(rod);
      put(b.handR, torch, 0, -0.09, 0.07);
    } else if (f === "antlers") {
      // a cowboy hat with two little antlers
      put(onHead, m(brimGeo, feltMat), 0, 0.12, 0); put(onHead, m(crownGeo, feltMat), 0, 0.2, 0);
      for (const side of [-1, 1]) put(onHead, m(antlerGeo, hornMat), side * 0.12, 0.34, 0).rotation.z = side * -0.5;
    } else if (f === "counters") {
      // thirteen beads round the neck, sagging at the front, and a jar of beans in hand
      for (let i = 0; i < 13; i++) { const a = (i / 13) * Math.PI * 2; put(b.chest, m(beadGeo, beadMat), Math.sin(a) * 0.12, 0.22 - 0.07 * Math.max(0, Math.cos(a)), 0.015 + Math.cos(a) * 0.125).scale.setScalar(0.6); }
      put(b.handL, m(jarGeo, glassMat), 0, -0.1, 0.07);
    } else if (f === "howlback") {
      for (const side of [-1, 1]) put(onHead, m(muffGeo, fluffMat), side * 0.17, 0, 0);
      put(onHead, m(bandGeo, fluffMat), 0, 0, 0); put(b.handR, m(cupGeo, tinMat), 0, -0.1, 0.05);
    } else if (f === "opinion") {
      // a captain's cap, off the peg
      put(onHead, m(brimGeo, darkMat), 0, 0.12, 0.03).scale.setScalar(0.72); put(onHead, m(crownGeo, whiteMat), 0, 0.19, 0).scale.set(1.25, 0.8, 1.25);
    } else if (f === "deepcut") {
      // a hard hat with its lamp lit
      put(onHead, m(brimGeo, beltMat), 0, 0.12, 0).scale.setScalar(0.8); put(onHead, m(headGeo, beltMat), 0, 0.12, 0).scale.set(1.12, 0.9, 1.12);
      put(onHead, m(tipGeo, glowMat), 0, 0.2, 0.19);
    } else if (f === "underkin") {
      put(onHead, m(gogglesGeo, darkMat), 0, 0.03, 0.16); put(b.handR, m(tipGeo, glowMat), 0, -0.1, 0.05); // goggles for the daylight, and a candle end
    } else if (f === "hellos") {
      // an orange lifebelt with white bands round the middle, and a megaphone
      const belt = new THREE.Group(); belt.add(m(beltGeo, beltMat));
      for (let i = 0; i < 4; i++) { const w = m(bandsGeo, whiteMat); w.rotation.z = Math.PI / 4 + (i * Math.PI) / 2; belt.add(w); }
      belt.rotation.x = Math.PI / 2; belt.scale.setScalar(0.72); put(b.hips, belt, 0, 0.08, 0); put(b.handR, m(hornGeo, tinMat), 0, -0.1, 0.12);
    }
  }
  /** The whole people near you, by figure; one more is made at a time, so a camp of six never stalls a frame for six. */
  const near = new Map<string, Folk>(), eye = new THREE.Vector3();
  let last = 0, madeAt = -1;
  function person(f: Figure, clock: number): Folk | undefined {
    const key = `${f.faction}:${f.id}`, had = near.get(key);
    if (had || clock - madeAt < 0.05) return had;
    const p = folkSoon(f.faction, hash(f.id) % FACES, { coat: COAT[f.faction], lantern: f.faction === "lamplighters" && !f.resting }); // a resting Lamplighter's lamp is out
    if (!p) return undefined;
    madeAt = clock;
    wear(f.faction, p); group.add(p.root); near.set(key, p);
    return p;
  }

  const pool: Slot[] = [];
  const slot = (i: number): Slot => {
    const had = pool[i];
    if (had) return had;
    const g = new THREE.Group();
    const body = new THREE.Mesh(bodyGeo, coat("office", false)), head = new THREE.Mesh(headGeo, skin[0]);
    body.position.y = 0.78; head.position.y = 1.63;
    body.castShadow = head.castShadow = true;
    const mk = new THREE.Mesh(markGeo, mark("office"));
    mk.scale.set(1, 1.5, 1);
    g.add(body, head, mk);
    group.add(g);
    const tag = document.createElement("div");
    tag.className = "tag t-rival"; tag.hidden = true;
    tags?.append(tag);
    return (pool[i] = { group: g, body, head, mark: mk, tag, words: "" });
  };

  function drawTag(s: Slot, f: Figure, me: Spot | undefined) {
    const near = !!camera && !!f.name && !!me && Math.hypot(f.x - me.x, f.z - me.z) < TAG_R;
    if (near) at.set(f.x, s.group.position.y + (f.quest ? 2.7 : 2.1), f.z).project(camera!);
    const show = near && at.z < 1 && Math.abs(at.x) <= 1 && Math.abs(at.y) <= 1;
    if (s.tag.hidden === show) s.tag.hidden = !show;
    if (!show) return;
    const words = `${f.name}|${f.sub ?? ""}|${f.quest ? 1 : 0}|${f.resting ? 1 : 0}`;
    if (s.words !== words) {
      s.words = words;
      s.tag.style.setProperty("--tier", COAT_CSS[f.faction]);
      s.tag.innerHTML = `<b>${f.quest ? icon("sparkle") : ""}${esc(f.name!)}</b>${f.sub ? `<small>${esc(f.sub)}${f.resting ? " · resting" : ""}</small>` : ""}`;
    }
    s.tag.style.left = `${((at.x + 1) / 2) * innerWidth}px`; s.tag.style.top = `${((1 - at.y) / 2) * innerHeight}px`;
  }

  return {
    update(figures, clock, me) {
      group.visible = true;
      const dt = Math.min(0.1, Math.max(0, clock - last)), kept = new Set<string>();
      last = clock;
      if (camera) eye.setFromMatrixPosition(camera.matrixWorld);
      const shown = Math.min(figures.length, MAX);
      for (let i = 0; i < shown; i++) {
        const f = figures[i]!, s = slot(i), resting = !!f.resting, yaw = facing(f);
        s.group.visible = true;
        s.group.position.set(f.x, f.y ?? Math.max(0, groundY(f.x, f.z)), f.z);
        s.group.rotation.y = yaw;
        const off = camera ? eye.distanceTo(s.group.position) : Infinity, whole = off < NEAR_R ? person(f, clock) : undefined;
        s.body.visible = s.head.visible = !whole;
        if (whole) { kept.add(`${f.faction}:${f.id}`); whole.update(dt, { ...s.group.position, yaw, speed: 0, act: resting ? "mend" : "wait" }, off); }
        s.body.material = coat(f.faction, resting);
        s.head.material = skin[resting ? 1 : 0];
        s.mark.visible = !!f.quest && !resting;
        if (s.mark.visible) {
          s.mark.material = mark(f.faction);
          s.mark.position.y = 2.25 + Math.sin(clock * 2.4 + yaw) * 0.09;
          s.mark.rotation.y = clock * 1.2;
        }
        drawTag(s, f, me);
      }
      for (const [k, p] of near) if (!kept.has(k)) { p.dispose(); near.delete(k); }
      for (let i = shown; i < pool.length; i++) { pool[i]!.group.visible = false; pool[i]!.tag.hidden = true; }
    },
    hide() { group.visible = false; for (const s of pool) s.tag.hidden = true; },
  };
}
