// The story scenes on the page: `?scene=<name>&t=<seconds>`, `window.__scenes` (list, play, state), the Cmd+K
// commands, and `beat()`, which the game calls at each scene's moment (README "Story scenes"). The scenes are
// ../../scenes/*.json, played by the shared Director over the whole window; any key, a click or the Skip button leaves.
// Nothing is built until a scene is asked for.
import { createElement, SkipForward } from "lucide";
import { addCommands } from "@rustybuns/util/commands";
import { Director, mountScenes, playNamed, sceneLink, type Frame, type SceneTable } from "@rustybuns/util/director";
import { compile, type Compiled, type ShotScene } from "@rustybuns/util/lab/shotlist";
import { STORY } from "./anchors.ts";
import type { Slots } from "./wardrobe.ts";
import { Stage } from "./stage.ts";
import "./story.css";

const files = import.meta.glob("../../scenes/*.json", { eager: true, import: "default" });

/** The setting: scenes at their beats, on unless turned off. A page under automation (tests, probes) starts with them
 *  off; `?scenes=on` or `?scenes=off` wins over both. */
const SETTING = "fleet-commander.scenes";
function startsOn(): boolean {
  const asked = new URLSearchParams(location.search).get("scenes");
  if (asked === "on" || asked === "off") return asked === "on";
  return !navigator.webdriver && localStorage.getItem(SETTING) !== "off";
}

/** What the game holds: its scenes, each played once a run at its moment. */
export interface Story {
  /** Plays `name` at its beat, unless scenes are off or it has played this run. `who` renames a speaker
   *  ("Lumidian captain" to this system's rival), `slots` says who fills one ("cast.captain"). True if it plays. */
  beat(name: string, who?: Record<string, string>, slots?: Slots): boolean;
  /** Who fills a slot in every scene from now on, under what a beat's own `slots` say: you, at your career step. */
  dressed: Slots;
  /** A scene is up, or loading: the battle waits and the game hears no keys. */
  readonly busy: boolean;
  /** A new run: every beat may play once more. */
  newRun(): void;
  on: boolean;
  state(): { on: boolean; played: string[]; playing: string | null };
}

export function mountStory(ended: () => void = () => {}): Story {
  const all = Object.values(files).flatMap((json) => {
    // One broken file is named in the console; the others still play.
    try { return [compile(json, STORY.resolve)]; } catch (e) { console.error(`story scene: ${e instanceof Error ? e.message : String(e)}`); return []; }
  }).sort((a, b) => (a.list.order ?? 0) - (b.list.order ?? 0));
  const byId = new Map<string, Compiled>(all.map((c) => [c.list.id, c]));
  const table: SceneTable<void, ShotScene> = Object.fromEntries(all.map((c) => [c.list.id, () => c.scene]));
  const director = new Director<ShotScene>();
  let view: ReturnType<typeof makeView> | null = null;
  let loop = 0, last = 0, skip = false, loading = false, who: Record<string, string> = {};
  let on = startsOn();
  const played = new Set<string>();

  const draw = (f: Frame<ShotScene>) => {
    const c = f.scene && byId.get(f.scene.id);
    if (!view || !c) return;
    view.stage.draw(c, f.t, f.shot);
    view.show(f, who);
  };
  const stop = () => {
    cancelAnimationFrame(loop);
    loop = 0;
    director.cut();
    if (view) view.root.hidden = true;
    who = {};
    ended();
  };
  const tick = (now: number) => {
    const f = director.step(Math.min(0.1, (now - last) / 1000), skip);
    last = now;
    skip = false;
    if (!f.scene) return stop();
    draw(f);
    loop = requestAnimationFrame(tick);
  };
  const play = async (name: string, t?: number, names: Record<string, string> = {}, slots: Slots = {}): Promise<boolean> => {
    const c = byId.get(name);
    if (!c) return false;
    view ??= makeView(() => { skip = true; director.paused = false; });
    view.root.hidden = false;
    who = names;
    loading = true;
    try { await view.stage.load(c, slots); } finally { loading = false; }
    cancelAnimationFrame(loop);
    playNamed(director, table, name, undefined, t ?? null);
    last = performance.now();
    draw(director.step(0));
    loop = requestAnimationFrame(tick);
    // Two frames on, so a screenshot taken after this sees it.
    await new Promise((ok) => requestAnimationFrame(() => requestAnimationFrame(ok)));
    return true;
  };

  mountScenes({
    list: () => all.map((c) => c.list.id),
    play,
    state: () => {
      const f = director.frame, c = f.scene && byId.get(f.scene.id);
      if (!c) return { scene: null };
      return { scene: c.list.id, t: Math.round(f.t * 100) / 100, take: f.reel?.take, line: f.line, cards: f.cards.map((k) => k.card.text), cues: c.scene.cues.filter(([at]) => at <= f.t).map(([, cue]) => cue), assets: view?.stage.from(c) };
    },
  });
  addCommands(all.map((c) => ({ name: `fleet_commander_scene_${c.list.id.replaceAll("-", "_")}`, title: `Scene: ${c.list.id.replaceAll("-", " ")}`, group: "Story", description: c.list.about ?? "A story scene.", execute: () => play(c.list.id) })));

  // While a scene is up, keys are its own: any one skips, and the game underneath hears none of them.
  window.addEventListener("keydown", (e) => {
    if (!(director.scene || loading) || e.metaKey || e.ctrlKey || e.altKey) return;
    e.stopImmediatePropagation();
    e.preventDefault();
    skip = true;
    director.paused = false;
  }, { capture: true });

  const link = sceneLink(location.search);
  if (link) void play(link.name, link.t ?? undefined);

  const story: Story = {
    beat(name, names, slots) {
      if (!on || played.has(name) || !byId.has(name) || story.busy) return false;
      played.add(name);
      void play(name, undefined, names, { ...story.dressed, ...slots });
      return true;
    },
    dressed: {},
    get busy() { return loading || !!director.scene; },
    newRun: () => played.clear(),
    get on() { return on; },
    set on(v) { on = v; localStorage.setItem(SETTING, v ? "on" : "off"); },
    state: () => ({ on, played: [...played], playing: director.scene?.id ?? (loading ? "loading" : null) }),
  };
  addCommands([{ name: "fleet_commander_scenes_toggle", title: "Story scenes: on or off", group: "Story", description: "Turn the story scenes at their moments in the game on or off. Answers whether they are on.", execute: () => (story.on = !story.on) }]);
  return story;
}

function makeView(onSkip: () => void) {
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
