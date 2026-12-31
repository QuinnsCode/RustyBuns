// Qollab Studio's three lanes and their apps (PATHWAYS.md), as the front door (/door.html) names them: LEARN, BUILD
// (everything before an event; its id is still `studio`, which links and kept layouts carry) and EVENT (the live show), and under each its apps with an icon, a short name, what you
// do there, and the page it opens on, at that app's first step. Pure: the page is src/front.ts.
import { ACCENT, FRESH_SCHEME, mainOf, shade } from "./scheme.ts";
import { conceptHref, type ConceptPath, type LessonHead } from "./learn/concept.ts";
import type { ExploreLesson } from "./learn/explore.ts";
import { CONCEPT_HEADS, EXPLORE_HEADS } from "./learn/heads.ts";
import { PAGE } from "./page-names.ts";
import { APP_SECTORS } from "./green-room-layout.ts";
import { quickHref } from "./quick-start.ts";

export type SectorId = "learn" | "studio" | "event";
export interface Sector {
  id: SectorId;
  /** The word over its row of cards. */
  word: string;
  /** What that word is for, in one line. */
  line: string;
  /** The level select's line under the word (menu.ts): a few words, what you do there. */
  tag: string;
  /** The words a "Build your ___" line rolls through, each with the app that builds it. */
  rolls?: readonly (readonly [string, PathId])[];
  /** The word of `line` given weight. */
  weigh?: string;
  /** The lane's one way in for someone new: two or three words, an icon, and where it lands. */
  start: { say: string; href: string; icon: string; fork?: { host: string; join: string; icon: string } };
  /** More of this lane is on the way: its card ends on a greyed "More soon!" line, and this says what is coming. */
  soon?: string;
}

/** Studio's way in: a room of your own in the live room, sat at the keys (src/studio/main.ts reads `start`). */
export const STUDIO_START = "/jam.html?start=keys";
/** The same room, already in Record once Enter sits you (jam-take.ts): the door's Cmd+K "Studio: walk in recording". */
export const STUDIO_RECORD = `${STUDIO_START}&rec=1`;
// lucide (ISC): play, piano, ticket, log-in
const LOG_IN = '<path d="m10 17 5-5-5-5"/><path d="M15 12H3"/><path d="M15 3h4a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2h-4"/>';
const PLAY = '<polygon points="6 3 20 12 6 21 6 3"/>';
const PIANO = '<path d="M18.5 8c-1.4 0-2.6-.8-3.2-2A6.87 6.87 0 0 0 2 9v11a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2v-8.5C22 9.6 20.4 8 18.5 8"/><path d="M2 14h20"/><path d="M6 14v4"/><path d="M10 14v4"/><path d="M14 14v4"/><path d="M18 14v4"/>';
const TICKET = '<path d="M2 9a3 3 0 0 1 0 6v2a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2v-2a3 3 0 0 1 0-6V7a2 2 0 0 0-2-2H4a2 2 0 0 0-2 2Z"/><path d="M13 5v2"/><path d="M13 17v2"/><path d="M13 11v2"/>';

/** The front door's three lanes, in the order it shows them. */
export const SECTORS: readonly Sector[] = [
  { id: "learn", word: "Learn", tag: "Set up real gear, one lesson at a time.", line: "How to set it up and how to use it, checked on the real gear as you go.", start: { say: "First lesson", href: "/studio.html?lesson=guitar", icon: PLAY } },
  // the owner's copy (#6527): Studio's line is a console prompt whose last word rolls through what you build, each word
  // opening the app that builds it; `line` is the one still sentence a screen reader gets
  { id: "studio", word: "Build", tag: "Build your sound and jam it with friends.", line: "Build your set, speaker, signal, pedal, song or plugin.", rolls: [["set", "instruments"], ["speaker", "speakers"], ["signal", "planner"], ["pedal", "amps"], ["song", "daw"], ["plugin", "builder"]], start: { say: "Walk in and play", href: STUDIO_START, icon: PIANO } },
  { id: "event", word: "Event", tag: "Take it live for a crowd.", line: "Take your studio pieces to a 3D hangout and experience the sound and the worlds.", weigh: "experience", start: { say: "Host or join", href: "/rooms.html#party", icon: TICKET, fork: { host: "Host", join: "Join", icon: LOG_IN } }, soon: "Hang out online, make events, and combine them into festivals." },
];

/** Each lane's colour, on the front door and the level select: steps of the house main colour and accent (src/scheme.ts),
 *  hex so a canvas can add an alpha and WebGL can read it. Learn a pale main, Studio the main, Event a pale accent. */
export const TONES: Record<SectorId, string> = { learn: shade(mainOf(FRESH_SCHEME), 0.45), studio: mainOf(FRESH_SCHEME), event: shade(ACCENT, 0.45) };

/** One lesson of Learn's course as its card lists it: a link that starts it. `on` is the app whose page it runs on (its
 *  icon). `minutes` is about how long a class takes on it, `learn` the 1 to 3 things it teaches (its "You will learn"),
 *  and `canNow` how its "You can now" line ends. Words are Simplified Technical English at high-school level. */
export interface Lesson { id: string; name: string; does: string; href: string; on: PathId; signIn: boolean; minutes: number; learn: readonly string[]; canNow: string }
/** Learn's lessons as one course, in the order a class takes them, from zero: a guitar into an amp first, then what that
 *  teaches (the signal, gain, a safe volume), the PA, then the tools. Grouped under where each is done. Those at the
 *  gear wall are src/studio/lessons.ts's: the four on the guitar rig run in the gear room (`/studio.html?lesson=`, signed
 *  out), as are the last ones past the basics; those that bring a kit are in the studio room (`/jam.html?lesson=`); the five on the tools each run on that tool's
 *  own page, signed out. The teacher's page (`/course.html`, src/course-page.ts) prints this list. */
export const LESSON_GROUPS: readonly { say: string; lessons: readonly Lesson[] }[] = [
  { say: "Learn real gear", lessons: [
    { id: "guitar", name: "Guitar to amp", does: "Guitar to pedal to amp to its cab, with the gain set so it doesn't fizz.", href: "/studio.html?lesson=guitar", on: "learn", signIn: false, minutes: 10,
      learn: ["How sound goes from a guitar to a speaker", "What a pedal, an amp and a cab do", "What gain is, and why too much makes fizz"], canNow: "connect a guitar through a pedal to an amp and set its gain" },
    { id: "signal", name: "Follow the signal", does: "Put two pedals in a row and follow the sound from the guitar to the speaker.", href: "/studio.html?lesson=signal", on: "learn", signIn: false, minutes: 10,
      learn: ["What a signal is: sound carried as a small electric wave", "Why the order of the cables matters", "Where the sound stops when a cable is missing"], canNow: "follow a signal from start to end and put gear in order" },
    { id: "gain", name: "Gain staging", does: "Set each step of the chain so sound is strong and clean.", href: "/studio.html?lesson=gain", on: "learn", signIn: false, minutes: 10,
      learn: ["The difference between gain and volume", "How to set the gain at each step of the chain"], canNow: "set gain and volume so the sound is strong and clean" },
    { id: "safe", name: "Safe volume", does: "Start quiet, connect the speaker, then turn up slowly to protect your ears.", href: "/studio.html?lesson=safe", on: "learn", signIn: false, minutes: 5,
      learn: ["Why loud sound can hurt your ears for good", "Start with the volume low, then turn it up slowly"], canNow: "turn gear up without a loud surprise" },
    { id: "pa", name: "Set up a PA", does: "Put two speakers in place, aim them, connect a mic through a mixer, and turn on in order.", href: "/jam.html?lesson=pa", on: "learn", signIn: false, minutes: 15,
      learn: ["What a PA is: the mixer and speakers for a room", "Where to put speakers and how to aim them", "Why the mixer goes on first"], canNow: "set up and turn on a small PA" },
    { id: "plugs", name: "XLR plugs", does: "What an XLR cable carries and what its pins do: mic to mixer, mixer to speaker, speaker to speaker.", href: "/jam.html?lesson=plugs", on: "learn", signIn: false, minutes: 10,
      learn: ["What an XLR cable carries", "What its three pins do", "How Thru passes a signal to the next speaker"], canNow: "connect mics and speakers with XLR cables" },
    { id: "rack", name: "Run an amp rack", does: "Power from a distro, the mixer into the amps, the amps to two passive speakers, power kept away from audio.", href: "/jam.html?lesson=rack", on: "learn", signIn: false, minutes: 15,
      learn: ["How power gets to each box from a distro", "Why power cables stay away from audio cables", "How an amp drives passive speakers"], canNow: "power and connect an amp rack without hum or thumps" },
    { id: "voice", name: "Patch a synth", does: "On the sound wall: connect an oscillator, a filter and a level to the output.", href: "/jam.html?lesson=voice", on: "learn", signIn: false, minutes: 10,
      learn: ["The parts of a synth voice: oscillator, filter, level", "How to patch them in order"], canNow: "patch a simple synth voice" },
    { id: "wall", name: "Play the sound wall", does: "On a patched voice: a sequencer plays the notes, an envelope shapes each one, an LFO moves the filter.", href: "/studio.html?lesson=wall", on: "learn", signIn: false, minutes: 15,
      learn: ["How a sequencer plays notes", "How an envelope gives a note its start and end", "How an LFO makes a sound move"], canNow: "make a patched synth play by itself" },
    { id: "split", name: "Two pedals side by side", does: "On Q Split: one pedal on side A, one on side B, both into the amp, then blend them.", href: "/studio.html?lesson=split", on: "learn", signIn: false, minutes: 10,
      learn: ["The difference between pedals in a row and side by side", "How to blend two sounds from one guitar"], canNow: "split a guitar to two pedals and blend them" },
    { id: "loop", name: "Echo in the amp's loop", does: "A drive in front of the amp, an echo in the loop on its back, set under the notes.", href: "/studio.html?lesson=loop", on: "learn", signIn: false, minutes: 10,
      learn: ["What an amp's effects loop is", "Why an echo sounds cleaner in the loop"], canNow: "put an echo in an amp's effects loop" },
    { id: "subs", name: "Two subs, one amp channel", does: "Link two big subs on one channel, read the amp's warning, then give each its own channel.", href: "/jam.html?lesson=subs", on: "learn", signIn: false, minutes: 15,
      learn: ["Why two speakers on one channel are a harder load", "What an amp's low-load warning means"], canNow: "connect two subs without overloading an amp" },
    { id: "sheet", name: "Order a board", does: "Read a pedal's build sheet: its board, its parts list, its Gerbers, and the kit for a board maker.", href: "/studio.html?lesson=sheet", on: "learn", signIn: false, minutes: 10,
      learn: ["What a parts list and a Gerber file are", "What a board maker needs from you"], canNow: "get the files to order a pedal's board" },
  ] },
  { say: "Learn the sound software tools", lessons: [
    { id: "amp", name: "Dial in an amp", does: "Set a clean amp, push it with a drive pedal, and add an echo after it.", href: "/amp.html?lesson=amp", on: "amps", signIn: false, minutes: 10,
      learn: ["How to set a clean amp", "Why a drive pedal goes before the amp", "Why an echo goes after it"], canNow: "build a guitar sound with an amp and two pedals" },
    { id: "build", name: "Swap a circuit part", does: "Open a drive pedal's board, swap two parts, and hear what changes.", href: "/amp.html?lesson=build", on: "builder", signIn: false, minutes: 10,
      learn: ["What a circuit board in a pedal does", "How the diodes shape the sound"], canNow: "change a part on a pedal's board and say what it does" },
    { id: "beat", name: "Make a beat", does: "Put a kick on every beat, a snare on 2 and 4, a hat between, then play it.", href: "/desk?lesson=beat", on: "daw", signIn: false, minutes: 10,
      learn: ["What a beat and a bar are", "Where the kick, snare and hat go"], canNow: "make a simple drum beat" },
    { id: "mix", name: "Mix two tracks", does: "Load two decks, match their speed, start one on the beat, then slide the crossfader.", href: "/decks.html?lesson=mix", on: "instruments", signIn: false, minutes: 15,
      learn: ["What tempo is, and how to match two tracks", "How to check a track in your headphones first"], canNow: "mix one track into the next on the beat" },
    { id: "plan", name: "Plan a field's PA", does: "Place two stacks, aim them at the middle, pick a big enough generator, and take the gear list.", href: "/rooms.html?lesson=plan", on: "planner", signIn: false, minutes: 15,
      learn: ["How to cover a field with two speaker stacks", "How to pick a generator big enough for the rig"], canNow: "plan the speakers and power for an outdoor show" },
  ] },
];
/** The course in order, first to last: lesson n is `LESSONS[n - 1]`. */
export const LESSONS = LESSON_GROUPS.flatMap((g) => g.lessons);
/** A lesson by id, and the one after it in the course (null after the last). */
export const lessonOf = (id: string) => LESSONS.find((l) => l.id === id) ?? null;
export const nextLesson = (id: string) => LESSONS[LESSONS.findIndex((l) => l.id === id) + 1] ?? null;
/** The whole course, in minutes. */
export const COURSE_MINUTES = LESSONS.reduce((n, l) => n + l.minutes, 0);
/** The teacher's page: every lesson, its minutes and what it teaches, to print. */
export const COURSE_PAGE = "/course.html";
/** The Tour (src/tour/): marketing pages, one per offering, live demos inside; this address is its index. */
export const TOUR_PAGE = "/tour.html";

/** What a Learn path is about: the gear set-up course, the circuitry, the physics of the parts, making the boards, or mixing. */
export type Subject = "setup" | "ee" | "physics" | "boards" | "mix";
/** A path is formal and goes deep; Explore is the same subject for kids to high school: pictures and toys, short words. */
export type PathLevel = "path" | "explore";
export type LessonGroup = { say: string; lessons: readonly Lesson[] };
/** One of Learn's paths: its lessons in groups, like the course's. A path with no lessons yet is a "coming soon" card;
 *  the content PRs (#7358 to #7361) only fill in `groups`. The tune-your-view quiz (src/learn-view.ts) orders them. */
/** `sits` places the path on Learn's map (src/learn-map.ts), 0 to 1: `hard` across (first steps to deep), `maths` up (hands-on
 *  and setup to maths and engineering). Set by hand, so a new path says where it sits. */
export interface LearnPath { id: string; name: string; why: string; level: PathLevel; subject: Subject; groups: readonly LessonGroup[]; sits: { hard: number; maths: number } }
/** A Learn lesson's head (src/learn/heads.ts: never its body, #7441) as an ordinary lesson card: it opens on /learn.html. */
const card = (l: LessonHead<ConceptPath, unknown>): Lesson => ({
  id: l.id, name: l.title, does: l.does, href: conceptHref(l.id), on: "learn", signIn: false, minutes: l.minutes,
  learn: l.terms.map((w) => `What "${w}" means`), canNow: l.canNow,
});
/** A path's concept lessons (src/learn/concept.ts, one file each in src/learn/lessons/) as its "How it works" group. */
function conceptGroups(path: ConceptPath): LessonGroup[] {
  const lessons = CONCEPT_HEADS.filter((l) => l.path === path).map(card);
  return lessons.length ? [{ say: "How it works", lessons }] : [];
}
/** A subject's Explore lessons (src/learn/explore.ts, in the order EXPLORE_LESSONS lists them) on its "Explore" card. */
function exploreGroups(path: ExploreLesson["path"]): LessonGroup[] {
  const lessons = EXPLORE_HEADS.filter((l) => l.path === path).map(card);
  // the card's own chip already says "Explore", so the list's heading says what is in it
  return lessons.length ? [{ say: "Each with a toy to play with", lessons }] : [];
}
export const LEARN_PATHS: readonly LearnPath[] = [
  { id: "setup", name: "Setup real gear", why: "Plug in, set levels, run a PA. Check on the real gear as you go.", level: "path", subject: "setup", groups: LESSON_GROUPS, sits: { hard: .45, maths: .18 } },
  { id: "ee", name: "Electrical Engineering", why: "Circuits: from one component to 100W power-stage.", level: "path", subject: "ee", groups: conceptGroups("ee"), sits: { hard: .78, maths: .7 } },
  { id: "physics", name: "Solid-state physics", why: "Why a diode does what it does: atoms, bands, junctions, and more.", level: "path", subject: "physics", groups: conceptGroups("physics"), sits: { hard: .92, maths: .9 } },
  { id: "boards", name: "Computer Engineering", why: "Make circuit boards: schematic, layout, fab files, solder points/pads and more.", level: "path", subject: "boards", groups: conceptGroups("boards"), sits: { hard: .62, maths: .45 } },
  { id: "mix", name: "Sound and mixing", why: "Make a song clear: levels, pan, EQ, compression, reverb and echo, on QDAW's own beat.", level: "path", subject: "mix", groups: conceptGroups("mix"), sits: { hard: .34, maths: .36 } },
  { id: "explore-setup", name: "Make it loud", why: "Plug things in and hear what each box does.", level: "explore", subject: "setup", groups: exploreGroups("explore-setup"), sits: { hard: .06, maths: .1 } },
  { id: "explore-ee", name: "Circuits", why: "Light an LED, make a speaker buzz.", level: "explore", subject: "ee", groups: exploreGroups("explore-ee"), sits: { hard: .18, maths: .52 } },
  { id: "explore-physics", name: "What's inside a part", why: "See what is inside a diode, and how it affects the sound wave.", level: "explore", subject: "physics", groups: exploreGroups("explore-physics"), sits: { hard: .32, maths: .74 } },
  { id: "explore-boards", name: "Make a circuit board", why: "Draw a circuit and see it become a real board.", level: "explore", subject: "boards", groups: exploreGroups("explore-boards"), sits: { hard: .22, maths: .32 } },
];
export const learnPathOf = (id: string) => LEARN_PATHS.find((p) => p.id === id) ?? null;
/** A Learn path's lessons, first to last. */
export const pathLessons = (p: LearnPath): readonly Lesson[] => p.groups.flatMap((g) => g.lessons);
const ladder = (p: LearnPath) => { const first = pathLessons(p)[0]; return CONCEPT_HEADS.findIndex((l) => l.id === first?.id); };
/** "How it works" as the door's Learn landing shows it: every path past the set-up course that has lessons yet, the
 *  formal paths first in the ladder's order (LESSON_ORDER: physics from the electron, then EE, then the boards), then
 *  the Explore tracks in LEARN_PATHS order. A path whose first lesson lands tomorrow shows up by itself. */
export const HOW_IT_WORKS: readonly LearnPath[] = LEARN_PATHS
  .filter((p) => p.id !== "setup" && pathLessons(p).length > 0)
  // sort is stable: Explore tracks keep their LEARN_PATHS order
  .sort((a, b) => (a.level === b.level ? (a.level === "path" ? ladder(a) - ladder(b) : 0) : a.level === "path" ? -1 : 1));

export type PathId = "learn" | "planner" | "daw" | "instruments" | "amps" | "builder" | "eurorack" | "speakers" | "playground" | "event";
export interface Path {
  id: PathId;
  /** The lane it sits under. */
  sector: SectorId;
  /** The short name on its card (one line at every size). */
  name: string;
  /** What it is, in two or three words: small under its name in the Green Room. */
  is: string;
  /** What's in it, a few words each, under its name on the lane's card. */
  features: string;
  /** What you do there, in one line. */
  does: string;
  /** The page it opens on: the path's first step. */
  href: string;
  /** What that first step is, for the card's title and the journey test. */
  first: string;
  /** Asks you to sign in (with eqosys) before you can start: the Playground and Live Show, each a room you share. */
  signIn: boolean;
  /** A Lucide icon's inner SVG (ISC). */
  icon: string;
}

export { DOOR } from "./sesh.ts";
export { PAGE, setTitle, titleOf, type PageId } from "./page-names.ts";

// lucide (ISC): graduation-cap, tent, audio-lines, disc-3, speaker, circuit-board, volume-2, users, ticket
export const PATHS: readonly Path[] = [
  {
    id: "learn", sector: "learn", name: PAGE.gear.name, is: "Plug in real gear", features: "Guitar into an amp · patch a synth · set up a PA · know your plugs", does: "Plug a guitar into an amp, patch a synth, set up a PA, and hear what each cable and knob does.",
    href: "/studio.html", first: "The gear room: the guitar on its stand, the amps on the rack", signIn: false,
    icon: '<path d="M21.42 10.922a1 1 0 0 0-.019-1.838L12.83 5.18a2 2 0 0 0-1.66 0L2.6 9.08a1 1 0 0 0 0 1.832l8.57 3.908a2 2 0 0 0 1.66 0z"/><path d="M22 10v6"/><path d="M6 12.5V16a6 3 0 0 0 12 0v-3.5"/>',
  },
  {
    id: "planner", sector: "studio", name: PAGE.stage.name, is: "Build a 3D space", features: "Rooms and fields · speaker coverage · delay · power", does: "Build a 3D room or field, place and aim the speakers, and see how the sound covers it, with the power and the gear list.",
    href: "/rooms.html", first: "Stage Builder", signIn: false,
    icon: '<path d="M3.5 21 14 3"/><path d="M20.5 21 10 3"/><path d="M15.5 21 12 15l-3.5 6"/><path d="M2 21h20"/>',
  },
  {
    id: "daw", sector: "studio", name: PAGE.daw.name, is: "Build tracks", features: "MIDI clips · audio clips · mix · export", does: "Build tracks from MIDI and audio clips in a traditional DAW: record, edit, mix and save the song to a file.",
    href: "/desk", first: "The desk with the demo beat loaded", signIn: false,
    icon: '<path d="M2 10v3"/><path d="M6 6v11"/><path d="M10 3v18"/><path d="M14 8v7"/><path d="M18 5v13"/><path d="M22 10v3"/>',
  },
  {
    id: "instruments", sector: "studio", name: PAGE.decks.name, is: "DJ two decks", features: "Two decks and a mixer · sync, cue, loop, scratch", does: "Two decks and a mixer with demo tracks on them: sync, cue, loop, scratch.",
    href: "/decks.html", first: "The decks with the demo tracks", signIn: false,
    icon: '<circle cx="12" cy="12" r="10"/><path d="M6 12c0-1.7.7-3.2 1.8-4.2"/><circle cx="12" cy="12" r="2"/><path d="M18 12c0 1.7-.7 3.2-1.8 4.2"/>',
  },
  {
    id: "amps", sector: "studio", name: PAGE.amps.name, is: "Pedalboards and amps", features: "Build a pedalboard · mic an amp · stack them on a track", does: "Build a pedalboard, cable it your way, run it into an amp, and stack them on any QDAW track.",
    href: "/desk?stack=1", first: "A QDAW track's Stack: a pedalboard into an amp", signIn: false,
    icon: '<rect width="16" height="20" x="4" y="2" rx="2"/><path d="M12 6h.01"/><circle cx="12" cy="14" r="4"/><path d="M12 14h.01"/>',
  },
  {
    id: "builder", sector: "studio", name: PAGE.circuits.name, is: "Change the parts", features: "Swap parts · scope any net · remake and retest", does: "Open a pedal's board, swap its parts, scope any net, remake it in tscircuit and retest it.",
    href: "/builder.html", first: "Circuit Lab: the fuzz's board with a scope on it", signIn: false,
    icon: '<rect width="18" height="18" x="3" y="3" rx="2"/><path d="M11 9h4a2 2 0 0 0 2-2V3"/><circle cx="9" cy="9" r="2"/><path d="M7 21v-4a2 2 0 0 1 2-2h4"/><circle cx="15" cy="15" r="2"/>',
  },
  {
    id: "eurorack", sector: "studio", name: PAGE.eurorack.name, is: "Plan a modular case", features: "Fill a case · power and depth · parts list", does: "Fill a modular case, check that it fits and that the power holds, and take the parts list.",
    href: PAGE.eurorack.at, first: "Eurorack Builder: a case to fill", signIn: false,
    icon: '<path d="M15 3v18"/><path d="M9 3v18"/><rect width="18" height="18" x="3" y="3" rx="2"/><path d="M6 8h.01"/><path d="M12 8h.01"/><path d="M18 8h.01"/>',
  },
  {
    id: "speakers", sector: "studio", name: PAGE.speakers.name, is: "Boxes and physics", features: "Speaker boxes · how they sound · cut sheets", does: "Build speaker boxes from real plans, hear how the box and its walls change the sound, and get the cut sheets.",
    href: "/speakers.html", first: "Speaker Builder: a box from its plan", signIn: false,
    icon: '<path d="M11 4.702a.705.705 0 0 0-1.203-.498L6.413 7.587A1.4 1.4 0 0 1 5.416 8H3a1 1 0 0 0-1 1v6a1 1 0 0 0 1 1h2.416a1.4 1.4 0 0 1 .997.413l3.383 3.384A.705.705 0 0 0 11 19.298z"/><path d="M16 9a5 5 0 0 1 0 6"/><path d="M19.364 18.364a9 9 0 0 0 0-12.728"/>',
  },
  {
    id: "playground", sector: "studio", name: PAGE.lobby.name, is: "Jam in 3D", features: "Your own room · invite link · jam with friends", does: "Your own sesh: make a room in your studio, send the link, and friends drop in to jam.",
    href: "/jam.html", first: "The studio's lobby: make a room", signIn: true,
    icon: '<path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><path d="M16 3.128a4 4 0 0 1 0 7.744"/><path d="M22 21v-2a4 4 0 0 0-3-3.87"/><circle cx="9" cy="7" r="4"/>',
  },
  {
    id: "event", sector: "event", name: PAGE.show.name, is: "Let guests in", features: "Guest list · performers on the stacks · a listen link for the crowd", does: "The live show: take a planned party live, with its guest list and a listen link for the crowd.",
    href: "/rooms.html#party", first: "Stage Builder's Party panel: open as event", signIn: true,
    icon: '<path d="M2 9a3 3 0 0 1 0 6v2a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2v-2a3 3 0 0 1 0-6V7a2 2 0 0 0-2-2H4a2 2 0 0 0-2 2Z"/><path d="M13 5v2"/><path d="M13 17v2"/><path d="M13 11v2"/>',
  },
];
const lanes = (l: readonly (readonly [string, string, ...unknown[]])[]) => l.map(([id, sector]) => `${id}:${sector}`).join();
if (lanes(PATHS.map((p) => [p.id, p.sector])) !== lanes(APP_SECTORS)) throw new Error("APP_SECTORS in src/green-room-layout.ts is out of step with PATHS");

/** A Lucide icon as an inline SVG at `size` px. */
export const iconSvg = (body: string, size = 24) =>
  `<svg viewBox="0 0 24 24" width="${size}" height="${size}" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${body}</svg>`;

// lucide (ISC): door-open
export const DOOR_OPEN = '<path d="M10 21H2"/><path d="M10 3H7a2 2 0 0 0-2 2v16"/><path d="M14 12h.01"/><path d="M19 21V5a2 2 0 0 0-1.675-1.974l-6.163-1.013A1 1 0 0 0 10 3v18a1 1 0 0 0 1.124.992z"/><path d="M22 21h-3"/>';

/** The journeys, each in its lane: the whole walk from nothing to the show, once for each kind of person. At the foot of
 *  the door, and on the Green Room's Learn, Build and Event tabs. A step opens a tool on
 *  a real first step (its page, a lesson, a seat in your studio); `does` is its hover tip and what an agent reads. */
/** `any`: its steps are ways in, take one, not an order to do them in. */
export interface Flow { id: string; lane: SectorId; who: string; any?: true; icon: PathId; steps: readonly { say: string; does: string; path: PathId; href?: string }[] }
export const FLOWS: readonly Flow[] = [
  { id: "festival", lane: "event", who: "Your festival", icon: "event", steps: [
    { say: "World", does: "Shape the ground, the stage and the look of the place.", path: "planner" },
    { say: "Sound", does: "Build the speaker stacks it plays through.", path: "speakers" },
    { say: "Set", does: "Mix the set on two decks.", path: "instruments" },
    { say: "Show", does: "Open the gates: walk in, play it, and the crowd dances.", path: "event" },
  ] },
  { id: "band", lane: "studio", who: "Band room", icon: "playground", steps: [
    { say: "Walk in", does: "Sit down at the keys in a 3D studio of your own.", path: "playground", href: STUDIO_START },
    { say: "Friends", does: "Pick a room and send the link: everyone gets a seat and an instrument.", path: "playground", href: "/jam.html" },
    { say: "Take", does: "Record what the room plays.", path: "playground", href: STUDIO_RECORD },
  ] },
  // the DAW and nothing else (src/quick-start.ts): a new sesh, its link the invite, on a free track ready to record
  { id: "record", lane: "studio", who: "Just record", any: true, icon: "daw", steps: [
    { say: "Guitar", does: "Plug in a guitar or a mic, hear it through an amp, and record over the loop.", path: "daw", href: quickHref("guitar") },
    { say: "Synth", does: "Play a synth on your letter keys and record what you play.", path: "daw", href: quickHref("synth") },
    { say: "MIDI", does: "Plug in a MIDI keyboard and record what you play.", path: "daw", href: quickHref("midi") },
  ] },
  { id: "scratch", lane: "studio", who: "From scratch", icon: "builder", steps: [
    { say: "Circuit", does: "Swap the parts on a pedal's board and hear why it changes.", path: "builder" },
    { say: "Signal", does: "Plug in and play it through an amp, solved as a circuit.", path: "amps" },
    { say: "Record", does: "Lay the take down and loop it.", path: "daw" },
    { say: "Jam", does: "Play it with friends in a studio of your own.", path: "playground", href: STUDIO_START },
    { say: "Stage", does: "Place the stacks on the field and see who hears what.", path: "planner" },
    { say: "Live", does: "Take it live: the crowd walks in and hears it.", path: "event" },
  ] },
  { id: "dj", lane: "studio", who: "DJ", icon: "instruments", steps: [
    { say: "Speakers", does: "Build your speaker stack from the makers' drawings.", path: "speakers" },
    { say: "Set", does: "Prep a set on two decks and a mixer.", path: "instruments" },
    { say: "Practice", does: "Play it in your studio with friends.", path: "playground", href: STUDIO_START },
    { say: "Layout", does: "Lay the event out and see where the sound reaches.", path: "planner" },
    { say: "Live", does: "Play the same set out, on the stacks you planned.", path: "event" },
  ] },
  { id: "musician", lane: "studio", who: "Pedal board", icon: "amps", steps: [
    { say: "Pedals", does: "Build your pedal board, a pedal at a time.", path: "amps" },
    { say: "Tone", does: "A clean amp, a drive in front, an echo in the loop.", path: "amps", href: "/amp.html?lesson=amp" },
    { say: "Band", does: "Sit down at the keys with the drums and the bass around you.", path: "playground", href: STUDIO_START },
    { say: "Record", does: "Lay the take down and loop it.", path: "daw" },
    { say: "Live", does: "Play it live for a crowd.", path: "event" },
  ] },
  { id: "class", lane: "learn", who: "Class", icon: "learn", steps: [
    { say: "Cabling", does: "Lesson one: a guitar through a pedal into an amp, checked as you cable.", path: "learn", href: "/studio.html?lesson=guitar" },
    { say: "A beat", does: "A kick on every beat, a snare on 2 and 4, hats between.", path: "daw", href: "/desk?lesson=beat" },
    { say: "A mix", does: "Two decks, tempos matched, one track into the next.", path: "instruments", href: "/decks.html?lesson=mix" },
    { say: "A circuit", does: "Swap one part on a pedal's board and hear why.", path: "builder", href: "/amp.html?lesson=build" },
  ] },
  { id: "crew", lane: "learn", who: "Crew", icon: "planner", steps: [
    { say: "Cabling", does: "Lesson one: a guitar through a pedal into an amp, checked as you cable.", path: "learn", href: "/studio.html?lesson=guitar" },
    { say: "Speakers", does: "Wire boxes to an amp channel: the load it sees, the amp's floor, the watts each box gets.", path: "learn", href: conceptHref("wire-a-stack") },
    { say: "Coverage", does: "Plan the PA for a field: two stacks, aimed, on a generator that holds them.", path: "planner", href: "/rooms.html?lesson=plan" },
    { say: "Live", does: "Run it on the night.", path: "event" },
  ] },
];

/** What a flow step can open of yours, kept on your Profile: a room (#6623), a pedal board, a speaker stack or a set (#6741), a QDAW pedalboard or amp (#8296). */
export type Opens = "designs" | "pedals" | "stacks" | "sets" | "setups";
/** The newest saved id of each kind, signed in. */
export type Newest = Partial<Record<Opens, string | null>>;
/** A flow step's tool that can open one of your saved things: Stage Builder a room, Amps & Pedals a board, Speakers a stack, Q2Decks a set. */
const DESIGN_OPENS: Partial<Record<PathId, { kind: Opens; href: (id: string) => string }>> = {
  planner: { kind: "designs", href: (id) => `/rooms.html?design=${encodeURIComponent(id)}` },
  amps: { kind: "pedals", href: (id) => `/amp.html?board=${encodeURIComponent(id)}` },
  speakers: { kind: "stacks", href: (id) => `/speakers.html?stack=${encodeURIComponent(id)}` },
  daw: { kind: "setups", href: (id) => `/desk?stack=1&setup=${encodeURIComponent(id)}` },
  instruments: { kind: "sets", href: (id) => `/decks.html?set=${encodeURIComponent(id)}` },
};
/** Where a flow step goes: its own link (a lesson, a seat), else your newest saved design of its kind when there is
 *  one (signed in), else its tool's first step. */
export const stepHref = (s: Flow["steps"][number], newest: Newest = {}): string => {
  const opens = DESIGN_OPENS[s.path], id = opens && newest[opens.kind];
  return s.href ?? (opens && id ? opens.href(id) : undefined) ?? pathOf(s.path).href;
};

// lucide (ISC): thermometer, droplets, mountain, play, pause, headphones, arrow-right, check
export const ICON = {
  thermometer: '<path d="M14 4v10.54a4 4 0 1 1-4 0V4a2 2 0 0 1 4 0Z"/>',
  droplets: '<path d="M7 16.3c2.2 0 4-1.83 4-4.05 0-1.16-.57-2.26-1.71-3.19S7.29 6.75 7 5.3c-.29 1.45-1.14 2.84-2.29 3.76S3 11.1 3 12.25c0 2.22 1.8 4.05 4 4.05z"/><path d="M12.56 6.6A10.97 10.97 0 0 0 14 3.02c.5 2.5 2 4.9 4 6.5s3 3.5 3 5.5a6.98 6.98 0 0 1-11.91 4.97"/>',
  mountain: '<path d="m8 3 4 8 5-5 5 15H2L8 3z"/>',
  play: '<polygon points="6 3 20 12 6 21 6 3"/>',
  pause: '<rect x="14" y="4" width="4" height="16" rx="1"/><rect x="6" y="4" width="4" height="16" rx="1"/>',
  headphones: '<path d="M3 14h3a2 2 0 0 1 2 2v3a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-7a9 9 0 0 1 18 0v7a2 2 0 0 1-2 2h-1a2 2 0 0 1-2-2v-3a2 2 0 0 1 2-2h3"/>',
  arrow: '<path d="M5 12h14"/><path d="m12 5 7 7-7 7"/>',
  check: '<path d="M20 6 9 17l-5-5"/>',
  // lucide (ISC): circle-check, a lesson finished; clipboard-list, the course's teacher page
  done: '<circle cx="12" cy="12" r="10"/><path d="m9 12 2 2 4-4"/>',
  course: '<rect width="8" height="4" x="8" y="2" rx="1" ry="1"/><path d="M16 4h2a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h2"/><path d="M12 11h4"/><path d="M12 16h4"/><path d="M8 11h.01"/><path d="M8 16h.01"/>',
} as const;

/** "Not sure? Try a demo": four things that make a sound in one click, signed out, each an app's own first step. */
export const DEMOS: readonly { id: string; say: string; path: PathId }[] = [
  { id: "beat", say: "Make a beat", path: "daw" },
  { id: "mix", say: "Mix two tracks", path: "instruments" },
  { id: "amp", say: "Play an amp", path: "amps" },
  { id: "stage", say: "Plan a stage", path: "planner" },
];

/** A path by its id. */
export const pathOf = (id: PathId): Path => PATHS.find((p) => p.id === id)!;
/** Where one of your saved things opens: the tool that made it, at it (Stage Builder a room, Amps & Pedals a board, Speakers a stack, Q2Decks a set). */
export const savedHref = (path: PathId, id: string): string => DESIGN_OPENS[path]?.href(id) ?? pathOf(path).href;
