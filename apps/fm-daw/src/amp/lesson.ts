// Amps & Pedals' lesson (#6085, PATHWAYS.md section 6), on /amp.html: a clean amp, a drive in front, an echo in the loop. Turn
// the amp's Gain down so it plays clean, switch Q Drive on at a low Drive to push it, then switch Q Tape on in the amp's
// effects loop, after the preamp, where its repeats stay clean. Every step reads the page's own state: the amp's knobs,
// the pedals switched on, the board's order (pedalboard.ts) and what the cables let the speakers hear (circuit/patch.ts
// heard), so a pedal cabled out of the chain doesn't count. Pure: no DOM.
import { AMP_SLOT } from "./pedalboard.ts";
import type { GuidedStep, PageLessonDef } from "../studio/page-lesson.ts";

/** What a step reads: the amp's Gain (0 to 10), the pedals switched on and their Drive, the tape echo's switch, the
 *  board's tiles in chain order (the amp one of them), and whether the cables put Q Drive in the sound. */
export type AmpAt = { gain: number; lit: readonly string[]; drive: Readonly<Record<string, number>>; tape: boolean; order: readonly string[]; driveHeard: boolean };

/** Clean is the amp's Gain at this or under; a push is Q Drive's Drive at this or under. */
export const CLEAN_GAIN = 3, PUSH_DRIVE = 4;

const inLoop = ({ order }: AmpAt, id: string) => order.indexOf(id) > order.indexOf(AMP_SLOT);
const driveOf = (s: AmpAt) => s.drive.drive ?? 5;

const STEPS: GuidedStep<AmpAt>[] = [
  {
    job: `Turn the amp's Gain to ${CLEAN_GAIN} or less: low gain gives a clean sound`,
    done: (s) => s.gain <= CLEAN_GAIN + 1e-6,
    at: '.dial[aria-label="Gain"]',
    why: (s) => `Gain at ${Math.round(s.gain * 10) / 10}: the preamp's first tube clips on every note, so the sound is dirty. Turn Gain down to ${CLEAN_GAIN} or less`,
  },
  {
    job: `Turn Q Drive on, its Drive at ${PUSH_DRIVE} or less: a drive pedal pushes the amp harder`,
    done: (s) => s.lit.includes("drive") && driveOf(s) <= PUSH_DRIVE + 1e-6 && s.driveHeard && !inLoop(s, "drive"),
    at: '.footswitch[aria-label="Q Drive on or off"]',
    why: (s) => {
      if (!s.lit.includes("drive")) return null;
      if (!s.driveHeard) return "Q Drive isn't cabled between the guitar and the amp, so you can't hear it. Connect it between them";
      if (inLoop(s, "drive")) return "Q Drive is after the amp, so it sounds harsh. Drag it in front of the amp";
      if (driveOf(s) > PUSH_DRIVE) return `Q Drive at ${Math.round(driveOf(s) * 10) / 10} is a distortion of its own. Turn it to ${PUSH_DRIVE} or less and let the amp do the rest`;
      return null;
    },
  },
  {
    job: "Turn Q Tape on and put it after the amp: Q Tape is an echo",
    done: (s) => s.tape && inLoop(s, "tape"),
    at: '.footswitch[aria-label="Q Tape on or off"]',
    why: (s) => (s.tape && !inLoop(s, "tape") ? "Q Tape sits in front of the amp, so each echo clips and smears. After the amp, the echoes stay clean. Drag it after the amp" : null),
  },
];

export const AMP_LESSON: PageLessonDef<AmpAt> = {
  id: "amp", title: "A clean amp, a drive, an echo", blurb: "Set a clean amp, push it with a drive pedal, and add an echo after it", steps: STEPS,
  end: () => "Done. That's your rig now: play it, or try the other amps under the same pedals",
};
