// The Eurorack wall (addables.ts `eurorack-wall`, WALL.md "Planning a rack"): a shop's try-it wall of modular cases,
// standing in the live room from the start and addable to any room. Every case is the demo wall's (src/wall/eurorack-
// demos.ts) at true size: its rows 133.35 mm apart, each panel its HP's width, knobs, jacks and cables where the
// builder draws them (src/eurorack/face.ts). A click on it opens the builder (/eurorack.html), where each one plays.
import * as THREE from "three";
import { DEMOS } from "../wall/eurorack-demos.ts";
import type { Rack } from "../wall/eurorack.ts";
import { lessonStart } from "../eurorack/lessons.ts";
import { rackBox, rackCanvas } from "../eurorack/face.ts";
import { surface } from "./look.ts";

/** The wall's size, metres, and where its middle stands (a click there opens the builder). */
export const EURO_WALL = { w: 2.4, h: 2.15, d: 0.06, middle: 1.4 } as const;

/** Pixels a millimetre on a case's face: a 84 HP case is about 1350 px across. */
const PX = 3;

function label(text: string, sub: string, w: number, h: number): THREE.Mesh {
  const c = document.createElement("canvas");
  c.width = Math.round(w * 1000); c.height = Math.round(h * 1000);
  const g = c.getContext("2d");
  if (g) {
    g.fillStyle = "#1d1f22"; g.fillRect(0, 0, c.width, c.height);
    g.fillStyle = "#f4f1ec"; g.textBaseline = "middle";
    g.font = `700 ${Math.round(c.height * 0.42)}px system-ui, sans-serif`; g.fillText(text, c.height * 0.3, c.height * 0.36, c.width - c.height * 0.6);
    g.fillStyle = "#b5774a"; g.font = `500 ${Math.round(c.height * 0.24)}px system-ui, sans-serif`; g.fillText(sub, c.height * 0.3, c.height * 0.76, c.width - c.height * 0.6);
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ map: t, toneMapped: false }));
}

/** One case hung on the wall: its wooden box, its face, its name plate under it. Its top middle at (x, top). */
function hung(r: Rack, name: string, x: number, top: number): THREE.Group {
  const g = new THREE.Group(), b = rackBox(r), w = b.w / 1000, h = b.h / 1000, deep = (b.c.depth + 20) / 1000;
  const box = new THREE.Mesh(new THREE.BoxGeometry(w, h, deep), surface("wood", "#6b4a2e"));
  box.position.set(0, -h / 2, deep / 2);
  const t = new THREE.CanvasTexture(rackCanvas(r, PX));
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  const face = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshStandardMaterial({ map: t, roughness: 0.55, metalness: 0.1 }));
  face.position.set(0, -h / 2, deep + 0.001);
  const plate = label(name, `${b.c.name}`, Math.min(w, 0.42), 0.06);
  plate.position.set(0, -h - 0.05, 0.012);
  g.add(box, face, plate);
  g.position.set(x, top, EURO_WALL.d);
  return g;
}

/** The whole wall: a slatted board on two feet, a sign on top, the demo cases in two rows. Its front faces +z. */
export function eurorackWall(): THREE.Group {
  const g = new THREE.Group(), steel = surface("steel", "#1b1c1f");
  const board = new THREE.Mesh(new THREE.BoxGeometry(EURO_WALL.w, EURO_WALL.h - 0.1, EURO_WALL.d), surface("tolex", "#2a2c30"));
  board.position.set(0, 0.1 + (EURO_WALL.h - 0.1) / 2, EURO_WALL.d / 2);
  g.add(board);
  // the slats a shop hangs things from, every 76 mm (3 in)
  for (let y = 0.2; y < EURO_WALL.h - 0.05; y += 0.076) {
    const slat = new THREE.Mesh(new THREE.BoxGeometry(EURO_WALL.w, 0.006, 0.008), steel);
    slat.position.set(0, y, EURO_WALL.d + 0.004);
    g.add(slat);
  }
  for (const x of [-EURO_WALL.w / 2 + 0.15, EURO_WALL.w / 2 - 0.15]) {
    const foot = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.04, 0.35), steel);
    foot.position.set(x, 0.02, 0.12);
    g.add(foot);
  }
  const sign = label("EURORACK", "Every case at true size. Click to plan your own and hear these", 1.4, 0.16);
  sign.position.set(0, EURO_WALL.h - 0.12, EURO_WALL.d + 0.01);
  g.add(sign);
  // two rows: the bigger cases up top at eye height, the skiffs and the full desk below
  const top = DEMOS.filter((d) => d.rack.case !== "skiff-84"), low = DEMOS.filter((d) => d.rack.case === "skiff-84");
  const rows: { racks: [Rack, string][]; top: number }[] = [
    { racks: [...top.map((d): [Rack, string] => [d.rack, d.name]), [lessonStart("rack-power"), "Every module"]], top: 1.86 },
    { racks: low.map((d): [Rack, string] => [d.rack, d.name]), top: 1.18 },
  ];
  for (const row of rows) {
    const widths = row.racks.map(([r]) => rackBox(r).w / 1000), gap = 0.08, all = widths.reduce((s, w) => s + w, 0) + gap * (widths.length - 1);
    let x = -all / 2;
    row.racks.forEach(([r, name], i) => { g.add(hung(r, name, x + widths[i] / 2, row.top)); x += widths[i] + gap; });
  }
  return g;
}
