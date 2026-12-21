// The jam room's setup lessons (#5861, PATHWAYS.md path 1): learn to set gear up with your hands, at the studio's gear
// wall, on the sesh's own patch. Plug a guitar through a pedal into an amp and its cab; on the same rig, follow the
// signal through two pedals, set the gain at each step and bring the volume up safely (the course, paths.ts COURSE); patch a sound wall voice, VCO to
// VCF to VCA to Q Out; set up a small PA, placed, aimed and powered on in order; learn the PA's XLRs, a speaker's
// combo input and its thru (#6029), from the connector list Sound Guy Simulator plugs by (@rustybuns/util/connectors); run
// an amp rack (#6030): mains on its own cables from a distro (powerCON, IEC), speakON out to passive tops, and the mains
// kept off the signal runs. Each lesson is a list of steps on
// @rustybuns/gear's checker (Sound Guy Simulator's), read from the patch as it stands: a step is done when the gear says
// so, and the next one not done says what to do and, when something is in the way, what and why in plain words. The
// And, out of doors on the tri-amp stack, set its crossover and line the sub up (#6473: the steps are
// @rustybuns/gear's crossover-lesson.ts, Sound Guy Simulator's too; the room's PA plays what you set). The
// PA's switch-on order is the catalog's own `thumps`, its aim the catalog speaker's coverage. Nothing is reset or locked:
// leave whenever you like, and what you built stays, the room's own rig to keep playing. Pure: no DOM.
import { type Cable, type Checked, type Flick, type Step, aimTo, cableFor, checkSteps, compile, gear as catalog, jackKind, offAxisLoss, thumps } from "@rustybuns/gear";
import { type ChannelDsp } from "@rustybuns/gear/crossover";
import { CROSSOVER_STEPS, LESSON_RIG, SUB_AHEAD_M, lessonStart } from "@rustybuns/gear/crossover-lesson";
import { CONNECTORS } from "@rustybuns/util/connectors";
import { type Answer, type GearDef, type Room, type Vec3, bringKit, gearOf, hand, heldId, inCase, item, knobValue, listen, placedNow, toWorld } from "../room/room.ts";
import { GEAR_ROOM, type Bounds } from "../room/frame.ts";
import type { Patch } from "../studio.ts";
import type { AddableId } from "./addables.ts";
import type { GearHands } from "./gear-hands.ts";
import type { Jam } from "./jam.ts";

export const LESSONS = [
  { id: "guitar", title: "Plug a guitar into an amp", blurb: "Guitar, through a pedal, into an amp and its cab, with the gain set so it doesn't fizz" },
  { id: "signal", title: "Follow the signal", blurb: "Put two pedals in a row between the guitar and the amp, and follow the sound to the cab" },
  { id: "gain", title: "Set the gain at each step", blurb: "Set the pedal, the amp's Gain and its Master so the sound is strong but clean" },
  { id: "safe", title: "Keep the volume safe", blurb: "Start with the amp quiet, connect the cab, then turn it up a little" },
  { id: "pa", title: "Set up a PA for a small room", blurb: "Put two speakers in place, aim them, connect a mic through a mixer, and turn on in order" },
  { id: "plugs", title: "Know your plugs: XLR", blurb: "What an XLR cable carries and what its pins do: mic to mixer, mixer to speaker, speaker to speaker" },
  { id: "rack", title: "Run an amp rack: power apart from audio", blurb: "Power from a distro, the mixer into the amps, the amps to two passive speakers, power cables kept away from audio" },
  { id: "subs", title: "Two subs on one amp channel", blurb: "Link two triple 21\" subs on one channel, read the amp's warning, then give each sub its own channel" },
  { id: "voice", title: "Patch a synth voice", blurb: "On the sound wall: connect an oscillator, a filter and a level to Q Out" },
  { id: "crossover", title: "Set a tri-amp stack's crossover", blurb: "Out on the sand: set the three splits of the tri-amp stack, then delay the sub into line with the tops" },
  { id: "split", title: "Two pedals side by side: an A/B split", blurb: "On Q Split: one pedal on side A, one on side B, both into the amp, then blend them" },
  { id: "loop", title: "An echo in the amp's effects loop", blurb: "A drive in front of the amp, Q Tape in the loop on the amp's back, the echo set under the notes" },
  { id: "wall", title: "Play the sound wall: notes, a swell, a wobble", blurb: "On a patched voice: a sequencer plays the notes, an envelope shapes each one, an LFO moves the filter" },
  { id: "sheet", title: "Read a build sheet and order a board", blurb: "A pedal's build sheet: its board, its parts list, its Gerbers, and the kit to send to a board maker" },
] as const;
export type LessonId = (typeof LESSONS)[number]["id"];
/** The lessons on the gear room's own gear: no kit to bring, so the signed-out gear room (/studio.html) takes them too. */
export const RIG_LESSONS: readonly LessonId[] = ["guitar", "signal", "gain", "safe", "split", "loop", "wall", "sheet"];
/** The catalog thing (addables.ts) each lesson is about: finishing one puts it on your gear list (#7531). */
export const LESSON_GEAR: Record<LessonId, AddableId> = {
  guitar: "amp-pedals", signal: "amp-pedals", gain: "amp-pedals", safe: "amp-pedals", pa: "speaker-stack", plugs: "mic",
  rack: "speaker-stack", subs: "speaker-stack", voice: "synth-wall", crossover: "speaker-stack",
  split: "amp-pedals", loop: "amp-pedals", wall: "synth-wall", sheet: "amp-pedals",
};
const isLesson = (id: string): id is LessonId => LESSONS.some((l) => l.id === id);

/** What a step reads: the sesh's patch, the box in your hands, the room's walls, and the PA's switch flicks in order. */
export type At = { patch: Patch; held: string | null; bounds: Bounds; flicks: readonly Flick[]; linked?: boolean; xo?: { bands: readonly ChannelDsp[]; subAheadM: number } | null; sheet?: SheetSeen | null };
/** A build sheet as the sheet lesson reads it: the sheet open now (null: none), the tabs shown since the lesson began,
 *  and whether its kit was downloaded since. */
export type SheetSeen = { open: { made: boolean; fits: boolean } | null; seen: readonly string[]; got: boolean };
/** The gear room's build sheet (../kit/sheet.ts) as the page hands it over: what is open, every tab it has shown, and
 *  how many kits it has downloaded. Both lists only grow. */
export type SheetLog = { open: { made: boolean; fits: boolean } | null; tabs: readonly string[]; downloads: number };

/** The room's rig and its crossover, as the page plays it (the crossover lesson's). */
export type XoRoom = {
  rig(): string | null;
  bands(): readonly ChannelDsp[] | null;
  set(bands: readonly ChannelDsp[]): boolean;
  subAheadM(): number;
  setSubAhead(metres: number): void;
  reset(): void;
};
type End = readonly [string, string];
/** What a step is about, for the room's marker over it: a jack or knob on a box, or the whole box (no part). A cable
 *  step also names the jack at its other end (`from`), so the guide draws where the cable goes (lesson-guide.ts). */
export type Mark = { id: string; part?: string; from?: Mark };
/** What a step's mark reads besides: the jack a cable in your hand comes from. */
type Look = At & { lead: End | null };
type Lesson = (Step<At> & { mark: (s: Look) => Mark | null })[];

const other = (p: Patch, e: End): End | null => {
  const c = p.cables.find((x) => (x.from[0] === e[0] && x.from[1] === e[1]) || (x.to[0] === e[0] && x.to[1] === e[1]));
  return c ? (c.from[0] === e[0] && c.from[1] === e[1] ? c.to : c.from) : null;
};
const defOf = (p: Patch, id: string): GearDef | undefined => { const x = p.placed.find((q) => q.id === id); return x && gearOf(x); };
const name = (p: Patch, id: string) => defOf(p, id)?.name ?? id;
const jackLabel = (p: Patch, [id, jack]: End) => defOf(p, id)?.jacks.find((j) => j.name === jack)?.label ?? jack.replace(/-/g, " ");
const at = (p: Patch, e: End) => `${name(p, e[0])}'s ${jackLabel(p, e)}`;
const isKind = (p: Patch, e: End | null, kind: GearDef["kind"], jack?: string) => !!e && defOf(p, e[0])?.kind === kind && (!jack || e[1] === jack);
const same = (a: End | null, b: End | null) => !!a && !!b && a[0] === b[0] && a[1] === b[1];
const firstOf = (p: Patch, kind: GearDef["kind"]) => p.placed.find((x) => gearOf(x)?.kind === kind)?.id ?? null;
/** A cable to run from one jack to another: the jack it starts from, or, with its cable in your hand, the one it goes into. */
function cableMark({ lead }: Look, from: End | null, to: End | null): Mark | null {
  const e = same(lead, from) ? to : same(lead, to) ? from : (from ?? to), o = e === from ? to : from;
  return e ? { id: e[0], part: e[1], ...(o ? { from: { id: o[0], part: o[1] } } : {}) } : null;
}
const jack = (id: string | null, name: string): End | null => (id ? [id, name] : null);

// ---- 1. a guitar into an amp ----

/** From the guitar's jack along the cables: the pedals in a row, then where the last one's Out goes. */
function guitarRun(p: Patch) {
  const g = p.placed.find((x) => x.gear === "guitar"), pedals: string[] = [];
  let end = g ? other(p, [g.id, "out"]) : null;
  while (end && isKind(p, end, "pedal", "in") && !pedals.includes(end[0])) { pedals.push(end[0]); end = other(p, [end[0], "out"]); }
  const amp = pedals.length && isKind(p, end, "amp", "in") ? end![0] : null;
  return { guitar: g?.id ?? null, pedals, end, amp };
}
const ampGain = (p: Patch, amp: string) => { const k = defOf(p, amp)?.knobs.find((x) => x.name === "gain"); return k ? knobValue(p, amp, k) : 0; };
export const HOT_GAIN = 0.7;

const GUITAR: Lesson = [
  {
    job: "Plug the guitar into a pedal: F on the guitar's jack, then F on a pedal's In. A pedal changes the sound",
    done: ({ patch }) => guitarRun(patch).pedals.length > 0,
    why: ({ patch }) => {
      const { end } = guitarRun(patch);
      if (!end) return null;
      if (isKind(patch, end, "amp")) return `Your guitar goes straight into ${at(patch, end)}. Put a pedal between the guitar and the amp`;
      return `The guitar's cable is in ${at(patch, end)}. Plug it into a pedal's In, on the pedal wall`;
    },
    mark: (s) => cableMark(s, jack(guitarRun(s.patch).guitar, "out"), jack(firstOf(s.patch, "pedal"), "in")),
  },
  {
    job: "Plug the pedal's Out into the amp's In: the In is on the amp's front. An amp makes the signal strong",
    done: ({ patch }) => !!guitarRun(patch).amp,
    why: ({ patch }) => {
      const { pedals, end } = guitarRun(patch);
      if (!pedals.length || !end) return null;
      if (isKind(patch, end, "amp", "return")) return `That is ${at(patch, end)}, on the amp's back. It skips the amp's first stage, so the sound is thin and quiet. Use the In on the front`;
      if (isKind(patch, end, "cab")) return "A pedal is too weak to move a speaker. Plug the pedal into the amp. The amp drives the cab";
      return `${name(patch, pedals[pedals.length - 1])}'s Out goes to ${at(patch, end)}. Plug it into the amp's In, on the front`;
    },
    mark: (s) => cableMark(s, jack(guitarRun(s.patch).pedals.at(-1) ?? null, "out"), jack(firstOf(s.patch, "amp"), "in")),
  },
  {
    job: "Plug the amp's Speaker out into the cab: lift the amp onto the cab to reach its back. A cab is the speaker box",
    done: ({ patch }) => { const a = guitarRun(patch).amp; return !!a && isKind(patch, other(patch, [a, "speaker"]), "cab", "in") && listen(patch, 2).playing; },
    why: ({ patch }) => {
      const a = guitarRun(patch).amp;
      if (!a) return null;
      const cab = patch.placed.find((x) => defOf(patch, x.id)?.kind === "cab"), from = cab ? other(patch, [cab.id, "in"]) : null;
      if (from?.[0] === a && from[1] === "line") return "That is the amp's Line out. It is for a recorder and is too weak for a speaker. Use the Speaker out next to it";
      if (from?.[0] === a && from[1] === "send") return "That is the amp's Send. It goes out to effects, not to a speaker. Use the Speaker out";
      const sp = other(patch, [a, "speaker"]);
      if (sp && !isKind(patch, sp, "cab")) return `The amp's Speaker out goes to ${at(patch, sp)}. A Speaker out goes to a cab only`;
      if (from && from[0] !== a) return `The cab gets its signal from ${at(patch, from)}. Connect it to the amp your guitar goes into`;
      return null;
    },
    mark: (s) => cableMark(s, jack(guitarRun(s.patch).amp, "speaker"), jack(firstOf(s.patch, "cab"), "in")),
  },
  {
    job: `Turn the amp's Gain to ${HOT_GAIN * 10} or less: look at the Gain knob, hold F and drag down. Gain is how hard the signal hits the amp`,
    done: ({ patch }) => { const a = guitarRun(patch).amp; return !!a && ampGain(patch, a) <= HOT_GAIN + 1e-6; },
    why: ({ patch }) => {
      const a = guitarRun(patch).amp;
      if (!a) return null;
      return `Gain too hot (${Math.round(ampGain(patch, a) * 10)} of 10): the amp clips, which cuts the top off each wave, and every note turns to fizz. Turn Gain down to ${HOT_GAIN * 10} or less`;
    },
    mark: ({ patch }) => { const a = guitarRun(patch).amp; return a ? { id: a, part: "gain" } : null; },
  },
];

// ---- the course's next three on the same rig: follow the signal, set the gain at each step, keep the volume safe ----

/** A knob on a box, 0 to 1 (null when the box has no such knob). */
const knobOf = (p: Patch, id: string | null, knob: string) => { const k = id ? defOf(p, id)?.knobs.find((x) => x.name === knob) : undefined; return id && k ? knobValue(p, id, k) : null; };
const tens = (v: number | null) => Math.round((v ?? 0) * 10);
/** The guitar's amp with the cab on its Speaker out, and sound coming out. */
const cabbed = (p: Patch) => { const a = guitarRun(p).amp; return !!a && isKind(p, other(p, [a, "speaker"]), "cab", "in") && listen(p, 2).playing; };
const cabMark = (s: Look) => cableMark(s, jack(guitarRun(s.patch).amp, "speaker"), jack(firstOf(s.patch, "cab"), "in"));
/** A pedal on the wall that isn't in the guitar's row yet: where the second one comes from. */
const freePedal = (p: Patch) => p.placed.find((x) => gearOf(x)?.kind === "pedal" && !guitarRun(p).pedals.includes(x.id))?.id ?? null;

const SIGNAL: Lesson = [
  {
    job: "Plug the guitar into a pedal: the signal is the sound, carried as a small electric wave",
    done: ({ patch }) => guitarRun(patch).pedals.length > 0,
    why: ({ patch }) => { const { end } = guitarRun(patch); return end ? `The guitar's cable is in ${at(patch, end)}. Plug it into a pedal's In` : null; },
    mark: (s) => cableMark(s, jack(guitarRun(s.patch).guitar, "out"), jack(firstOf(s.patch, "pedal"), "in")),
  },
  {
    job: "Plug the first pedal's Out into a second pedal's In: the signal goes through both, in order",
    done: ({ patch }) => guitarRun(patch).pedals.length > 1,
    why: ({ patch }) => (guitarRun(patch).amp ? "Only one pedal is in the row. Take the cable out of the amp's In, then add a second pedal" : null),
    mark: (s) => cableMark(s, jack(guitarRun(s.patch).pedals[0] ?? null, "out"), jack(freePedal(s.patch), "in")),
  },
  {
    job: "Plug the second pedal's Out into the amp's In: the In is on the amp's front",
    done: ({ patch }) => { const r = guitarRun(patch); return r.pedals.length > 1 && !!r.amp; },
    why: ({ patch }) => { const r = guitarRun(patch); return r.pedals.length > 1 && r.end ? `The last pedal's Out goes to ${at(patch, r.end)}. Plug it into the amp's In` : null; },
    mark: (s) => cableMark(s, jack(guitarRun(s.patch).pedals.at(-1) ?? null, "out"), jack(firstOf(s.patch, "amp"), "in")),
  },
  {
    job: "Plug the amp's Speaker out into the cab: now the signal reaches the speaker",
    done: ({ patch }) => guitarRun(patch).pedals.length > 1 && cabbed(patch),
    why: ({ patch }) => (guitarRun(patch).amp && !cabbed(patch) ? "No sound yet: the signal stops at the amp. Connect the amp's Speaker out to the cab" : null),
    mark: cabMark,
  },
];

/** The gain lesson's targets, 0 to 1: the amp's Gain in the middle, its Master and the first pedal's knob not past these. */
export const GAIN_LOW = 0.3, GAIN_HIGH = 0.6, MASTER_MOST = 0.5, PEDAL_MOST = 0.5;
const GAIN: Lesson = [
  {
    job: "Connect guitar, pedal, amp and cab, as in lesson 1",
    done: ({ patch }) => cabbed(patch),
    why: () => null,
    mark: (s) => { const r = guitarRun(s.patch); return !r.pedals.length ? cableMark(s, jack(r.guitar, "out"), jack(firstOf(s.patch, "pedal"), "in")) : !r.amp ? cableMark(s, jack(r.pedals.at(-1)!, "out"), jack(firstOf(s.patch, "amp"), "in")) : cabMark(s); },
  },
  {
    job: `Turn the pedal's knob to ${PEDAL_MOST * 10} or less: the pedal is the first step of gain`,
    done: ({ patch }) => { const k = knobOf(patch, guitarRun(patch).pedals[0] ?? null, "drive"); return k !== null && k <= PEDAL_MOST + 1e-6; },
    why: ({ patch }) => { const k = knobOf(patch, guitarRun(patch).pedals[0] ?? null, "drive"); return k !== null ? `The pedal is at ${tens(k)}. Too much here and the amp gets a signal that is already too hot` : null; },
    mark: ({ patch }) => { const p = guitarRun(patch).pedals[0]; return p ? { id: p, part: "drive" } : null; },
  },
  {
    job: `Set the amp's Gain between ${GAIN_LOW * 10} and ${GAIN_HIGH * 10}: Gain sets how hard the signal hits the amp`,
    done: ({ patch }) => { const g = knobOf(patch, guitarRun(patch).amp, "gain"); return g !== null && g >= GAIN_LOW - 1e-6 && g <= GAIN_HIGH + 1e-6; },
    why: ({ patch }) => {
      const g = knobOf(patch, guitarRun(patch).amp, "gain");
      if (g === null) return null;
      return g < GAIN_LOW ? `Gain is at ${tens(g)}: the signal is weak, so the sound is thin. Turn it up to ${GAIN_LOW * 10}` : `Gain is at ${tens(g)}: the amp clips and the sound turns to fizz. Turn it down to ${GAIN_HIGH * 10}`;
    },
    mark: ({ patch }) => { const a = guitarRun(patch).amp; return a ? { id: a, part: "gain" } : null; },
  },
  {
    job: `Set the amp's Master to ${MASTER_MOST * 10} or less: Master sets how loud the amp plays`,
    done: ({ patch }) => { const m = knobOf(patch, guitarRun(patch).amp, "master"); return m !== null && m <= MASTER_MOST + 1e-6; },
    why: ({ patch }) => { const m = knobOf(patch, guitarRun(patch).amp, "master"); return m !== null ? `Master is at ${tens(m)}. Gain sets the tone, Master sets the loudness. Turn Master down to ${MASTER_MOST * 10}` : null; },
    mark: ({ patch }) => { const a = guitarRun(patch).amp; return a ? { id: a, part: "master" } : null; },
  },
];

/** The safe-volume lesson: start with the amp's Master at or under QUIET, then bring it up to between HEARD and QUIET. */
export const QUIET = 0.3, HEARD = 0.2;
const SAFE: Lesson = [
  {
    job: `Turn the amp's Master to ${QUIET * 10} or less: start quiet before you connect a speaker`,
    done: ({ patch }) => { const m = knobOf(patch, guitarRun(patch).amp ?? firstOf(patch, "amp"), "master"); return m !== null && m <= QUIET + 1e-6; },
    why: ({ patch }) => { const m = knobOf(patch, guitarRun(patch).amp ?? firstOf(patch, "amp"), "master"); return m !== null ? `Master is at ${tens(m)}: too loud to start. Loud sound can hurt your ears for good. Turn it down to ${QUIET * 10}` : null; },
    mark: ({ patch }) => { const a = guitarRun(patch).amp ?? firstOf(patch, "amp"); return a ? { id: a, part: "master" } : null; },
  },
  {
    job: "Connect guitar, pedal, amp and cab, as in lesson 1",
    done: ({ patch }) => cabbed(patch),
    why: () => null,
    mark: (s) => { const r = guitarRun(s.patch); return !r.pedals.length ? cableMark(s, jack(r.guitar, "out"), jack(firstOf(s.patch, "pedal"), "in")) : !r.amp ? cableMark(s, jack(r.pedals.at(-1)!, "out"), jack(firstOf(s.patch, "amp"), "in")) : cabMark(s); },
  },
  {
    job: `Turn the Master up slowly to ${HEARD * 10} or ${QUIET * 10}: stop when you hear it well`,
    done: ({ patch }) => { const m = knobOf(patch, guitarRun(patch).amp, "master"); return cabbed(patch) && m !== null && m >= HEARD - 1e-6 && m <= QUIET + 1e-6; },
    why: ({ patch }) => {
      const m = knobOf(patch, guitarRun(patch).amp, "master");
      if (m === null || !cabbed(patch)) return null;
      return m < HEARD ? `Master is at ${tens(m)}: too quiet to hear. Turn it up a little` : `Master is at ${tens(m)}. Turn up in small steps, and stop at ${QUIET * 10}`;
    },
    mark: ({ patch }) => { const a = guitarRun(patch).amp; return a ? { id: a, part: "master" } : null; },
  },
];

// ---- 2. a sound wall voice ----

/** The first module of a kind standing in the case (with power), by its panel id. */
const mod = (p: Patch, circuit: string) => p.placed.find((x) => inCase(x) && gearOf(x)?.circuit === circuit)?.id ?? null;
const outsOf = (p: Patch, id: string | null, jacks: string[]) => (id ? jacks.flatMap((j) => { const e = other(p, [id, j]); return e ? [e] : []; }) : []);
const missing = (p: Patch, need: [string, string][]) => { const gone = need.find(([c]) => !mod(p, c)); return gone ? `There is no ${gone[1]} in the sound wall's case. K brings one: set it into a row of the case` : null; };

const VOICE: Lesson = [
  {
    job: "Patch Q Saw's Saw into Q Filter's In: Q Saw is the oscillator, which makes the tone",
    done: ({ patch }) => { const f = mod(patch, "vcf"); return outsOf(patch, mod(patch, "vco"), ["saw", "pulse"]).some((e) => e[0] === f && e[1] === "in"); },
    why: ({ patch }) => {
      const gone = missing(patch, [["vco", "Q Saw"], ["vcf", "Q Filter"]]);
      if (gone) return gone;
      const [e] = outsOf(patch, mod(patch, "vco"), ["saw", "pulse"]);
      if (!e) return null;
      if (e[0] === mod(patch, "vcf")) return `That is ${at(patch, e)}. It moves the filter's cutoff, it does not carry the sound. Use its In`;
      if (e[0] === mod(patch, "vca")) return "Q Saw goes straight into Q Level, past the filter: all buzz. Put Q Filter between them";
      if (e[0] === mod(patch, "out")) return "Q Saw goes straight to Q Out. The order is Saw, then Filter, then Level, then Out";
      return `Q Saw goes to ${at(patch, e)}. Patch it into Q Filter's In`;
    },
    mark: (s) => cableMark(s, jack(mod(s.patch, "vco"), "saw"), jack(mod(s.patch, "vcf"), "in")),
  },
  {
    job: "Patch Q Filter's LP into Q Level's In: the filter takes away the harsh highs",
    done: ({ patch }) => { const v = mod(patch, "vca"); return outsOf(patch, mod(patch, "vcf"), ["lp", "bp", "hp"]).some((e) => e[0] === v && e[1] === "in"); },
    why: ({ patch }) => {
      const gone = missing(patch, [["vcf", "Q Filter"], ["vca", "Q Level"]]);
      if (gone) return gone;
      const [e] = outsOf(patch, mod(patch, "vcf"), ["lp", "bp", "hp"]);
      if (!e) return null;
      if (e[0] === mod(patch, "vca")) return `That is ${at(patch, e)}. It opens and shuts Q Level, it does not carry the sound. Use its In`;
      if (e[0] === mod(patch, "out")) return "Q Filter goes straight to Q Out, past Q Level. Nothing sets the loudness. Filter to Level, Level to Out";
      return `Q Filter goes to ${at(patch, e)}. Patch it into Q Level's In`;
    },
    mark: (s) => cableMark(s, jack(mod(s.patch, "vcf"), "lp"), jack(mod(s.patch, "vca"), "in")),
  },
  {
    job: "Patch Q Level's Out into Q Out's In L: Q Out sends the sound to the room",
    done: ({ patch }) => {
      const [e] = outsOf(patch, mod(patch, "vca"), ["out"]);
      return !!e && ((e[0] === mod(patch, "out") && e[1].startsWith("in")) || (e[0] === mod(patch, "mix") && listen(patch, 2).wall.playing));
    },
    why: ({ patch }) => missing(patch, [["vca", "Q Level"], ["out", "Q Out"]]),
    mark: (s) => cableMark(s, jack(mod(s.patch, "vca"), "out"), jack(mod(s.patch, "out"), "in-l")),
  },
  {
    job: "Turn Q Level's Level knob up: Q Level sets how loud the voice is",
    done: ({ patch }) => {
      const v = mod(patch, "vca"), k = v && defOf(patch, v)?.knobs.find((x) => x.name === "level");
      return !!v && ((!!k && knobValue(patch, v, k) >= 0.1) || !!other(patch, [v, "cv"]));
    },
    why: ({ patch }) => (mod(patch, "vca") ? "Q Level is shut: its Level is at 0, so no sound gets through. Turn Level up" : null),
    mark: ({ patch }) => { const v = mod(patch, "vca"); return v ? { id: v, part: "level" } : null; },
  },
];

// ---- 3. a PA for a small room ----

const MIC = "pa-mic", MIXER = "pa-mixer", TOPS = ["pa-top-1", "pa-top-2"] as const;
const WHICH = ["first", "second"];
export const PA_KIT = [{ id: MIC, gear: "pa-mic" }, { id: MIXER, gear: "pa-mixer" }, ...TOPS.map((id) => ({ id, gear: "pa-top" }))];
/** How far apart the two speakers stand, at least, metres; and the most a speaker may lose at the floor's middle, dB. */
export const SPREAD_M = 2, AIM_DB = 3;
const powerOf = (p: Patch, id: string) => (p.knobs[id]?.power ?? 0) >= 0.5;
const placedOf = (p: Patch, id: string) => p.placed.find((x) => x.id === id);
const r1 = (v: number) => Math.round(v * 10) / 10;

/** How far off the middle of the room each speaker points (degrees) and what that costs its highs there (dB). */
function aims({ patch, bounds }: At) {
  const spec = catalog("top-12-powered").speaker!, mid = { x: (bounds.x0 + bounds.x1) / 2, y: 1.2, z: (bounds.z0 + bounds.z1) / 2 };
  return TOPS.map((id) => {
    const t = placedOf(patch, id);
    if (!t) return null;
    const a = aimTo({ pos: { x: t.at[0], y: 1.2, z: t.at[2] }, yaw: t.turn, pitch: 0 }, mid);
    return { deg: Math.round((Math.abs(a.h) * 180) / Math.PI), loss: r1(offAxisLoss(spec, a.h, 0)) };
  });
}

/** The switch flicks since the amps (a powered speaker's own counts) were last all off: an old thump is put right by starting again in order. */
function sinceAll(flicks: readonly Flick[], amps: readonly string[]): Flick[] {
  const on = new Set<string>();
  let from = 0;
  flicks.forEach((f, i) => { if (f.on) on.add(f.id); else on.delete(f.id); if (amps.every((t) => !on.has(t))) from = i + 1; });
  return flicks.slice(from);
}
const sinceAllOff = (flicks: readonly Flick[]) => sinceAll(flicks, TOPS);
const paCables = (p: Patch): Cable[] => p.cables.filter((c) => [c.from[0], c.to[0]].every((id) => defOf(p, id)?.kind === "pa")).map((c) => ({ kind: cableFor(jackKind(c.from[1])), lengthM: 1, from: c.from, to: c.to }));
const paPlaced = (p: Patch) => p.placed.flatMap((x) => { const g = gearOf(x); return g?.pa ? [{ id: x.id, gear: g.pa }] : []; });

const PA: Lesson = [
  {
    job: `Put the two speakers ${SPREAD_M} m or more apart: F picks one up, F sets it down. One each side of the room`,
    done: ({ patch, held }) => {
      const [a, b] = TOPS.map((id) => placedOf(patch, id));
      return !!a && !!b && !TOPS.some((id) => id === held) && Math.hypot(a.at[0] - b.at[0], a.at[2] - b.at[2]) >= SPREAD_M;
    },
    why: ({ patch, held }) => {
      if (TOPS.some((id) => id === held)) return null;
      const [a, b] = TOPS.map((id) => placedOf(patch, id));
      if (!a || !b) return "The PA's speakers are not in the room. Start the lesson again to bring them";
      const d = r1(Math.hypot(a.at[0] - b.at[0], a.at[2] - b.at[2]));
      return `The speakers are ${d} m apart, so the far side of the room is quiet. Spread them ${SPREAD_M} m or more apart`;
    },
    // the box to carry: none while you carry one (the ghost on the floor shows where it lands)
    mark: ({ held }) => (TOPS.some((id) => id === held) ? null : { id: TOPS[0] }),
  },
  {
    job: "Aim each speaker at the middle of the room: pick it up, Q and E turn it",
    done: (s) => aims(s).every((a) => !!a && a.loss <= AIM_DB) && !TOPS.some((id) => id === s.held),
    why: (s) => {
      if (TOPS.some((id) => id === s.held)) return null;
      const all = aims(s), worst = all.reduce<number>((w, a, i) => ((a?.loss ?? 0) > (all[w]?.loss ?? 0) ? i : w), 0), a = all[worst];
      if (!a || a.loss <= AIM_DB) return null;
      if (a.deg > 100) return `The ${WHICH[worst]} speaker faces the wall. The room hears only the echo, late and dull. Turn it to face the middle`;
      return `The ${WHICH[worst]} speaker points ${a.deg}° away from the middle, so the middle hears it ${a.loss} dB duller. Turn it in`;
    },
    mark: (s) => {
      if (TOPS.some((id) => id === s.held)) return null;
      const i = aims(s).findIndex((a) => !a || a.loss > AIM_DB);
      return i >= 0 ? { id: TOPS[i] } : null;
    },
  },
  {
    job: "Plug the mic into the mixer's input 1: a mixer joins sounds and sets each level",
    done: ({ patch }) => { const e = other(patch, [MIC, "xlr-out"]); return e?.[0] === MIXER && e[1] === "xlr-in-1"; },
    why: ({ patch }) => {
      const e = other(patch, [MIC, "xlr-out"]);
      if (e && TOPS.some((t) => t === e[0])) return "The mic goes straight into a speaker. Nothing sets its level, and the other speaker gets nothing. Plug the mic into the mixer";
      return null;
    },
    mark: (s) => cableMark(s, [MIC, "xlr-out"], [MIXER, "xlr-in-1"]),
  },
  {
    job: "Plug the mixer's outs 1 and 2 into the two speakers' inputs",
    done: ({ patch }) => TOPS.every((t) => other(patch, [t, "xlr-in"])?.[0] === MIXER),
    why: ({ patch }) => {
      const t = TOPS.findIndex((id) => { const e = other(patch, [id, "xlr-in"]); return !!e && e[0] !== MIXER; });
      return t >= 0 ? `The ${WHICH[t]} speaker gets its signal from ${at(patch, other(patch, [TOPS[t], "xlr-in"])!)}. The mixer feeds both speakers` : null;
    },
    mark: (s) => {
      const i = TOPS.findIndex((t) => other(s.patch, [t, "xlr-in"])?.[0] !== MIXER);
      return i < 0 ? null : cableMark(s, [MIXER, `xlr-out-${i + 1}`], [TOPS[i], "xlr-in"]);
    },
  },
  {
    job: "Turn on the mixer first, then each speaker: turn each Power knob up",
    done: ({ patch, flicks }) => [MIXER, ...TOPS].every((id) => powerOf(patch, id)) && !thumps(paPlaced(patch), paCables(patch), sinceAllOff(flicks)).length,
    why: ({ patch, flicks }) => {
      if (thumps(paPlaced(patch), paCables(patch), sinceAllOff(flicks)).length) return "A speaker was on when the mixer switched, so you heard a loud thump. A thump can damage speakers and ears. Turn the speakers off, the mixer on, then the speakers";
      if (TOPS.some((t) => powerOf(patch, t)) && !powerOf(patch, MIXER)) return "A speaker is on before the mixer. The mixer will thump through it. Turn the speakers off, the mixer on, then the speakers";
      return null;
    },
    // the switch to throw next: a speaker on too soon (or after a thump) goes off first, then the mixer, then each speaker
    mark: ({ patch, flicks }) => {
      const on = (id: string) => powerOf(patch, id), early = TOPS.find(on);
      if (early && (!on(MIXER) || thumps(paPlaced(patch), paCables(patch), sinceAllOff(flicks)).length)) return { id: early, part: "power" };
      const n = [MIXER, ...TOPS].find((id) => !on(id));
      return n ? { id: n, part: "power" } : null;
    },
  },
];

// ---- 4. know your plugs: the PA's XLRs ----

const XLR = CONNECTORS.xlr3, COMBO = CONNECTORS.combo;
/** "pin 1 ground, pin 2 hot, pin 3 cold": the XLR's pins as the connector list has them. */
const XLR_PINS = XLR.pins.map((p) => `pin ${p.name} ${p.what.split(":")[0]}`).join(", ");
const PLUGS: Lesson = [
  {
    job: `Plug the mic into the mixer's input 1: XLR is a three-pin audio plug. Its pins: ${XLR_PINS}`,
    done: ({ patch }) => { const e = other(patch, [MIC, "xlr-out"]); return e?.[0] === MIXER && e[1] === "xlr-in-1"; },
    why: ({ patch }) => {
      const e = other(patch, [MIC, "xlr-out"]);
      return e && e[0] !== MIXER ? `The mic goes into ${at(patch, e)}. A mic's signal is very small. The mixer's input makes it bigger: use input 1` : null;
    },
    mark: (s) => cableMark(s, [MIC, "xlr-out"], [MIXER, "xlr-in-1"]),
  },
  {
    job: `Plug the mixer's out 1 into the first speaker's input A: a ${COMBO.name} socket takes an XLR or a jack`,
    done: ({ patch }) => other(patch, [TOPS[0], "xlr-in"])?.[0] === MIXER,
    why: ({ patch }) => {
      if (other(patch, [MIXER, "xlr-out-1"])?.[0] === TOPS[1]) return "The mixer's out 1 is in the second speaker. Plug it into the first speaker. The second one comes next";
      const e = other(patch, [TOPS[0], "xlr-in"]);
      return e && e[0] !== MIXER ? `The first speaker's input A gets its signal from ${at(patch, e)}. Connect the mixer to it` : null;
    },
    mark: (s) => cableMark(s, [MIXER, "xlr-out-1"], [TOPS[0], "xlr-in"]),
  },
  {
    job: "Plug the first speaker's Thru into the second speaker's input A: Thru passes the signal on",
    done: ({ patch }) => { const e = other(patch, [TOPS[0], "xlr-out"]); return e?.[0] === TOPS[1] && e[1] === "xlr-in"; },
    why: ({ patch }) => (other(patch, [TOPS[1], "xlr-in"])?.[0] === MIXER ? "The second speaker gets its signal straight from the mixer. That works, but this step uses the first speaker's Thru" : null),
    mark: (s) => cableMark(s, [TOPS[0], "xlr-out"], [TOPS[1], "xlr-in"]),
  },
];

// ---- 5. an amp rack: mains on its own cables, apart from the audio ----

const DISTRO = "rack-distro", DESK = "rack-mixer", AMP = "rack-amp", PASSIVE = ["rack-top-1", "rack-top-2"] as const;
// side by side as they land: the distro beside the amp rack, so its cord runs along the mixer's signal at first
export const RACK_KIT = [{ id: PASSIVE[0], gear: "pa-passive" }, { id: DESK, gear: "pa-mains-mixer" }, { id: AMP, gear: "pa-amp" }, { id: DISTRO, gear: "pa-distro" }, { id: PASSIVE[1], gear: "pa-passive" }];
const C = CONNECTORS;
/** The wall socket the distro's own cord is in: one 15 A circuit, as a small room's is. */
const WALL = { id: "wall", circuit: "wall", breaker: { volts: 120, amps: 15 } };
/** The rig as Sound Guy Simulator's checker reads it: the distro's cord in the wall, every cable by the jacks it is in. */
const rig = (p: Patch) => compile(paPlaced(p), [...paCables(p), { kind: "power", lengthM: 2, from: [WALL.id, "power-out-1"], to: [DISTRO, "power-in"] }], { outlets: [WALL] });
/** Whether a box has mains: a box that takes it on a cable (a `power-in` jack) is dark until one is in, switch or no. */
const mains = (p: Patch, id: string) => !defOf(p, id)?.jacks.some((j) => j.name === "power-in") || !rig(p).problems.some((x) => x.kind === "no-power" && x.items.includes(id));
const isOn = (p: Patch, id: string) => powerOf(p, id) && mains(p, id);
const fromDistro = (p: Patch, id: string) => other(p, [id, "power-in"])?.[0] === DISTRO;

/** A cable on the floor as a line between the jacks it is in (x, z). */
type Run = { name: string; a: [number, number]; b: [number, number] };
function runOf(p: Patch, c: Patch["cables"][number]): Run | null {
  const end = (e: End): [number, number] | null => {
    const x = placedOf(p, e[0]), j = x && gearOf(x)?.jacks.find((q) => q.name === e[1]);
    if (!x || !j) return null;
    const w = toWorld(x, j.at);
    return [w[0], w[2]];
  };
  const a = end(c.from), b = end(c.to);
  return a && b ? { name: `${name(p, c.from[0])} to ${name(p, c.to[0])}`, a, b } : null;
}
/** Closer than this, metres, and heading the same way within 30 degrees, two runs lie together. */
export const APART_M = 0.3;
/** How far `r` runs alongside `q`, metres: the stretch of it within APART_M of `q`, when the two head the same way. */
function alongside(r: Run, q: Run): number {
  const d = [r.b[0] - r.a[0], r.b[1] - r.a[1]], e = [q.b[0] - q.a[0], q.b[1] - q.a[1]], ld = Math.hypot(d[0]!, d[1]!), le = Math.hypot(e[0]!, e[1]!);
  if (ld < 1e-6 || le < 1e-6 || Math.abs(d[0]! * e[0]! + d[1]! * e[1]!) / (ld * le) < Math.cos(Math.PI / 6)) return 0;
  const N = 40;
  let near = 0;
  for (let i = 0; i <= N; i++) {
    const x = r.a[0] + (d[0]! * i) / N, z = r.a[1] + (d[1]! * i) / N;
    const t = Math.max(0, Math.min(1, ((x - q.a[0]) * e[0]! + (z - q.a[1]) * e[1]!) / (le * le)));
    if (Math.hypot(x - q.a[0] - e[0]! * t, z - q.a[1] - e[1]! * t) < APART_M) near++;
  }
  return (near / (N + 1)) * ld;
}
/** Lying together this far, metres, is a run laid side by side; less is two cords meeting at the box they both go into. */
export const TOGETHER_M = 0.5;
/** The longest stretch a mains cable lies along a signal cable in the rig: hum is picked up where they run together. */
function together(p: Patch): { power: Run; signal: Run; m: number } | null {
  const mine = p.cables.filter((c) => [c.from[0], c.to[0]].every((id) => RACK_KIT.some((k) => k.id === id)));
  const kind = (c: (typeof mine)[number]) => cableFor(jackKind(c.from[1]));
  const runs = (k: (k: string) => boolean) => mine.filter((c) => k(kind(c))).flatMap((c) => runOf(p, c) ?? []);
  let worst: { power: Run; signal: Run; m: number } | null = null;
  for (const power of runs((k) => k === "power")) for (const signal of runs((k) => k === "xlr")) {
    const m = Math.max(alongside(power, signal), alongside(signal, power));
    if (m > (worst?.m ?? 0)) worst = { power, signal, m };
  }
  return worst && worst.m >= TOGETHER_M ? worst : null;
}

/** A box's mains cord from the distro: its power inlet, or, with that cord in your hand, the distro. */
const powerMark = ({ lead }: Look, id: string): Mark => (same(lead, [id, "power-in"]) ? { id: DISTRO } : { id, part: "power-in" });
const RACK: Lesson = [
  {
    job: `Plug the amp rack's power into the distro: a distro is a box of power outlets. The rack's inlet is a blue powerCON. Blue is power coming in`,
    done: ({ patch }) => fromDistro(patch, AMP),
    why: () => null,
    mark: (s) => powerMark(s, AMP),
  },
  {
    job: `Plug the mixer's power into the distro: the mixer takes an ${C.iec.name} cable, like a kettle's`,
    done: ({ patch }) => fromDistro(patch, DESK),
    why: () => null,
    mark: (s) => powerMark(s, DESK),
  },
  {
    job: "Plug the mixer's outs 1 and 2 into the amp rack's inputs 1 and 2: use XLR cables",
    done: ({ patch }) => [1, 2].every((n) => other(patch, [AMP, `xlr-in-${n}`])?.[0] === DESK),
    why: () => null,
    mark: (s) => { const n = [1, 2].find((k) => other(s.patch, [AMP, `xlr-in-${k}`])?.[0] !== DESK) ?? 1; return cableMark(s, [DESK, `xlr-out-${n}`], [AMP, `xlr-in-${n}`]); },
  },
  {
    job: `Connect each amp out to a passive speaker: use a ${C.nl4.name} cable. A passive speaker has no amp inside`,
    done: ({ patch }) => PASSIVE.every((t) => other(patch, [t, "speaker-in"])?.[0] === AMP),
    why: ({ patch }) => {
      const t = PASSIVE.findIndex((id) => { const e = other(patch, [id, "speaker-in"]); return !!e && e[0] !== AMP; });
      return t >= 0 ? `The ${WHICH[t]} speaker gets its signal from ${at(patch, other(patch, [PASSIVE[t]!, "speaker-in"])!)}. Give each speaker its own amp out: out 1 and out 2` : null;
    },
    mark: (s) => { const i = Math.max(0, PASSIVE.findIndex((t) => other(s.patch, [t, "speaker-in"])?.[0] !== AMP)); return cableMark(s, [AMP, `speaker-out-${i + 1}`], [PASSIVE[i]!, "speaker-in"]); },
  },
  {
    job: `Move the distro so no power cable lies along an XLR: power next to audio makes hum. Cross at a right angle`,
    done: ({ patch }) => !together(patch),
    why: ({ patch }) => {
      const t = together(patch);
      return t ? `The power cable from the ${t.power.name} lies along the XLR from the ${t.signal.name} for ${r1(t.m)} m. Power hums into a cable beside it. Move the distro` : null;
    },
    mark: () => ({ id: DISTRO }),
  },
  {
    job: "Turn on the mixer first, then the amp rack: turn each Power knob up",
    done: ({ patch, flicks }) => [DESK, AMP].every((id) => isOn(patch, id)) && !thumps(paPlaced(patch), paCables(patch), sinceAll(flicks, [AMP])).length,
    why: ({ patch, flicks }) => {
      const dark = [DESK, AMP].find((id) => powerOf(patch, id) && !mains(patch, id));
      if (dark) return `${name(patch, dark)}'s switch is on, but it has no power. Plug its power cable into the distro`;
      if (thumps(paPlaced(patch), paCables(patch), sinceAll(flicks, [AMP])).length) return "The amp rack was on when the mixer switched, so the speakers thumped. Turn the amp off, the mixer on, then the amp. Amps go on last and off first";
      if (isOn(patch, AMP) && !isOn(patch, DESK)) return "The amp rack is on before the mixer. The mixer will thump through the amps. Turn the amp off, the mixer on, then the amp";
      return null;
    },
    // a box switched on with no mains: its inlet; an amp on too soon (or after a thump) goes off first, then the mixer, then the amp
    mark: ({ patch, flicks }) => {
      const dark = [DESK, AMP].find((id) => powerOf(patch, id) && !mains(patch, id));
      if (dark) return { id: dark, part: "power-in" };
      if (powerOf(patch, AMP) && (!isOn(patch, DESK) || thumps(paPlaced(patch), paCables(patch), sinceAll(flicks, [AMP])).length)) return { id: AMP, part: "power" };
      const n = [DESK, AMP].find((id) => !powerOf(patch, id));
      return n ? { id: n, part: "power" } : null;
    },
  },
];

// ---- 6. two subs on one channel (#7425): Learn's wire-a-stack, on the room's own patch ----

const SUB_AMP = "subs-amp", SUBS = ["subs-sub-1", "subs-sub-2"] as const;
export const SUBS_KIT = [{ id: SUBS[0], gear: "pa-sub" }, { id: SUB_AMP, gear: "pa-amp" }, { id: SUBS[1], gear: "pa-sub" }];
/** The amp's channels too low a load, as Sound Guy Simulator's checker says it (packages/gear patch.ts `low-load`). */
const lowLoad = (p: Patch) => compile(paPlaced(p), paCables(p)).problems.filter((x) => x.kind === "low-load" && x.items[0] === SUB_AMP);
/** Both subs on one channel of the lesson's amp: the checker's low-load warning names them both. */
export const subsLinked = (p: Patch) => lowLoad(p).some((x) => SUBS.every((id) => x.items.includes(id)));
/** The amp out a sub's speakON comes straight from, or null. */
const subOut = (p: Patch, id: string) => { const e = other(p, [id, "speaker-in"]); return e?.[0] === SUB_AMP ? e[1] : null; };
/** The lessons that bring a kit to the floor in front of you, and their kit: the page waits for the sesh's gear to start one. */
const KITS: Partial<Record<LessonId, readonly { id: string; gear: string }[]>> = { pa: PA_KIT, plugs: PA_KIT, rack: RACK_KIT, subs: SUBS_KIT };
export const bringsKit = (id: string) => isLesson(id) && !!KITS[id];
const SUBS_STEPS: Lesson = [
  {
    job: `Link both triple 21" subs on amp out 1: a ${C.nl4.name} cable from out 1 into the first sub, and one from its Link out into the second`,
    done: ({ linked }) => !!linked,
    why: ({ patch }) => (SUBS.every((id) => subOut(patch, id)) ? "Each sub has its own amp out. For this step, link the second sub from the first sub's Link out, so both are on out 1" : null),
    mark: (s) => (subOut(s.patch, SUBS[0]) ? cableMark(s, [SUBS[0], "speaker-out"], [SUBS[1], "speaker-in"]) : cableMark(s, [SUB_AMP, "speaker-out-1"], [SUBS[0], "speaker-in"])),
  },
  {
    job: "Read the amp's warning, then give each sub its own channel: move the second sub's cable to amp out 2",
    done: ({ patch, linked }) => !!linked && lowLoad(patch).length === 0 && SUBS.every((id) => subOut(patch, id)) && subOut(patch, SUBS[0]) !== subOut(patch, SUBS[1]),
    why: ({ patch }) => {
      const low = lowLoad(patch)[0];
      if (low) return `The amp says: ${low.message.replace(/^\S+ /, "")}. Two 8/3 Ω subs in parallel are 1.33 Ω. One sub to a channel`;
      return SUBS.some((id) => !subOut(patch, id)) ? "Each sub's speakON comes straight from the amp: out 1 to one sub, out 2 to the other" : null;
    },
    mark: (s) => cableMark(s, [SUB_AMP, "speaker-out-2"], [SUBS[1], "speaker-in"]),
  },
];

// ---- past the basics, on the gear room's own gear: an A/B split, an amp's loop, the sound wall played, a build sheet ----

/** The cable from `a` goes into `b`. */
const wired = (p: Patch, a: End | null, b: End | null) => !!a && same(other(p, a), b);
/** What the room plays as it stands (the light pass: no oversampled circuits are built). */
const heard = (p: Patch) => listen(p, 2);
/** The gear the room plays, by kind. */
const playingKind = (p: Patch, kind: GearDef["kind"]) => { const h = heard(p); return h.playing ? h.running.filter((id) => defOf(p, id)?.kind === kind) : []; };
/** The first thing in the way of the room's sound, once the guitar has a cable in (before that, nothing is wrong yet). */
const inWay = (p: Patch) => { const g = p.placed.find((x) => x.gear === "guitar"); return g && other(p, [g.id, "out"]) ? heard(p).problems[0] ?? null : null; };
/** The amp the guitar's cable reaches, through any pedals in a row. */
function frontAmp(p: Patch): string | null {
  const g = p.placed.find((x) => x.gear === "guitar"), seen: string[] = [];
  let e = g ? other(p, [g.id, "out"]) : null;
  while (e && isKind(p, e, "pedal", "in") && !seen.includes(e[0])) { seen.push(e[0]); e = other(p, [e[0], "out"]); }
  return isKind(p, e, "amp", "in") ? e![0] : null;
}
const guitarOf = (p: Patch) => p.placed.find((x) => x.gear === "guitar")?.id ?? null;

/** The pedals on a Q Split's side, send to return, first first; null while that side isn't a whole run of pedals. */
function splitSide(p: Patch, split: string | null, side: "a" | "b"): string[] | null {
  if (!split) return null;
  const run: string[] = [];
  let e = other(p, [split, `send-${side}`]);
  while (e && isKind(p, e, "pedal", "in") && !run.includes(e[0])) { run.push(e[0]); e = other(p, [e[0], "out"]); }
  return run.length && same(e, [split, `return-${side}`]) ? run : null;
}
/** What is wrong with a Q Split's side, in words (null: nothing yet, or whole). */
function sideWhy(p: Patch, split: string | null, side: "a" | "b"): string | null {
  if (!split) return "There is no Q Split here: it stands on the pedal wall's lower ledge";
  const S = side.toUpperCase(), e = other(p, [split, `send-${side}`]);
  if (!e) return null;
  if (same(e, [split, `return-${side}`])) return `Send ${S} goes straight back into Return ${S}: that side is dry, with no pedal on it. Put a pedal between them`;
  if (!isKind(p, e, "pedal")) return `Send ${S} goes to ${at(p, e)}. A split's sides take pedals: Send ${S} into a pedal's In`;
  let last = e[0], n = other(p, [last, "out"]);
  while (n && isKind(p, n, "pedal", "in")) { last = n[0]; n = other(p, [last, "out"]); }
  return n ? `${name(p, last)}'s Out goes to ${at(p, n)}. Bring it back into Q Split's Return ${S}` : null;
}
/** A pedal on the wall that isn't on a split side or a run yet, for the marker. */
const unusedPedal = (p: Patch, not: readonly string[]) => p.placed.find((x) => defOf(p, x.id)?.kind === "pedal" && !not.includes(x.id) && !other(p, [x.id, "in"]))?.id ?? null;
export const BLEND_B = 0.7;

const SPLIT: Lesson = [
  {
    job: "Plug the guitar into Q Split's In: Q Split sends one signal down two sides, A and B",
    done: ({ patch }) => wired(patch, jack(guitarOf(patch), "out"), jack(firstOf(patch, "split"), "in")),
    why: ({ patch }) => { const e = other(patch, [guitarOf(patch) ?? "", "out"]); return e ? `The guitar's cable is in ${at(patch, e)}. Plug it into Q Split's In, on the pedal wall's lower ledge` : null; },
    mark: (s) => cableMark(s, jack(guitarOf(s.patch), "out"), jack(firstOf(s.patch, "split"), "in")),
  },
  {
    job: "Put a pedal on side A: Send A into a pedal's In, then the pedal's Out into Return A",
    done: ({ patch }) => !!splitSide(patch, firstOf(patch, "split"), "a"),
    why: ({ patch }) => sideWhy(patch, firstOf(patch, "split"), "a"),
    mark: (s) => {
      const sp = firstOf(s.patch, "split"), e = sp ? other(s.patch, [sp, "send-a"]) : null;
      return e && isKind(s.patch, e, "pedal") ? cableMark(s, [e[0], "out"], jack(sp, "return-a")) : cableMark(s, jack(sp, "send-a"), jack(unusedPedal(s.patch, []), "in"));
    },
  },
  {
    job: "Put another pedal on side B: Send B into its In, its Out into Return B",
    done: ({ patch }) => !!splitSide(patch, firstOf(patch, "split"), "b"),
    why: ({ patch }) => sideWhy(patch, firstOf(patch, "split"), "b"),
    mark: (s) => {
      const sp = firstOf(s.patch, "split"), e = sp ? other(s.patch, [sp, "send-b"]) : null;
      return e && isKind(s.patch, e, "pedal") ? cableMark(s, [e[0], "out"], jack(sp, "return-b")) : cableMark(s, jack(sp, "send-b"), jack(unusedPedal(s.patch, splitSide(s.patch, sp, "a") ?? []), "in"));
    },
  },
  {
    job: "Plug Q Split's Out into an amp's In, and the amp's Speaker out into the cab: both sides now play together",
    done: ({ patch }) => { const sp = firstOf(patch, "split"); return !!sp && heard(patch).playing && heard(patch).chain.includes(sp); },
    why: ({ patch }) => { const sp = firstOf(patch, "split"); return sp && other(patch, [sp, "out"]) ? inWay(patch) : null; },
    mark: (s) => {
      const sp = firstOf(s.patch, "split"), e = sp ? other(s.patch, [sp, "out"]) : null;
      return isKind(s.patch, e, "amp", "in") ? cableMark(s, [e![0], "speaker"], jack(firstOf(s.patch, "cab"), "in")) : cableMark(s, jack(sp, "out"), jack(firstOf(s.patch, "amp"), "in"));
    },
  },
  {
    job: `Turn Q Split's Blend to ${BLEND_B * 10} or more: you hear more of side B and less of side A. At 5 you hear half of each`,
    done: ({ patch }) => (knobOf(patch, firstOf(patch, "split"), "blend") ?? 0) >= BLEND_B - 1e-6,
    mark: ({ patch }) => { const sp = firstOf(patch, "split"); return sp ? { id: sp, part: "blend" } : null; },
  },
];

/** The amp's loop machine: what its Send goes into, when that is a machine. */
const loopMachine = (p: Patch, amp: string | null) => { const e = amp ? other(p, [amp, "send"]) : null; return isKind(p, e, "machine", "in") ? e![0] : null; };
/** The echo machine to mark: Q Tape when it is in the room. */
const tapeOf = (p: Patch) => p.placed.find((x) => defOf(p, x.id)?.loop === "tape")?.id ?? firstOf(p, "machine");
export const LOOP_MIX = 0.3;

const LOOP: Lesson = [
  {
    job: "Make the rig play with a drive in front: guitar into Q Drive, Q Drive into an amp's In, the amp's Speaker out into the cab",
    done: ({ patch }) => playingKind(patch, "pedal").length > 0 && playingKind(patch, "amp").length > 0,
    why: ({ patch }) => {
      const h = heard(patch);
      if (h.playing && !playingKind(patch, "pedal").length) return "The rig plays, but with no pedal in front of the amp. Put Q Drive between the guitar and the amp's In";
      return inWay(patch);
    },
    mark: (s) => {
      const r = guitarRun(s.patch);
      if (!r.pedals.length) return cableMark(s, jack(r.guitar, "out"), jack(s.patch.placed.find((x) => x.id === "drive")?.id ?? firstOf(s.patch, "pedal"), "in"));
      if (!r.amp) return cableMark(s, [r.pedals.at(-1)!, "out"], jack(firstOf(s.patch, "amp"), "in"));
      return cableMark(s, [r.amp, "speaker"], jack(firstOf(s.patch, "cab"), "in"));
    },
  },
  {
    job: "Plug the amp's Send into Q Tape's In: the Send is on the amp's back. The loop comes after the amp's own gain, so the echo stays clean",
    done: ({ patch }) => !!loopMachine(patch, frontAmp(patch)),
    why: ({ patch }) => {
      const a = frontAmp(patch), e = a ? other(patch, [a, "send"]) : null;
      if (!a || !e) return null;
      if (isKind(patch, e, "pedal")) return `${name(patch, e[0])} is a pedal. Pedals go in front of the amp; the loop takes the machines on the rack: Q Tape, Q Bucket, Q Spring`;
      return `The amp's Send goes to ${at(patch, e)}. Plug it into Q Tape's In, on the rack`;
    },
    mark: (s) => cableMark(s, jack(frontAmp(s.patch), "send"), jack(tapeOf(s.patch), "in")),
  },
  {
    job: "Plug Q Tape's Out into the amp's Return: the loop is whole, and the echo comes after the drive",
    done: ({ patch }) => { const a = frontAmp(patch), m = loopMachine(patch, a); return !!m && wired(patch, [m, "out"], jack(a, "return")) && playingKind(patch, "machine").includes(m); },
    why: ({ patch }) => { const a = frontAmp(patch); return a && other(patch, [a, "return"]) ? inWay(patch) : null; },
    mark: (s) => { const a = frontAmp(s.patch); return cableMark(s, jack(loopMachine(s.patch, a) ?? tapeOf(s.patch), "out"), jack(a, "return")); },
  },
  {
    job: `Turn Q Tape's Mix to ${LOOP_MIX * 10} or less: in the loop, the echo sits under the notes, not over them`,
    done: ({ patch }) => { const m = loopMachine(patch, frontAmp(patch)); return !!m && (knobOf(patch, m, "mix") ?? 1) <= LOOP_MIX + 1e-6; },
    mark: ({ patch }) => { const m = loopMachine(patch, frontAmp(patch)) ?? tapeOf(patch); return m ? { id: m, part: "mix" } : null; },
  },
];

const WALL_PLAY: Lesson = [
  {
    job: "Patch a voice first: Q Saw into Q Filter, Q Filter into Q Level, Q Level into Q Out. The lesson Patch a synth shows how",
    done: (s) => VOICE.slice(0, 3).every((st) => st.done(s)),
    why: (s) => { const st = VOICE.slice(0, 3).find((x) => !x.done(s)); return st?.why?.(s) ?? null; },
    mark: (s) => VOICE.slice(0, 3).find((x) => !x.done(s))?.mark(s) ?? null,
  },
  {
    job: "Patch Q Steps' CV into Q Saw's V/Oct: the sequencer plays eight notes again and again. CV is a voltage that controls something",
    done: ({ patch }) => wired(patch, jack(mod(patch, "seq"), "cv"), jack(mod(patch, "vco"), "voct")),
    why: ({ patch }) => {
      const gone = missing(patch, [["seq", "Q Steps"], ["vco", "Q Saw"]]);
      if (gone) return gone;
      const e = other(patch, [mod(patch, "seq")!, "cv"]);
      if (!e) return null;
      if (e[0] === mod(patch, "vco") && e[1] === "fm") return "That is Q Saw's FM: it wobbles the pitch. V/Oct, next to it, sets the note";
      return `Q Steps' CV goes to ${at(patch, e)}. Into Q Saw's V/Oct it sets the note`;
    },
    mark: (s) => cableMark(s, jack(mod(s.patch, "seq"), "cv"), jack(mod(s.patch, "vco"), "voct")),
  },
  {
    job: "Patch Q Steps' Gate into Q Swell's Gate: a gate says when each note starts and stops",
    done: ({ patch }) => wired(patch, jack(mod(patch, "seq"), "gate"), jack(mod(patch, "env"), "gate")),
    why: ({ patch }) => missing(patch, [["seq", "Q Steps"], ["env", "Q Swell"]]),
    mark: (s) => cableMark(s, jack(mod(s.patch, "seq"), "gate"), jack(mod(s.patch, "env"), "gate")),
  },
  {
    job: "Patch Q Swell's Out into Q Level's CV: each note now swells up and dies away. Q Swell is an envelope",
    done: ({ patch }) => wired(patch, jack(mod(patch, "env"), "out"), jack(mod(patch, "vca"), "cv")),
    why: ({ patch }) => {
      const gone = missing(patch, [["env", "Q Swell"], ["vca", "Q Level"]]);
      if (gone) return gone;
      const e = other(patch, [mod(patch, "env")!, "out"]);
      if (e && e[0] === mod(patch, "vca") && e[1] === "in") return "That is Q Level's In, for sound. The swell is a control: use the CV next to it";
      return e ? `Q Swell's Out goes to ${at(patch, e)}. Patch it into Q Level's CV` : null;
    },
    mark: (s) => cableMark(s, jack(mod(s.patch, "env"), "out"), jack(mod(s.patch, "vca"), "cv")),
  },
  {
    job: "Patch Q Wobble's Tri into Q Filter's CV: the LFO moves the filter slowly up and down. An LFO is a wave too slow to hear",
    done: ({ patch }) => { const f = jack(mod(patch, "vcf"), "cv"), l = mod(patch, "lfo"); return wired(patch, jack(l, "tri"), f) || wired(patch, jack(l, "sqr"), f); },
    why: ({ patch }) => {
      const gone = missing(patch, [["lfo", "Q Wobble"], ["vcf", "Q Filter"]]);
      if (gone) return gone;
      const e = other(patch, [mod(patch, "lfo")!, "tri"]);
      if (e && e[0] === mod(patch, "vcf") && e[1] === "in") return "That is Q Filter's In, for sound. The wobble is a control: use the CV next to it";
      return e ? `Q Wobble's Tri goes to ${at(patch, e)}. Patch it into Q Filter's CV` : null;
    },
    mark: (s) => cableMark(s, jack(mod(s.patch, "lfo"), "tri"), jack(mod(s.patch, "vcf"), "cv")),
  },
];

/** A tab of the build sheet shown since the lesson began. */
const shown = (s: At, tab: string) => !!s.sheet?.seen.includes(tab);
/** The pedal the sheet lesson points at: Q Drive, the first one on the wall. */
const drivePedal = (p: Patch) => (p.placed.some((x) => x.id === "drive") ? "drive" : firstOf(p, "pedal"));
const SHEET: Lesson = [
  {
    job: "Look at Q Drive on the pedal wall and press B: its build sheet is the plan to make the pedal yourself",
    done: (s) => !!s.sheet?.seen.length,
    mark: ({ patch }) => { const d = drivePedal(patch); return d ? { id: d } : null; },
  },
  {
    job: "Open the Circuit board tab: the copper paths that join the parts. The schematic is the plan, the board is how it is built",
    done: (s) => shown(s, "pcb"),
    why: (s) => (s.sheet?.open ? null : "The sheet is shut: look at Q Drive and press B again"),
    mark: () => null,
  },
  {
    job: "Open the Parts list: each part, its value, and the part number a shop sells it by",
    done: (s) => shown(s, "parts"),
    why: (s) => (s.sheet?.open ? null : "The sheet is shut: look at Q Drive and press B again"),
    mark: () => null,
  },
  {
    job: "Open Board files (Gerbers): one file for each layer of the board. A board maker makes the board from them",
    done: (s) => shown(s, "files"),
    why: (s) => (s.sheet?.open ? null : "The sheet is shut: look at Q Drive and press B again"),
    mark: () => null,
  },
  {
    job: "Press Download: the kit's Gerbers go to a board maker, its parts list to a parts shop. That is how you order a board",
    done: (s) => !!s.sheet?.got,
    why: (s) => {
      const o = s.sheet?.open;
      if (!o) return "The sheet is shut: look at Q Drive and press B again";
      if (!o.made) return "This pedal has no fab files yet, so there is nothing to order. Open Q Drive's sheet";
      if (!o.fits) return "You changed this pedal's circuit in Circuit Lab, so the stock board does not fit it. Open a pedal you have not changed";
      return null;
    },
    mark: () => null,
  },
];

/** The shared crossover steps, read from the room's rig. */
const CROSSOVER: Lesson = CROSSOVER_STEPS.map((st) => ({
  job: typeof st.job === "string" ? st.job : "",
  done: ({ xo }) => !!xo && st.done(xo),
  why: ({ xo }) => (xo ? st.why?.(xo) ?? null : "The speakers are down: turn them up to set their crossover"),
  mark: () => null,
}));
const STEPS: Record<LessonId, Lesson> = { guitar: GUITAR, signal: SIGNAL, gain: GAIN, safe: SAFE, voice: VOICE, pa: PA, plugs: PLUGS, rack: RACK, subs: SUBS_STEPS, crossover: CROSSOVER, split: SPLIT, loop: LOOP, wall: WALL_PLAY, sheet: SHEET };

/** Every step of a lesson checked against what is in the room now. */
export const checkLesson = (id: LessonId, s: At): Checked[] => checkSteps(STEPS[id], s);

/** Where the marker over a step's gear floats, in the gear room's frame: just above the jack or knob, or over the box's top. */
export function markAt(r: Room, m: Mark): Vec3 | null {
  const p = item(r, m.id), g = p && gearOf(p);
  if (!p || !g) return null;
  const part = g.jacks.find((j) => j.name === m.part)?.at ?? g.knobs.find((k) => k.name === m.part)?.at;
  const [x, y, z] = toWorld(placedNow(r, p), part ?? [0, g.size[1], 0]);
  return [x, y + (part ? 0.05 : 0.12), z];
}

/** The lesson you are in at the gear wall: which, its steps as they stand, and the PA's switch flicks while you're in it. */
export class Lessons {
  on: LessonId | null = null;
  /** The lessons finished in this room: what you built stays as the room's rig. */
  readonly finished = new Set<LessonId>();
  private flicks: Flick[] = [];
  private seen = new Set<string>();
  /** The two-subs lesson: the subs have been linked on one channel since it began, so the amp's warning was read. */
  private linked = false;
  /** The sheet lesson: how far the build sheet's tab and download logs had got when it began. */
  private sheetFrom = { tabs: 0, downloads: 0 };

  /** `hands` is the jam room's GearHands, or the gear room page's own room (/studio.html, which takes only the cabling one). */
  constructor(private hands: Pick<GearHands, "room" | "joined" | "reach">, private xo?: XoRoom, private sheet?: () => SheetLog) {}

  /** Start a lesson (the PA one brings its kit to the floor in front of you, so it needs `j`); a lesson already on is left for it. */
  start(id: string, j?: Jam): Answer {
    if (!isLesson(id)) return { ok: false, why: `no lesson ${id}` };
    const kit = KITS[id];
    if (id === "crossover") {
      if (this.xo?.rig() !== LESSON_RIG) return { ok: false, why: "This one is on the tri-amp stack out of doors: in Desert Gathering, pick it in Room (the owner's)" };
      if (!this.xo.set(lessonStart())) return { ok: false, why: "Turn the speakers up first: the crossover is the amps'" };
      this.xo.setSubAhead(SUB_AHEAD_M);
    } else if (id === "sheet") {
      if (!this.sheet) return { ok: false, why: "This one is in the gear room, where B opens a pedal's build sheet: /studio.html?lesson=sheet" };
      const log = this.sheet();
      this.sheetFrom = { tabs: log.tabs.length, downloads: log.downloads };
    } else if (kit) {
      if (!this.hands.joined || !j) return { ok: false, why: "The sesh's gear is on its way" };
      if (j.me.seat) return { ok: false, why: `Stand up first: the ${id === "pa" || id === "plugs" ? "PA" : "rig"} goes on the floor in front of you` };
      // a triple 21" is 1.48 m wide: the subs land a box apart
      if (!bringKit(this.hands.reach(j), kit, id === "subs" ? 1.7 : undefined)) return { ok: false, why: "Your hands are full: set it down first" };
    }
    this.linked = false;
    this.on = id;
    this.flicks = [];
    this.seen = this.powered();
    return { ok: true };
  }
  /** Leave the lesson: nothing you built is undone. A crossover left half set goes back to its preset: the amps
   *  didn't come to you that way. */
  leave() {
    if (this.on === "crossover" && !this.finished.has("crossover")) this.xo?.reset();
    this.on = null;
  }

  /** The PA boxes on now: switched on, and with mains where they take it on a cable. */
  private powered(): Set<string> { const p = this.hands.room.studio.patch; return new Set(paPlaced(p).filter((x) => isOn(p, x.id)).map((x) => x.id)); }
  /** Note each power switch thrown since the last look, in order (as Sound Guy Simulator's first gig does). */
  private sync() {
    const now = this.powered();
    for (const k of this.seen) if (!now.has(k)) this.flicks.push({ id: k, on: false });
    for (const k of now) if (!this.seen.has(k)) this.flicks.push({ id: k, on: true });
    this.seen = now;
  }

  /** The lesson as it stands now (null: none on): its steps, the next one to do, whether it's all done, and the gear the next step is about. */
  state(): { id: LessonId; title: string; steps: Checked[]; next: number; done: boolean; mark: Mark | null; target?: string } | null {
    if (!this.on) return null;
    this.sync();
    const r: Room = this.hands.room, held = heldId(r) ?? null, h = hand(r);
    const bands = this.xo?.bands(), xo = bands ? { bands, subAheadM: this.xo!.subAheadM() } : null;
    if (this.on === "subs" && subsLinked(r.studio.patch)) this.linked = true;
    const log = this.on === "sheet" ? this.sheet?.() : null;
    const sheet: SheetSeen | null = log ? { open: log.open, seen: log.tabs.slice(this.sheetFrom.tabs), got: log.downloads > this.sheetFrom.downloads } : null;
    const look: Look = { patch: r.studio.patch, held, bounds: r.bounds ?? GEAR_ROOM, flicks: this.flicks, linked: this.linked, lead: h && "lead" in h ? h.lead : null, xo, sheet };
    const steps = checkLesson(this.on, look);
    const next = steps.findIndex((s) => !s.done), done = next < 0;
    if (done) this.finished.add(this.on);
    const mark = done ? null : STEPS[this.on][next].mark(look);
    return { id: this.on, title: LESSONS.find((l) => l.id === this.on)!.title, steps, next, done, mark, ...(mark ? { target: `${mark.id}:${mark.part ?? ""}` } : {}) };
  }
}
