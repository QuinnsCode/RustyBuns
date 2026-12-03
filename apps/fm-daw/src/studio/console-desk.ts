// The control room's console (#6878): a long analog-style desk that IS the room's mixer and QDAW. Our own design,
// seeded and procedural; no maker's name or logo anywhere. Built in the spot's frame (studio/main.ts `thing()`): the
// engineer sits at +z, the meter bridge stands at the back (-z), toward the glass.
//
// Two banks of channel strips either side of a centre section. The first strips are the desk's real channels, in the
// desk's order (desk-model.ts: a strip per track, then one per player): their fader caps sit where the faders are,
// mute and solo light as set, the knobs that map (gain at the top, the two sends, pan by the fader) point where they
// are, the scribble strip names the channel, and the meter on the bridge moves with that channel's sound. Strips
// past the real channel count are dark: grey caps, faders down, no name, no meter. The centre section has the two
// returns' faders (Space and aux 2), the master meters, the transport lamps, and a screen with QDAW's transport and
// timeline (the loop's tracks and notes, the playhead). Every repeated part (about 1,200 knobs, the faders, buttons
// and meters) is one instanced mesh, so the whole desk is a couple of dozen draw calls.
import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { mulberry32 } from "@rustybuns/util";
import type { Desk } from "../desk.ts";
import type { Note } from "../project.ts";

/** What the console shows, read a few times a second; `level` is a peak, 0 to 1 (full scale). */
export interface ConsoleFeed {
  desk: Desk;
  /** Each channel's level by channel id (missing: silent). */
  levels: (id: string) => number;
  /** The master's peaks, left and right. */
  master: () => [number, number];
  /** Read every time the screen draws (about 15 a second), so the playhead runs smooth. */
  transport: () => { playing: boolean; beat: number; bpm: number; loopBeats: number };
  lanes: { name: string; notes: readonly Note[]; mute: boolean }[];
}
export type Surface = (name: string, color?: string) => THREE.Material;

/** A strip's width, metres (a large-format desk's is about 4 cm). */
export const STRIP_W = 0.042;
/** How many knobs down each strip (about 14 on a 1.15 m deep desk). */
const knobRows = (deckLen: number) => Math.max(4, Math.floor((deckLen - 0.3) / 0.034));
/** A fader's travel, metres, and where its bottom sits from the deck's front edge. */
const TRAVEL = 0.1, FADER0 = 0.045;
/** The knob rows a channel's real values turn, counted from the fader up: pan, send 2, send 1 ... gain at the top. */
const ROW = { pan: 0, send2: 1, send1: 2 } as const;
const CAP_LIT = ["#c8c4b8", "#c8c4b8", "#3a6ab0", "#3a6ab0", "#3f8f5a", "#3f8f5a", "#c06a30", "#c06a30", "#c8c4b8", "#b8402e", "#d8a83a", "#c8c4b8"], CAP_DARK = "#232427";

/** dB on the meters: -48 at the foot, 0 at the top. */
const meterOf = (peak: number) => (peak <= 1e-5 ? 0 : Math.min(1, Math.max(0, (20 * Math.log10(peak) + 48) / 48)));

export interface ConsoleState {
  strips: number;
  lit: number;
  channels: { id: string; name: string; fader: number; mute: boolean; solo: boolean; meter: number }[];
  returns: { name: string; fader: number; mute: boolean }[];
  master: [number, number];
  screen: { playing: boolean; bar: number; beat: number; bpm: number; lanes: number };
}

/** The console, `w` wide and `d` deep, its armrest at `h`. `tick` it every frame with what to show. */
export function consoleDesk(w: number, d: number, h: number, seed: number, surface: Surface) {
  const g = new THREE.Group();
  const r = mulberry32(seed);
  const steel = surface("steel", "#2b2d31"), plate = surface("steel", "#62666d"), wood = surface("wood", "#4a2e1c"), pad = surface("tolex", "#1b1917");
  const box = (bw: number, bh: number, bd: number, m: THREE.Material, x: number, y: number, z: number, to: THREE.Object3D = g) => {
    const o = new THREE.Mesh(new THREE.BoxGeometry(bw, bh, bd), m);
    o.position.set(x, y, z); to.add(o); return o;
  };
  // ---- the frame: a steel tub on a plinth, wooden end cheeks, a padded armrest along the front ----
  const front = d / 2, bridgeD = 0.2, padD = 0.13, deckLen = d - bridgeD - padD;
  const slope = 0.2, deckY0 = h - 0.015, deckY1 = deckY0 + Math.sin(slope) * deckLen, bridgeH = 0.22;
  box(w - 0.1, 0.08, d * 0.8, surface("rubber", "#0e0e0f"), 0, 0.04, -d * 0.05);
  box(w - 0.06, h - 0.1, d * 0.86, steel, 0, 0.08 + (h - 0.18) / 2, -d * 0.04);
  box(w, 0.06, padD, pad, 0, h - 0.03, front - padD / 2);
  for (const s of [-1, 1]) {
    // each cheek follows the desk's profile: low at the armrest, up the slope, up to the bridge's top
    const shape = new THREE.Shape();
    shape.moveTo(front, 0.06); shape.lineTo(front, h); shape.lineTo(front - padD, deckY0 + 0.02);
    shape.lineTo(front - padD - Math.cos(slope) * deckLen, deckY1 + 0.02); shape.lineTo(-front + 0.02, deckY1 + bridgeH + 0.01);
    shape.lineTo(-front, deckY1 + bridgeH - 0.03); shape.lineTo(-front, 0.06); shape.lineTo(front, 0.06);
    const cheek = new THREE.Mesh(new THREE.ExtrudeGeometry(shape, { depth: 0.05, bevelEnabled: true, bevelSize: 0.006, bevelThickness: 0.006, bevelSegments: 2 }), wood);
    cheek.rotation.y = -Math.PI / 2; cheek.position.x = s * (w / 2) + (s < 0 ? 0.05 : 0);
    g.add(cheek);
  }
  // ---- the work surface: a sloped deck from the armrest up to the bridge ----
  const deck = new THREE.Group();
  deck.position.set(0, deckY0, front - padD); deck.rotation.x = slope; // rising away from the engineer
  g.add(deck);
  const inner = w - 0.12;
  box(inner, 0.03, deckLen, plate, 0, -0.015, -deckLen / 2, deck);
  // the banks and the centre: as many strips as fit either side of a centre section about a quarter of the desk
  const cw = Math.min(0.9, Math.max(0.5, w * 0.24)), bankW = (inner - cw) / 2, per = Math.max(1, Math.floor(bankW / STRIP_W)), n = per * 2;
  const stripX = (i: number) => (i < per ? -inner / 2 + (bankW - per * STRIP_W) / 2 + (i + 0.5) * STRIP_W : cw / 2 + (bankW - per * STRIP_W) / 2 + (i - per + 0.5) * STRIP_W);
  const rows = knobRows(deckLen), rowZ = (k: number) => -(0.28 + k * 0.034);
  // strip dividers: a hairline between every strip, two bank edges (one merged mesh)
  const lines: THREE.BufferGeometry[] = [];
  for (let i = 0; i <= n; i++) {
    const x = i === n ? stripX(n - 1) + STRIP_W / 2 : stripX(i) - STRIP_W / 2;
    lines.push(new THREE.BoxGeometry(0.0012, 0.0008, deckLen - 0.02).translate(x, 0.0004, -deckLen / 2));
  }
  const merged = mergeGeometries(lines);
  if (merged) deck.add(new THREE.Mesh(merged, surface("metal", "#5c6066")));
  // centre section: a darker panel
  box(cw - 0.02, 0.004, deckLen - 0.02, surface("steel", "#1f2125"), 0, 0.002, -deckLen / 2, deck);

  // ---- instanced parts ----
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), v = new THREE.Vector3(), sc = new THREE.Vector3(), col = new THREE.Color();
  const inst = (geo: THREE.BufferGeometry, mat: THREE.Material, count: number, to: THREE.Object3D) => {
    const o = new THREE.InstancedMesh(geo, mat, count);
    o.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    for (let i = 0; i < count; i++) o.setColorAt(i, col.set("#ffffff"));
    to.add(o); return o;
  };
  const place = (o: THREE.InstancedMesh, i: number, x: number, y: number, z: number, yaw = 0, s = 1, sy = s) => {
    q.setFromAxisAngle(v.set(0, 1, 0), yaw);
    o.setMatrixAt(i, m4.compose(v.set(x, y, z), q, sc.set(s, sy, s)));
  };
  // knobs: every strip's rows, and a few big ones in the centre
  const centreKnobs = 24, knobCount = n * rows + centreKnobs;
  const knobs = inst(new THREE.CylinderGeometry(0.0095, 0.0125, 0.018, 12).translate(0, 0.009, 0), surface("plastic", "#ffffff"), knobCount, deck);
  const pointers = inst(new THREE.BoxGeometry(0.0018, 0.0012, 0.009).translate(0, 0.0186, -0.0045), new THREE.MeshBasicMaterial({ color: "#f4f1e8" }), n * rows, deck);
  for (let i = 0; i < n; i++) for (let k = 0; k < rows; k++) place(knobs, i * rows + k, stripX(i), 0, rowZ(k));
  for (let k = 0; k < centreKnobs; k++) {
    const x = -cw / 2 + 0.08 + (k % 6) * ((cw - 0.16) / 5), z = -0.32 - Math.floor(k / 6) * 0.06;
    place(knobs, n * rows + k, x, 0, z, r() * Math.PI * 2, 1.35);
    knobs.setColorAt(n * rows + k, col.set(k < 6 ? "#b8402e" : "#c8c4b8"));
  }
  // fader slots and caps: one per strip, two in the centre (the returns)
  const centreX = [-0.05, 0.05], faderCount = n + 2;
  const slots = inst(new THREE.BoxGeometry(0.004, 0.0015, TRAVEL + 0.02), new THREE.MeshBasicMaterial({ color: "#050505" }), faderCount, deck);
  const caps = inst(new THREE.BoxGeometry(0.017, 0.016, 0.024).translate(0, 0.009, 0), surface("plastic", "#ffffff"), faderCount, deck);
  const fx = (i: number) => (i < n ? stripX(i) : centreX[i - n]!);
  for (let i = 0; i < faderCount; i++) place(slots, i, fx(i), 0.001, -(FADER0 + TRAVEL / 2));
  // mute and solo on every strip, three transport lamps in the centre: lit or dark by colour
  const btnCount = n * 2 + 3;
  const buttons = inst(new THREE.BoxGeometry(0.013, 0.006, 0.011).translate(0, 0.003, 0), new THREE.MeshBasicMaterial({ color: "#ffffff" }), btnCount, deck);
  for (let i = 0; i < n; i++) { place(buttons, i * 2, stripX(i), 0, -0.175); place(buttons, i * 2 + 1, stripX(i), 0, -0.2); }
  for (let k = 0; k < 3; k++) place(buttons, n * 2 + k, -0.06 + k * 0.06, 0, -0.2, 0, 1.6);
  // the scribble strips: a canvas per bank under the knobs, each strip's name on a lit strip and black past them
  const scribble = [0, 1].map((b) => {
    const c = document.createElement("canvas"); c.width = 1024; c.height = 32;
    const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 4;
    const p = new THREE.Mesh(new THREE.PlaneGeometry(per * STRIP_W, 0.016), new THREE.MeshBasicMaterial({ map: tex, toneMapped: false }));
    p.rotation.x = -Math.PI / 2; p.position.set((stripX(b * per) + stripX(b * per + per - 1)) / 2, 0.0012, -0.235);
    deck.add(p);
    return { c, tex };
  });

  // ---- the meter bridge: a raised box along the back, a meter per strip on its face, the screen in the middle ----
  const bridge = new THREE.Group();
  bridge.position.set(0, deckY1, front - padD - Math.cos(slope) * deckLen - bridgeD / 2);
  g.add(bridge);
  box(w - 0.1, bridgeH, bridgeD, steel, 0, bridgeH / 2, 0, bridge);
  box(w - 0.1, 0.012, bridgeD + 0.02, wood, 0, bridgeH + 0.006, 0, bridge);
  const face = new THREE.Group();
  face.position.set(0, bridgeH / 2, bridgeD / 2 + 0.001); face.rotation.x = -0.12;
  bridge.add(face);
  box(w - 0.12, bridgeH - 0.03, 0.002, surface("steel", "#141518"), 0, 0, 0, face);
  const meterH = 0.13, meterY = -meterH / 2 - 0.01, masters = 2, meterCount = n + masters;
  const masterX = [cw / 2 - 0.04, cw / 2 - 0.022];
  const mx = (i: number) => (i < n ? stripX(i) : masterX[i - n]!);
  const wells = inst(new THREE.BoxGeometry(0.012, meterH, 0.0015), new THREE.MeshBasicMaterial({ color: "#07080a" }), meterCount, face);
  const bars = inst(new THREE.BoxGeometry(0.009, 1, 0.002).translate(0, 0.5, 0), new THREE.MeshBasicMaterial({ color: "#ffffff", toneMapped: false }), meterCount, face);
  for (let i = 0; i < meterCount; i++) { place(wells, i, mx(i), meterY + meterH / 2, 0.001); place(bars, i, mx(i), meterY, 0.002, 0, 1, 1e-4); }
  // the screen: QDAW's transport and timeline
  const sw = cw - 0.14, sh = bridgeH - 0.05, screen = document.createElement("canvas");
  screen.width = 640; screen.height = Math.round((640 * sh) / sw);
  const screenTex = new THREE.CanvasTexture(screen); screenTex.colorSpace = THREE.SRGBColorSpace;
  const screenMesh = new THREE.Mesh(new THREE.PlaneGeometry(sw, sh), new THREE.MeshBasicMaterial({ map: screenTex, toneMapped: false }));
  screenMesh.position.set(-0.03, 0, 0.003); screenMesh.name = "console-screen";
  face.add(screenMesh);
  box(sw + 0.012, sh + 0.012, 0.004, surface("plastic", "#0b0b0c"), -0.03, 0, 0.0005, face);

  // ---- live state ----
  let shown = "", feedAt = -1, screenAt = -1, last: ConsoleFeed | null = null;
  const meters = new Float32Array(meterCount);
  const state: ConsoleState = { strips: n, lit: 0, channels: [], returns: [], master: [0, 0], screen: { playing: false, bar: 1, beat: 1, bpm: 120, lanes: 0 } };

  /** Faders, buttons, knob caps and pointers, and the names, from the desk: only when something on it changed. */
  function drawDesk(desk: Desk) {
    const chans = desk.channels.slice(0, n), key = JSON.stringify([chans.map((c) => [c.name, c.fader, c.mute, c.solo, c.gain, c.pan, c.sends]), desk.returns.map((x) => [x.fader, x.mute])]);
    if (key === shown) return;
    shown = key;
    for (let i = 0; i < n; i++) {
      const c = chans[i], lit = !!c;
      // a channel's fader where it is; a dark strip's all the way down
      const f = c ? c.fader : 0;
      place(caps, i, stripX(i), 0.001, -(FADER0 + f * TRAVEL));
      caps.setColorAt(i, col.set(lit ? "#d8d6d0" : "#3a3a3c"));
      buttons.setColorAt(i * 2, col.set(!c ? "#151517" : c.mute ? "#ff3b2f" : "#3a1a18"));
      buttons.setColorAt(i * 2 + 1, col.set(!c ? "#151517" : c.solo ? "#ffd23a" : "#3a3218"));
      for (let k = 0; k < rows; k++) {
        const at = i * rows + k;
        knobs.setColorAt(at, col.set(lit ? CAP_LIT[k % CAP_LIT.length]! : CAP_DARK));
        // a knob's pointer: -135 to +135 degrees; the rows that map turn to the channel's value, the rest at noon
        let turn = 0;
        if (c) {
          if (k === ROW.pan) turn = c.pan;
          else if (k === ROW.send2) turn = (c.sends[1] ?? 0) * 2 - 1;
          else if (k === ROW.send1) turn = (c.sends[0] ?? 0) * 2 - 1;
          else if (k === rows - 1) turn = c.gain / 24;
        }
        place(pointers, at, stripX(i), 0, rowZ(k), -turn * Math.PI * 0.75, lit ? 1 : 0);
      }
    }
    desk.returns.slice(0, 2).forEach((x, j) => { place(caps, n + j, centreX[j]!, 0.001, -(FADER0 + x.fader * TRAVEL)); caps.setColorAt(n + j, col.set(x.mute ? "#7a2a24" : "#d8a83a")); });
    for (const o of [caps, buttons, knobs, pointers]) { o.instanceMatrix.needsUpdate = true; if (o.instanceColor) o.instanceColor.needsUpdate = true; }
    scribble.forEach(({ c, tex }, b) => {
      const x = c.getContext("2d");
      if (!x) return;
      const cell = c.width / per;
      x.fillStyle = "#050505"; x.fillRect(0, 0, c.width, c.height);
      x.font = "600 15px system-ui, sans-serif"; x.textAlign = "center"; x.textBaseline = "middle";
      for (let j = 0; j < per; j++) {
        const ch = chans[b * per + j];
        if (!ch) continue;
        x.fillStyle = "#cfe7c8"; x.fillRect(j * cell + 1.5, 3, cell - 3, c.height - 6);
        x.fillStyle = "#101410"; x.fillText(ch.name.slice(0, 6), j * cell + cell / 2, c.height / 2 + 1, cell - 4);
      }
      tex.needsUpdate = true;
    });
    // a real strip's meter is backlit, a dark strip's is black
    for (let i = 0; i < n; i++) wells.setColorAt(i, col.set(chans[i] ? "#0f2a18" : "#040405"));
    for (let i = n; i < meterCount; i++) wells.setColorAt(i, col.set("#0f2a18"));
    if (wells.instanceColor) wells.instanceColor.needsUpdate = true;
    state.lit = chans.length;
    state.returns = desk.returns.map((x) => ({ name: x.name, fader: x.fader, mute: x.mute }));
  }

  /** QDAW's screen: the transport, the bar and beat, and the loop's tracks with their notes under a playhead. */
  function drawScreen(f: ConsoleFeed) {
    const x = screen.getContext("2d");
    if (!x) return;
    const W = screen.width, H = screen.height, t = f.transport(), loop = Math.max(1, t.loopBeats), at = ((t.beat % loop) + loop) % loop;
    const bar = Math.floor(at / 4) + 1, beat = Math.floor(at % 4) + 1;
    x.fillStyle = "#0b0e12"; x.fillRect(0, 0, W, H);
    // the transport bar: play or stop, bar and beat, tempo
    x.fillStyle = "#151a21"; x.fillRect(0, 0, W, 34);
    x.fillStyle = t.playing ? "#4fd08a" : "#8a9099";
    if (t.playing) { x.beginPath(); x.moveTo(14, 8); x.lineTo(32, 17); x.lineTo(14, 26); x.closePath(); x.fill(); } else x.fillRect(14, 9, 16, 16);
    x.font = "600 18px ui-monospace, Menlo, monospace"; x.textBaseline = "middle"; x.textAlign = "left";
    x.fillStyle = "#e8ecf1"; x.fillText(`${String(bar).padStart(3, " ")}.${beat}`, 46, 18);
    x.fillStyle = "#9aa3ad"; x.fillText(`${Math.round(t.bpm)} BPM`, 150, 18);
    x.textAlign = "right"; x.fillStyle = "#f08a3c"; x.fillText("QDAW", W - 12, 18);
    // the timeline: a lane per track, its notes as blocks across the loop
    const top = 42, lanes = f.lanes.slice(0, 12), lh = Math.max(8, Math.min(26, (H - top - 6) / Math.max(1, lanes.length))), left = 88, span = W - left - 8;
    x.font = "500 12px system-ui, sans-serif"; x.textAlign = "left";
    for (let i = 4; i < loop; i += 4) { x.fillStyle = "#1c222b"; x.fillRect(left + (i / loop) * span, top, 1, lanes.length * lh); }
    lanes.forEach((l, i) => {
      const y = top + i * lh;
      x.fillStyle = i % 2 ? "#10141a" : "#0d1116"; x.fillRect(left, y, span, lh - 1);
      x.fillStyle = l.mute ? "#5a6068" : "#c9d1db"; x.fillText(l.name.slice(0, 10), 8, y + lh / 2);
      x.fillStyle = l.mute ? "#3a4048" : ["#5aa0e6", "#e6a35a", "#6ccf8e", "#d77ac0", "#e6d35a", "#7ad7d7"][i % 6]!;
      for (const nt of l.notes) if (nt.s < loop) x.fillRect(left + (nt.s / loop) * span, y + 2, Math.max(2, (Math.min(nt.l, loop - nt.s) / loop) * span), lh - 5);
    });
    // the playhead
    x.fillStyle = "#ffffff"; x.fillRect(left + (at / loop) * span, top - 4, 2, lanes.length * lh + 4);
    screenTex.needsUpdate = true;
    state.screen = { playing: t.playing, bar, beat, bpm: t.bpm, lanes: lanes.length };
  }

  return {
    group: g,
    /** Every frame: the desk and screen a few times a second, the meters every frame (fast up, slow down). */
    tick(now: number, dt: number, feed: () => ConsoleFeed) {
      if (now - feedAt > 100 || !last) { last = feed(); feedAt = now; drawDesk(last.desk); }
      const f = last;
      if (now - screenAt > 66) { drawScreen(f); screenAt = now; }
      const chans = f.desk.channels.slice(0, n), [ml, mr] = f.master(), fall = Math.exp(-dt * 3.2);
      for (let i = 0; i < meterCount; i++) {
        const want = i < n ? (chans[i] ? meterOf(f.levels(chans[i]!.id)) : 0) : meterOf(i === n ? ml : mr);
        meters[i] = want > meters[i]! ? want : meters[i]! * fall + want * (1 - fall);
        const m = meters[i]!;
        place(bars, i, mx(i), meterY, 0.002, 0, 1, Math.max(1e-4, m * meterH));
        bars.setColorAt(i, col.set(m > 0.94 ? "#ff4030" : m > 0.8 ? "#ffc040" : "#50e070"));
      }
      bars.instanceMatrix.needsUpdate = true;
      if (bars.instanceColor) bars.instanceColor.needsUpdate = true;
      state.channels = chans.map((c, i) => ({ id: c.id, name: c.name, fader: c.fader, mute: c.mute, solo: c.solo, meter: Math.round(meters[i]! * 1000) / 1000 }));
      state.master = [Math.round(meters[n]! * 1000) / 1000, Math.round(meters[n + 1]! * 1000) / 1000];
    },
    state: (): ConsoleState => state,
  };
}
