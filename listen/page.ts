// One page to hear every sound piece: a button for each sound, one slider for each piece's main number.
import { FIELD, VOICES } from "./src/git-recon.ts";
import { effects, place } from "./src/sound.ts";
import { Dread } from "./src/dread.ts";
import { calls, type Line, utter, whiteNoise } from "./src/throat.ts";
import { ambience, type Ambient } from "./src/ambience.ts";

const root = document.querySelector("#pieces")!;
function piece(title: string, says: string, slider: { name: string; min: number; max: number; step: number; value: number; show: (v: number) => string }) {
  const box = document.createElement("section"), h = document.createElement("h2"), p = document.createElement("p"), row = document.createElement("div");
  const label = document.createElement("label"), name = document.createElement("span"), out = document.createElement("output"), input = document.createElement("input");
  h.textContent = title; p.textContent = says; row.className = "row"; name.textContent = slider.name;
  input.type = "range"; input.min = `${slider.min}`; input.max = `${slider.max}`; input.step = `${slider.step}`; input.value = `${slider.value}`;
  const value = () => Number(input.value), show = () => { out.textContent = slider.show(value()); };
  input.addEventListener("input", show); show();
  label.append(name, out, input); box.append(h, p, row, label); root.append(box);
  const button = (text: string, press: () => void) => { const b = document.createElement("button"); b.textContent = text; b.addEventListener("click", press); row.append(b); return b; };
  /** A sound that keeps going until pressed again. */
  const toggle = (text: string) => { const b = button(text, () => b.setAttribute("aria-pressed", `${!on()}`)), on = () => b.getAttribute("aria-pressed") === "true"; b.setAttribute("aria-pressed", "false"); return { on, off: () => b.setAttribute("aria-pressed", "false") }; };
  return { value, button, toggle };
}

// 1. Effects: Git Recon's own numbers, to your right, as far away as the slider says.
const fx = effects();
const hits = piece("1. Effects, from Git Recon", "Shots, blasts and pickups. They come from your right.", { name: "How far away", min: 0, max: 78, step: 1, value: 0, show: (v) => `${v} metres` });
for (const [name, e] of [["Rifle", VOICES.fetch], ["Launcher", VOICES.push], ["Biggest gun", VOICES.reset], ["Blast", FIELD.boom], ["Building falls", FIELD.raze], ["Pickup", FIELD.pickup], ["You are hit", FIELD.hurt], ["You got one", FIELD.kill], ["Shield breaks", FIELD.shieldBroke], ["Shell whistles in", FIELD.whistle]] as const)
  hits.button(name, () => { const { vol, pan } = place(hits.value(), 0, 0); fx.play(e, vol, pan); });

// 2. Dread: one number.
let dreadCard: AudioContext | null = null, was = 0;
const dread = new Dread({ card: () => (dreadCard ??= new AudioContext()) });
const hunt = piece("2. Dread, from Park Hide and Seek", "Start the music, then bring the danger closer. Close enough, and it jolts you.", { name: "How close danger is", min: 0, max: 100, step: 1, value: 10, show: (v) => `${v} of 100` });
const music = hunt.toggle("Music");
// Caught works with the music off too: one look at the mood opens the sound.
hunt.button("Caught", () => { dread.update({ on: true, threat: 0, night: false, heart: false }); dread.boom(); });

// 3. Voices.
let throat: { ctx: AudioContext; out: GainNode; noise: AudioBuffer } | null = null;
function say(line: Line) {
  if (!throat) { const ctx = new AudioContext(), out = ctx.createGain(); out.gain.value = 0.4; out.connect(ctx.destination); throat = { ctx, out, noise: whiteNoise(ctx) }; }
  void throat.ctx.resume();
  utter(throat.ctx, throat.out, line, throat.noise);
}
const mouths = piece("3. Voices, from Two Fronts", "Press one a few times: it is never quite the same. The slider does not change the soldiers.", { name: "How small the body is", min: 0.45, max: 1.6, step: 0.05, value: 1, show: (v) => (v < 0.6 ? "enormous" : v < 0.9 ? "very big" : v < 1.15 ? "big ape" : "small") });
for (const [name, call] of [["Hoot", calls.hoot], ["Bark", calls.bark], ["Howl", calls.howl], ["Mutter", calls.mutter], ["Scream", calls.scream], ["Whoop", calls.whoop]] as const) mouths.button(name, () => say(call(mouths.value())));
mouths.button("Soldier hurt", () => say(calls.grunt()));
mouths.button("Soldier dying", () => say(calls.grunt(true)));

// 4. Places: the game's own code as it is today, told what is round you.
let vol = 0, shrieks = 0, flush = false, bolt = false;
const wilds = ambience(() => vol);
const land = piece("4. Places, from Mythic Masters", "Turn on as many as you like. This one still lives inside its game; the other three are shared pieces.", { name: "How strong", min: 0, max: 100, step: 1, value: 60, show: (v) => `${v} of 100` });
const wind = land.toggle("Wind"), rain = land.toggle("Rain and thunder"), birds = land.toggle("Birds"), crickets = land.toggle("Crickets"), frogs = land.toggle("Frogs and night birds"), stream = land.toggle("Stream"), fire = land.toggle("Campfire"), lurk = land.toggle("Something near");
const lasting = [wind, rain, birds, crickets, frogs, stream, fire, lurk];
// A one-off opens the sound for a few seconds, even with nothing else on.
let openFor = 0;
land.button("Wings", () => { flush = true; openFor = 4; });
land.button("Deer bolts", () => { bolt = true; openFor = 4; });
land.button("Shriek in the dark", () => { shrieks++; openFor = 4; });

function around(k: number): Ambient {
  const on = (t: { on: () => boolean }) => (t.on() ? k : 0), a: Ambient = {
    wind: on(wind), rain: on(rain), birds: birds.on() ? 3 * k : 0, night: Math.max(on(crickets), frogs.on() ? 1 : 0) * (birds.on() ? 0.6 : 1), water: on(stream), fire: on(fire), near: on(lurk), heart: on(lurk),
    pines: frogs.on() || rain.on() ? 1 : 0, hour: frogs.on() ? 21 : 12, shrieks, flush, startle: bolt };
  flush = bolt = false;
  return a;
}

document.querySelector("#stop")!.addEventListener("click", () => {
  for (const t of [music, ...lasting]) t.off();
  openFor = 0;
  void throat?.ctx.close(); throat = null;
});

let last = performance.now();
function frame(now: number) {
  const dt = Math.min(0.1, (now - last) / 1000), threat = hunt.value() / 100;
  last = now;
  if (music.on()) void dreadCard?.resume();
  dread.update({ on: music.on(), threat, night: true, heart: true });
  if (music.on() && threat > 0.75 && was <= 0.75) dread.stinger();
  was = music.on() ? threat : 0;
  openFor = Math.max(0, openFor - dt);
  const k = land.value() / 100;
  vol = openFor > 0 || lasting.some((t) => t.on()) ? 1 : 0;
  wilds.update(around(k), dt);
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
