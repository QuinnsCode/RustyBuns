// The sample's page: a button for each voice, and a slider for how big the body is.
import { calls, type Line, utter, whiteNoise } from "../../src/throat.ts";

const size = document.querySelector<HTMLInputElement>("#size")!, box = document.querySelector("#calls")!;
let card: { ctx: AudioContext; out: GainNode; noise: AudioBuffer } | null = null;
function open() {
  const ctx = new AudioContext(), out = ctx.createGain();
  out.gain.value = 0.35;
  out.connect(ctx.destination);
  return { ctx, out, noise: whiteNoise(ctx) };
}
function say(line: Line) {
  card ??= open();
  void card.ctx.resume();
  utter(card.ctx, card.out, line, card.noise);
}
const button = (name: string, line: () => Line) => {
  const b = document.createElement("button");
  b.textContent = name;
  b.addEventListener("click", () => say(line()));
  box.append(b);
};
for (const name of ["hoot", "bark", "howl", "mutter", "scream", "whoop"] as const) button(name, () => calls[name](Number(size.value)));
button("grunt", () => calls.grunt());
button("dying grunt", () => calls.grunt(true));
