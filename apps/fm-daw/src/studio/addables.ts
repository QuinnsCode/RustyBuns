// What you can add to a Qollab Studio room (#7529, part of #7527): one catalog, each thing with its name, its Lucide
// icon and its forms. `3d` stands a model in the room in front of you (added-3d.ts draws it); `app` stands a screen
// there that opens the app's full page. What's added is the sesh's (`Project.added`, the `added` edit), so everyone in
// the room sees it and anyone playing can take it away again. Every thing is open to everyone for now (tiers later).
// Pure and light, guards only: project.ts, the join (src/join-picks.ts uses these ids) and the World all read it.
import { arr, num, obj, oneOf, opt, str, type Of } from "@rustybuns/util/guard";
import { PAGE } from "../page-names.ts";
import type { PathId } from "../paths.ts";
import { StackDevice } from "../stack.ts";
import { ROOM_M } from "../studio.ts";

/** Every thing's id, the join's checklist ids (src/join-picks.ts PICKS). */
export const ADDABLE_IDS = [
  "drum-machine", "sampler", "keys", "bass-synth", "kit", "decks", "speaker-stack", "amp-pedals", "synth-wall",
  "mixing-desk", "monitors", "mic", "qdaw-screen", "qamps-screen", "qdjs-screen", "planner-screen", "cameras-lights", "video-screen", "video-wall", "eurorack-wall",
] as const;
export type AddableId = (typeof ADDABLE_IDS)[number];
export const FORMS = ["3d", "app"] as const;
export type Form = (typeof FORMS)[number];

/** The shop's aisles (add-panel.ts), in order. */
export const AISLES = { play: "Instruments", sound: "Sound", screens: "Screens and lights" } as const;
export type Aisle = keyof typeof AISLES;

/** The page a screen opens: one of the apps (its href carries the room along, curate.ts appLink) or a page of its own. */
export interface AppScreen { name: string; path?: PathId; href: string }
export interface Addable {
  id: AddableId;
  name: string;
  /** The shop aisle it's in. */
  aisle: Aisle;
  /** One line on what it is, under its name in the shop. */
  say: string;
  /** A Lucide icon's name, as amp/icons.ts draws it. */
  icon: string;
  /** What it stands as in 3D, when it can: added-3d.ts builds the model. */
  model?: true;
  /** The app its screen opens, when it can be a screen. */
  app?: AppScreen;
  /** A screen that plays a video for the room (video-screen.ts, #7569): on a stand, or wall-size. */
  video?: "stand" | "wall";
  /** A click on its 3D model opens its app too (the Eurorack wall opens the builder). */
  opens?: true;
}

const QDAW: AppScreen = { name: "QDAW", path: "daw", href: "/desk" };
const QAMPS: AppScreen = { name: "Amps & Pedals", path: "amps", href: "/amp.html" };
const QDJS: AppScreen = { name: PAGE.decks.name, path: "instruments", href: "/decks.html" };

export const ADDABLES: Record<AddableId, Addable> = {
  "drum-machine": { id: "drum-machine", name: "Drum machine", aisle: "play", say: "A beat box on a table.", icon: "keyboard", model: true },
  sampler: { id: "sampler", name: "Sampler", aisle: "play", say: "A pad sampler on a table.", icon: "audio-waveform", model: true },
  keys: { id: "keys", name: "Keys", aisle: "play", say: "A stage synth on its stand.", icon: "keyboard-music", model: true },
  "bass-synth": { id: "bass-synth", name: "Bass synth", aisle: "play", say: "A small synth for the low end.", icon: "waves", model: true },
  kit: { id: "kit", name: "Drum kit", aisle: "play", say: "A full red drum kit.", icon: "circle-dot", model: true },
  decks: { id: "decks", name: "Decks", aisle: "play", say: "Two players and a club mixer.", icon: "disc-3", model: true, app: QDJS },
  "speaker-stack": { id: "speaker-stack", name: "Speaker stack", aisle: "sound", say: "One club stack, floor to top.", icon: "speaker", model: true },
  "amp-pedals": { id: "amp-pedals", name: "Guitar amp and pedals", aisle: "play", say: "A half stack with a guitar and pedals.", icon: "guitar", model: true, app: QAMPS },
  "synth-wall": { id: "synth-wall", name: "Synth wall", aisle: "play", say: "A rack with a modular case on top.", icon: "circuit-board", model: true, app: { name: "The gear room", href: "/studio.html" } },
  "mixing-desk": { id: "mixing-desk", name: "Mixing desk", aisle: "sound", say: "A wide console on its table.", icon: "sliders-horizontal", model: true, app: QDAW },
  monitors: { id: "monitors", name: "Studio monitors", aisle: "sound", say: "A pair, on stands.", icon: "volume-2", model: true },
  mic: { id: "mic", name: "Mic", aisle: "sound", say: "A mic on a boom stand.", icon: "mic", model: true },
  "qdaw-screen": { id: "qdaw-screen", name: "QDAW screen", aisle: "screens", say: "Your tracks and steps, one click away.", icon: "chart-column", app: QDAW },
  "qamps-screen": { id: "qamps-screen", name: "Amps & Pedals screen", aisle: "screens", say: "Build an amp or a pedal from here.", icon: "power", app: QAMPS },
  "qdjs-screen": { id: "qdjs-screen", name: "Q2Decks screen", aisle: "screens", say: "The decks page, one click away.", icon: "headphones", app: QDJS },
  "planner-screen": { id: "planner-screen", name: "Stage Builder screen", aisle: "screens", say: "Plan a stage and its sound from here.", icon: "calendar", app: { name: "Stage Builder", path: "planner", href: "/rooms.html" } },
  "cameras-lights": { id: "cameras-lights", name: "Cameras and lights", aisle: "screens", say: "A camera on legs and a tall lamp.", icon: "camera", model: true },
  "video-screen": { id: "video-screen", name: "Video screen", aisle: "screens", say: "Play a video on a stand.", icon: "monitor-play", model: true, video: "stand" },
  "video-wall": { id: "video-wall", name: "Video wall", aisle: "screens", say: "Play a video, wall size.", icon: "tv", model: true, video: "wall" },
  "eurorack-wall": { id: "eurorack-wall", name: "Eurorack wall", aisle: "play", say: "Modular cases on a shop wall.", icon: "circuit-board", model: true, opens: true, app: { name: PAGE.eurorack.name, href: "/eurorack.html" } },
};

/** A thing's forms, 3D first. */
export const formsOf = (a: Addable): Form[] => [...(a.model ? ["3d" as const] : []), ...(a.app ? ["app" as const] : [])];

/** What a thing does once it's in the room as this form, said before you put it there: most 3D gear only stands there. */
export function doesWhat(a: Addable, f: Form, setup?: PlacedSetup): string {
  if (setup) return "Stand at it and plug your guitar in: you play through it.";
  if (a.video) return "Click it to play a video for everyone.";
  if (a.app && (f === "app" || a.opens)) return `Click it to open ${a.app.name}.`;
  return "A set piece: it fills the room, but it makes no sound.";
}

/** At most this many things added to one room: with this many in, one has to go before another fits. */
export const MAX_ADDED = 24;
/** How high a thing can be lifted, metres, where the ceiling is higher still. */
export const MAX_LIFT = 8;

/**
 * What a video screen plays, the same for everyone in the room (video-screen.ts): a YouTube id or a video file's
 * address, the room's clock (ms) when its second 0 was (or would have been) on, and where it stopped when paused.
 */
export const ScreenVideo = obj({
  src: str(400, { min: 1 }),
  from: num(0, 1e15),
  paused: opt(num(0, 1e7)),
});
export type ScreenVideo = Of<typeof ScreenVideo>;

/**
 * A pedalboard or an amp you saved in QDAW (src/ui/setups.ts), standing in the room as an `amp-pedals` in 3D: a guitar
 * plugged in beside it plays through it, for everyone. It goes in whole, so it stays as it was when you put it there.
 */
export const PlacedSetup = obj({ name: str(40, { min: 1 }), device: StackDevice });
export type PlacedSetup = Of<typeof PlacedSetup>;
/** The thing a saved setup goes into the room as. */
export const SETUP_THING: AddableId = "amp-pedals";

/** One thing added to the room: which, as what, where it stands (x, z in metres) and the way its front faces (yaw 0 faces -z). */
export const Added = obj({
  /** Its own name in the room, so taking one away takes that one. */
  key: str(32, { re: /^[a-z0-9-]+$/ }),
  id: oneOf(ADDABLE_IDS),
  form: oneOf(FORMS),
  at: arr(num(-ROOM_M, ROOM_M), 2, { min: 2 }),
  yaw: num(-Math.PI * 2, Math.PI * 2),
  /** How far it's lifted off the floor, metres (arrange.ts); left out, it stands on it. */
  y: opt(num(0, MAX_LIFT)),
  /** A video screen's video, once someone picked one. */
  video: opt(ScreenVideo),
  /** The saved pedalboard or amp it is, when it's one of someone's own. */
  setup: opt(PlacedSetup),
});
export type Added = Of<typeof Added>;
export const AddedList = arr(Added, MAX_ADDED, { drop: true });
/** The most all a room's added things come to, as JSON: every change sends the whole list, and the World takes 256 KB a message. A pedal is about 120 bytes. */
export const ADDED_CHARS = 120_000;
/** Why `list` can't be the room's, or null: too many things, or saved setups too big together. */
export const tooMuch = (list: readonly Added[]): string | null =>
  list.length > MAX_ADDED ? `The room is full (${MAX_ADDED} things): take one out first`
    : JSON.stringify(list).length > ADDED_CHARS ? "The setups in this room are too big together: take one out first" : null;

/** The thing a few words name ("drum machine", "QDAW", "amp"), or null: Cmd+K's "add <thing>". */
export function addableNamed(words: string): Addable | null {
  const w = words.toLowerCase().replace(/^\s*add\s+/, "").replace(/\b(a|an|the|screen|in 3d|as an app)\b/g, " ").replace(/\s+/g, " ").trim();
  if (!w) return null;
  const all = ADDABLE_IDS.map((id) => ADDABLES[id]);
  return all.find((a) => a.id === w || a.name.toLowerCase() === w)
    ?? all.find((a) => a.app?.name.toLowerCase() === w && !a.model)
    ?? all.find((a) => a.name.toLowerCase().includes(w) || a.id.includes(w.replace(/ /g, "-")))
    ?? null;
}

/** The form a thing goes in as when none was picked: its 3D model if it has one, else its screen. */
export const firstForm = (a: Addable, want?: Form): Form => (want && formsOf(a).includes(want) ? want : formsOf(a)[0]!);
