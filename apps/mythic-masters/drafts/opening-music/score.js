// The opening's music: a slow arpeggio in D minor under long pads, a choir, and low voices. No samples: oscillators,
// filters and a made-up hall. The chords are one long loop that never changes; phrase(i, key, take) is what does: the key
// (semitones from D) and the take seed how each bar is played, so every time round is a little different and the same
// key and take always give the same music. makeScore(ctx) builds the instruments; bar(notes, at, spb) plays one bar.
{
const hz = m => 440 * 2 ** ((m - 69) / 12);
// Eight bars. arp: the rocking figure. pad: held notes. low: the men's voices. top: a thin music-box line, [beat, note].
const BARS = [
  { arp: [50, 57, 64, 65, 69, 65, 64, 57], pad: [50, 57, 62, 65], low: [38, 45], top: [[2, 81]] },             // D minor, with an ache in it
  { arp: [46, 53, 61, 65, 70, 65, 61, 53], pad: [46, 58, 61, 65], low: [34, 41], top: [[2, 82], [3, 80]] },     // B flat minor: the floor drops
  { arp: [43, 50, 58, 64, 67, 64, 58, 50], pad: [43, 58, 62, 64], low: [31, 38], top: [[2, 79]] },             // G minor, sour sixth
  { arp: [50, 57, 64, 65, 69, 65, 64, 57], pad: [50, 57, 62, 65], low: [38, 45], top: [[2, 77], [3, 76]] },
  { arp: [49, 57, 62, 65, 69, 65, 62, 57], pad: [49, 57, 62, 65], low: [37, 45], top: [[2, 81]] },             // same chord, wrong bass
  { arp: [46, 53, 61, 65, 70, 65, 61, 53], pad: [46, 58, 61, 65], low: [34, 41], top: [[2, 85], [3, 82]] },
  { arp: [51, 58, 67, 69, 74, 69, 67, 58], pad: [51, 58, 62, 67], low: [39, 45], top: [[2, 81]] },             // E flat, a tritone in the cellar
  { arp: [45, 52, 61, 67, 70, 67, 61, 52], pad: [45, 57, 61, 64], low: [33, 40], top: [[1, 82], [3, 81]] },     // A, leaning home and not getting there
];
// Chords that can stand in for a bar when the dice say so.
const SWAP = { 2: { arp: [40, 52, 58, 62, 67, 62, 58, 52], pad: [40, 58, 62, 67], low: [28, 40], top: [[2, 79]] },   // E, half fallen down
  5: { arp: [42, 54, 61, 66, 69, 66, 61, 54], pad: [42, 57, 61, 66], low: [30, 37], top: [[2, 81], [3, 78]] } };     // F sharp minor, a door that wasn't there
// The orders the eight arpeggio notes can come in: always low note first, always up and back.
const SHAPES = [[0, 1, 2, 3, 4, 3, 2, 1], [0, 1, 2, 3, 4, 3, 2, 3], [0, 2, 1, 3, 4, 3, 1, 2], [0, 1, 3, 2, 4, 2, 3, 1], [0, 1, 2, 4, 3, 2, 3, 1]];
const dice = a => () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
/** Bar i in a key. hold keeps one part ('quiet', 'choir', 'full'); without it the piece builds and falls back by itself. */
function phrase(i, key = 0, take = 0, hold = null) {
  const r = dice(Math.imul(i + 1, 0x9e3779b1) ^ Math.imul(key + 17, 0x85ebca6b) ^ Math.imul(take + 1, 0xc2b2ae35)), k = i % 8, round = Math.floor(i / 8), plain = round === 0;
  const b = !plain && SWAP[k] && r() < .4 ? SWAP[k] : BARS[k], up = m => m + key, shape = plain || k === 0 ? SHAPES[0] : SHAPES[Math.floor(r() * SHAPES.length)];
  const top = plain ? b.top : r() < .22 ? [] : b.top.map(([at, m]) => [at + (r() < .3 ? .5 : 0), r() < .35 ? b.arp[2 + Math.floor(r() * 3)] + 12 : m]);
  return { arp: shape.map(x => up(b.arp[x])), pad: b.pad.map(up), low: b.low.map(up), top: top.map(([at, m]) => [at, up(m)]), part: PART[partOf(i, hold)], boom: k % 4 === 0, high: r() < .5, beat: beat(i, key, take, hold, b.low[0] + key), horn: horn(i, hold, b, key), hit: impact(i, key, hold, b, !(hold && Math.floor(i / 8) % 2)) };
}
const LAYERS = ['arp', 'pad', 'choir', 'low', 'box', 'sub', 'hat', 'snare', 'noise', 'horn', 'chant', 'stab'];
// Where the ground opens. Hits are low brass, [beat, length, how hard]; chants are men, [beat, length, how hard, mouth from, to].
// Only on the hinges: the theme landing, the beat dropping, the climb at the top of the tune, and its last word.
function impact(i, key, hold, b, horns) {
  let root = b.low[0] + key; while (root > 39) root -= 12; while (root < 28) root += 12;
  const k = i % 8, p = partOf(i, hold), out = { root, fifth: b.low[1] - b.low[0] === 7 ? 7 : 12, stab: [], chant: [] };
  if (p === 2) {
    if (k === 0) { out.stab = [[0, 3, 1]]; out.chant = [[0, 3.4, 1, 'o', 'a']]; }
    if (k === 3) out.chant = [[2, .8, .7, 'u', 'o'], [3, .8, .85, 'o', 'a']];                      // two words before the beat drops
    if (k === 4) { out.stab = [[0, 2.4, 1]]; out.chant = [[0, 2.8, 1, 'a', 'o']]; }
    if (k === 6) out.stab = [[0, .5, .8], [1, 1.6, 1]];                                           // under the tune's highest climb
    if (k === 7) { out.stab = [[3, .9, 1]]; out.chant = [[0, .8, .7, 'o', 'u'], [1, .8, .75, 'o', 'u'], [2, .8, .85, 'o', 'a'], [3, 1, 1, 'a', 'o']]; }
    if (!horns && (k === 1 || k === 2 || k === 5)) out.chant = [[0, .9, .6, 'u', 'o'], [1, .9, .6, 'o', 'u'], [2, 1.9, .7, 'u', 'a']]; // the trumpet rests, so the men pray
  } else if (p === 1 && k === 0) { out.stab = [[0, 3, .6]]; out.chant = [[0, 3.6, .55, 'm', 'o']]; } // far off, as the choir comes in
  else if (p === 1 && k === 4) out.chant = [[0, 3.6, .5, 'u', 'm']];
  return out;
}
// The trumpet's tune over the big part: [beat, note, length, how hard]. Four bars of mourning, then four of swagger.
const TUNE = [
  [[0, 69, 1.4, .7], [1.5, 74, .45, .7], [2, 77, 1.4, .85], [3.5, 76, .22, .6], [3.75, 74, .22, .6]],
  [[0, 73, 2.4, .85], [2.5, 70, .45, .6], [3, 77, .95, .8]],
  [[0, 74, 1.4, .8], [1.5, 76, .22, .6], [1.75, 74, .22, .6], [2, 70, .95, .7], [3, 67, .95, .65]],
  [[0, 69, 3, .7]],
  [[0, 69, .2, .9], [1 / 3, 69, .2, .8], [2 / 3, 69, .2, .9], [1, 74, .9, 1], [2, 77, .3, .85], [7 / 3, 76, .3, .75], [8 / 3, 74, .3, .8], [3, 81, .95, 1]],
  [[0, 82, 1.4, 1], [1.5, 80, .22, .8], [1.75, 77, .22, .75], [2, 73, .9, .9], [3, 77, .9, .9]],
  [[0, 75, .25, .85], [1 / 3, 79, .25, .9], [2 / 3, 82, .25, .95], [1, 82, 1.9, 1], [3, 81, .45, .85], [3.5, 79, .45, .85]],
  [[0, 81, 1.4, 1], [1.5, 82, .15, .8], [1.67, 81, .15, .8], [1.83, 79, .15, .8], [2, 76, .45, .9], [2.5, 73, .45, .9], [3, 69, 1, 1, 'fall']],
];
const TUNE_SWAP = { 5: [[0, 81, 1.4, 1], [1.5, 80, .22, .8], [1.75, 78, .22, .75], [2, 73, .9, .9], [3, 78, .9, .9]] };
function horn(i, hold, b, key) {
  if (partOf(i, hold) !== 2 || hold && Math.floor(i / 8) % 2) return []; // held on the big part, it rests every other time round
  const k = i % 8, line = b !== BARS[k] && TUNE_SWAP[k] || TUNE[k];
  // a second trumpet joins the swagger, a chord note under each long one
  return line.map(([at, m, len, v, fall]) => { let under = 0; if (k >= 4 && len >= .9) for (let d = 3; d < 10 && !under; d++) if (b.pad.some(x => (x - m + d) % 12 === 0)) under = m - d + key; return { at, m: m + key, len, v: k < 4 ? v - .1 : v, under, fall: !!fall }; });
}
// The beat comes and goes in fours. It has dice of its own, so the music under it plays the same with or without it.
const partOf = (i, hold) => ({ quiet: 0, choir: 1, full: 2, beat: 2 })[hold] ?? [0, 1, 2, 1][Math.floor(i / 8) % 4];
const roll = (i, key, take, salt) => dice(Math.imul(i + 1, 0x27d4eb2f) ^ Math.imul(key + 31, 0x165667b1) ^ Math.imul(take + 1, 0x9e3779b1) ^ salt);
function beatOn(i, key, take, hold) {
  if (hold === 'beat') return true;
  const p = partOf(i, hold), late = i % 8 >= 4;
  if (i < 0 || p === 0 || i < 8 && !hold) return false;
  return p === 2 && late || roll(Math.floor(i / 4), key, take, 0xbea7)() < .28;
}
function beat(i, key, take, hold, root) {
  const on = beatOn(i, key, take, hold), r = roll(i, key, take, 0x808), out = { sub: [], hat: [], snare: [], rise: 0 };
  if (on) {
    let m = root; while (m < 29) m += 12; while (m > 41) m -= 12;
    const x = r(); // the 808: whole beats only, and room to ring
    out.sub = x < .5 ? [[0, m, 3.6]] : x < .85 ? [[0, m, 1.8], [2, m, 1.8]] : [[0, m, 2.7], [3, m + (r() < .5 ? 7 : 0), .9]];
    for (let k = 0; k < 8; k++) if (r() < (k % 2 ? .5 : .82)) out.hat.push([k / 2, k % 2 ? .4 : .62]);
    if (i % 4 === 3 || r() < .2) { const n = r() < .5 ? 6 : 8, at = r() < .6 ? 3 : 1; out.hat = out.hat.filter(([b]) => b < at || b >= at + 1); for (let k = 0; k < n; k++) out.hat.push([at + k / n, .2 + .45 * k / n]); }
    if (i % 4 === 2 || i % 2 === 0 && r() < .18) out.snare.push([2, 1]);
  }
  // white noise climbing into whatever comes next: two bars into the big part, one bar into the beat or the choir
  const now = partOf(i, hold), next = partOf(i + 1, hold);
  if (i % 8 === 6 && now < 2 && partOf(i + 2, hold) === 2) out.rise = 2;
  else if (i % 4 === 3 && !(i % 8 === 7 && now < 2 && next === 2) && (next > now || !on && beatOn(i + 1, key, take, hold))) out.rise = 1;
  return { ...out, on };
}
// How much of each layer is in: eight bars alone, eight with the choir, eight with everything, then round again.
const PART = [{ arp: 1, pad: .7, choir: 0, low: 0, box: 0 }, { arp: 1, pad: 1, choir: .8, low: 0, box: 1 }, { arp: .85, pad: 1, choir: 1, low: 1, box: .8 }];
// Brass, one note at a time. Lips buzz: one sharp puff of air per wave. The bell keeps its own favourite pitches whatever
// note is played. Blown harder, the air in the tube steepens and the high buzz wakes up, always a moment after the note does.
const STEPS = 20, WAVE = 1024, TABLES = new Map(), SIN = Float32Array.from({ length: WAVE }, (_, i) => Math.sin(2 * Math.PI * i / WAVE));
const hump = (f, at, wide) => Math.exp(-(((f - at) / wide) ** 2));
function brassTables(f, rate, kind) {
  const low = kind === 1, key = kind + '|' + rate + '|' + f.toFixed(1), had = TABLES.get(key); if (had) return had;
  const top = Math.min(kind === 3 ? 130 : 48, Math.floor(Math.min(11000, rate * .45) / f)), t = new Float32Array(STEPS * WAVE);
  const bell = h => kind === 3 ? .7 + 1 * hump(h, 230, 170) + 1.2 * hump(h, 520, 260) + .8 * hump(h, 1050, 450) + .45 * hump(h, 2100, 800) : kind === 2 ? .6 + 1.1 * hump(h, 480, 300) + .8 * hump(h, 950, 420) + .2 * hump(h, 2000, 700) : low ? .5 + 1.1 * hump(h, 380, 260) + .9 * hump(h, 750, 330) + .3 * hump(h, 1900, 800) : .34 + .5 * hump(h, 560, 320) + 1.25 * hump(h, 1250, 480) + .7 * hump(h, 2450, 700) + .25 * hump(h, 4200, 1300);
  for (let s = 0; s < STEPS; s++) {
    // the quietest step is close to a plain sine: all weight, and the breath gives it its air
    const hard = s / (STEPS - 1), cut = kind === 3 ? 130 * 17 ** hard : (low ? 260 : 420) * (low ? 9.5 : 13) ** hard, shape = Math.min(1, .15 + hard * 1.7); let power = 0;
    for (let n = 1; n <= top; n++) { const h = n * f, amp = (bell(h) * shape + (1 - shape)) / (1 + (h / cut) ** 2.6) * n ** -.35, turn = Math.floor(WAVE * (.25 + .012 * n * n / (1 + n * .16))); power += amp * amp; for (let i = 0; i < WAVE; i++) t[s * WAVE + i] += amp * SIN[(i * n + turn) & (WAVE - 1)]; }
    const even = 1 / Math.sqrt(power / 2); for (let i = 0; i < WAVE; i++) t[s * WAVE + i] *= even;
  }
  if (TABLES.size > 90) TABLES.clear(); TABLES.set(key, t); return t;
}
// How far a player bends the lower note, in semitones, so a third or a sixth rings instead of buzzing (half of the way,
// because the pads under them stay put).
const PURE = { 3: -.08, 4: .07, 5: .01, 7: -.01, 8: -.07, 9: .08 };
/**
 * How hard the note is blown, v from about .55 to 1, sets six things at once, and volume is the least of them:
 *   bright  how far the buzz opens      open   how long the buzz lags behind the note
 *   up      how fast the note starts    spit   the crack at the front
 *   scoop   how far it slides in        air    breath against tone (soft notes are breathier)
 */
function blown(v, kind) {
  const x = Math.max(0, Math.min(1, (v - .5) / .5)), dark = kind === 2 ? .55 : kind === 1 ? .8 : 1;
  return { bright: (.2 + .8 * x ** 1.3) * dark, open: .055 - .04 * x, up: .085 - .063 * x, spit: .1 + .5 * x * x, scoop: 30 + 60 * x, air: 3.4 - 2.4 * x, vol: .62 + .38 * x };
}
function brass(c, m, len, v, cents, fall, who, kind) {
  const rate = c.sampleRate, f = hz(m), tail = fall ? .55 : .16, n = Math.floor((len + tail) * rate), out = c.createBuffer(1, n, rate), d = out.getChannelData(0), t = brassTables(f, rate, kind), B0 = blown(v, kind);
  const r = dice(Math.imul(Math.round(m * 7) + who * 101, 0x9e3779b1) ^ Math.round(len * 1000)), long = len > .8, speed = 4.9 + r() * .7, start = r() * 6, scoop = B0.scoop * (long ? 1 : .55) * (.7 + r() * .6), late = Math.min(.42, len * .45) + r() * .06;
  const lag = 1 - Math.exp(-1 / (rate * B0.open));
  let phase = r(), drift = 0, rough = 0, air = 0, air2 = 0, glow = 0;
  for (let i = 0; i < n; i++) {
    const s = i / rate, left = len - s, up = Math.min(1, s / Math.min(B0.up, len * .4)), settle = Math.exp(-s / .09);
    let loud = up * up * (3 - 2 * up) * (.78 + B0.spit * settle);
    if (long) loud *= .8 + .34 * Math.min(1, s / len) ** 1.6; // long notes are fed, so they open as they go
    if (left < 0) loud *= fall ? Math.max(0, 1 + left / tail) ** 1.4 : Math.exp(left / .035) * Math.max(0, 1 + left / tail);
    drift += (r() - .5) * .9 - drift * .0012; rough += ((r() - .5) - rough) * .012;
    const wob = long ? Math.max(0, Math.min(1, (s - late) / .5)) * Math.sin(2 * Math.PI * speed * s + start) : 0;
    const bend = cents - scoop * Math.exp(-s / .024) + 12 * Math.sin(s * 95) * Math.exp(-s / .035) + drift * .22 + wob * 17 - (fall && left < .12 ? 900 * ((.12 - left) / (tail + .12)) ** 1.5 : 0);
    phase += f * 2 ** (bend / 1200) / rate; phase -= Math.floor(phase);
    glow += (B0.bright * loud ** 1.7 - glow) * lag; // the brightness trails the loudness
    const b = Math.max(0, Math.min(STEPS - 1.001, (glow * 1.02 + wob * .035 + rough * .5 * v) * (STEPS - 1))), lo = Math.floor(b), w = b - lo, x = phase * WAVE, i0 = Math.floor(x), q = x - i0, i1 = (i0 + 1) & (WAVE - 1), A = lo * WAVE, B = A + WAVE;
    const tone = (t[A + i0] * (1 - q) + t[A + i1] * q) * (1 - w) + (t[B + i0] * (1 - q) + t[B + i1] * q) * w;
    const hiss = r() * 2 - 1; air += (hiss - air) * .42; air2 += (air - air2) * .09;
    const puff = (air - air2) * B0.air * (.04 + .05 * settle + .045 * Math.max(0, tone)); // breath comes through in puffs, once a wave
    d[i] = loud * B0.vol * ((tone + .12 * tone * tone - .12) * (1 + rough * .7 * v) * .42 + puff);
  }
  return out;
}
// A man's voice, one syllable at a time. The throat growls because every second wave is weaker than the last, which the ear
// hears as a second voice an octave below. The mouth is three resonances that slide from one vowel to the next.
const MOUTH = { u: [300, 640, 2200], o: [430, 800, 2400], a: [660, 1060, 2500], m: [230, 850, 2100] }, MOUTHS = new Map();
function mouthTable(f, vowel, size) {
  const key = f.toFixed(1) + vowel + size, had = MOUTHS.get(key); if (had) return had;
  const F = MOUTH[vowel], t = new Float32Array(WAVE), top = Math.min(90, Math.floor(4200 / f)); let power = 0;
  for (let n = 1; n <= top; n++) { const h = n * f / size, amp = (.1 + 1.2 * hump(h, F[0], 110) + (vowel === 'm' ? .15 : .9) * hump(h, F[1], 130) + (vowel === 'm' ? .05 : .3) * hump(h, F[2], 260) + .12 * hump(h, 3100, 400)) * n ** -.45, turn = Math.floor(WAVE * (.25 + .02 * n)); power += amp * amp; for (let i = 0; i < WAVE; i++) t[i] += amp * SIN[(i * n + turn) & (WAVE - 1)]; }
  const even = 1 / Math.sqrt(power / 2); for (let i = 0; i < WAVE; i++) t[i] *= even;
  if (MOUTHS.size > 160) MOUTHS.clear(); MOUTHS.set(key, t); return t;
}
function growl(c, m, len, v, from, to, who) {
  const rate = c.sampleRate, f = hz(m), size = [1, .94, 1.07, .97, 1.04][who % 5], tail = .3, n = Math.floor((len + tail) * rate), out = c.createBuffer(1, n, rate), d = out.getChannelData(0), A = mouthTable(f, from, size), B = mouthTable(f, to, size);
  const r = dice(Math.imul(Math.round(m * 7) + who * 131, 0x9e3779b1) ^ Math.round(len * 1000)), throat = .3 + .45 * v, up = .09 - .06 * v, turn = who % 2 ? .06 : -.04;
  let phase = r(), wave = 0, still = 0, drift = 0, rough = 0, air = 0, air2 = 0;
  for (let i = 0; i < n; i++) {
    const s = i / rate, left = len - s, on = Math.min(1, s / up), bite = Math.exp(-s / .07);
    let loud = on * on * (3 - 2 * on) * (.8 + .45 * v * bite); if (left < 0) loud *= Math.max(0, 1 + left / tail) ** 2;
    drift += (r() - .5) * 1.1 - drift * .001; rough += ((r() - .5) - rough) * .006;
    const step = f * 2 ** ((drift * .3 - 70 * Math.exp(-s / .05) - 40 * Math.max(0, s / len - .6)) / 1200) / rate; phase += step; if (phase >= 1) { phase -= 1; wave ^= 1; }
    const w = Math.max(0, Math.min(1, (s / len - .15) / .6 + turn)), x = phase * WAVE, i0 = Math.floor(x), q = x - i0, i1 = (i0 + 1) & (WAVE - 1), tone = (A[i0] * (1 - q) + A[i1] * q) * (1 - w) + (B[i0] * (1 - q) + B[i1] * q) * w;
    const hiss = r() * 2 - 1; air += (hiss - air) * .3; air2 += (air - air2) * .06;
    const sub = 1 + throat * Math.sin(Math.PI * (wave + phase)), y = tone * sub * (1 + rough * 3 * v) * .36;
    const raw = loud * (.45 + .55 * v) * (Math.tanh(y * (1 + v)) / (1 + v * .5) + (air - air2) * (.05 + .3 * bite * v));
    still += (raw - still) * .004; d[i] = raw - still; // nothing below hearing
  }
  return out;
}
// Gain staging, in dB, from measuring each one (loudest 0.4 s and peak). EVEN brings every instrument heard alone to the same
// loudness; EVEN_PART does it for a part held on. HEAVY is how much each layer weighs in the whole, so turning sliders up
// changes the balance and not the volume.
const EVEN = { arp: 3.2, pad: 5.1, choir: 4.5, low: -2.2, box: 7.5, sub: -3.1, hat: 13, snare: 12, noise: 6.9, horn: -1.3, chant: 2.1, stab: 1.6 };
const EVEN_PART = { quiet: 3.2, choir: .4, full: -1.9, beat: -1.9 }, BUILD = [1.5, 0, -1.9];
const HEAVY = { arp: 1, pad: 1, choir: .9, low: .9, box: .3, sub: 3, hat: .05, snare: .1, noise: .15, horn: 2.4, chant: 1.2, stab: 1.2 }, IN = { quiet: ['arp', 'pad'], choir: ['arp', 'pad', 'choir', 'box', 'chant', 'stab'] };
const dB = x => 10 ** (x / 20);
function makeScore(c, out = c.destination) {
  let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const G = (gain, to) => { const g = new GainNode(c, { gain }); g.connect(to); return g; };
  const lim = new DynamicsCompressorNode(c, { threshold: -10, ratio: 6, attack: .01, release: .4 }), master = G(.9, lim);
  // the last stop: does nothing until something is about to clip, then rounds it off
  const safe = new WaveShaperNode(c, { curve: Float32Array.from({ length: 4097 }, (_, i) => { const x = (i / 2048 - 1) * 4, a = Math.abs(x); return a < .75 ? x : Math.sign(x) * (.75 + .22 * Math.tanh((a - .75) / .22)); }) });
  const last = new GainNode(c, { gain: .25 }); last.connect(safe).connect(out); lim.connect(last);
  // the hall: seven seconds of noise dying away, dull at the end
  const n = Math.floor(c.sampleRate * 7), ir = c.createBuffer(2, n, c.sampleRate);
  for (let ch = 0; ch < 2; ch++) { const d = ir.getChannelData(ch); let y = 0; for (let i = 0; i < n; i++) { const t = i / n; y += (rnd() * 2 - 1 - y) * (.5 * (1 - t) ** 2 + .04); d[i] = y * (1 - t) ** 3.2 * Math.min(1, i / 900); } }
  const hall = new ConvolverNode(c, { buffer: ir }); hall.connect(G(.9, master));
  const bus = {}, SEND = { arp: .35, pad: .35, choir: .8, low: .6, box: .9, sub: 0, hat: .1, snare: .55, noise: .3, horn: .5, chant: .75, stab: .5 }, DRY = { arp: .8, pad: .8, choir: .45, low: .7, box: .35, sub: .36, hat: 2.2, snare: .5, noise: .7, horn: .8, chant: .8, stab: .85 };
  // the beat has a limiter of its own, so an 808 never squashes the choir
  const lim2 = new DynamicsCompressorNode(c, { threshold: -8, ratio: 8, attack: .004, release: .2 }), drums = G(1, lim2); lim2.connect(last);
  for (const k of LAYERS) { bus[k] = new GainNode(c, { gain: 1 }); bus[k].connect(G(DRY[k], ['sub', 'hat', 'snare'].includes(k) ? drums : ['horn', 'chant', 'stab'].includes(k) ? last : master)); bus[k].connect(G(SEND[k], hall)); }
  // the arpeggio's echo, wandering to the other ear
  const dl = new DelayNode(c, { delayTime: .75, maxDelayTime: 3 }), fb = new GainNode(c, { gain: .42 }), dull = new BiquadFilterNode(c, { type: 'lowpass', frequency: 1500 }), side = new StereoPannerNode(c, { pan: .55 });
  const arpIn = new GainNode(c, { gain: 1 }); arpIn.connect(bus.arp); arpIn.connect(dl); dl.connect(dull).connect(fb).connect(dl); dull.connect(side).connect(G(.45, bus.arp));
  // the snare's echo: ear to ear, each one duller and further off
  const eL = new DelayNode(c, { delayTime: .8, maxDelayTime: 3 }), eR = new DelayNode(c, { delayTime: .8, maxDelayTime: 3 }), eD = new BiquadFilterNode(c, { type: 'lowpass', frequency: 2600 }), eIn = new GainNode(c, { gain: .6 }), eB = new GainNode(c, { gain: .62 });
  eIn.connect(eD).connect(eL); eL.connect(eR); eR.connect(eB).connect(eD); for (const [d, pan] of [[eL, -.95], [eR, .95]]) d.connect(new StereoPannerNode(c, { pan })).connect(bus.snare);
  const hiss = c.createBuffer(1, c.sampleRate * 2, c.sampleRate), hd = hiss.getChannelData(0); for (let i = 0; i < hd.length; i++) hd[i] = rnd() * 2 - 1;
  const noise = (at, end, to) => { const s = new AudioBufferSourceNode(c, { buffer: hiss, loop: true }); s.connect(to); s.start(at, (at * 7.3) % 1.9); s.stop(end); };
  const warm = new WaveShaperNode(c, { curve: Float32Array.from({ length: 513 }, (_, i) => Math.tanh((i / 256 - 1) * 2.2) / Math.tanh(2.2)) }); warm.connect(bus.sub);
  // the room right round the players: a handful of early echoes off the walls, before the big hall
  let even = 1, held = false;
  const hornIn = new GainNode(c, { gain: 1 }); hornIn.connect(bus.horn);
  for (const [d, g, pan] of [[.011, .3, -.7], [.017, .27, .6], [.027, .22, -.3], [.041, .17, .8], [.058, .13, -.9]]) { const e = new DelayNode(c, { delayTime: d }), dim = new BiquadFilterNode(c, { type: 'lowpass', frequency: 3200 }); hornIn.connect(e).connect(dim).connect(new StereoPannerNode(c, { pan })).connect(G(g, bus.horn)); }
  // brass is worked out a player at a time between frames, so the picture never waits for it
  const live = typeof AudioContext !== 'undefined' && c instanceof AudioContext, jobs = [];
  const work = () => { if (c.state === 'closed') { jobs.length = 0; return; } jobs.shift()(); if (jobs.length) setTimeout(work, 4); };
  const soon = f => { if (!live) f(); else if (jobs.push(f) === 1) setTimeout(work, 0); };
  const env = (to, at, peak, up, hold, down) => { const g = new GainNode(c, { gain: 0 }); g.connect(to); g.gain.setValueAtTime(0, at); g.gain.linearRampToValueAtTime(peak, at + up); g.gain.setValueAtTime(peak, at + hold); g.gain.linearRampToValueAtTime(0, at + hold + down); return g; };
  const osc = (type, f, at, end, to, det = 0) => { const o = new OscillatorNode(c, { type, frequency: f, detune: det }); o.connect(to); o.start(at); o.stop(end); return o; };
  const note = {
    arp(m, at, v) { const g = new GainNode(c, { gain: 0 }), f = new BiquadFilterNode(c, { type: 'lowpass', Q: 2 }); f.connect(g).connect(arpIn);
      f.frequency.setValueAtTime(1900, at); f.frequency.exponentialRampToValueAtTime(420, at + 1.1);
      g.gain.setValueAtTime(0, at); g.gain.linearRampToValueAtTime(.24 * v, at + .012); g.gain.exponentialRampToValueAtTime(.0001, at + 2.2);
      osc('triangle', hz(m), at, at + 2.3, f); osc('sawtooth', hz(m), at, at + 2.3, G(.28, f), 7); },
    pad(m, at, len, v) { const g = env(bus.pad, at, .035 * v, len * .4, len, len * .55), f = new BiquadFilterNode(c, { type: 'lowpass', frequency: 380, Q: .6 }), end = at + len * 1.6;
      f.frequency.setValueAtTime(380, at); f.frequency.linearRampToValueAtTime(1150, at + len * .6); f.frequency.linearRampToValueAtTime(380, end); f.connect(g);
      for (const d of [-11, 4, 12]) osc('sawtooth', hz(m), at, end, f, d); },
    // a voice: a buzz through a mouth. The mouth opens from "oo" to "ah" and closes again.
    sing(m, at, len, v, to, men) { const end = at + len * 1.45, g = env(to, at, v, len * .35, len, len * .42), shake = new OscillatorNode(c, { frequency: men ? 4.1 : 4.9 + rnd() }), deep = new GainNode(c, { gain: 0 });
      deep.gain.setValueAtTime(0, at + len * .3); deep.gain.linearRampToValueAtTime(men ? 9 : 15, at + len * .8); shake.connect(deep); shake.start(at); shake.stop(end);
      const throat = new GainNode(c, { gain: 1 }), OO = men ? [270, 640, 2200] : [330, 780, 2500], AH = men ? [520, 900, 2400] : [640, 1080, 2750], LOUD = [1, .5, .1];
      OO.forEach((f0, i) => { const b = new BiquadFilterNode(c, { type: 'bandpass', frequency: f0, Q: [5, 7, 9][i] }); b.frequency.setValueAtTime(f0, at); b.frequency.linearRampToValueAtTime(AH[i], at + len * .65); b.frequency.linearRampToValueAtTime(f0, end); throat.connect(b).connect(G(LOUD[i], g)); });
      throat.connect(G(men ? .12 : .05, g));
      for (const d of [-14, -4, 6, 15]) deep.connect(osc('sawtooth', hz(m), at, end, throat, d + rnd() * 4).detune); },
    box(m, at, v) { const g = new GainNode(c, { gain: 0 }); g.connect(bus.box); g.gain.setValueAtTime(0, at); g.gain.linearRampToValueAtTime(.075 * v, at + .006); g.gain.exponentialRampToValueAtTime(.0001, at + 3);
      osc('sine', hz(m), at, at + 3.1, g, -9); osc('sine', hz(m), at, at + 3.1, g, 8); osc('sine', hz(m) * 3.01, at, at + 3.1, G(.14, g)); },
    sub(m, at, len, v) { const g = new GainNode(c, { gain: 0 }), f = hz(m), end = at + len; g.connect(warm); g.gain.setValueAtTime(0, at); g.gain.linearRampToValueAtTime(.4 * v, at + .006); g.gain.exponentialRampToValueAtTime(.2 * v, at + len * .5); g.gain.exponentialRampToValueAtTime(.0001, end);
      const o = osc('sine', f, at, end + .05, g); o.frequency.setValueAtTime(f * 3.2, at); o.frequency.exponentialRampToValueAtTime(f, at + .07); },
    hat(at, v, i) { const p = new StereoPannerNode(c, { pan: i % 2 ? .3 : -.22 }), g = new GainNode(c, { gain: 0 }), f = new BiquadFilterNode(c, { type: 'highpass', frequency: 7800 }); f.connect(g).connect(p).connect(bus.hat); g.gain.setValueAtTime(.11 * v, at); g.gain.exponentialRampToValueAtTime(.0001, at + .055); noise(at, at + .07, f); },
    snare(at, v) { const g = new GainNode(c, { gain: 0 }), f = new BiquadFilterNode(c, { type: 'bandpass', frequency: 2100, Q: .5 }), t = new GainNode(c, { gain: 0 }); f.connect(g); for (const to of [bus.snare, eIn]) { g.connect(to); t.connect(to); }
      g.gain.setValueAtTime(.42 * v, at); g.gain.exponentialRampToValueAtTime(.0001, at + .24); noise(at, at + .26, f); t.gain.setValueAtTime(.2 * v, at); t.gain.exponentialRampToValueAtTime(.0001, at + .13); const o = osc('triangle', 235, at, at + .15, t); o.frequency.setValueAtTime(235, at); o.frequency.exponentialRampToValueAtTime(165, at + .1); },
    rise(at, len, v) { const g = new GainNode(c, { gain: 0 }), f = new BiquadFilterNode(c, { type: 'bandpass', frequency: 260, Q: .9 }), end = at + len; f.connect(g).connect(bus.noise);
      g.gain.setValueAtTime(.0008, at); g.gain.exponentialRampToValueAtTime(.16 * v, end - .04); g.gain.linearRampToValueAtTime(0, end + .03); f.frequency.setValueAtTime(260, at); f.frequency.exponentialRampToValueAtTime(5200, end); noise(at, end + .06, f); },
    // low brass, five wide: two on the floor, two an octave up, one on the fifth to make it snarl; and a drop underneath
    stab(root, fifth, at, len, v) {
      for (const [up, beats, side, vol, off] of [[0, 0, 0, 1, 0], [12, .5, -.55, .8, .008], [12, -.8, .55, .8, .014], [fifth, .3, .25, .5, .011], [0, -.35, -.25, .7, .017]])
        soon(() => { const p = root + up, src = new AudioBufferSourceNode(c, { buffer: brass(c, p, len, v, 1200 * Math.log2(1 + beats / hz(p)), false, 10 + Math.round(side * 10), 3) }); src.connect(new StereoPannerNode(c, { pan: side })).connect(G(vol * .125, bus.stab)); src.start(at + off); });
      const g = new GainNode(c, { gain: 0 }), f = hz(root < 33 ? root + 12 : root); g.connect(bus.stab); g.gain.setValueAtTime(0, at); g.gain.linearRampToValueAtTime(.24 * v, at + .008); g.gain.exponentialRampToValueAtTime(.0001, at + Math.min(1.8, len + .5)); const o = osc('sine', f, at, at + 2, g); o.frequency.setValueAtTime(f * 2.2, at); o.frequency.exponentialRampToValueAtTime(f, at + .09);
    },
    // six men in a stone room: four on the note, one on the fifth, one an octave up
    chant(root, fifth, at, len, v, from, to) {
      const low = root < 34 ? root + 12 : root;
      for (const [who, up, beats, side, vol] of [[0, 0, 0, 0, 1], [1, 0, .4, -.6, .8], [2, 0, -.6, .6, .8], [3, fifth, .5, -.3, .5], [4, 12, -.4, .3, .45], [5, 0, .9, .85, .6]])
        soon(() => { const p = low + up, src = new AudioBufferSourceNode(c, { buffer: growl(c, p + 12 * Math.log2(1 + beats / hz(p)), len, v, from, to, who) }); src.connect(new StereoPannerNode(c, { pan: side })).connect(G(vol * .21, bus.chant)); src.start(at + who * .009); });
    },
    // a section, not a soloist: three trumpets that never quite agree, and a lower horn under them for the chest of it
    horn(m, at, len, v, pan, fall, lead) {
      // Players are tuned apart by how fast they beat together, not by a fixed amount: a fixed amount shimmers slowly on low
      // notes and turns to a nervous wobble on high ones. 0.7, 1.1 and 1.8 a second never line up, so it never pulses.
      for (const [k, off, beats, side, vol, kind] of lead ? [[0, 0, 0, 0, 1, 0], [1, .013, .7, -.42, .6, 0], [2, .021, -1.1, .42, .6, 0], [4, .016, .4, -.12, .55, 2], [3, .009, -.3, .08, .6, 1]] : [[1, .006, .5, 0, .75, 0], [2, .019, -1.3, .3, .5, 0]])
        soon(() => { const p = k === 3 ? m - 12 : m, src = new AudioBufferSourceNode(c, { buffer: brass(c, p, len, v, 1200 * Math.log2(1 + beats / hz(p)), fall, k, kind) });
          src.connect(new StereoPannerNode(c, { pan: Math.max(-1, Math.min(1, pan + side)) })).connect(G(vol * .15, hornIn)); src.start(at + off); });
      },
    boom(at, v) { const g = new GainNode(c, { gain: 0 }); g.connect(bus.low); g.gain.setValueAtTime(0, at); g.gain.linearRampToValueAtTime(.5 * v, at + .03); g.gain.exponentialRampToValueAtTime(.0001, at + 3); const o = osc('sine', 62, at, at + 3.1, g); o.frequency.setValueAtTime(62, at); o.frequency.exponentialRampToValueAtTime(33, at + .8); },
  };
  return {
    bus, master, trim: last.gain,
    /** What to listen to: one layer or '' for all, the part held on or null, and the sliders (1 = as written). */
    listen(solo, part, mix = {}, soft = .08) {
      const now = c.currentTime, of = k => mix[k] ?? 1, put = (p, v) => soft ? p.setTargetAtTime(v, now, soft) : p.setValueAtTime(v, now);
      for (const k of LAYERS) put(bus[k].gain, solo ? k === solo ? dB(EVEN[k]) * Math.min(1.25, Math.max(.05, of(k)) ** .3) * (of(k) > 0 ? 1 : 0) : 0 : of(k));
      let a = 0, w = 0; for (const k of IN[part] ?? LAYERS) { a += HEAVY[k] * of(k) ** 2; w += HEAVY[k]; }
      even = solo ? 1 : Math.min(4, 1 / Math.max(.05, Math.sqrt(a / w))); held = !!(solo || part);
      if (held) { last.gain.cancelScheduledValues(now); put(last.gain, .25 * even * (solo ? 1 : dB(EVEN_PART[part]))); }
    },
    /** One hit right now on a bar's chord, for a moment in the story rather than in the music. */
    hit(b, at = c.currentTime + .12) { note.stab(b.hit.root, b.hit.fifth, at, 2.6, 1); note.chant(b.hit.root, b.hit.fifth, at, 3, 1, 'o', 'a'); },
    bar(b, at, spb) {
      if (!held) last.gain.setTargetAtTime(.25 * even * dB(b.trim ?? BUILD[PART.indexOf(b.part)] ?? 0), at, .4);
      const p = b.part, len = 4 * spb;
      dl.delayTime.setTargetAtTime(Math.min(2.9, spb * .75), at, .05);
      b.arp.forEach((m, k) => note.arp(m, at + k * spb / 2 + rnd() * .012, p.arp * (k === 0 ? 1 : k === 4 ? .85 : .62)));
      for (const m of b.pad) note.pad(m, at, len, p.pad);
      if (p.choir) for (const m of b.pad.slice(1)) note.sing(m + (p.low && b.high && m < 60 ? 12 : 0), at + rnd() * .12, len, .072 * p.choir, bus.choir, false);
      if (p.low) { for (const m of b.low) note.sing(m, at + rnd() * .1, len, .13 * p.low, bus.low, true); if (b.boom && !b.beat.on) note.boom(at, 1); }
      const t = b.beat; eL.delayTime.setTargetAtTime(Math.min(2.9, spb * .75), at, .02); eR.delayTime.setTargetAtTime(Math.min(2.9, spb * .75), at, .02);
      for (const [beat, m, n] of t.sub) note.sub(m, at + beat * spb, n * spb, 1);
      t.hat.forEach(([beat, v], k) => note.hat(at + beat * spb, v, k));
      for (const [beat, v] of t.snare) note.snare(at + beat * spb, v);
      if (t.rise) note.rise(at, t.rise * len, t.rise === 2 ? 1 : .6);
      if (b.hit) { for (const [x, n, v] of b.hit.stab) note.stab(b.hit.root, b.hit.fifth, at + x * spb, n * spb, v); for (const [x, n, v, from, to] of b.hit.chant) note.chant(b.hit.root, b.hit.fifth, at + x * spb, n * spb, v, from, to); }
      for (const n of b.horn) { note.horn(n.m, at + n.at * spb, n.len * spb, n.v, -.08, n.fall, true); if (n.under) note.horn(n.under + PURE[n.m - n.under], at + n.at * spb + .018, n.len * spb, n.v * .8, .25, n.fall, false); }
      if (p.box) for (const [beat, m] of b.top) note.box(m, at + beat * spb, p.box);
    },
  };
}
/** The overture: fifty-two bars from one arpeggio to everything and back. Each is a phrase with its own cast, level and pace. */
function overture() {
  const out = [], add = (i, key, cast) => { const b = phrase(i, key, 4, cast.held ?? 'full'), none = { arp: 0, pad: 0, choir: 0, low: 0, box: 0 };
    out.push({ ...b, part: { ...none, ...cast.part }, trim: cast.trim ?? 0, pace: cast.pace ?? 1, boom: cast.boom ?? false, arp: cast.arp ? b.arp.slice(0, cast.arp) : b.arp,
      horn: cast.horn ? b.horn.map(n => ({ ...n, v: n.v * cast.horn })) : [], hit: { ...b.hit, stab: cast.stab ?? [], chant: cast.chant ?? [] },
      beat: { on: !!cast.sub, sub: cast.sub ? b.beat.sub.length && cast.sub === true ? b.beat.sub : [[0, b.hit.root < 29 ? b.hit.root + 12 : b.hit.root, 3.4]] : [], hat: cast.hat ? b.beat.hat.map(([x, v]) => [x, v * cast.hat]) : [], snare: cast.snare ? [[2, cast.snare]] : [], rise: cast.rise ?? 0 } }); };
  const up = (a, z, k) => a + (z - a) * k / 7;
  for (let k = 0; k < 8; k++) add(k, 0, { trim: up(1, 2, k), part: { arp: up(.6, .95, k), pad: k < 3 ? 0 : up(.15, .75, k), box: k === 6 ? .7 : 0 }, rise: 0 });                                  // alone
  for (let k = 0; k < 8; k++) add(8 + k, 0, { held: 'beat', trim: 1.5, part: { arp: 1, pad: up(.7, 1, k), box: k % 2 ? .9 : .6, low: k > 5 ? .25 : 0 },                                          // first tastes
    stab: k === 0 ? [[0, 3, .55]] : [], chant: k === 0 ? [[0, 3.6, .5, 'm', 'o']] : k === 4 ? [[0, 3.6, .5, 'u', 'm']] : [], hat: k === 4 || k === 5 ? .7 : 0, rise: k === 7 ? 1 : 0 });
  for (let k = 0; k < 8; k++) add(16 + k, 0, { held: 'beat', trim: 0, part: { arp: 1, pad: 1, choir: up(.45, 1, k), box: .8, low: k > 3 ? .5 : 0 },                                               // the choir, and hints of the rest
    horn: k === 2 || k === 3 ? .8 : 0, sub: k === 4 || k === 6 ? 'one' : false, hat: k === 5 || k === 6 ? .8 : 0, snare: k === 6 ? .8 : 0, chant: k === 0 ? [[0, 3.6, .6, 'm', 'o']] : k === 5 ? [[2, .8, .6, 'u', 'o'], [3, .8, .7, 'o', 'a']] : [], rise: k === 6 ? 2 : 0 });
  for (let k = 0; k < 4; k++) add(32 + k, 0, { trim: -1.2, part: { arp: .85, pad: 1, choir: 1, low: .9, box: .7 }, horn: 1, boom: k === 0, stab: k === 0 ? [[0, 3, .9]] : [], chant: k === 0 ? [[0, 3.4, .9, 'o', 'a']] : [] }); // the false peak
  for (let k = 4; k < 8; k++) add(k, 0, { trim: 1.5, part: { arp: .75, box: k === 5 ? .9 : 0, low: k > 5 ? .3 : 0, pad: k > 5 ? .5 : 0 }, chant: k === 7 ? [[2, .8, .5, 'u', 'o'], [3, .8, .65, 'o', 'a']] : [], rise: k === 6 ? 2 : 0 }); // and the floor goes
  const HITS = { 0: [[0, 3, 1]], 4: [[0, 2.4, 1]], 6: [[0, .5, .8], [1, 1.6, 1]], 7: [[3, .9, 1]] }, WORDS = { 0: [[0, 3.4, 1, 'o', 'a']], 3: [[2, .8, .7, 'u', 'o'], [3, .8, .85, 'o', 'a']], 4: [[0, 2.8, 1, 'a', 'o']], 7: [[0, .8, .7, 'o', 'u'], [1, .8, .75, 'o', 'u'], [2, .8, .85, 'o', 'a'], [3, 1, 1, 'a', 'o']] };
  const full = { arp: .85, pad: 1, choir: 1, low: 1, box: .8 };
  for (let k = 0; k < 8; k++) add(32 + k, 0, { held: 'beat', trim: -1.7, part: full, horn: 1, boom: k === 0, stab: HITS[k], chant: WORDS[k], sub: k > 3, hat: k > 3 ? 1 : 0, snare: k === 6 ? 1 : 0, rise: k === 3 ? 1 : k === 7 ? 1 : 0 });   // the theme
  for (let k = 0; k < 8; k++) add(48 + k, 3, { held: 'beat', trim: -1.7, part: full, horn: 1, stab: k === 2 ? [[0, 2, .8]] : HITS[k], chant: WORDS[k] ?? (k === 2 ? [[0, 1.8, .85, 'o', 'a']] : [[0, .9, .65, 'u', 'o'], [1, .9, .65, 'o', 'u']]), sub: true, hat: 1, snare: k % 4 === 2 ? 1 : 0, rise: k === 3 ? 1 : 0 }); // a third higher, everyone
  add(0, 0, { trim: -1, pace: 1, part: { arp: .8, pad: .8, choir: .5 }, boom: true, stab: [[0, 3, 1]], chant: [[0, 3.6, 1, 'o', 'a']] });                                                        // the last word
  add(1, 0, { trim: 1, pace: 1.05, part: { arp: .75, pad: .4 } }); add(4, 0, { trim: 1.5, pace: 1.14, part: { arp: .65, box: .7 } }); add(7, 0, { trim: 1.5, pace: 1.35, part: { arp: .55 }, arp: 5 }); // and it stops on the wrong step
  return out;
}
globalThis.OpeningScore = { overture, makeScore, phrase, LAYERS, bars: 32 };
}
