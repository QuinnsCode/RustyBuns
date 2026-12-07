// Explore, Make it loud, 1 (#7422): what sound is: air pressed and thinned in waves that travel, while the air itself
// stays put. Pitch is how many waves a second, loudness how big they are. The young twin of `decibels`.
import type { ExploreLesson } from "../explore.ts";

export const lesson: ExploreLesson = {
  id: "explore-sound",
  level: "explore",
  path: "explore-setup",
  title: "What sound is: waves in the air",
  minutes: 8,
  toy: { figure: "toy-air", say: "Slide the pitch (in hertz, Hz: waves a second) and the size, and watch the cone push the air into waves. Follow the big dot: it only rocks in place. Press Play to hear it." },
  steps: [
    { say: "A speaker has a cone that moves out and back. Moving out, it presses the air in front of it together; moving back, it leaves that air thinner. Each press and each thin patch moves on through the air, and that is sound.", figure: "toy-air", set: { size: "2" },
      term: { word: "sound", means: "air pressed and thinned in waves that travel out from whatever made them." } },
    { say: "The air does not fly from the speaker to your ear. Each bit of air only rocks back and forth a tiny way about its own place. What travels is the wave: the pattern of pressed and thin air, handed on from bit to bit.", figure: "toy-air", set: { hz: "220" },
      term: { word: "wave", means: "here, a pattern of pressed and thinned air that moves on, while each bit of air stays near its place." } },
    { say: "Pitch is how many waves pass you each second. Move the cone faster and the waves come closer together, and the note sounds higher. Every pitch travels at the same speed: about 343 metres a second in air at room warmth.", figure: "toy-air", set: { hz: "880" },
      term: { word: "hertz", means: "waves a second, written Hz. A 220 Hz note sends 220 waves past you each second." } },
    { say: "How loud a sound is depends on how big its waves are: how hard the air is pressed and thinned. A bigger push from the cone makes bigger waves and a louder sound, at the same pitch.", figure: "toy-air", set: { size: "4", hz: "220" } },
    { say: "In your ear, the waves push and pull a thin skin, the eardrum. Most young people hear from about 20 Hz to about 20,000 Hz, and the top end drops with age. Very loud sound, for long, harms hearing for good.", figure: "toy-air", set: { hz: "330", size: "3" },
      term: { word: "eardrum", means: "the thin skin inside your ear that the air's waves move." } },
  ],
  tryIt: { say: "Open Q Amp, play the riff and press Spectrum above a screen. Each bar is one band of pitches, low on the left and high on the right; the taller the bar, the stronger those pitches are in the sound.", href: "/amp.html" },
  real: { say: "See how loudness is measured, in decibels, from a whisper to right beside a PA stack, the tall pile of speakers at a gig.", lesson: "decibels" },
  canNow: "say what sound is, and what pitch and loudness are",
};
