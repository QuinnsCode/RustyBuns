// The gear room's chalkboard, on the brick over the rack: the lesson that is on, in chalk. Its title, each step (a
// tick on the ones done, the next one in yellow with how to do it), and under them what is in the way or how far along
// you are. With no lesson on it lists what you can build here. The same words as the start card (menu-card.ts) and the
// card at the top left while you play (../studio/lesson-card.ts). Browser only.
import * as THREE from "three";
import type { LessonView } from "../studio/page-lesson.ts";
import { surface } from "../studio/look.ts";
import { BAY } from "./lounge-plan.ts";
import { BUILDS, stepWords } from "./menu-card.ts";

export type BoardLine = { text: string; how?: string; mark?: "done" | "next" };
export type BoardWords = { title: string; lines: BoardLine[]; foot: string };

/** What the board says for a lesson as it stands (null: none on). `done` is the line under a finished lesson; on a touch
 *  screen the foot says how to get about by touch, not the keys. */
export function boardWords(s: LessonView | null, done: string, touch = false): BoardWords {
  if (!s) return { title: "Gear room: build what you like", lines: BUILDS.map((b) => ({ text: b.words })), foot: touch ? "Stick to walk, drag to look, tap to use what's ahead. Pause has the lesson" : "Esc pauses: the lesson and the keys are there" };
  const lines = s.steps.map((st, i): BoardLine => {
    const w = stepWords(st.job);
    return st.done ? { text: w.what, mark: "done" } : i === s.next ? { text: w.what, how: w.how || undefined, mark: "next" } : { text: w.what };
  });
  const why = s.next >= 0 ? s.steps[s.next]!.why : null;
  return { title: `Lesson: ${s.title}`, lines, foot: s.done ? s.end ?? done : why ?? `Step ${s.next + 1} of ${s.steps.length}` };
}

const W = 3.0, H = 1.25, PX = 1280, PY = Math.round((PX * H) / W), PAD = 56;
const CHALK = "#f1eee4", YELLOW = "#ffd772", FAINT = "#a9b8ad", FONT = "'Exo 2', 'Josefin Sans', sans-serif";

function wrap(c: CanvasRenderingContext2D, text: string, width: number): string[] {
  const out: string[] = [];
  let line = "";
  for (const word of text.split(" ")) {
    const next = line ? `${line} ${word}` : word;
    if (line && c.measureText(next).width > width) { out.push(line); line = word; } else line = next;
  }
  if (line) out.push(line);
  return out;
}

/** Chalk the words on the slate. Returns false when they don't fit at this size (`k` scales the type). */
function draw(c: CanvasRenderingContext2D, b: BoardWords, k: number, dry: boolean): boolean {
  const big = 58 * k, body = 40 * k, small = 31 * k, left = PAD + 62 * k, width = PX - left - PAD;
  if (!dry) {
    c.fillStyle = "#25322c"; c.fillRect(0, 0, PX, PY);
    // the dust a wiped board keeps
    for (let i = 0; i < 26; i++) {
      const x = (i * 613) % PX, y = (i * 271) % PY;
      c.fillStyle = `rgba(235,240,232,${0.018 + (i % 5) * 0.006})`;
      c.beginPath(); c.ellipse(x, y, 190 + (i % 7) * 30, 34 + (i % 4) * 16, ((i % 9) - 4) * 0.12, 0, Math.PI * 2); c.fill();
    }
  }
  c.textBaseline = "top"; c.textAlign = "left";
  let y = PAD;
  c.font = `700 ${big}px ${FONT}`;
  c.fillStyle = CHALK;
  for (const l of wrap(c, b.title, PX - PAD * 2)) { if (!dry) c.fillText(l, PAD, y); y += big * 1.12; }
  if (!dry) { c.strokeStyle = CHALK; c.lineWidth = 4; c.lineCap = "round"; c.beginPath(); c.moveTo(PAD, y + 4); c.lineTo(PX - PAD, y + 9); c.stroke(); }
  y += 30 * k;
  b.lines.forEach((l, i) => {
    const ink = l.mark === "next" ? YELLOW : l.mark === "done" ? FAINT : CHALK;
    c.font = `${l.mark === "next" ? 700 : 500} ${body}px ${FONT}`;
    c.fillStyle = c.strokeStyle = ink;
    if (!dry) {
      // its number, or a tick over it once done
      c.fillText(`${i + 1}.`, PAD, y);
      if (l.mark === "done") { c.lineWidth = 6; c.beginPath(); c.moveTo(PAD - 6, y + body * 0.55); c.lineTo(PAD + body * 0.3, y + body * 0.95); c.lineTo(PAD + body * 0.95, y - 2); c.stroke(); }
    }
    for (const t of wrap(c, l.text, width)) {
      if (!dry) {
        c.fillText(t, left, y);
        if (l.mark === "done") { c.lineWidth = 3; c.beginPath(); c.moveTo(left, y + body * 0.55); c.lineTo(left + c.measureText(t).width, y + body * 0.5); c.stroke(); }
      }
      y += body * 1.16;
    }
    if (l.how) {
      c.font = `500 ${small}px ${FONT}`;
      c.fillStyle = CHALK;
      for (const t of wrap(c, l.how, width)) { if (!dry) c.fillText(t, left, y); y += small * 1.2; }
    }
    y += 12 * k;
  });
  c.font = `500 ${small}px ${FONT}`;
  const foot = wrap(c, b.foot, PX - PAD * 2), top = PY - PAD - foot.length * small * 1.2;
  if (y > top - 8) return false;
  c.fillStyle = FAINT;
  if (!dry) foot.forEach((t, i) => c.fillText(t, PAD, top + i * small * 1.2));
  return true;
}

export interface Chalkboard { group: THREE.Group; write(b: BoardWords): void; words(): BoardWords | null }

/** The board on the back wall: a slate in a wooden frame with a chalk ledge. `write` redraws it when the words change. */
export function chalkboard(): Chalkboard {
  const g = new THREE.Group();
  g.name = "chalkboard";
  const el = document.createElement("canvas");
  el.width = PX; el.height = PY;
  const c = el.getContext("2d"), tex = new THREE.CanvasTexture(el);
  tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 8;
  // the slate glows a little with its own chalk, so it reads under the warm, low light of the bay
  const slate = new THREE.MeshStandardMaterial({ map: tex, emissiveMap: tex, emissive: 0xffffff, emissiveIntensity: 0.45, roughness: 0.95 });
  const wood = surface("wood", "#6b4a30");
  const frame = new THREE.Mesh(new THREE.BoxGeometry(W + 0.12, H + 0.12, 0.04), wood);
  const face = new THREE.Mesh(new THREE.PlaneGeometry(W, H), slate);
  face.position.z = 0.021;
  const ledge = new THREE.Mesh(new THREE.BoxGeometry(W + 0.12, 0.025, 0.09), wood);
  ledge.position.set(0, -H / 2 - 0.06, 0.045);
  g.add(frame, face, ledge);
  const stick = new THREE.MeshStandardMaterial({ color: 0xf1eee4, roughness: 1 });
  for (const [x, turn, colour] of [[-1.1, 0.2, 0xf1eee4], [-0.98, -0.4, 0xffd772], [0.9, 0.1, 0xf1eee4]] as const) {
    const s = new THREE.Mesh(new THREE.CylinderGeometry(0.006, 0.006, 0.07, 8).rotateZ(Math.PI / 2), colour === 0xf1eee4 ? stick : new THREE.MeshStandardMaterial({ color: colour, roughness: 1 }));
    s.position.set(x, -H / 2 - 0.04, 0.055); s.rotation.y = turn;
    g.add(s);
  }
  g.position.set(0.05, 2.36, BAY.z0 + 0.02);

  let said: BoardWords | null = null, key = "";
  const paint = () => {
    if (!c || !said) return;
    // as big as the words allow: a short lesson is read from across the room
    let k = 1.7;
    while (k > 0.6 && !draw(c, said, k, true)) k -= 0.05;
    draw(c, said, k, false);
    tex.needsUpdate = true;
  };
  // the page's type may land after the first words do
  void document.fonts?.ready.then(paint);
  return {
    group: g,
    write(b) {
      const k = JSON.stringify(b);
      if (k === key) return;
      key = k; said = b;
      paint();
    },
    words: () => said,
  };
}
