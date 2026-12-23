// Two places to sit in the gear room: the computer (QDAW on its screen, a pair of speakers, a small keyboard) and the
// CAD bench (a circuit board on its screen, a pedal open on the mat). Built here from boxes on the studios' photo
// surfaces. Each faces +z from its own middle; where they stand is lounge-plan.ts. Browser only.
import * as THREE from "three";
import { surface } from "../studio/look.ts";
import { token } from "../tokens.ts";
import { trackColor } from "../ui/colors.ts";
import { mulberry32 } from "@rustybuns/util";
import { BENCH_AT, BENCH_SIZE, COMPUTER_AT, COMPUTER_SIZE } from "./lounge-plan.ts";

const std = (color: number, roughness = 0.6, metalness = 0) => new THREE.MeshStandardMaterial({ color, roughness, metalness });
function put(g: THREE.Group, geo: THREE.BufferGeometry, m: THREE.Material, x: number, y: number, z: number): THREE.Mesh {
  const o = new THREE.Mesh(geo, m);
  o.position.set(x, y, z); o.castShadow = o.receiveShadow = true;
  g.add(o);
  return o;
}
const box = (g: THREE.Group, w: number, h: number, d: number, m: THREE.Material, x: number, y: number, z: number) => put(g, new THREE.BoxGeometry(w, h, d), m, x, y, z);

/** A top `h` high on two steel frames, set back from its ends. */
function table(g: THREE.Group, [w, d]: readonly [number, number], h: number, thick: number, top: THREE.Material) {
  const steel = std(0x22262a, 0.5, 0.6);
  box(g, w, thick, d, top, 0, h - thick / 2, 0);
  for (const x of [-w / 2 + 0.1, w / 2 - 0.1]) {
    for (const z of [-d / 2 + 0.06, d / 2 - 0.06]) box(g, 0.05, h - thick, 0.05, steel, x, (h - thick) / 2, z);
    box(g, 0.05, 0.05, d - 0.12, steel, x, 0.12, 0);
  }
  box(g, w - 0.2, 0.05, 0.05, steel, 0, 0.35, -d / 2 + 0.06);
}
/** A monitor on a stand at `y`, its picture drawn once and lit from behind. */
function screen(g: THREE.Group, w: number, y: number, z: number, paint: (c: CanvasRenderingContext2D, w: number, h: number) => void) {
  const h = w * 0.5625, shell = std(0x101214, 0.45), c = document.createElement("canvas"), W = 1280, H = 720;
  c.width = W; c.height = H;
  const ctx = c.getContext("2d");
  if (ctx) paint(ctx, W, H);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
  box(g, w + 0.024, h + 0.024, 0.025, shell, 0, y + 0.13 + h / 2, z);
  box(g, 0.05, 0.2, 0.03, shell, 0, y + 0.1, z - 0.03);
  box(g, 0.26, 0.012, 0.18, shell, 0, y + 0.006, z);
  put(g, new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ map: t, toneMapped: false }), 0, y + 0.13 + h / 2, z + 0.0135).castShadow = false;
}
/** A lamp over the top: its arm, its shade, and the pool it throws. */
function lamp(g: THREE.Group, x: number, y: number, z: number) {
  const black = std(0x17191b, 0.4, 0.4);
  put(g, new THREE.CylinderGeometry(0.08, 0.09, 0.02, 20), black, x, y + 0.01, z);
  put(g, new THREE.CylinderGeometry(0.009, 0.009, 0.5, 8), black, x, y + 0.26, z);
  put(g, new THREE.ConeGeometry(0.1, 0.12, 24, 1, true), black, x, y + 0.53, z + 0.04).rotation.x = 0.35;
  put(g, new THREE.SphereGeometry(0.03, 12, 10), new THREE.MeshStandardMaterial({ color: 0x000000, emissive: 0xffc489, emissiveIntensity: 5 }), x, y + 0.5, z + 0.05).castShadow = false;
  const l = new THREE.PointLight(0xffc489, 1.6, 2.6, 2);
  l.position.set(x, y + 0.44, z + 0.12);
  g.add(l);
}

/** QDAW's song on the computer's screen: tracks of clips under a ruler, and the playhead. */
function song(c: CanvasRenderingContext2D, w: number, h: number) {
  const rnd = mulberry32(9), left = 170, top = 70, rows = 8, row = (h - top - 16) / rows;
  c.fillStyle = token("--qs-bg"); c.fillRect(0, 0, w, h);
  c.fillStyle = token("--qs-panel"); c.fillRect(0, 0, w, 52); c.fillRect(0, 52, left - 10, h);
  c.fillStyle = token("--qs-main"); c.beginPath(); c.moveTo(w / 2 - 12, 13); c.lineTo(w / 2 + 14, 26); c.lineTo(w / 2 - 12, 39); c.fill();
  for (let r = 0; r < rows; r++) {
    const y = top + r * row;
    c.fillStyle = trackColor(r);
    c.fillRect(14, y + 8, 8, row - 20); c.globalAlpha = 0.5; c.fillRect(34, y + row / 2 - 8, 60 + rnd() * 50, 8); c.globalAlpha = 1;
    for (let x = left; x < w - 40;) {
      const len = (1 + Math.floor(rnd() * 3)) * 92;
      if (rnd() > 0.28) {
        c.globalAlpha = 0.3; c.fillStyle = trackColor(r); c.fillRect(x, y + 4, len - 6, row - 12); c.globalAlpha = 1;
        c.fillRect(x, y + 4, len - 6, 9);
        for (let n = x + 6; n < x + len - 18; n += 11) { const a = 4 + rnd() * (row - 40); c.fillRect(n, y + 18 + (row - 36 - a) / 2, 6, a); }
      }
      x += len;
    }
  }
  c.fillStyle = token("--qs-text"); c.fillRect(w * 0.46, 56, 3, h);
}
/** A pedal's board on the bench's screen: pads, traces at 45 degrees, chips. */
function pcb(c: CanvasRenderingContext2D, w: number, h: number) {
  const rnd = mulberry32(21), gold = token("--qs-main");
  c.fillStyle = token("--qs-bg"); c.fillRect(0, 0, w, h);
  c.fillStyle = "#12352a"; c.beginPath(); c.roundRect(150, 50, w - 300, h - 100, 28); c.fill();
  c.lineWidth = 6; c.lineCap = c.lineJoin = "round";
  for (let i = 0; i < 26; i++) {
    const x = 210 + rnd() * (w - 620), y = 100 + rnd() * (h - 200), a = 50 + rnd() * 120, up = (rnd() > 0.5 ? 1 : -1) * (20 + rnd() * 60);
    const y2 = Math.min(h - 90, Math.max(90, y + up));
    c.strokeStyle = c.fillStyle = i % 4 ? gold : token("--qs-accent");
    c.beginPath(); c.moveTo(x, y); c.lineTo(x + a, y); c.lineTo(x + a + Math.abs(y2 - y), y2); c.lineTo(x + a * 1.8 + Math.abs(y2 - y), y2); c.stroke();
    for (const [px, py] of [[x, y], [x + a * 1.8 + Math.abs(y2 - y), y2]] as const) { c.beginPath(); c.arc(px, py, 12, 0, 7); c.fill(); }
  }
  for (const [x, y] of [[380, 190], [700, 400], [860, 170]] as const) {
    c.fillStyle = "#0c0d0f"; c.fillRect(x, y, 130, 84);
    c.fillStyle = "#d8d8d4"; for (let p = 0; p < 4; p++) { c.fillRect(x + 12 + p * 31, y - 16, 14, 16); c.fillRect(x + 12 + p * 31, y + 84, 14, 16); }
  }
}

function computer(): THREE.Group {
  const g = new THREE.Group(), y = 0.75, black = std(0x15171a, 0.55), white = std(0xe9e6df, 0.4);
  table(g, COMPUTER_SIZE, y, 0.035, surface("wood", "#8a6240"));
  screen(g, 0.78, y, -0.14, song);
  for (const x of [-0.58, 0.58]) {
    box(g, 0.19, 0.3, 0.22, black, x, y + 0.15, -0.14);
    for (const [r, cy] of [[0.068, 0.1], [0.026, 0.235]] as const) put(g, new THREE.CylinderGeometry(r, r * 0.8, 0.012, 28).rotateX(Math.PI / 2), std(0xd8b25a, 0.5), x, y + cy, -0.026);
  }
  // a small keyboard for notes, its black keys in twos and threes
  box(g, 0.62, 0.045, 0.19, black, -0.08, y + 0.0225, 0.2);
  for (let i = 0; i < 22; i++) {
    box(g, 0.0245, 0.012, 0.12, white, -0.08 - 0.284 + i * 0.027, y + 0.05, 0.225);
    if (![2, 6].includes(i % 7) && i < 21) box(g, 0.014, 0.014, 0.075, black, -0.08 - 0.2705 + i * 0.027, y + 0.06, 0.203);
  }
  put(g, new THREE.CylinderGeometry(0.038, 0.034, 0.09, 20), std(0xb5533c, 0.5), 0.36, y + 0.045, 0.16);
  lamp(g, 0.42, y, -0.2);
  return g;
}

function cadBench(): THREE.Group {
  const g = new THREE.Group(), y = 0.92, steel = std(0x9aa0a5, 0.35, 0.8), dark = std(0x1a1c1f, 0.55);
  table(g, BENCH_SIZE, y, 0.07, surface("wood", "#6e4e33"));
  // the board behind it, with the hand tools hung in a row
  box(g, BENCH_SIZE[0], 0.95, 0.025, surface("wood", "#a58258"), 0, y + 0.5, -BENCH_SIZE[1] / 2 + 0.02);
  for (let i = 0; i < 5; i++) {
    const x = -0.8 + i * 0.075, h = 0.13 + (i % 3) * 0.03;
    box(g, 0.012, h, 0.012, steel, x, y + 0.72 - h / 2, -0.34);
    put(g, new THREE.CylinderGeometry(0.014, 0.014, 0.1, 12), std([0xb5432f, 0xd8a32c, 0x2f6f8a][i % 3]!, 0.5), x, y + 0.77, -0.34);
  }
  screen(g, 0.72, y, -0.2, pcb);
  // the mat, and a pedal open on it: its box, its board and two knobs off to the side
  box(g, 0.6, 0.004, 0.32, std(0x1f5b4a, 0.8), 0, y + 0.003, 0.17);
  box(g, 0.13, 0.035, 0.2, std(0xd06a2c, 0.35, 0.4), -0.17, y + 0.022, 0.17);
  box(g, 0.1, 0.004, 0.13, std(0x12352a, 0.5), 0.03, y + 0.008, 0.17);
  for (const [x, z] of [[0, 0.13], [0.04, 0.15], [0.02, 0.2], [0.06, 0.21]] as const) box(g, 0.02, 0.012, 0.014, dark, x, y + 0.015, z);
  for (const z of [0.12, 0.2]) put(g, new THREE.CylinderGeometry(0.013, 0.016, 0.02, 20), dark, 0.17, y + 0.015, z);
  // the soldering iron in its stand
  box(g, 0.11, 0.03, 0.08, dark, 0.52, y + 0.015, 0.12);
  put(g, new THREE.CylinderGeometry(0.009, 0.003, 0.2, 12), steel, 0.52, y + 0.1, 0.12).rotation.x = 0.6;
  put(g, new THREE.CylinderGeometry(0.013, 0.013, 0.1, 12), std(0x2f6f8a, 0.5), 0.52, y + 0.2, 0.19).rotation.x = 0.6;
  // drawers of parts
  for (let r = 0; r < 4; r++) for (let k = 0; k < 3; k++) box(g, 0.085, 0.055, 0.14, std([0x4a6a78, 0x8a8f94][(r + k) % 2]!, 0.5), 0.56 + k * 0.095, y + 0.03 + r * 0.063, -0.24);
  lamp(g, -0.56, y, -0.12);
  return g;
}

/** Both desks where they stand in the bay. */
export function desks(): THREE.Group {
  const g = new THREE.Group();
  for (const [o, at, yaw] of [[computer(), COMPUTER_AT, -Math.PI / 2], [cadBench(), BENCH_AT, Math.PI / 2]] as const) {
    o.position.set(at[0], 0, at[1]); o.rotation.y = yaw;
    g.add(o);
  }
  return g;
}
