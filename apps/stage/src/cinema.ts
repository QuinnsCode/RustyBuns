// The cinema: plays the open scene through the shared Director, holds any second, and says what is on screen in words
// and numbers (the take, who it frames, the lens, the line), which is what an agent reads instead of a screenshot.
// No three.js and no DOM: the page draws the frame, the agent tools (agent.ts) and the tests read state().
//
// From Druids' Curse (src/app/game/director/cinema.ts), where it plays cutscenes over the live world; here the world
// is the game's story stage.
import { Director, type Frame } from "@rustybuns/util/director";
import type { ShotScene, ShotTake } from "@rustybuns/util/lab/shotlist";
import type { Edit } from "./edit.ts";

const round = (n: number, k = 100) => Math.round(n * k) / k;
const v3 = (p: { x: number; y: number; z: number }) => [round(p.x, 10), round(p.y, 10), round(p.z, 10)];

/** A take in a few words: what kind of shot, on whom. */
export function sayTake(t: ShotTake, cast: Readonly<Record<string, string>>): string {
  const who = (p: unknown): string => typeof p === "string" ? `${p} (${cast[p] ?? "?"})`
    : Array.isArray(p) ? `[${p.join(", ")}]`
    : typeof p === "object" && p !== null && "on" in p && typeof p.on === "string" ? `${p.on} (${cast[p.on] ?? "?"}) offset` : "?";
  switch (t.shot) {
    case "overShoulder": return `over ${who(t.subject)}'s shoulder onto ${who(t.look)}`;
    case "push": return `pushing in on ${who(t.subject)}`;
    case "track": return `tracking ${who(t.subject)}`;
    case "orbit": return `orbiting ${who(t.focus)}`;
    case "dollyZoom": return `dolly zoom on ${who(t.focus)}`;
    case "crane": return `craning up off ${who(t.subject)} toward ${who(t.vista)}`;
    case "truck": return `trucking past ${who(t.subject)} with ${who(t.vista)} behind`;
    case "still": return `held still from ${who(t.from)} on ${who(t.at)}`;
    case "dolly": return `dollying from ${who(t.from)} to ${who(t.to)}, on ${who(t.look)}`;
  }
}

export class Cinema {
  readonly director = new Director<ShotScene>();
  edit: Edit | null = null;

  /** Plays `edit`'s scene from the top, or holds second `t`. */
  play(edit: Edit, t: number | null = null): void {
    this.edit = edit;
    this.director.cut();
    this.director.paused = false;
    this.director.play(edit.compiled.scene);
    if (t !== null) this.hold(t);
  }
  /** Jumps to second `t` and holds it. */
  hold(t: number): Frame<ShotScene> {
    if (this.edit && !this.director.scene) this.director.play(this.edit.compiled.scene);
    this.director.seek(this.edit ? this.edit.clamp(t) : t);
    this.director.paused = true;
    return this.director.step(0);
  }
  /** The scene was edited: plays the new one from the same second, paused or not as it was. */
  reload(): void {
    if (!this.edit) return;
    const t = this.director.frame.t, paused = this.director.paused;
    this.play(this.edit, t);
    this.director.paused = paused;
  }
  get playing(): boolean { return !!this.director.scene && !this.director.paused; }
  get t(): number { return this.director.frame.t; }
  toggle(): void {
    if (!this.edit) return;
    if (!this.director.scene) { this.play(this.edit); return; }
    this.director.paused = !this.director.paused;
  }
  cut(): void { this.director.cut(); }

  /** `dt` real seconds on. At the end it holds the last frame, so the studio never loses the picture. */
  step(dt: number): Frame<ShotScene> {
    const f = this.director.step(dt);
    if (!f.scene && f.ended && this.edit) return this.hold(this.edit.list.seconds - 0.001);
    return f;
  }

  /** What is on screen, for an agent: the take in words, the camera in numbers, what is said and shown. */
  state(): object {
    const e = this.edit, f = this.director.frame;
    if (!e) return { scene: null };
    const l = e.list, base = { app: e.app, scene: l.id, about: l.about ?? null, seconds: l.seconds, dirty: e.dirty };
    if (!f.scene) return { ...base, playing: false, t: 0 };
    const take = f.reel?.take ?? 0, tk = l.takes[take]!;
    const start = l.takes.slice(0, take).reduce((a, k) => a + k.seconds, 0);
    const cam = f.shot;
    return {
      ...base, playing: !this.director.paused, t: round(f.t),
      take: { n: take + 1, of: l.takes.length, kind: tk.shot, says: sayTake(tk, l.cast), at: round(f.t - start), seconds: tk.seconds, note: tk.note ?? null },
      camera: cam && { from: v3(cam.from), at: v3(cam.at), lens: cam.fov == null ? null : round(cam.fov, 10), roll: round(cam.roll ?? 0), mix: round(cam.mix * f.out) },
      line: f.line, cards: f.cards.map((k) => k.card.text),
      cues: e.compiled.scene.cues.filter(([at]) => at <= f.t).map(([, cue]) => cue),
      look: Object.fromEntries(Object.entries(f.look).filter(([k, x]) => (k === "slow" ? x !== 1 : x > 0)).map(([k, x]) => [k, round(x)])),
      lights: (l.look?.lights ?? []).map((g) => ({ name: g.name, at: v3(e.compiled.point(g.at, f.t)), color: g.color, intensity: g.intensity })),
      clips: Object.entries(l.cast).flatMap(([who, anchor]) => {
        // Once each, though a clip on the whole body plays on both halves.
        const on = new Map(e.compiled.playing(anchor, f.t).map((p) => [p.region.id, p]));
        return [...on.values()].map((p) => ({ on: who, clip: p.region.clip, through: round(p.clipTime), weight: round(p.weight) }));
      }),
      cast: l.cast,
    };
  }
}
