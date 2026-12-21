// The frame lab over a real fight (`?a=<id>&b=<id>&lab=1`, #8229): each body's hurtbox coloured by what it is this frame,
// each swing's and shape's hit area, a strip of the move's frames with a marker on now, slow motion and frame step.
// Off, it is never built. scripts/frames.ts prints the same numbers for the whole roster.
import * as THREE from "three";
import { arm, footprint, foeOf, HZ, poise, sweep, swingOf, warning, type Fighter, type Match, type V3 } from "./sim.ts";

export const SPEEDS = [1, 0.5, 0.25, 0.1, 0] as const;
/** What a fighter is this frame, for the colour of its box and the word on its strip. */
export type Phase = "free" | "guard" | "stunned" | "punish" | "can't be hit" | "armour" | "loses to a jab" | "winding up" | "live" | "recovering" | "dash" | "ledge";
const COLOR: Record<Phase, string> = {
  free: "#7ddc8a", guard: "#6aa8ff", stunned: "#b48cff", punish: "#ff3b5c", "can't be hit": "#ffffff", armour: "#ffc94d", "loses to a jab": "#ff9a3d",
  "winding up": "#e8e29a", live: "#ff4f2e", recovering: "#8b93a1", dash: "#8fe3ff", ledge: "#8fe3ff",
};
export function phaseOf(f: Fighter): Phase {
  if (f.open > 0) return "punish";
  if (f.invuln > 0) return "can't be hit";
  if (f.state === "stun") return "stunned";
  if (f.state !== "attack" || !f.act) return f.state === "attack" || f.state === "free" ? "free" : f.state;
  const fr = swingOf(f), p = poise(f);
  if (f.t >= fr.startup + fr.active) return "recovering";
  if (f.t >= fr.startup) return "live";
  return p === "armour" ? "armour" : p === "open" ? "loses to a jab" : "winding up";
}

const line = (hex: string) => new THREE.LineBasicMaterial({ color: hex, depthTest: false, transparent: true });

export class Lab {
  speed: number = 1;
  private owed = 0;
  private group = new THREE.Group();
  private panel = document.createElement("aside");
  private boxes: THREE.LineSegments[] = [];
  private wedge: THREE.LineLoop[] = [];
  private of: Match | null = null;
  /** The last clean hit: when each side was free again after it, and what that made it worth. */
  private last: { by: number; on: number; move: string; byFree: number; onFree: number } | null = null;
  private seen = -1;

  constructor(private scene: THREE.Scene) {
    this.group.renderOrder = 10;
    this.panel.id = "lab";
    this.panel.setAttribute("aria-label", "Frame lab");
    this.panel.innerHTML = `<style>#moveKeys{display:none!important}#lab{position:fixed;left:50%;bottom:10px;transform:translateX(-50%);z-index:30;width:min(720px,calc(100vw - 16px));padding:8px 10px;background:#12151bdd;color:#eef;font:600 12px/1.35 ui-monospace,Menlo,monospace;border-radius:8px;box-sizing:border-box}
#lab .row{display:grid;grid-template-columns:minmax(0,1fr) auto;gap:2px 8px;margin-top:6px}#lab .row b{white-space:nowrap;overflow:hidden;text-overflow:ellipsis}#lab .bar{grid-column:1/-1;display:flex;height:12px;position:relative;background:#252b35}#lab .bar i{height:100%}#lab .bar u{position:absolute;top:-2px;bottom:-2px;width:2px;background:#fff}
#lab nav{display:flex;gap:4px;align-items:center;flex-wrap:wrap}#lab button{font:inherit;color:inherit;background:#2b3240;border:0;border-radius:5px;padding:5px 9px;min-height:28px}#lab button[aria-pressed=true]{background:#ffc94d;color:#12151b}#lab .worth{margin-left:auto}</style>
<nav>${SPEEDS.map((s) => `<button data-speed="${s}">${s ? `${s}x` : "Pause"}</button>`).join("")}<button data-step>Step</button><span class="worth"></span></nav><div class="rows"></div>`;
    this.panel.addEventListener("click", (e) => {
      const b = e.target instanceof Element ? e.target.closest<HTMLElement>("button") : null;
      if (!b) return;
      if (b.dataset.speed !== undefined) this.speed = Number(b.dataset.speed); else this.step();
      b.blur(); // or Space, the jump, presses it again
      this.buttons();
    });
    document.body.append(this.panel);
    scene.add(this.group);
    this.buttons();
  }
  /** Play at this speed (0 pauses). */
  play(speed: number) { this.speed = speed; this.buttons(); }
  /** Play `n` ticks from a pause. */
  step(n = 1) { this.speed = 0; this.owed += n; this.buttons(); }
  /** Real seconds in, fight seconds out. */
  pace(dt: number): number {
    const n = Math.min(this.owed, 4); // a long step plays over a few drawn frames: the bodies' springs can't take a second at once
    this.owed -= n;
    return dt * this.speed + (n ? n / HZ + 1e-9 : 0);
  }
  private buttons() { for (const b of this.panel.querySelectorAll<HTMLElement>("[data-speed]")) b.setAttribute("aria-pressed", String(Number(b.dataset.speed) === this.speed)); }

  /** One fighter's line of the panel, and what `mythicMasters.lab()` reads. */
  read(m: Match) {
    return m.f.map((f) => {
      const fr = f.act ? swingOf(f) : null;
      return { id: f.c.id, phase: phaseOf(f), move: f.act?.move.name ?? null, slot: f.act?.move.slot ?? null, t: f.t, startup: fr?.startup ?? 0, active: fr?.active ?? 0, recovery: fr?.recovery ?? 0, held: f.act?.hold ?? 0, stun: f.stun, open: f.open, invuln: f.invuln };
    });
  }
  /** Frames the last clean hit left its owner ahead (+) or behind (-), once both were free. */
  worth(): { move: string; frames: number } | null { const l = this.last; return l && l.byFree && l.onFree ? { move: l.move, frames: l.onFree - l.byFree } : null; }

  /** After the fight's ticks this frame. */
  draw(m: Match, shown: boolean) {
    this.group.visible = shown; this.panel.style.display = shown ? "" : "none";
    if (this.of !== m) { this.clear(); this.of = m; }
    if (m.tick !== this.seen) {
      this.seen = m.tick;
      for (const e of m.events) if (e.kind === "hit" && !e.guarded && e.by !== e.on) this.last = { by: e.by, on: e.on, move: e.move, byFree: 0, onFree: 0 };
      const l = this.last;
      if (l) { if (!l.byFree && m.f[l.by]!.state === "free") l.byFree = m.tick; if (!l.onFree && m.f[l.on]!.state !== "stun") l.onFree = m.tick; }
    }
    m.f.forEach((f, i) => {
      let box = this.boxes[i];
      if (!box) { box = this.boxes[i] = new THREE.LineSegments(new THREE.EdgesGeometry(new THREE.CylinderGeometry(1, 1, 1, 16)), line("#ffffff")); this.group.add(box); }
      box.scale.set(f.b.hurt, f.b.height, f.b.hurt); box.position.set(f.pos.x, f.pos.y + f.b.height / 2, f.pos.z);
      (box.material as THREE.LineBasicMaterial).color.set(COLOR[phaseOf(f)]);
    });
    // Hit areas: a swing's wedge out to the farthest edge it touches (its step in while it winds up), a shape's footprint.
    const outlines: { pts: [number, number][]; y: number; hot: boolean }[] = [];
    m.f.forEach((f, i) => {
      const o = m.f[foeOf(m, i)]!, w = warning(m, i);
      if (w) outlines.push({ pts: footprint(w), y: 0.06, hot: false });
      if (f.state !== "attack" || !f.act || f.act.move.delivery.shape !== "touch") return;
      const fr = swingOf(f);
      if (f.t >= fr.startup + fr.active) return;
      const live = f.t >= fr.startup, s = sweep(f, o, f.act.move.slot), r = (live ? arm(f, o, f.act.move.slot) : s.reach) - o.b.hurt, half = Math.acos(s.ahead);
      const pts: [number, number][] = [[f.pos.x, f.pos.z]];
      for (let k = 0; k <= 12; k++) { const a = f.yaw - half + (k / 12) * 2 * half; pts.push([f.pos.x + Math.cos(a) * r, f.pos.z + Math.sin(a) * r]); }
      outlines.push({ pts, y: f.pos.y + f.b.height * 0.5, hot: live });
    });
    for (const a of m.areas) outlines.push({ pts: footprint(a), y: 0.08, hot: true });
    outlines.forEach((o, k) => {
      let w = this.wedge[k];
      if (!w) { w = this.wedge[k] = new THREE.LineLoop(new THREE.BufferGeometry(), line("#ffffff")); w.frustumCulled = false; this.group.add(w); }
      w.geometry.dispose();
      w.geometry = new THREE.BufferGeometry().setFromPoints(o.pts.map(([x, z]) => new THREE.Vector3(x, o.y, z)));
      (w.material as THREE.LineBasicMaterial).color.set(o.hot ? COLOR.live : COLOR["winding up"]); w.visible = true;
    });
    for (let k = outlines.length; k < this.wedge.length; k++) this.wedge[k]!.visible = false;
    const seg = (n: number, of: number, c: string) => `<i style="width:${((100 * n) / of).toFixed(2)}%;background:${c}"></i>`;
    this.panel.querySelector(".rows")!.innerHTML = this.read(m).map((r) => {
      const all = r.startup + r.active + r.recovery || 1, note = r.phase === "punish" ? ` ${r.open}` : r.phase === "stunned" ? ` ${r.stun}` : r.phase === "can't be hit" ? ` ${r.invuln}` : "";
      return `<div class="row"><b>${r.id}${r.move ? `: ${r.move} ${r.startup}/${r.active}/${r.recovery}${r.held ? ` held ${r.held}` : ""}` : ""}</b><span style="color:${COLOR[r.phase]}">${r.phase}${note}</span><div class="bar">${r.move ? seg(r.startup, all, COLOR["winding up"]) + seg(r.active, all, COLOR.live) + seg(r.recovery, all, COLOR.recovering) + `<u style="left:${Math.min(100, (100 * r.t) / all).toFixed(2)}%"></u>` : ""}</div></div>`;
    }).join("");
    const w = this.worth();
    this.panel.querySelector(".worth")!.textContent = w ? `${w.move}: ${w.frames > 0 ? "+" : ""}${w.frames} on hit` : "";
  }
  private clear() {
    for (const o of [...this.boxes, ...this.wedge]) { this.group.remove(o); o.geometry.dispose(); (o.material as THREE.Material).dispose(); }
    this.boxes = []; this.wedge = []; this.last = null; this.seen = -1;
  }
}
/** Where a lab scene stands two fighters: `gap` metres apart on the middle line, facing. */
export function face(m: Match, gap: number) {
  const at = (f: Fighter, x: number, yaw: number) => { const p: V3 = f.pos; p.x = x; p.y = 0; p.z = 0; f.vel = { x: 0, y: 0, z: 0 }; f.yaw = yaw; f.state = "free"; f.act = null; f.t = 0; f.stun = 0; f.open = 0; };
  at(m.f[0], -gap / 2, 0); at(m.f[1], gap / 2, Math.PI);
}
