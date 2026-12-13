// The Eurorack builder's lessons (/eurorack.html?lesson=rack-plan|rack-voice|rack-power, WALL.md): plan a first skiff and close its
// gaps, patch the classic voice and hear it, and budget a full case's power. Each step reads the rack the page has
// (src/wall/eurorack.ts check), so it goes green when the plan really fits, plays or stays under its supply. Pure: no DOM.
import { type Rack, check, emptyRack, knobsOf, moduleDef } from "../wall/eurorack.ts";
import type { GuidedStep, PageLessonDef } from "../studio/page-lesson.ts";

/** What a step reads: the rack as planned, and whether the page is playing it. */
export type RackAt = { rack: Rack; hearing: boolean };

const has = (r: Rack, kind: string) => r.modules.some((m) => m.kind === kind);
const count = (r: Rack, kind: string) => r.modules.filter((m) => m.kind === kind).length;
const cabled = (r: Rack, a: string, ja: string, b: string, jb: string) => r.cables.some((c) => c.from[0] === a && c.from[1] === ja && c.to[0] === b && c.to[1] === jb);
const addBtn = (kind: string) => `[data-add="${kind}"]`;
const jack = (id: string, name: string) => `[data-jack="${id}:${name}"]`;

const VOICE_KINDS = [["vco"], ["vcf", "ladder"], ["vca"], ["env"], ["out"]] as const;

const PLAN: PageLessonDef<RackAt> = {
  id: "rack-plan", title: "Plan a first skiff",
  blurb: "Pick a one-row case, fit a voice and a sequencer in it, and close the gaps with blanks",
  steps: [
    { job: "Pick the skiff: Case, then Skiff: 1 row of 84 HP. HP is the width unit, 5.08 mm, and most first racks are one row", done: ({ rack }) => rack.case === "skiff-84", at: "#rk-case" },
    {
      job: "Put in a voice: Q Saw (oscillator), Q Filter or Q Ladder (filter), Q Level (VCA), Q Swell (envelope) and Q Out, from the module list",
      done: ({ rack }) => VOICE_KINDS.every((ks) => ks.some((k) => has(rack, k))),
      at: ({ rack }) => { const miss = VOICE_KINDS.find((ks) => !ks.some((k) => has(rack, k))); return miss ? addBtn(miss[0]) : null; },
      why: ({ rack }) => { const miss = VOICE_KINDS.flatMap((ks) => (ks.some((k) => has(rack, k)) ? [] : [moduleDef(ks[0])?.name])); return miss.length ? `Still to put in: ${miss.join(", ")}` : null; },
    },
    { job: "Add Q Steps, the sequencer, so the voice has notes to play", done: ({ rack }) => has(rack, "seq"), at: addBtn("seq") },
    {
      job: "Close every gap with blank panels, so no hole is left open over the power bus",
      done: ({ rack }) => rack.modules.length > 0 && check(rack).rows.every((r) => r.free === 0),
      at: ({ rack }) => { const free = check(rack).rows[0]?.free ?? 0; return addBtn(free >= 8 ? "blank-8" : free >= 4 ? "blank-4" : "blank-2"); },
      why: ({ rack }) => { const free = check(rack).rows[0]?.free ?? 0; return free > 0 ? `Row 1 has ${free} HP open` : null; },
    },
  ],
  end: ({ rack }) => { const k = check(rack), p = k.power[0]; return `Planned: 84 HP full, +12 V at ${p.max} of ${p.cap} mA at most, ${k.depth.deepest} mm deep in a ${k.depth.cap} mm case.`; },
};

/** The voice lesson's starting rack: the modules in a skiff, no cables. */
export function voiceStart(): Rack {
  const at: [string, number][] = [["seq", 0], ["vco", 12], ["vcf", 22], ["vca", 32], ["env", 38], ["out", 44]];
  return { ...emptyRack("skiff-84"), modules: at.map(([kind, x]) => ({ id: kind, kind, row: 0, at: x, knobs: knobsOf(kind) })) };
}
const cableStep = (a: string, ja: string, b: string, jb: string, job: string): GuidedStep<RackAt> => ({
  job, done: ({ rack }) => cabled(rack, a, ja, b, jb),
  at: ({ rack }) => (rack.cables.some((c) => c.from[0] === a && c.from[1] === ja) ? jack(b, jb) : jack(a, ja)),
});

const VOICE: PageLessonDef<RackAt> = {
  id: "rack-voice", title: "Patch a voice and hear it",
  blurb: "Cable the sequencer, oscillator, filter, envelope and VCA into Q Out, then listen",
  steps: [
    cableStep("seq", "cv", "vco", "voct", "Click Q Steps' CV, then Q Saw's V/Oct: the sequencer sets the pitch, a volt an octave"),
    cableStep("vco", "saw", "vcf", "in", "Cable Q Saw's Saw into Q Filter's In: a bright wave to carve"),
    cableStep("vcf", "lp", "vca", "in", "Cable Q Filter's LP into Q Level's In: the low-pass keeps the warmth"),
    cableStep("seq", "gate", "env", "gate", "Cable Q Steps' Gate into Q Swell's Gate: each step starts the envelope"),
    cableStep("env", "out", "vca", "cv", "Cable Q Swell's Out into Q Level's CV: the envelope opens the level on each note"),
    cableStep("vca", "out", "out", "in-l", "Cable Q Level's Out into Q Out's In L: In R takes the same when nothing is in it"),
    { job: "Press Hear", done: ({ hearing }) => hearing, at: "#rk-hear" },
  ],
  end: () => "That is the classic voice. Turn Q Filter's Freq and Res while it plays, or open the demo wall for more.",
};

/** The power lesson's starting rack: one of every module in a desk case, on a DIY kit's supply. */
export function powerStart(): Rack {
  const r = { ...emptyRack("desk-3x104"), psu: "tiny" };
  const kinds = ["seq", "vco", "vcf", "vca", "env", "lfo", "mix", "out", "noise", "keys", "bbd", "ladder"];
  let row = 0, x = 0;
  for (const kind of kinds) {
    const hp = moduleDef(kind)?.hp ?? 0;
    if (x + hp > 104) { row++; x = 0; }
    r.modules.push({ id: kind, kind, row, at: x, knobs: knobsOf(kind) });
    x += hp;
  }
  return r;
}
const powerOk = (r: Rack) => !check(r).problems.some((p) => / V draws up to /.test(p));

const POWER: PageLessonDef<RackAt> = {
  id: "rack-power", title: "Budget the power",
  blurb: "A full desk case on a DIY supply: read the meters, pick a supply with a fifth spare, then add a voice",
  steps: [
    {
      job: "Read the meters: each rail is planned on every chip's most, not its typical. Pick a supply under Supply that leaves a fifth spare",
      done: ({ rack }) => rack.psu !== "tiny" && powerOk(rack), at: "#rk-psu",
      why: ({ rack }) => check(rack).problems.find((p) => / V draws up to /.test(p)) ?? null,
    },
    { job: "Add a second Q Saw: a second voice costs about 16 mA a rail at most. The meters move", done: ({ rack }) => count(rack, "vco") >= 2 && powerOk(rack), at: addBtn("vco") },
  ],
  end: ({ rack }) => { const k = check(rack); return `Every rail has a fifth spare: ${k.power.map((p) => `${p.max} of ${p.cap} mA`).join(", ")}.`; },
};

export const RACK_LESSONS = [PLAN, VOICE, POWER] as const;
/** Where each lesson starts: the plan from an empty two-row case, the voice and the power from their own racks. */
export const lessonStart = (id: string): Rack => (id === "rack-voice" ? voiceStart() : id === "rack-power" ? powerStart() : emptyRack("case-2x84"));
