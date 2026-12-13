// QDAW's quick start: for someone who wants the DAW and nothing else. The Start card asks one thing, what you play, and
// each pick starts the sound on a free track ready to record: a guitar or mic (the input open and heard through the
// track's amp), a synth (the letter keys play it), or a MIDI keyboard (plugged in, it plays the same track). The sesh
// is a shared room from the start, so the link in the address bar is the invite. `/desk?play=guitar` (or synth, midi)
// puts that pick first; the front door's "Just record" row links all three. Pure: App.tsx starts the sound and the input.
import { clipsOf } from "./take.ts";
import type { Project } from "./project.ts";

export type QuickKind = "guitar" | "synth" | "midi";
export interface QuickStart { kind: QuickKind; say: string; line: string; ready: string; icon: string }

// lucide (ISC): guitar, audio-waveform, keyboard-music
export const QUICK_STARTS: readonly QuickStart[] = [
  { kind: "guitar", say: "Guitar or mic", line: "Plug it in and hear it through an amp.", ready: "Play: you hear yourself through the amp. Press R to record one pass of the loop.",
    icon: '<path d="m11.9 12.1 4.514-4.514"/><path d="M20.1 2.3a1 1 0 0 0-1.4 0l-1.114 1.114A2 2 0 0 0 17 4.828v1.344a2 2 0 0 1-.586 1.414A2 2 0 0 1 17.828 7h1.344a2 2 0 0 0 1.414-.586L21.7 5.3a1 1 0 0 0 0-1.4z"/><path d="m6 16 2 2"/><path d="M8.2 9.9C8.7 8.8 9.8 8 11 8c2.8 0 5 2.2 5 5 0 1.2-.8 2.3-1.9 2.8l-.9.4A2 2 0 0 0 12 18a4 4 0 0 1-4 4c-3.3 0-6-2.7-6-6a4 4 0 0 1 4-4 2 2 0 0 0 1.8-1.2z"/><circle cx="11.5" cy="12.5" r=".5" fill="currentColor"/>' },
  { kind: "synth", say: "Synth", line: "Play it on your letter keys, A to K.", ready: "Play the letter keys, A to K (Z and X change octave). Press R to record what you play.",
    icon: '<path d="M2 13a2 2 0 0 0 2-2V7a2 2 0 0 1 4 0v13a2 2 0 0 0 4 0V4a2 2 0 0 1 4 0v13a2 2 0 0 0 4 0v-4a2 2 0 0 1 2-2"/>' },
  { kind: "midi", say: "MIDI keyboard", line: "Plug it in by USB and play.", ready: "Play your keyboard. Press R to record what you play.",
    icon: '<rect width="20" height="16" x="2" y="4" rx="2"/><path d="M6 8h4"/><path d="M14 8h.01"/><path d="M18 8h.01"/><path d="M2 12h20"/><path d="M6 12v4"/><path d="M10 12v4"/><path d="M14 12v4"/><path d="M18 12v4"/>' },
];

/** The link that opens a new sesh with this pick first: the front door's "Just record" row. */
export const quickHref = (kind: QuickKind) => `/desk?play=${kind}`;

/** The pick a link asks for (`?play=guitar`), or null. */
export function quickAsked(search: string): QuickKind | null {
  const k = new URLSearchParams(search).get("play");
  return QUICK_STARTS.find((q) => q.kind === k)?.kind ?? null;
}

/** The track a pick lands on: the first synth track with no notes and no audio, so a take never lands over the groove.
 *  A guitar takes the last free one, so a synth picked after it still finds its own. With none free, the selected track. */
export function quickTrack(p: Project, kind: QuickKind, selected = 0): number {
  const free = p.tracks.flatMap((t, i) => (t.kind === "synth" && !t.notes.length && !clipsOf(t).length && !t.plugin ? [i] : []));
  return (kind === "guitar" ? free.at(-1) : free[0]) ?? selected;
}

/** The name a guitar's track takes, so the mixer and the others in the sesh see what is on it. */
export const GUITAR_NAME = "Guitar";
