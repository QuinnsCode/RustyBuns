// The place the game happens in, behind the play: content/world.json, drawn. It says the hour (0 to 24, left out: the plain
// dark sky) and the things standing in it: a kind, how far across (0 to 1), a size (1 is usual) and a colour. A new kind of
// thing is a name in its `kinds` and a drawing in DRAW below. Whoever makes the game sets the rest in its World panel.
import { clamp } from "@rustybuns/util";

export interface Thing { kind: string; x: number; size?: number; color?: string }
export interface Scene { kinds: string[]; hour?: number; things: Thing[] }

type Draw = (c: CanvasRenderingContext2D, color: string, dark: number) => void;
/** Each kind, drawn standing on 0,0 and about 100 high. `dark` is 0 at noon and 1 at night. */
const DRAW: { [kind: string]: { color: string; draw: Draw } } = {
  house: { color: "#c8553d", draw: (c, color, dark) => {
    c.fillStyle = color; c.fillRect(-40, -60, 80, 60);
    c.fillStyle = "#3a2a2a"; c.beginPath(); c.moveTo(-50, -60); c.lineTo(0, -100); c.lineTo(50, -60); c.fill(); c.fillRect(-10, -30, 20, 30);
    c.fillStyle = dark > 0.4 ? "#ffd98a" : "#a9c7d8"; c.fillRect(-32, -48, 16, 16); c.fillRect(16, -48, 16, 16);
  } },
  tree: { color: "#3f7d4e", draw: (c, color) => {
    c.fillStyle = "#5b4030"; c.fillRect(-6, -36, 12, 36);
    c.fillStyle = color; for (const [x, y, r] of [[0, -76, 26], [-18, -52, 22], [18, -52, 22]] as const) { c.beginPath(); c.arc(x, y, r, 0, Math.PI * 2); c.fill(); }
  } },
  lamp: { color: "#ffd98a", draw: (c, color, dark) => {
    c.fillStyle = "#2c3440"; c.fillRect(-3, -84, 6, 84);
    if (dark > 0.4) { c.globalAlpha = 0.22; c.fillStyle = color; c.beginPath(); c.arc(0, -90, 44, 0, Math.PI * 2); c.fill(); c.globalAlpha = 1; }
    c.fillStyle = color; c.beginPath(); c.arc(0, -90, 9, 0, Math.PI * 2); c.fill();
  } },
};

/** How dark an hour is: 0 through the middle of the day, 1 through the night, easing between them at dawn and dusk. */
export const darkAt = (hour: number) => clamp((Math.abs(hour - 13) - 5) / 3, 0, 1);

const mix = (a: readonly number[], b: readonly number[], t: number) => `rgb(${a.map((v, i) => Math.round(v + (b[i]! - v) * t)).join(" ")})`;

export function drawScene(c: CanvasRenderingContext2D, scene: Scene, W: number, H: number) {
  const { hour, things } = scene, dark = hour === undefined ? 1 : darkAt(hour), ground = H - 18;
  if (hour === undefined) c.fillStyle = "#101826";
  else {
    const sky = c.createLinearGradient(0, 0, 0, ground);
    sky.addColorStop(0, mix([74, 134, 184], [10, 14, 36], dark)); sky.addColorStop(1, mix([150, 186, 196], [48, 44, 86], dark));
    c.fillStyle = sky;
  }
  c.fillRect(0, 0, W, H);
  if (hour === undefined && !things.length) return;
  c.fillStyle = mix([74, 112, 66], [24, 36, 44], dark); c.fillRect(0, ground, W, H - ground);
  for (const t of things) {
    // A kind with no drawing yet stands as a plain block, so it is seen and not lost.
    const k = DRAW[t.kind] ?? { color: "#8a8f98", draw: ((d, color) => { d.fillStyle = color; d.fillRect(-20, -40, 40, 40); }) satisfies Draw };
    c.save(); c.translate(t.x * W, ground); c.scale(t.size ?? 1, t.size ?? 1); k.draw(c, t.color ?? k.color, dark); c.restore();
  }
}
