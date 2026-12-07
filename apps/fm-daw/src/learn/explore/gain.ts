// Explore, Make it loud, 3 (#7422): gain makes a signal bigger or smaller; decibels count it; twice as tall a wave is
// four times the power, and ten times the power sounds only about twice as loud; too much gain clips. The young twin
// of `buffers-gain`.
import type { ExploreLesson } from "../explore.ts";

export const lesson: ExploreLesson = {
  id: "explore-gain",
  level: "explore",
  path: "explore-setup",
  title: "Louder and quieter: gain",
  minutes: 10,
  toy: { figure: "toy-gain", say: "Slide the gain and watch the wave come out smaller or taller (the readout also counts it in decibels, dB). Past × 4 it reaches the most it can swing, and its top and bottom are cut off. Press Play to hear it." },
  steps: [
    { say: "Gain is how many times bigger a box makes a signal. At × 2 the wave comes out twice as tall as it went in; at × ½, half as tall. Every mixing desk, amp and pedal has gain somewhere inside it.", figure: "toy-gain", set: { gain: "2" },
      term: { word: "gain", means: "how many times bigger (or smaller) a signal comes out than it went in." } },
    { say: "A sound crew counts gain in decibels. +6 dB makes the wave about twice as tall, −6 dB about half as tall, and 0 dB leaves it the same size.", figure: "toy-gain", set: { gain: "0.5" },
      term: { word: "decibel", means: "a way to count how much bigger or smaller, written dB. Every 10 dB up means ten times the power." } },
    { say: "A wave twice as tall carries four times the power. Your ears do not judge it four times as loud, though: ten times the power, +10 dB, seems roughly twice as loud to most people. So twice as loud takes about ten times the amp power.", figure: "toy-gain", set: { gain: "2" },
      term: { word: "power", means: "how much energy something gives out each second; it is counted in watts (W)." } },
    { say: "Every box has a most it can swing, set by its power supply. Turn the gain past that and the top and bottom of the wave are cut flat. That adds a buzz, which a guitarist may want and a singer's microphone never does.", figure: "toy-gain", set: { gain: "6" },
      term: { word: "clipping", means: "cutting off the top and bottom of a wave where it goes past a limit." } },
    { say: "So a sound crew sets each channel's gain at the start of a sound check: high enough that the signal stands well above the hiss, low enough that it never clips.", figure: "toy-gain", set: { gain: "3" },
      term: { word: "hiss", means: "the faint noise every circuit makes on its own, even with no signal." } },
  ],
  tryIt: { say: "Open Q Amp, play the riff and press Scope above a screen. Turn Master down and up: the sound and the wave grow and shrink. Then turn Gain right up and hear the first stage of the amp clip.", href: "/amp.html" },
  real: { say: "See how the gain of each box in a chain adds up, and why a guitar needs a buffer.", lesson: "buffers-gain" },
  canNow: "say what gain does, and why more gain is not always better",
};
