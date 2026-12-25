// The story scenes on the page: `?scene=<name>&t=<seconds>`, `window.__scenes` (list, play, state), the Cmd+K
// commands, and `beat()`, which the game calls at each scene's moment (README "Story scenes"). The scenes are
// ../../scenes/*.json, played by the shared Director over the whole window; any key, a click or the Skip button leaves.
// Nothing is built until a scene is asked for.
import { createElement, SkipForward } from "lucide";
import { addCommands } from "@rustybuns/util/commands";
import { Director, mountScenes, playNamed, sceneLink, type Frame, type SceneTable } from "@rustybuns/util/director";
import { compile, shotList, type Compiled, type ShotScene } from "@rustybuns/util/lab/shotlist";
import { STORY } from "./anchors.ts";
import { filmFor, putLive } from "../cinema/films/index.ts";
import type { Staging } from "../cinema/staging.ts";
import type { Sound } from "../sound/sound.ts";
import type { Slots } from "./wardrobe.ts";
import { Stage } from "./stage.ts";
import "./story.css";

const files = import.meta.glob("../../scenes/*.json", { eager: true, import: "default" });

/** The setting: scenes at their beats, on unless turned off. A page under automation (tests, probes) starts with them
 *  off; `?scenes=on` or `?scenes=off` wins over both. */
const SETTING = "fleet-commander.scenes";
/** The same for the set pieces in a battle: `?moments=on`. */
const MOMENTS = "fleet-commander.moments";
function startsOn(what: "scenes" | "moments", key: string): boolean {
  const asked = new URLSearchParams(location.search).get(what);
  if (asked === "on" || asked === "off") return asked === "on";
  return !navigator.webdriver && localStorage.getItem(key) !== "off";
}

/** Films told over several scenes, by name: `?film=last-breath`, and a Cmd+K command each. */
const FILMS: { readonly [name: string]: { title: string; scenes: readonly string[] } } = {
  "last-breath": { title: "The Last Breath", scenes: [...[1, 2, 3, 4].map((n) => `last-breath-${n}`), "the-long-run"] },
  "the-war": { title: "The war, level by level", scenes: ["alkatra", "byrne", "corvanth", "datrino", "dead-water", "the-long-run", "the-armada"] },
  "crossfire": { title: "The crossfire", scenes: ["the-crossfire"] },
  "launch": { title: "How they launch", scenes: ["launch-duskwing", "launch-liberation"] },
};
/** A set piece: its staging, and its shot list (the shape scenes/*.json has). */
export interface Piece { staging: Staging; list: object }

/** What the game holds: its scenes, each played once a run at its moment. */
export interface Story {
  /** Plays `name` at its beat, unless scenes are off or it has played this run. `who` renames a speaker
   *  ("Lumidian captain" to this system's rival), `slots` says who fills one ("cast.captain"). True if it plays. */
  beat(name: string, who?: Record<string, string>, slots?: Slots): boolean;
  /** `beat` for a run of scenes, one after the other; if one is up already, they follow it. True if any will play. */
  beats(names: readonly string[]): boolean;
  /** A set piece from the battle (src/cinema/setpiece.ts), over it at once. A key or a click cuts it, and the key still
   *  reaches the game. False if one can't go up now. */
  moment(piece: Piece): boolean;
  /** Whether the battle's set pieces are on. */
  moments: boolean;
  /** Builds the war stage while nothing is happening, so the first set piece doesn't wait for its shaders. */
  warm(): void;
  /** Who fills a slot in every scene from now on, under what a beat's own `slots` say: you, at your career step. */
  dressed: Slots;
  /** A scene is up, or loading: the battle waits and the game hears no keys. */
  readonly busy: boolean;
  /** A new run: every beat may play once more. */
  newRun(): void;
  on: boolean;
  state(): { on: boolean; played: string[]; playing: string | null; next: string[]; moments: boolean };
}

export function mountStory(sound: Sound, ended: () => void = () => {}): Story {
  const all = Object.values(files).flatMap((json) => {
    // One broken file is named in the console; the others still play.
    try { return [compile(json, STORY.resolve)]; } catch (e) { console.error(`story scene: ${e instanceof Error ? e.message : String(e)}`); return []; }
  }).sort((a, b) => (a.list.order ?? 0) - (b.list.order ?? 0));
  const byId = new Map<string, Compiled>(all.map((c) => [c.list.id, c]));
  const table: SceneTable<void, ShotScene> = Object.fromEntries(all.map((c) => [c.list.id, () => c.scene]));
  const director = new Director<ShotScene>();
  let view: ReturnType<typeof makeView> | null = null;
  let loop = 0, last = 0, skip = false, loading = false, cutting = false, who: Record<string, string> = {};
  let on = startsOn("scenes", SETTING), moments = startsOn("moments", MOMENTS);
  /** The scenes to follow the one that is up, and the battle's set piece, if that is what is up. */
  const next: string[] = [];
  let piece: Compiled | null = null;
  const played = new Set<string>();

  const draw = (f: Frame<ShotScene>) => {
    const c = f.scene && (piece ?? byId.get(f.scene.id));
    if (!view || !c) return;
    view.stage.draw(c, f.t, f.shot);
    view.show(f, who);
  };
  const stop = () => {
    cancelAnimationFrame(loop);
    loop = 0;
    sound.cut();
    director.cut();
    director.paused = false;
    piece = null;
    const after = next.shift();
    if (after) { void play(after, undefined, {}, story.dressed); return; }
    if (view) view.root.hidden = true;
    who = {};
    ended();
  };
  /** A key, a click or the button: what is up goes now, not at the next frame (a slow machine can be seconds over one).
   *  A scene still loading goes as soon as it has. */
  const leave = () => { if (loading) skip = true; else stop(); };
  const tick = (now: number) => {
    const f = director.step(Math.min(0.1, (now - last) / 1000));
    last = now;
    if (!f.scene) return stop();
    sound.follow(f.t);
    draw(f);
    loop = requestAnimationFrame(tick);
  };
  const shown = () => (view ??= makeView(leave, sound.button("story-mute")));
  const play = async (name: string, t?: number, names: Record<string, string> = {}, slots: Slots = {}): Promise<boolean> => {
    const c = byId.get(name);
    if (!c) return false;
    const view = shown();
    piece = null;
    view.root.classList.remove("live");
    view.root.hidden = false;
    who = names;
    loading = true;
    skip = false;
    try { await view.stage.load(c, slots); } finally { loading = false; }
    cancelAnimationFrame(loop);
    playNamed(director, table, name, undefined, t ?? null);
    if (skip) { stop(); return true; }
    sound.film(c, c.list.assets?.["set.war"] ? filmFor(name) : undefined, director.frame.t, false);
    last = performance.now();
    draw(director.step(0));
    loop = requestAnimationFrame(tick);
    // Two frames on, so a screenshot taken after this sees it.
    await new Promise((ok) => requestAnimationFrame(() => requestAnimationFrame(ok)));
    return true;
  };

  /** A set piece loads with the battle still on the screen, then cuts in. */
  const cutIn = async ({ staging, list }: Piece) => {
    const v = shown();
    loading = cutting = true;
    skip = false;
    try {
      putLive(shotList(list).id, staging);
      const c = compile(list, STORY.resolve);
      await v.stage.load(c);
      if (skip) return;
      piece = c;
      director.play(c.scene);
      sound.film(c, staging, 0, true);
    } catch (e) { console.error(`set piece: ${e instanceof Error ? e.message : String(e)}`); return; } finally { loading = cutting = false; }
    v.root.classList.add("live");
    v.root.hidden = false;
    cancelAnimationFrame(loop);
    last = performance.now();
    draw(director.step(0));
    loop = requestAnimationFrame(tick);
  };

  mountScenes({
    list: () => all.map((c) => c.list.id),
    play,
    state: () => {
      const f = director.frame, c = f.scene && (piece ?? byId.get(f.scene.id));
      if (!c) return { scene: null };
      return { scene: c.list.id, t: Math.round(f.t * 100) / 100, take: f.reel?.take, line: f.line, cards: f.cards.map((k) => k.card.text), cues: c.scene.cues.filter(([at]) => at <= f.t).map(([, cue]) => cue), assets: view?.stage.from(c) };
    },
  });
  addCommands(all.map((c) => ({ name: `fleet_commander_scene_${c.list.id.replaceAll("-", "_")}`, title: `Scene: ${c.list.id.replaceAll("-", " ")}`, group: "Story", description: c.list.about ?? "A story scene.", execute: () => play(c.list.id) })));

  // While a scene is up, keys are its own: any one skips, and the game underneath hears none of them.
  window.addEventListener("keydown", (e) => {
    if (!(director.scene || loading) || e.metaKey || e.ctrlKey || e.altKey) return;
    // A set piece is not worth an order: it goes, and the key does what it does.
    if (piece || cutting) return leave();
    e.stopImmediatePropagation();
    e.preventDefault();
    leave();
  }, { capture: true });

  const link = sceneLink(location.search);
  if (link) void play(link.name, link.t ?? undefined);
  const film = (name: string) => { const [first, ...rest] = FILMS[name]?.scenes ?? []; next.splice(0, next.length, ...rest); return first ? play(first) : Promise.resolve(false); };
  const asked = new URLSearchParams(location.search).get("film");
  if (asked && Object.hasOwn(FILMS, asked)) void film(asked);
  addCommands(Object.entries(FILMS).map(([name, f]) => ({ name: `fleet_commander_film_${name.replaceAll("-", "_")}`, title: `Film: ${f.title}`, group: "Story", description: `Watch ${f.title} from the start, ${f.scenes.length} scenes in a row. A key skips one.`, execute: () => film(name) })));

  const story: Story = {
    beat(name, names, slots) {
      if (!on || played.has(name) || !byId.has(name) || story.busy) return false;
      played.add(name);
      void play(name, undefined, names, { ...story.dressed, ...slots });
      return true;
    },
    beats(names) {
      const fresh = names.filter((n) => on && byId.has(n) && !played.has(n) && !next.includes(n));
      for (const n of fresh) played.add(n);
      next.push(...fresh);
      const first = fresh.length && !story.busy ? next.shift() : undefined;
      if (first) void play(first, undefined, {}, story.dressed);
      return fresh.length > 0;
    },
    moment(p) {
      if (!moments || story.busy) return false;
      void cutIn(p);
      return true;
    },
    get moments() { return moments; },
    set moments(v) { moments = v; localStorage.setItem(MOMENTS, v ? "on" : "off"); },
    warm() { if (moments && !story.busy) void shown().stage.war.warm(); },
    dressed: {},
    get busy() { return loading || !!director.scene; },
    newRun: () => { played.clear(); next.length = 0; },
    get on() { return on; },
    set on(v) { on = v; localStorage.setItem(SETTING, v ? "on" : "off"); },
    state: () => ({ on, played: [...played], playing: director.scene?.id ?? (loading ? "loading" : null), next: [...next], moments }),
  };
  addCommands([{ name: "fleet_commander_scenes_toggle", title: "Story scenes: on or off", group: "Story", description: "Turn the story scenes at their moments in the game on or off. Answers whether they are on.", execute: () => (story.on = !story.on) }, { name: "fleet_commander_moments_toggle", title: "Battle set pieces: on or off", group: "Story", description: "Turn the short films of the battle (a ship lost, a mine, a sapper's charge) on or off. Answers whether they are on.", execute: () => (story.moments = !story.moments) }]);
  return story;
}

function makeView(onSkip: () => void, mute: HTMLElement) {
  const el = (parent: HTMLElement, cls: string, tag = "div") => parent.appendChild(Object.assign(document.createElement(tag), { className: cls }));
  const root = el(document.body, "");
  root.id = "story";
  const canvas = document.createElement("canvas");
  root.appendChild(canvas);
  const speed = el(root, "story-speed");
  el(root, "story-bar top");
  el(root, "story-bar bottom");
  const cards = el(root, "story-cards"), photos = el(root, "story-photos"), line = el(root, "story-line");
  const who = el(line, "", "b"), said = el(line, "", "span");
  const dip = el(root, "story-dip"), flash = el(root, "story-flash");
  const button = el(root, "story-skip", "button");
  button.append(createElement(SkipForward), "Skip");
  root.append(mute);
  // A click anywhere skips, as the button does.
  root.addEventListener("click", onSkip);
  const stage = new Stage(canvas, import.meta.env.BASE_URL);
  const write = (parent: HTMLElement, items: { key: string; opacity: number; parts: [tag: string, text: string][]; cls: string }[]) => {
    while (parent.children.length > items.length) parent.lastElementChild!.remove();
    items.forEach((it, i) => {
      const had = parent.children[i];
      const node = had instanceof HTMLElement ? had : parent.appendChild(document.createElement("div"));
      if (node.dataset.key !== it.key) {
        node.dataset.key = it.key;
        node.className = it.cls;
        node.replaceChildren(...it.parts.map(([tag, text]) => Object.assign(document.createElement(tag), { textContent: text })));
      }
      node.style.opacity = String(it.opacity);
    });
  };
  return {
    root,
    stage,
    show(f: Frame<ShotScene>, names: Record<string, string>) {
      line.hidden = !f.line;
      who.textContent = f.line ? names[f.line.who] ?? f.line.who : "";
      said.textContent = f.line?.text ?? "";
      write(cards, f.cards.map(({ card, in: k }) => ({ key: card.text, opacity: k, cls: `story-card ${card.kind ?? ""}`, parts: [["h2", card.text], ["p", card.sub ?? ""]] })));
      write(photos, f.photos.map(({ photo, drop }) => ({ key: photo.id, opacity: drop, cls: "story-photo", parts: [["p", photo.caption]] })));
      dip.style.opacity = String(f.look.dip);
      flash.style.opacity = String(f.look.flash);
      speed.style.opacity = String(f.look.speed * 0.7);
      canvas.style.filter = f.look.whip > 0.05 ? `blur(${(f.look.whip * 7).toFixed(1)}px)` : "";
    },
  };
}
