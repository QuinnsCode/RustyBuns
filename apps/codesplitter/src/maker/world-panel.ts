// The World workspace: the hour, what can go in, and what is there. A thing's own controls (where, how big, what colour) show only
// once it is picked. The game beside it is the picture: every change is saved to the game's file, and the game draws it.
import { el } from "@rustybuns/util/dom";
import { begun, edit, readWorld, WORLD_FILE, type Edit, type World } from "./world.ts";

export interface Files {
  /** A file of the game as it is now, or null when it has none by that name. */
  read(path: string): Promise<string | null>;
  save(path: string, text: string): Promise<void>;
}

/** How many kinds show at once; the rest are behind More. */
const FEW = 6;
/** What a thing goes by: its kind, and which one it is when there are more ("tree", "tree 2"). */
const called = (things: World["things"], at: number) => { const { kind } = things[at]!, nth = things.slice(0, at + 1).filter((t) => t.kind === kind).length; return nth > 1 ? `${kind} ${nth}` : kind; };
const clock = (h: number) => `${String(Math.floor(h) % 24).padStart(2, "0")}:${h % 1 ? "30" : "00"}`;

/** `say` is where the page puts one line of news; `redraw` asks it to draw again. */
export function worldPanel(files: Files, say: (words: string) => void, redraw: () => void) {
  let world: World | null = null, picked: number | null = null, more = false, saving: Promise<unknown> = Promise.resolve();

  function took(text: string | null) {
    const was = picked === null ? null : world?.things[picked]?.kind;
    world = readWorld(text);
    if (picked !== null && world?.things[picked]?.kind !== was) picked = null;
    redraw();
  }
  const look = async () => { try { took(await files.read(WORLD_FILE)); } catch { /* out of reach: what was known stands */ } };
  /** Makes one edit on the file as it is this moment, so what your agent saved a second ago stays. One at a time. */
  const change = (e: Edit) => (saving = saving.then(async () => {
    try {
      const text = await files.read(WORLD_FILE), next = text === null ? null : edit(text, e);
      if (next === null) { took(text); return say("It changed just now, so nothing was moved. Try again."); }
      await files.save(WORLD_FILE, next);
      if (e.do === "add") { world = readWorld(next); picked = world ? world.things.length - 1 : null; }
      if (e.do === "remove") picked = null;
      say("Saved. The game shows it in a moment.");
      took(next);
    } catch (err) { say(err instanceof Error ? err.message : String(err)); }
  }));

  const button = (text: string, onclick: () => void, className = "") => el("button", { type: "button", textContent: text, onclick, className });
  /** Puts one more in: a plus before its name, so it isn't taken for the one already there. */
  const adder = (kind: string, onclick: () => void) => { const b = button(kind, onclick, "add"); b.ariaLabel = `Put in a ${kind}`; return b; };
  const row = (...kids: Node[]) => el("div", { className: "row" }, ...kids);
  /** A slider that says its value as it moves and saves when it is let go. */
  function slider(name: string, now: number, o: { min: number; max: number; step: number; says: (v: number) => string }, done: (v: number) => void) {
    const says = el("output", { textContent: o.says(now) }), input = el("input", { type: "range", min: String(o.min), max: String(o.max), step: String(o.step), value: String(now) });
    input.oninput = () => { says.textContent = o.says(input.valueAsNumber); };
    input.onchange = () => done(input.valueAsNumber);
    return el("label", {}, el("span", {}, name, says), input);
  }

  function draw(): Node[] {
    if (!world) return [el("h2", { textContent: "This game has no place yet" }), el("p", { textContent: "Ask your agent to give it one." })];
    const at = picked, t = at === null ? undefined : world.things[at];
    if (at !== null && t) {
      const to = (v: Partial<typeof t>) => void change({ do: "change", at, was: t.kind, to: v });
      const color = el("input", { type: "color", value: t.color ?? "#808080" });
      color.onchange = () => to({ color: color.value });
      return [
        // Done is beside the name, so on a phone it is on the screen with no scrolling.
        el("div", { className: "row top" }, el("h2", { textContent: `The ${called(world.things, at)}` }), button("Done", () => { picked = null; say(""); redraw(); }, "go")),
        slider("Where", t.x, { min: 0, max: 1, step: 0.01, says: (v) => (v < 0.34 ? "left" : v > 0.66 ? "right" : "middle") }, (x) => to({ x })),
        slider("Size", t.size ?? 1, { min: 0.4, max: 3, step: 0.1, says: (v) => `${Math.round(v * 100)}%` }, (size) => to({ size })),
        el("label", {}, el("span", {}, "Colour", el("output", { textContent: t.color ? "" : "its own" })), color),
        row(button("Take it out", () => void change({ do: "remove", at, was: t.kind }))),
      ];
    }
    const { kinds, things, hour } = world, shown = more ? kinds : kinds.slice(0, FEW);
    return [
      slider("Time of day", hour ?? 22, { min: 0, max: 24, step: 0.5, says: clock }, (h) => void change({ do: "hour", hour: h })),
      el("h3", { textContent: "Put one in" }),
      row(...shown.map((k) => adder(k, () => void change({ do: "add", thing: { kind: k, x: Math.round((0.15 + ((things.length * 0.37) % 0.7)) * 100) / 100 } }))),
        ...(kinds.length > shown.length ? [button("More", () => { more = true; redraw(); })] : [])),
      ...(things.length ? [el("h3", { textContent: "What is there" }), row(...things.map((x, i) => button(called(things, i), () => { picked = i; say(""); redraw(); })))] : []),
    ];
  }
  return { look, draw, began: () => begun(world), has: () => world !== null, saved: () => saving,
    state: () => ({ hour: world?.hour ?? null, things: world?.things.map((t) => t.kind) ?? null, picked }),
    /** What a redraw would show, to tell whether one is needed. */
    key: () => [world, picked, more] };
}
