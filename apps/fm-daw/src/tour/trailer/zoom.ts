// The trailer's picture (#7534): every layer of the scene list (scenes.ts) as a real model, drawn one frame at a time
// for any time in a cut, so the render script (scripts/zoom-trailer.ts) can step it exactly. The small layers are the
// electron zoom figure's own (learn/figures/electron-zoom.ts: the electron's cloud, the silicon atom, the crystal, the
// diode, the board, the pedal), the junction is packages/models' PN junction; the player in the studio (the studio's own
// figure with a guitar, the apps and the clipped wave behind) and the Desert Gathering (a live stage, line arrays and speaker walls of the gear models
// and a crowd on the sand, #7562) are built here. A layer grows 9 times while the next
// comes in, the way the figure zooms; the scale readout says the real width.
import * as THREE from "three";
import { pnJunction } from "@rustybuns/models/atoms";
import { boulder, joshua } from "@rustybuns/models/flora";
import { STOMP_SIZE, type GearId } from "@rustybuns/models/gear";
import { fromAvatar, human, paintedLook } from "@rustybuns/models/human";
import { heightmapTerrain, slope, type ZoneData } from "@rustybuns/terrain";
import { mulberry32 } from "@rustybuns/util";
import { defaultAvatar, randomAvatar } from "@rustybuns/util/avatar";
import { figure } from "../../studio/figure.ts";
import { board, closeDiode, crystal, electronCloud, fitted, own, pedal, PINE_LIT, siAtom, SKY, VIEW } from "../../learn/figures/electron-zoom.ts";
import { put, slab, stack } from "../../menu-scene.ts";
import { BEAMS } from "../../studio/open-air.ts";
import { acrossAt, BPM, cues, CUTS, cutSeconds, frameAt, LAYERS, localeAt, LOCALES, readout, seconds, timeline, TURN, type Cut, type LayerId } from "./scenes.ts";

/** How much a layer grows while the next one comes in (the figure's own step). */
const GROW = 9;

const std = (color: number, roughness = 0.7, metalness = 0) => new THREE.MeshStandardMaterial({ color, roughness, metalness });

/** A screen on the wall showing one of the apps, drawn on a 2D canvas: `daw` the arrangement (tracks of clips, the
 *  playhead), `amp` the pedal and amp app (knobs, and the wave going in and coming out clipped). Lit from within. */
function screen(kind: "daw" | "amp", w: number, h: number): THREE.Mesh {
  const c = document.createElement("canvas");
  c.width = 512; c.height = Math.round((512 * h) / w);
  const g = c.getContext("2d");
  if (g) {
    const W = c.width, H = c.height, gold = "#ffb000", pine = "#2fb79c";
    g.fillStyle = "#15171d"; g.fillRect(0, 0, W, H);
    g.fillStyle = "#22252d"; g.fillRect(0, 0, W, 26);
    for (let i = 0; i < 3; i++) { g.fillStyle = ["#e0645a", "#e0b85a", "#5ac46b"][i]!; g.beginPath(); g.arc(14 + i * 16, 13, 5, 0, Math.PI * 2); g.fill(); }
    if (kind === "daw") {
      const rows = 6, top = 36, rh = (H - top - 10) / rows;
      for (let r = 0; r < rows; r++) {
        g.fillStyle = "#1d2027"; g.fillRect(8, top + r * rh + 2, 70, rh - 4);
        g.fillStyle = r % 2 ? gold : pine;
        for (let x = 86 + ((r * 37) % 60); x < W - 20; x += 120 + ((r * 53) % 70)) g.fillRect(x, top + r * rh + 4, 70 + ((r * 29) % 50), rh - 8);
      }
      g.fillStyle = "#f3efe8"; g.fillRect(W * 0.58, top, 2, H - top - 6);
    } else {
      for (let i = 0; i < 4; i++) {
        const x = 50 + i * 60, y = 70;
        g.strokeStyle = "#3a3e48"; g.lineWidth = 8; g.beginPath(); g.arc(x, y, 20, 0.75 * Math.PI, 2.25 * Math.PI); g.stroke();
        g.strokeStyle = gold; g.beginPath(); g.arc(x, y, 20, 0.75 * Math.PI, (0.75 + 0.4 + i * 0.3) * Math.PI); g.stroke();
      }
      const mid = H * 0.68, amp = H * 0.2;
      const wave = (clip: number, color: string, x0: number, x1: number) => {
        g.strokeStyle = color; g.lineWidth = 4; g.beginPath();
        for (let x = x0; x <= x1; x += 2) { const v = Math.max(-clip, Math.min(clip, Math.sin((x - x0) / 14))); x === x0 ? g.moveTo(x, mid - v * amp) : g.lineTo(x, mid - v * amp); }
        g.stroke();
      };
      wave(1, "#6b7080", 20, W * 0.45);
      wave(0.45, pine, W * 0.55, W - 20);
    }
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ map: tex }));
}

/** The distortion pedal's signal as a lit line in the air: a sine whose tops and bottoms are cut flat, the clip the
 *  diodes on the board make. `across` metres wide, `high` from peak to peak. */
function clippedWave(across: number, high: number, color: number): THREE.Mesh {
  const pts: THREE.Vector3[] = [];
  for (let i = 0; i <= 240; i++) {
    const x = (i / 240 - 0.5) * across, v = Math.max(-0.45, Math.min(0.45, Math.sin((i / 240) * Math.PI * 7)));
    pts.push(new THREE.Vector3(x, (v / 0.45) * (high / 2), 0));
  }
  const m = new THREE.MeshStandardMaterial({ color: 0x000000, emissive: color, emissiveIntensity: 1.6 });
  return new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 480, high * 0.035, 6), m);
}

/** Someone with a guitar, standing behind the gold pedal and facing the camera: the studio's own figure (figure.ts),
 *  strumming. Its `pose` is the clock's. */
function guitarist(seed: string, far: boolean): { g: THREE.Group; tick: (t: number) => void } {
  const f = figure(defaultAvatar(seed), null, far);
  f.group.rotation.y = Math.PI;
  return { g: f.group, tick: (t) => f.pose({ speed: 0, seated: false, play: "strings", note: true, t, guitar: 0.8 }) };
}

/** The pedal at real size (metres), the same gold pedal as the layer below, its middle at the origin. */
const realPedal = () => fitted(pedal(), STOMP_SIZE[2]);

/** In the studio: the gold pedal on the floor at the origin (the zoom comes straight out of it), the player standing
 *  over it with a guitar, an amp on its cab beside them, and behind them the apps on two screens and the clipped wave
 *  lit in the air. Built in metres, then fitted so its 6 m fill the view. */
function playerLayer(): { g: THREE.Group; tick: (t: number) => void } {
  const g = new THREE.Group(), floor = std(0x2a2026, 0.9);
  g.add(slab(7, 0.02, 5, floor, 0, -0.04, -0.9));
  g.add(slab(3.2, 0.01, 2.2, std(0x4a2f28, 1), 0, -0.02, -0.4));
  g.add(slab(7, 3, 0.1, std(0x23212b, 0.9), 0, -0.04, -2.5));
  g.add(realPedal());
  const p = guitarist("Trailer player", false);
  p.g.position.set(0, 0, -0.42);
  g.add(p.g);
  g.add(stack(["cab-4x12", "amp-head"], 1.25, -1.05, -0.35));
  const daw = screen("daw", 1.6, 0.9), app = screen("amp", 1.2, 0.9);
  daw.position.set(-1.1, 1.3, -2.42); app.position.set(1.0, 1.3, -2.42);
  g.add(daw, app);
  const wave = clippedWave(5.6, 0.5, PINE_LIT);
  wave.position.set(0, 2.05, -2.1);
  g.add(wave);
  return { g: fitted(g, VIEW / 6), tick: p.tick };
}

/** The big screen behind the band: the clipped wave across it, lit, on a dark field with a glow under it. */
function ledWall(w: number, h: number): THREE.Mesh {
  const c = document.createElement("canvas");
  c.width = 1024; c.height = Math.round((1024 * h) / w);
  const g = c.getContext("2d");
  if (g) {
    const W = c.width, H = c.height, sky = g.createLinearGradient(0, 0, 0, H);
    sky.addColorStop(0, "#120c1e"); sky.addColorStop(1, "#4a2140");
    g.fillStyle = sky; g.fillRect(0, 0, W, H);
    g.strokeStyle = "#2fb79c"; g.lineWidth = 14; g.shadowColor = "#2fb79c"; g.shadowBlur = 30; g.beginPath();
    for (let x = 0; x <= W; x += 4) { const v = Math.max(-0.45, Math.min(0.45, Math.sin((x / W) * Math.PI * 8))) / 0.45; x ? g.lineTo(x, H / 2 - v * H * 0.28) : g.moveTo(x, H / 2 - v * H * 0.28); }
    g.stroke();
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ map: tex }));
}

/** The far crowd, thousands of them: a body and a head each, one instanced mesh for each part, shirts in many colours. */
function farCrowd(n: number, ground: number, rnd: () => number): THREE.Group {
  const g = new THREE.Group(), body = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.2, 0.17, 1.35, 6), std(0xffffff, 0.9), n);
  const head = new THREE.InstancedMesh(new THREE.SphereGeometry(0.13, 8, 6), std(0xffffff, 0.8), n);
  const m = new THREE.Matrix4(), shirt = new THREE.Color(), skin = new THREE.Color();
  const shirts = [0x2fb79c, 0xffb000, 0xe7e1d6, 0x30343c, 0x8a5bff, 0xd94f6a, 0x3f7fd9, 0xe0b85a];
  for (let i = 0; i < n; i++) {
    const z = 12 + Math.sqrt(rnd()) * 70, half = 14 + z * 0.55, x = (rnd() - 0.5) * 2 * half, up = rnd() * 0.12;
    m.makeTranslation(x, ground + 0.68 + up, z); body.setMatrixAt(i, m);
    m.makeTranslation(x, ground + 1.5 + up, z); head.setMatrixAt(i, m);
    body.setColorAt(i, shirt.set(shirts[Math.floor(rnd() * shirts.length)]!));
    head.setColorAt(i, skin.setHSL(0.07, 0.35, 0.25 + rnd() * 0.45));
  }
  g.add(body, head);
  return g;
}

/** One firework: a shell goes up from `from` and bursts at `at` (seconds into the cut) at `to`, metres, in `color`. */
interface Burst { at: number; from: THREE.Vector3; to: THREE.Vector3; color: THREE.Color }

const SHELL = 0.8, LIFE = 2.8, SPARKS = 150, TAIL = 3, TRAIL = 5;

/** Fireworks as one cloud of points, posed by `tick(t)` for the moment drawn and never by themselves: each shell climbs
 *  for SHELL seconds with a short trail, then throws SPARKS sparks out on a sphere, each with a short tail, that slow in
 *  the air, fall a little and fade. Drawn additive, so a dark point is no point. */
function fireworks(bursts: Burst[]): { g: THREE.Points; tick: (t: number) => void } {
  const per = TRAIL + SPARKS * TAIL, n = bursts.length * per, rnd = mulberry32(7656);
  const pos = new Float32Array(n * 3), col = new Float32Array(n * 3);
  // each spark's way out and speed, fixed once so every frame draws the same burst
  const dirs = bursts.map(() => Array.from({ length: SPARKS }, () => {
    const z = rnd() * 2 - 1, a = rnd() * Math.PI * 2, r = Math.sqrt(1 - z * z), v = 11 * (0.8 + rnd() * 0.4);
    return { x: r * Math.cos(a) * v, y: z * v, z: r * Math.sin(a) * v, flicker: rnd() * 40 };
  }));
  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.BufferAttribute(pos, 3));
  geo.setAttribute("color", new THREE.BufferAttribute(col, 3));
  const pts = new THREE.Points(geo, new THREE.PointsMaterial({ size: 0.03, vertexColors: true, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }));
  pts.frustumCulled = false;
  const set = (i: number, x: number, y: number, z: number, c: THREE.Color, k: number) => {
    pos[i * 3] = x; pos[i * 3 + 1] = y; pos[i * 3 + 2] = z;
    col[i * 3] = c.r * k; col[i * 3 + 1] = c.g * k; col[i * 3 + 2] = c.b * k;
  };
  const tick = (t: number) => {
    col.fill(0);
    bursts.forEach((b, j) => {
      const base = j * per, up = t - (b.at - SHELL), age = t - b.at;
      // the shell going up, slowing as it climbs, its trail a little behind it
      if (up >= 0 && age < 0) {
        for (let k = 0; k < TRAIL; k++) {
          const a = Math.max(0, up - k * 0.05) / SHELL, e = 1 - (1 - a) * (1 - a);
          set(base + k, b.from.x + (b.to.x - b.from.x) * e, b.from.y + (b.to.y - b.from.y) * e, b.from.z + (b.to.z - b.from.z) * e, b.color, (1 - k / TRAIL) * 0.9);
        }
      }
      if (age < 0 || age > LIFE) return;
      // the sparks: out fast, slowed by the air (drag 2.2 a second), falling, fading, each tail point a moment behind
      dirs[j]!.forEach((d, s) => {
        for (let k = 0; k < TAIL; k++) {
          const a = Math.max(0, age - k * 0.07), out = (1 - Math.exp(-2.2 * a)) / 2.2, fall = 2.2 * a * a;
          const fade = (1 - age / LIFE) ** 1.6 * (1 - k / TAIL) * (age > 1.2 ? 0.7 + 0.3 * Math.sin(age * d.flicker) : 1);
          set(base + TRAIL + s * TAIL + k, b.to.x + d.x * out, b.to.y + d.y * out - fall, b.to.z + d.z * out, b.color, 1.6 * fade + (age < 0.12 ? 2 : 0));
        }
      });
    });
    geo.attributes.position!.needsUpdate = true;
    geo.attributes.color!.needsUpdate = true;
  };
  return { g: pts, tick };
}

/** Where the cut's fireworks go off, seconds: a volley on the drop (the cue the music opens out `wide` on) and a
 *  bigger one on the overture chord at the end, which the score holds from four beats before the cut's end (or from
 *  the last layer's end, if that is later). From the cut's cues, so a re-timed cut moves them too. */
function fireworkBursts(cut: Cut, ground: number): Burst[] {
  const drop = cues(cut).find((c) => c.layer.music === "wide");
  if (!drop) return [];
  const { beats } = timeline(cut), chord = Math.max(beats - cut.outro, beats - 4), rnd = mulberry32(100);
  const colors = [...BEAMS, "#2fb79c", "#b5774a", "#ffe2a8"].map((c) => new THREE.Color(c));
  const shot = (beat: number, x: number, y: number, z: number): Burst => ({
    at: seconds(beat), from: new THREE.Vector3(x * 0.8, ground + 2, z), to: new THREE.Vector3(x, y, z),
    color: colors[Math.floor(rnd() * colors.length)]!,
  });
  return [
    // the drop: one over the middle on the beat, then a pair either side on each of the next beats
    shot(drop.at, 0, 27, -10),
    ...[1, 2, 3].flatMap((k) => [shot(drop.at + k, -8 - k * 3, 22 + k * 2, -9), shot(drop.at + k + 0.5, 8 + k * 3, 23 + k * 2, -11)]),
    // each place the ground turns round to: a volley as it lands, one more pair each time
    ...LOCALES.slice(1).flatMap((l, k) => Array.from({ length: 2 + k * 2 }, (_, j) => shot(drop.at + l.at + TURN + j * 0.5, (j % 2 ? 1 : -1) * (6 + j * 3), 24 + j, -10 - (j % 3)))),
    // the overture chord: five at once across the stage, then two higher ones as it rings
    ...[-16, -8, 0, 8, 16].map((x) => shot(chord, x, 29 + Math.abs(x) * 0.25, -12)),
    shot(chord + 1, -5, 35, -13), shot(chord + 1.5, 6, 36, -13),
  ];
}

/** The ground round the Event, metres from the stage: the floor the crowd stands on inside R0 stays, the ring out to R1
 *  is the lazy susan, one slice of it for each place in LOCALES. */
const R0 = 60, R1 = 170;

/** One place's slice of the turning ring: the park's own ground (its zone shrunk so its 1 km reaches R1), the part of
 *  it north of the park's middle behind the stage when the slice is. Level with the floor at its inner edge and at its
 *  sides, so slices meet flat and the floor never steps; coloured low to high, rock where it is steep. A zone that is
 *  not loaded leaves a flat slice in the same colours. */
function localeSlice(i: number, zone: ZoneData | undefined, ground: number): THREE.Mesh {
  const n = LOCALES.length, span = (Math.PI * 2) / n, l = LOCALES[i]!, nr = 34, na = 44;
  const land = zone ? heightmapTerrain(zone, zone.realRadius / R1) : null;
  const h = (x: number, z: number) => (land ? land.height(x, z) : 0);
  const h0 = h(0, -R0), lo = new THREE.Color(l.ground[0]), hi = new THREE.Color(l.ground[1]), rock = lo.clone().multiplyScalar(0.55), c = new THREE.Color();
  const pos: number[] = [], col: number[] = [], idx: number[] = [];
  let top = 1;
  for (let r = 0; r <= nr; r++) for (let a = 0; a <= na; a++) { const R = R0 + ((R1 - R0) * r) / nr, u = a / na - 0.5; top = Math.max(top, h(-Math.sin(u * span) * R, -Math.cos(u * span) * R) - h0); }
  for (let r = 0; r <= nr; r++) {
    for (let a = 0; a <= na; a++) {
      const R = R0 + ((R1 - R0) * r) / nr, u = a / na - 0.5, x = -Math.sin(u * span) * R, z = -Math.cos(u * span) * R;
      // below the floor only a little (a canyon's far wall reads; a hole under the crowd's eye line doesn't)
      const d = h(x, z) - h0, ease = smooth((R - R0) / 45) * smooth((0.5 - Math.abs(u)) / 0.12), y = (d > 0 ? d : d * 0.2) * ease;
      // in the ring's own frame: the slice turned to its place round the stage
      const ang = u * span + i * span;
      pos.push(-Math.sin(ang) * R, ground + y, -Math.cos(ang) * R);
      c.copy(lo).lerp(hi, Math.min(1, Math.max(0, y / top)));
      if (land) c.lerp(rock, Math.min(1, slope(land, x, z, 2) * 0.8) * ease);
      col.push(c.r, c.g, c.b);
      if (r < nr && a < na) { const k = r * (na + 1) + a; idx.push(k, k + 1, k + na + 1, k + 1, k + na + 2, k + na + 1); }
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute("color", new THREE.Float32BufferAttribute(col, 3));
  geo.setIndex(idx);
  geo.computeVertexNormals();
  return new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95, flatShading: true, side: THREE.DoubleSide }));
}

/** A premade stack (packages/gear's PREMADES rows, bottom first: a box and how many across), stood at (x, z). */
function rowsStack(rows: [GearId, number][], x: number, z: number, turn: number): THREE.Group {
  const g = new THREE.Group();
  let y = 0;
  for (const [id, across] of rows) {
    let tall = 0;
    for (let k = 0; k < across; k++) {
      const p = put(id, 0, 0, y), w = new THREE.Box3().setFromObject(p).getSize(new THREE.Vector3()).x;
      p.position.x = (k - (across - 1) / 2) * (w + 0.01);
      tall = typeof p.userData.h === "number" ? p.userData.h : tall;
      g.add(p);
    }
    y += tall;
  }
  g.position.set(x, 0, z); g.rotation.y = turn;
  return g;
}

/** A live event at the Desert Gathering, festival size: the same player at the front edge of a 44 m stage over the same
 *  pedal (the origin), a roof on four truss towers, a line array of the gear models hung each side, the clipped wave
 *  on a big screen behind, side screens, a wall of subs and tops on the sand each side, beams sweeping the crowd from the
 *  roof, a front-of-house tent, and thousands of people out across the field to the Joshua trees. Night sand, a moon,
 *  the last coral glow low in the sky. Built in metres, fitted so its 60 m fill the view. */
function gatheringLayer(cut: Cut, zones: Readonly<Record<string, ZoneData>>): { g: THREE.Group; tick: (t: number) => void } {
  const g = new THREE.Group(), deck = 2, ground = -deck, roof = 18, black = std(0x15171c, 0.8), truss = std(0x8a8f98, 0.4, 0.6);
  // the floor the crowd stands on, recoloured for each place, and round it the ring of places that turns (the lazy susan)
  const floor = new THREE.Mesh(new THREE.CircleGeometry(R0 + 1, 64).rotateX(-Math.PI / 2).translate(0, ground - 0.01, 0), std(LOCALES[0]!.ground[0], 1));
  const susan = new THREE.Group();
  LOCALES.forEach((l, i) => susan.add(localeSlice(i, zones[l.zone], ground)));
  g.add(floor, susan);
  g.add(slab(44, deck, 17, std(0x1b1d22, 0.8), 0, ground, -8.4));
  // the roof on its four towers, a lit edge along its front
  for (const x of [-22.5, 22.5]) for (const z of [-0.4, -16.4]) g.add(slab(0.8, roof + deck, 0.8, truss, x, ground, z));
  g.add(slab(46, 0.9, 17.2, black, 0, roof, -8.4), slab(46, 0.25, 0.3, std(0x000000, 1), 0, roof - 0.2, 0.3));
  g.add(slab(46, 0.18, 0.18, new THREE.MeshStandardMaterial({ color: 0x000000, emissive: 0xffb000, emissiveIntensity: 1.4 }), 0, roof - 0.35, 0.45));
  const big = ledWall(28, 12);
  big.position.set(0, 9, -16.2);
  g.add(big, slab(46, roof, 0.4, black, 0, 0, -16.9));
  for (const s of [-1, 1]) {
    const side = ledWall(10, 6);
    side.position.set(s * 31, 9, -2); side.rotation.y = -s * 0.25;
    g.add(side, slab(0.5, 12, 0.5, truss, s * 31, ground, -2.6));
  }
  g.add(realPedal());
  const p = guitarist("Trailer player", true);
  p.g.position.set(0, 0, -0.42);
  g.add(p.g);
  // the line array each side: boxes hung from the roof, each tipped a little more down toward the back of the field
  const box = put("line-array-box", 0, 0), boxH = typeof box.userData.h === "number" ? box.userData.h : 0.33;
  for (const s of [-1, 1]) {
    const hang = new THREE.Group();
    let y = 0, tilt = 0;
    for (let i = 0; i < 16; i++) { const b = box.clone(); y -= boxH * 1.02; tilt += i < 6 ? 0.01 : 0.035; b.position.set(0, y, Math.sin(tilt) * -0.3 * i); b.rotation.x = tilt; hang.add(b); }
    hang.position.set(s * 19.5, roof - 1, 0.8); hang.rotation.y = -s * 0.12;
    g.add(hang);
  }
  // the speaker wall on the sand each side: subs twelve high, tops three high over them, the gear models
  const sub = put("sub-18", 0, 0), top = put("top-15-passive", 0, 0);
  const subH = typeof sub.userData.h === "number" ? sub.userData.h : 0.64, topH = typeof top.userData.h === "number" ? top.userData.h : 0.7;
  for (const s of [-1, 1]) {
    const wall = new THREE.Group();
    for (let c = 0; c < 12; c++) {
      for (let r = 0; r < 12; r++) { const b = sub.clone(); b.position.set(c * 0.54, r * subH, 0); wall.add(b); }
      for (let r = 0; r < 3; r++) { const b = top.clone(); b.position.set(c * 0.54, 12 * subH + r * topH, 0.1); wall.add(b); }
    }
    wall.position.set(s * 24 - (s < 0 ? 11 * 0.54 : 0), ground, 1.5);
    wall.rotation.y = -s * 0.15;
    g.add(wall);
  }
  // beams from the roof's edge, sweeping the crowd on the clock
  const beams: THREE.Mesh[] = [];
  const beamCone = new THREE.ConeGeometry(2.2, 34, 16, 1, true).translate(0, -17, 0);
  for (let i = 0; i < 12; i++) {
    const m = new THREE.Mesh(beamCone, new THREE.MeshBasicMaterial({ color: BEAMS[i % BEAMS.length], transparent: true, opacity: 0.16, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }));
    m.position.set(-20 + (i * 40) / 11, roof - 0.4, 0.6);
    beams.push(m); g.add(m);
  }
  // front of house: a tent out in the crowd with the desk under it
  g.add(slab(6, 0.12, 5, std(0xe7e1d6, 0.9), 0, ground + 3, 32), slab(4, 1, 1.4, black, 0, ground, 32));
  for (const x of [-2.8, 2.8]) for (const z of [29.8, 34.2]) g.add(slab(0.12, 3, 0.12, truss, x, ground, z));
  // the crowd: real people up front, painted and alive like the studio's, thousands more out across the field
  const rnd = mulberry32(23), front: { root: THREE.Object3D; k: number }[] = [];
  for (let i = 0; i < 60; i++) {
    const { build, outfit, palette } = fromAvatar(randomAvatar(rnd));
    const h = human(build, outfit, palette, i + 3);
    paintedLook(h);
    h.pose({ speed: 0 }, 0);
    const x = (rnd() - 0.5) * 30, z = 2.5 + rnd() * 9;
    h.root.position.set(x, ground, z); h.root.rotation.y = Math.PI + Math.atan2(x, z) * 0.6 + (rnd() - 0.5) * 0.4;
    g.add(h.root); front.push({ root: h.root, k: rnd() });
  }
  const far = farCrowd(3500, ground, rnd);
  g.add(far);
  // the desert's own trees and rocks ride the ring with its slice
  const tree = std(0x3d4a2e, 0.9), rock = std(0x6b6058, 0.95), span = (Math.PI * 2) / LOCALES.length;
  for (let i = 0; i < 12; i++) {
    const a = (i / 11 - 0.5) * span * 0.9, r = R0 + 10 + (i % 3) * 12;
    const m = new THREE.Mesh(i % 2 ? joshua(i + 1) : boulder(i + 1), i % 2 ? tree : rock);
    m.position.set(-Math.sin(a) * r, ground, -Math.cos(a) * r); m.scale.setScalar(i % 2 ? 1.6 : 3);
    susan.add(m);
  }
  const moon = new THREE.Mesh(new THREE.SphereGeometry(2.4, 24, 16), new THREE.MeshBasicMaterial({ color: 0xf4ecd8 }));
  moon.scale.setScalar(3); moon.position.set(-55, 60, -170);
  // the sky all round past the ranges, each place's own: from the top down to its horizon (rows of a cylinder, top first)
  const sky = new THREE.CylinderGeometry(190, 190, 120, 48, 3, true), skies = LOCALES.map((l) => l.sky.map((c) => new THREE.Color(c)));
  sky.setAttribute("color", new THREE.Float32BufferAttribute(new Float32Array(sky.attributes.position!.count * 3), 3));
  const glow = new THREE.Mesh(sky, new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.BackSide }));
  glow.position.set(0, ground + 58, 0);
  g.add(moon, glow);

  // ---- wilder with each place: what comes up out of the floor as the ground turns to it (level 1, 2, 3)
  const wild: THREE.Group[] = [new THREE.Group(), new THREE.Group(), new THREE.Group()];
  // the dunes: purple horn walls (the premade, packages/gear) in front of the sub walls, and a second row of beams
  for (const s of [-1, 1]) wild[0]!.add(rowsStack([["horn-sub-21", 2], ["horn-sub-21", 2], ["stack-mid-bass", 2], ["stack-mid-high", 2]], s * 15, 3.5, -s * 0.3));
  for (const s of [-1, 1]) wild[0]!.add(rowsStack([["horn-sub-21", 2], ["stack-mid-bass", 1], ["stack-mid-high", 1]], s * 10, 6.5, -s * 0.2));
  const beam = (i: number, x: number, y: number, z: number) => {
    const m = new THREE.Mesh(beamCone, new THREE.MeshBasicMaterial({ color: BEAMS[i % BEAMS.length], transparent: true, opacity: 0.16, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }));
    m.position.set(x, y, z); beams.push(m);
    return m;
  };
  // the canyon: sculpted arrays on the deck's front corners and lasers fanned out over the crowd from the roof
  for (const s of [-1, 1]) wild[1]!.add(rowsStack([["triple-21-sub", 1], ["sculpted-3way", 1], ["sculpted-3way", 1]], s * 20.5, 0.6, -s * 0.25));
  const lasers: THREE.Mesh[] = [], ray = new THREE.CylinderGeometry(0.05, 0.05, 90, 4, 1, true).translate(0, -45, 0);
  for (let i = 0; i < 16; i++) {
    const m = new THREE.Mesh(ray, new THREE.MeshBasicMaterial({ color: i % 3 ? 0x3dff9a : 0x4fd9ff, transparent: true, opacity: 0.55, blending: THREE.AdditiveBlending, depthWrite: false }));
    m.position.set((i - 7.5) * 1.6, roof - 1.2, 0.4); lasers.push(m); wild[1]!.add(m);
  }
  // the volcano: more stacks out on the floor's edges, beams from the side screens' towers too
  for (const s of [-1, 1]) for (const z of [14, 26]) wild[2]!.add(rowsStack([["horn-sub-21", 2], ["horn-sub-21", 2], ["stack-mid-bass", 2], ["stack-mid-high", 2]], s * (26 + z * 0.3), z, -s * 0.6));
  for (let i = 0; i < 8; i++) wild[2]!.add(beam(i + 3, (i < 4 ? -31 : 31) + ((i % 4) - 1.5) * 1.2, 15, -2));
  for (let i = 0; i < 12; i++) wild[0]!.add(beam(i + 5, -18 + (i * 36) / 11, roof - 1.6, -1.2));
  g.add(...wild);

  const fw = fireworks(fireworkBursts(cut, ground));
  g.add(fw.g);
  const start = cues(cut).find((c) => c.layer.id === "gathering")?.at ?? 0, c = new THREE.Color(), lo = new THREE.Color();
  const tick = (t: number) => {
    p.tick(t);
    fw.tick(t);
    // the fireworks stay bright over the end card, where the rest of the stage dims under it
    for (const m of Array.isArray(fw.g.material) ? fw.g.material : [fw.g.material]) m.opacity = 1;
    const b = (t * BPM) / 60, at = localeAt(b - start), i = Math.min(LOCALES.length - 2, Math.floor(at)), f = at - i;
    // the ground turns the next place round behind the stage; the floor and the sky follow it
    susan.rotation.y = -at * span;
    const mat = floor.material;
    if (mat instanceof THREE.MeshStandardMaterial) mat.color.copy(lo.set(LOCALES[i]!.ground[0])).lerp(c.set(LOCALES[i + 1]!.ground[0]), f);
    const colAttr = sky.attributes.color!;
    for (let v = 0; v < colAttr.count; v++) { const row = Math.floor(v / 49); c.copy(skies[i]![row]!).lerp(skies[i + 1]![row]!, f); colAttr.setXYZ(v, c.r, c.g, c.b); }
    colAttr.needsUpdate = true;
    moon.visible = at < 2.5;
    // each level rises out of the floor as its place turns in
    wild.forEach((w, k) => { const s = Math.min(1, Math.max(0, at - k)); w.visible = s > 0.01; w.scale.set(1, Math.max(0.01, s), 1); });
    const pace = 1 + at * 0.5;
    beams.forEach((m, k) => { m.rotation.set(0.55 + Math.sin(t * 0.9 * pace + k) * 0.3, 0, Math.sin(t * 0.7 * pace + k * 1.3) * 0.5); });
    lasers.forEach((m, k) => { m.rotation.set(1.15 + Math.sin(t * 2.1 + k * 0.7) * 0.18, 0, Math.sin(t * 1.3 + k * 0.4) * 0.9); });
    // the crowd jumps on the beat, higher the wilder it gets
    const jump = Math.min(1, at) * 0.25 + Math.max(0, at - 1) * 0.15;
    for (const fr of front) fr.root.position.y = ground + jump * Math.max(0, Math.sin((b + fr.k * 0.3) * Math.PI));
    far.position.y = jump * 0.6 * Math.max(0, Math.sin((b + 0.15) * Math.PI));
  };
  return { g: fitted(g, VIEW / 60), tick };
}

/** Each layer's model, and how it moves: `turn` spins slowly, `sway` rocks either side of its pose; `tick` poses
 *  what moves inside it (the player's strum) for the moment drawn. */
const BUILD: Record<LayerId, (cut: Cut, zones: Readonly<Record<string, ZoneData>>) => { g: THREE.Group; move: "turn" | "sway"; tick?: (t: number) => void }> = {
  electron: () => ({ g: electronCloud(), move: "turn" }),
  atom: () => ({ g: siAtom(), move: "turn" }),
  lattice: () => ({ g: crystal([{ kind: "P" }, { kind: "B" }]), move: "turn" }),
  junction: () => ({ g: fitted(pnJunction({ seed: 7 }).group, 1.25 / 12), move: "sway" }),
  diode: () => ({ g: closeDiode(), move: "sway" }),
  board: () => ({ g: board(), move: "turn" }),
  pedal: () => ({ g: pedal(), move: "turn" }),
  player: () => ({ ...playerLayer(), move: "sway" }),
  gathering: (cut, zones) => ({ ...gatheringLayer(cut, zones), move: "sway" }),
};

const smooth = (x: number) => { const k = Math.min(1, Math.max(0, x)); return k * k * (3 - 2 * k); };
const el = <K extends keyof HTMLElementTagNameMap>(tag: K, cls: string, text?: string) => {
  const e = document.createElement(tag);
  e.className = cls;
  if (text !== undefined) e.textContent = text;
  return e;
};

/** A wobble that never repeats inside a few seconds: three sines, -1 to 1, a different one for each `k`. */
const wob = (t: number, k: number) => Math.sin(t * 13.1 + k * 1.7) * 0.5 + Math.sin(t * 7.3 + k * 2.9) * 0.35 + Math.sin(t * 23.7 + k * 4.1) * 0.15;

/** The drone shot, on a cut that opens out from the player to the Desert Gathering: as the zoom pulls out of the
 *  studio the camera lifts off the stage (a few beats of a drone's wobble, world units), slows to a hover over the
 *  crowd on the drop while it tilts up to the sky over the stage, then flies forward over the crowd toward the stage
 *  on a curve, banking into it, to the end of the cut. All of it from the beat `b`, so a frame is the same every time. */
function droneShot(cut: Cut) {
  const at = LAYERS.findIndex((l) => l.id === "gathering"), n = cut.layers.length, c = cues(cut);
  if (cut.layers[n - 1] !== "gathering" || n < 2) return null;
  const from = c[n - 2]!.at, drop = c[n - 1]!.at, span = drop - from, last = timeline(cut).beats, prev = at - 1;
  const lift = [from + span * 0.12, from + span * 0.5] as const;
  // in the stage's metres: the hover looks up over the stage, the curve swings out left, the flight ends over the front of the crowd
  const hover = new THREE.Vector3(0, 8, -4), side = new THREE.Vector3(-30, 30, 46), end = new THREE.Vector3(-22, 36, 92), sky = new THREE.Vector3(0, 12, -40);
  const v = new THREE.Vector3(), w = new THREE.Vector3(), x = new THREE.Vector3(), shake = new THREE.Vector3(), lookAt = new THREE.Vector3();
  return {
    at,
    /** Where the zoom is: the pull-out from the player eases to a stop on the drop and holds there (no drift on). */
    zoom(b: number, z: number): number {
      if (b < from) return z;
      const p = Math.min(1, (b - from) / span);
      return prev + p + p * p - p * p * p;
    },
    pose(b: number, t: number, start: THREE.Vector3) {
      const u = (b - lift[0]) / (lift[1] - lift[0]), e = u > 0 && u < 1 ? smooth(u / 0.15) * (1 - smooth((u - 0.25) / 0.75)) : 0;
      shake.set(wob(t, 1) * 0.012, wob(t, 2) * 0.01 + e * 0.006, wob(t, 3) * 0.008).multiplyScalar(e);
      const fly = b > drop ? smooth((b - drop) / (last - drop)) : 0;
      lookAt.copy(hover).multiplyScalar(smooth((b - (drop - 5)) / 5)).lerp(sky, fly);
      let pos: THREE.Vector3 | null = null;
      if (fly > 0) {
        // a curve from where the camera hovers, out past `side`, to `end`
        const k = 1 - fly;
        pos = v.copy(start).multiplyScalar(k * k).add(w.copy(side).multiplyScalar(2 * fly * k)).add(x.copy(end).multiplyScalar(fly * fly));
      }
      return { from: pos, look: lookAt, shake, roll: wob(t, 4) * 0.025 * e + Math.sin(Math.PI * fly) * 0.06 };
    },
  };
}

export interface Trailer { cut: Cut; seconds: number; frame: (t: number) => void; dispose: () => void }

/** The trailer for `cut`, drawn into `host` (which it fills). Nothing moves by itself: `frame(t)` draws the moment `t`. */
export function mountTrailer(host: HTMLElement, cut: Cut = CUTS.out, zones: Readonly<Record<string, ZoneData>> = {}): Trailer {
  host.classList.add("qt");
  const renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
  renderer.setPixelRatio(1);
  renderer.setClearColor(SKY);
  host.append(renderer.domElement);
  const scene = new THREE.Scene();
  scene.add(new THREE.HemisphereLight(0xdfe6ee, 0x1a1410, 1.4));
  const sun = new THREE.DirectionalLight(0xffffff, 1.8);
  sun.position.set(1.5, 3, 2);
  scene.add(sun);
  const camera = new THREE.PerspectiveCamera(38, 16 / 9, 0.01, 80);

  // only the layers this cut plays are built
  const used = new Set(cut.layers);
  const layers = LAYERS.map((l, i) => {
    if (!used.has(l.id)) return null;
    const { g, move, tick } = BUILD[l.id](cut, zones), holder = new THREE.Group(), mats = own(g), rest = g.rotation.y + (typeof g.userData.rock === "number" ? g.userData.rock : 0);
    holder.add(g);
    scene.add(holder);
    return { i, holder, inner: g, mats, move, rest, tick };
  });

  const cap = el("div", "qt-cap"), scale = el("div", "qt-scale"), card = el("div", "qt-card"), end = el("div", "qt-card qt-end");
  const capName = el("b", "", ""), capLine = el("span", ""), capDrawn = el("small", ""), capStep = el("i", "");
  cap.append(capStep, capName, capLine, capDrawn);
  const width = el("b", ""), ruler = el("div", "qt-ruler"), mark = el("span", "qt-mark");
  ruler.append(mark);
  scale.append(width, el("span", "", "view across"), ruler);
  card.append(el("small", "", "Qollab Studio Tour"), el("b", "", cut.card.title), el("span", "", cut.card.line));
  end.append(el("b", "", cut.end.title), el("span", "", cut.end.line));
  host.append(cap, scale, card, end);
  // the ruler runs from the smallest layer's width to the biggest's, in log
  const lo = Math.log10(LAYERS[0]!.across), hi = Math.log10(LAYERS[LAYERS.length - 1]!.across);

  // where the camera sits for the zoom: the layers grow past it, it never moves, except on the drone shot
  const base = new THREE.Vector3();
  const size = () => {
    const w = Math.max(1, host.clientWidth), h = Math.max(1, host.clientHeight);
    renderer.setSize(w, h);
    camera.aspect = w / h;
    base.set(0, 0.95, 1.9).multiplyScalar(Math.max(1, 1.1 / camera.aspect));
    camera.position.copy(base);
    camera.lookAt(0, 0, 0);
    camera.updateProjectionMatrix();
  };
  size();
  let shown = -2;
  const drone = droneShot(cut), look = new THREE.Vector3(), at = new THREE.Vector3();

  const frame = (t: number) => {
    const f = frameAt(cut, t), b = (t * BPM) / 60, zoom = drone ? drone.zoom(b, f.zoom) : f.zoom, across = drone ? acrossAt(zoom) : f.across;
    for (const l of layers) {
      if (!l) continue;
      const d = l.i - zoom, alpha = smooth((0.85 - Math.abs(d)) / 0.5) * (1 - f.end * 0.65);
      l.holder.visible = alpha > 0.01;
      l.holder.scale.setScalar(Math.max(1e-4, GROW ** d));
      for (const m of l.mats) m.opacity = alpha * (typeof m.userData.full === "number" ? m.userData.full : 1);
      l.inner.rotation.y = l.move === "turn" ? l.rest + t * 0.14 + l.i : l.rest + Math.sin(t * 0.32 + l.i) * 0.3;
    }
    // what moves inside a layer is posed after the layer is placed: the player's hands are placed in the world
    scene.updateMatrixWorld(true);
    for (const l of layers) if (l?.holder.visible) l.tick?.(t);
    camera.position.copy(base);
    look.set(0, 0, 0);
    const stage = drone ? layers[drone.at]?.inner : undefined;
    if (drone && stage) {
      // the drone's way is in the stage's own metres, from wherever the zoom left the camera
      const shot = drone.pose(b, t, stage.worldToLocal(at.copy(base)));
      if (shot.from) camera.position.copy(stage.localToWorld(shot.from));
      camera.position.add(shot.shake);
      stage.localToWorld(look.copy(shot.look));
      camera.lookAt(look);
      camera.rotateZ(shot.roll);
    } else camera.lookAt(look);
    // at the Event, each place the ground turns round gets its own caption, from halfway through its turn
    const into = f.shown >= 0 && cut.layers[f.shown] === "gathering" ? b - (cues(cut)[f.shown]?.at ?? 0) : -1;
    const li = into < 0 ? 0 : Math.max(0, LOCALES.findLastIndex((l) => into >= l.at + TURN / 2));
    let fade = f.caption;
    if (li > 0) fade = smooth((into - LOCALES[li]!.at - TURN / 2) / 0.75);
    const next = into < 0 ? undefined : LOCALES[li + 1];
    if (next) fade = Math.min(fade, 1 - smooth((into - next.at - TURN / 2 + 0.75) / 0.75));
    if (f.shown * 16 + li !== shown) {
      shown = f.shown * 16 + li;
      const layer = f.shown >= 0 ? LAYERS.find((x) => x.id === cut.layers[f.shown]) : undefined, place = li > 0 ? LOCALES[li] : undefined;
      capStep.textContent = layer ? `${f.shown + 1} of ${cut.layers.length}` : "";
      capName.textContent = place?.name ?? layer?.name ?? "";
      capLine.textContent = place?.line ?? layer?.line ?? "";
      capDrawn.textContent = into >= 0 ? `Ground: ${zones[LOCALES[li]!.zone]?.name ?? LOCALES[li]!.zone}` : layer?.drawn ?? "";
    }
    cap.style.opacity = String(f.shown >= 0 ? fade : 0);
    cap.style.transform = `translateY(${(1 - fade) * 10}px)`;
    width.textContent = readout(across);
    scale.style.opacity = String(1 - Math.max(f.card, f.end));
    mark.style.left = `${(100 * (Math.log10(across) - lo)) / (hi - lo)}%`;
    card.style.opacity = String(f.card);
    end.style.opacity = String(f.end);
    renderer.render(scene, camera);
  };

  const ro = new ResizeObserver(size);
  ro.observe(host);
  frame(0);
  return {
    cut, seconds: cutSeconds(cut), frame,
    dispose() {
      ro.disconnect();
      scene.traverse((o) => { if (o instanceof THREE.Mesh || o instanceof THREE.Points) o.geometry.dispose(); });
      for (const l of layers) for (const m of l?.mats ?? []) m.dispose();
      renderer.dispose();
      host.replaceChildren();
    },
  };
}
