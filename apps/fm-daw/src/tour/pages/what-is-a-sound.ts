// Tour page "What is a sound?" (#7509, brief 7): air pushed by a cone, a microphone and a speaker, your ear, then the
// same sound as numbers in a computer and back out. The live demos are the Explore toys and the adc-dac lesson's own
// figure; sample-hear plays Circuit Lab's dry riff through a converter whose rate, bits and smoothing you set, so you
// hear what too few samples and too few bits do.
import { conceptHref } from "../../learn/concept.ts";
import type { TourPage } from "../tour.ts";

export const page: TourPage = {
  id: "what-is-a-sound",
  order: 7,
  title: "What is a sound?",
  promise: "A sound is air being pushed. Follow it into a computer as numbers, and back out again.",
  description: "Air pushed by a speaker cone, caught by your ear, turned into numbers and back. Drag the sample rate and the bits down and hear a guitar riff fall apart.",
  hero: {
    figure: "sample-hear", set: { knobs: "rate,bits" },
    say: "Tap Play the riff. You're hearing a guitar stored as 48,000 numbers a second, each one of 65,536 levels. Now drag Sample rate and Bits down and listen to it turn harsh and out of tune, then gritty. The gold line is what comes out.",
  },
  sections: [
    {
      id: "air", kicker: "Air", title: "Sound is air, pushed and pulled", figure: "toy-air", set: { hz: "220", size: "3" },
      say: [
        "A speaker cone pushes the air beside it, then pulls back. The air crowds up, thins out, and those bands travel away at about 343 metres a second.",
        "Follow the marked dot. It only rocks in place: the wave moves, the air stays home. Slide the pitch up and the bands crowd closer.",
      ],
      why: "Pitch is how many pushes a second. Loudness is how big they are. Every sound you've ever heard is just those two, piled up.",
      more: { name: "What sound is", href: conceptHref("explore-sound") },
    },
    {
      id: "in-out", kicker: "Microphone and speaker", title: "Air into a wire, and back into air", figure: "toy-mic", set: { wave: "guitar" },
      say: [
        "A microphone is a speaker run backwards. Air moves its thin skin, and the skin makes a voltage that swings the same way the air did.",
        "That voltage runs down a cable to a speaker, which turns it back into a push on the air. Unplug the cable and the speaker stops, though sound still reaches the microphone.",
      ],
      why: "Once a sound is a voltage, you can carry it, turn it up, bend it in a pedal or store it. Every piece of music gear lives in the middle of this picture.",
      more: { name: "Sound in, sound out", href: conceptHref("explore-mic") },
    },
    {
      id: "ear", kicker: "Your ear", title: "Your ear hears in steps of ten", figure: "toy-loud", set: { db: "20" },
      say: [
        "Your ear handles everything from a whisper to a jet engine. It manages that by hearing ratios, not amounts.",
        "Each 10 dB step is ten times the power, but to your ear it sounds only about twice as loud. Tap Play and step it up.",
      ],
      why: "That's why gear talks in decibels, and why a computer needs a lot of levels to keep the quiet parts as clean as the loud ones.",
      more: { name: "Decibels", href: conceptHref("decibels") },
    },
    {
      id: "numbers", kicker: "Into numbers", title: "Measure it, again and again", figure: "sample-steps",
      say: [
        "A converter (an ADC) measures the voltage many times a second and writes down each measurement as a number. Each dot is one.",
        "Each number is rounded to the nearest of a set of levels: the gold staircase. Push the tone above half the sample rate and watch the dots describe a different, lower tone: the dashed line.",
      ],
      why: "Half the sample rate is the highest pitch the numbers can hold. That's why music is stored at 44,100 or 48,000 a second: just over twice the highest pitch most people can hear, about 20,000 a second.",
      more: { name: "Sound into numbers and back", href: conceptHref("adc-dac") },
    },
    {
      id: "bits", kicker: "Too few bits", title: "Round it off and you hear the rounding", figure: "sample-hear", set: { knobs: "bits", bits: "4" },
      say: [
        "The same riff at the full 48,000 numbers a second, but each number rounded to one of only 16 levels. Tap Play the riff.",
        "Drag Bits up and the grit and hiss melt away. Drag it down to 1 bit and the guitar is only ever all the way up or all the way down.",
      ],
      why: "Each bit doubles the levels and pushes the hiss about 6 dB further down. 16 bits keeps it around 98 dB under the loudest note, quieter than your ear can pick out in a room.",
    },
    {
      id: "back-out", kicker: "Back out", title: "Numbers back into a smooth push", figure: "sample-hear", set: { knobs: "smooth", rate: "4000", smooth: "off" },
      say: [
        "A converter going the other way (a DAC) holds each number until the next, so what comes out is steps. Here it's only 4,000 a second, so you can see them.",
        "Tap Play, then turn Smoothing on. Three small filters round off each corner, and the buzz riding on top of the riff goes quiet.",
      ],
      why: "The sharp corners are pitches that were never in the sound. Smoothing them off is the last thing a converter does before your speaker pushes the air again.",
      more: { name: "Sound into numbers and back", href: conceptHref("adc-dac") },
    },
  ],
  forWho: [
    "Anyone who has wondered what a sound actually is.",
    "Musicians who see 48 kHz and 24 bit on a screen and want to know what those numbers mean.",
    "Students meeting waves, sampling or converters for the first time.",
    "Producers who use a bit crusher on purpose and want to know why it sounds the way it does.",
  ],
  tryIt: {
    name: "Start the sound lessons",
    href: conceptHref("explore-sound"),
    say: "Short lessons, each with a toy you can play: what sound is, microphones and speakers, louder and quieter, why things hum, and what a filter does.",
  },
};
