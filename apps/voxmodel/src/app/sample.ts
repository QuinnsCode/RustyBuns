// What the page opens with before anyone loads their own file: a short made-up relaxation script in the same shape.
import type { Segment } from "../wire.ts";

export const SAMPLE: Segment[] = [
  { text: "Find a comfortable place to sit, and let your eyes rest wherever they like.", pauseAfter: 4, tone: "settle" },
  { text: "Let the next breath come in slowly, and leave even slower... jaw loose, arms heavy... and when it's quiet, the cue: easy now.", pauseAfter: 8, tone: "cue" },
  { text: "Each time you hear those words, the calm comes back a little faster. Easier. Lighter.", pauseAfter: 6, tone: "deepen" },
  { text: "In a moment, I'll count from one to five... and on five, eyes open, clear and awake.", pauseAfter: 3, tone: "emerge" },
];
