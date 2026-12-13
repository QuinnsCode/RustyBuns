// The parts library: the knowledge behind Learn's "quantum to sound" line, one file per component, chip, circuit or
// idea in content/parts/<id>.json. It is the reading a course is built from (docs/PARTS.md is the catalogue a school
// or a teacher reads), and the pile new concept lessons (../lessons/) are written out of. Every entry opens on the
// line you'd tell a middle-schooler, then the pitch for a teacher, then the deep dive. `bun scripts/parts.ts` checks
// every file and writes docs/PARTS.md. Pure data and guards: no DOM.
import { arr, obj, oneOf, opt, str, type Of } from "@rustybuns/util/guard";

/** The course's units, in teaching order: from the electron up to a computer and a speaker. */
export const UNITS = [
  "physics",      // 1  quantum, atoms, bands, fields: why anything conducts
  "passive",      // 2  resistors, capacitors, inductors, transformers, wires, switches
  "semis",        // 3  diodes, LEDs, transistors, thyristors, how a chip is made
  "analog",       // 4  amplifiers, filters, oscillators, op-amp circuits
  "audio-chips",  // 5  the chips inside pedals, mixers and synths
  "power",        // 6  supplies, regulators, batteries, switch-mode converters
  "digital",      // 7  logic gates, flip-flops, counters, timers
  "computer",     // 8  adders, ALUs, memory, buses, CPUs, microcontrollers
  "signals",      // 9  sampling, ADCs, DACs, DSP, clocks
  "transducers",  // 10 mics, speakers, pickups, sensors, motors
  "making",       // 11 boards, solder, test gear, safety
] as const;
export type Unit = (typeof UNITS)[number];

export const UNIT_NAMES: Readonly<Record<Unit, string>> = {
  physics: "1. Why anything conducts",
  passive: "2. Passive parts",
  semis: "3. Semiconductors",
  analog: "4. Analog circuits",
  "audio-chips": "5. Audio chips",
  power: "6. Power",
  digital: "7. Digital logic",
  computer: "8. Computer engineering",
  signals: "9. Signals: analog to digital and back",
  transducers: "10. Transducers: sound in, sound out",
  making: "11. Making and measuring",
};

/** component: a single part. chip: an IC with a real part number. circuit: parts wired to do one job. idea: a law or effect. */
export const KINDS = ["component", "chip", "circuit", "idea"] as const;
/** intro: a 12-year-old can follow it. core: first-year college. advanced: upper years. */
export const LEVELS = ["intro", "core", "advanced"] as const;

const ID = /^[a-z0-9]+(-[a-z0-9]+)*$/;
export const PART_ID = ID;

export const Fact = obj({
  /** What is measured: "forward drop", "gain-bandwidth". */
  what: str(80, { min: 2 }),
  /** The value with its unit: "0.6 to 0.7 V", "3 MHz". */
  value: str(60, { min: 1 }),
  note: opt(str(200)),
});

export const Maths = obj({
  name: str(80, { min: 2 }),
  /** Plain text, readable aloud: "f = 1 / (2 pi R C)". */
  formula: str(160, { min: 3 }),
  /** What each letter is and what the formula tells you. */
  means: str(400, { min: 10 }),
});

export const Source = obj({
  title: str(200, { min: 3 }),
  href: str(400, { re: /^https:\/\/\S+$/ }),
});

export const Part = obj({
  id: str(48, { re: ID }),
  name: str(80, { min: 2 }),
  kind: oneOf(KINDS),
  unit: oneOf(UNITS),
  level: oneOf(LEVELS),
  /** The middle-school nephew line: one or two sentences, no jargon, a picture he already has in his head. */
  nephew: str(300, { min: 30 }),
  /** The elevator pitch for a teacher or a department: why this belongs in the course, in two or three sentences. */
  pitch: str(500, { min: 40 }),
  /** The deep dive: why it works, from one stop down, in plain paragraphs. */
  how: arr(str(1000, { min: 60 }), 10, { min: 3 }),
  /** The numbers worth remembering. */
  numbers: arr(Fact, 10, { min: 1 }),
  maths: arr(Maths, 6),
  /** Where it sits on the way from an electron to a sound you hear. */
  sound: str(500, { min: 30 }),
  /** A hands-on try: on a breadboard, with a meter, or in one of our tools. */
  lab: str(700, { min: 40 }),
  /** What students (and textbooks) get wrong, each put right in one sentence. */
  mistakes: arr(str(300, { min: 20 }), 6, { min: 1 }),
  /** Real parts that are this: "1N4148", "TL072", "NE555". */
  examples: arr(str(60, { min: 1 }), 12),
  /** Entries to read first (ids in content/parts/). */
  needs: arr(str(48, { re: ID }), 8),
  /** Concept lessons that already teach it (ids in ../concept.ts LESSON_ORDER). */
  lessons: arr(str(48, { re: ID }), 6),
  /** Open courseware, free textbooks, datasheets. Links only: never their words or figures. */
  sources: arr(Source, 8, { min: 2 }),
});
export type Part = Of<typeof Part>;

/**
 * The whole course, planned: every entry the library is growing toward, by unit, in teaching order. An entry is
 * written when content/parts/<id>.json exists; docs/PARTS.md shows written out of planned. Add ids here before their
 * files, and keep an id here once written (the order is the reading order).
 */
export const PLAN: Readonly<Record<Unit, readonly string[]>> = {
  physics: [
    "charge-and-field", "quantum-levels", "photon", "pauli-and-shells", "energy-bands", "conductors-insulators",
    "quantum-tunnelling", "thermal-noise", "electromagnetic-induction", "skin-effect", "superconductor",
  ],
  passive: [
    "resistor", "potentiometer", "thermistor", "ldr", "capacitor", "electrolytic-capacitor", "inductor",
    "transformer", "crystal-resonator", "fuse", "switch", "relay", "wire-and-cable", "connector-jack",
  ],
  semis: [
    "diode", "zener-diode", "schottky-diode", "led", "photodiode", "solar-cell", "bjt", "darlington", "jfet",
    "mosfet", "igbt", "thyristor", "optocoupler", "vacuum-tube", "integrated-circuit", "cmos",
  ],
  analog: [
    "voltage-divider", "rc-filter", "lc-resonance", "common-emitter", "emitter-follower", "differential-pair",
    "current-mirror", "op-amp", "inverting-amp", "non-inverting-amp", "summing-mixer", "integrator",
    "active-filter", "comparator", "schmitt-trigger", "rc-oscillator", "wien-bridge", "crystal-oscillator",
    "push-pull-output", "class-d-amp", "negative-feedback", "envelope-follower",
  ],
  "audio-chips": [
    "tl072", "ne5532", "lm386", "tda7297", "lm13700-ota", "bucket-brigade", "pt2399", "fv1-dsp", "that2180-vca",
    "audio-codec",
  ],
  power: [
    "battery", "rectifier", "linear-regulator", "lm317", "charge-pump", "buck-converter", "boost-converter",
    "decoupling", "ground-and-return",
  ],
  digital: [
    "binary", "logic-gates", "boolean-algebra", "nand-universal", "flip-flop", "counter", "shift-register",
    "multiplexer", "decoder", "ne555", "debounce", "pwm",
  ],
  computer: [
    "half-adder", "full-adder", "alu", "register-file", "sram", "dram", "flash-memory", "bus", "clock-and-timing",
    "cpu-fetch-execute", "microcontroller", "interrupts", "i2c", "spi", "uart", "usb", "fpga",
  ],
  signals: [
    "frequency-and-spectrum", "sampling-nyquist", "quantisation", "adc", "dac", "sigma-delta", "fourier",
    "fir-filter", "iir-filter", "fft", "aliasing", "dither",
  ],
  transducers: [
    "dynamic-mic", "condenser-mic", "piezo", "guitar-pickup", "speaker-driver", "crossover", "headphones",
    "hall-sensor", "thermocouple", "accelerometer", "dc-motor", "stepper-motor",
  ],
  making: [
    "breadboard", "multimeter", "oscilloscope", "soldering", "pcb", "schematic-reading", "datasheet-reading",
    "safety-mains", "esd",
  ],
};
export const PLANNED: ReadonlySet<string> = new Set(Object.values(PLAN).flat());

/** One file's problems, in words; an empty list means it's fine. `ids` is every id in the library, for `needs`. */
export function partProblems(p: Part, file: string, ids: ReadonlySet<string>, lessons: ReadonlySet<string>): string[] {
  const out: string[] = [];
  if (`${p.id}.json` !== file) out.push(`${file}: id "${p.id}" doesn't match the file name`);
  if (!PLANNED.has(p.id)) out.push(`${file}: "${p.id}" isn't in PLAN (src/learn/parts/corpus.ts); add it to its unit`);
  else if (!PLAN[p.unit].includes(p.id)) out.push(`${file}: unit "${p.unit}" but PLAN has it in another unit`);
  for (const n of p.needs) {
    if (n === p.id) out.push(`${file}: needs itself`);
    else if (!ids.has(n) && !PLANNED.has(n)) out.push(`${file}: needs "${n}", which isn't written or planned`);
  }
  for (const l of p.lessons) if (!lessons.has(l)) out.push(`${file}: lesson "${l}" isn't in LESSON_ORDER`);
  return out;
}
