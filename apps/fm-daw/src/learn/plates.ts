// Learn's book plates: one small drawing per lesson, 240 x 140, for the Learn board's entries (learn-board.ts).
// Drawn from our own constant data only (never from outside text), with classes styled in learn-board.css:
// k ink line, c clay line, t teal line, f* fills, b* tinted fills, th thin, ds dashed.
// Stand-ins until each plate is a still of the lesson's own live figure.

const P = (d: string, c = "k") => `<path class="${c}" d="${d}"/>`;
const Ci = (x: number, y: number, r: number, c = "k") => `<circle class="${c}" cx="${x}" cy="${y}" r="${r}"/>`;
const Re = (x: number, y: number, w: number, h: number, rx = 4, c = "k") => `<rect class="${c}" x="${x}" y="${y}" width="${w}" height="${h}" rx="${rx}"/>`;
const Tx = (x: number, y: number, s: string, c = "", a = "middle") => `<text class="${c}" x="${x}" y="${y}" text-anchor="${a}">${s}</text>`;
const Mono = (x: number, y: number, s: string, c = "m") => `<text class="${c}" x="${x}" y="${y}" text-anchor="middle">${s}</text>`;
const wave = (f: (u: number) => number, x0: number, x1: number, y: number, a: number, c = "t", n = 80) => {
  let d = "";
  for (let i = 0; i <= n; i++) { const u = i / n, x = x0 + (x1 - x0) * u; d += (i ? "L" : "M") + x.toFixed(1) + " " + (y - a * f(u)).toFixed(1); }
  return P(d, c);
};
const sin = (k: number) => (u: number) => Math.sin(u * Math.PI * 2 * k);
const zig = (x: number, y: number, l = 40, v = false) => {
  let d = `M${x} ${y}`; const s = l / 8;
  for (let i = 0; i < 8; i++) { const o = (i % 2 ? -1 : 1) * 7; d += v ? ` L${x + (i === 7 ? 0 : o)} ${y + s * (i + 1)}` : ` L${x + s * (i + 1)} ${y + (i === 7 ? 0 : o)}`; }
  return P(d);
};
const cap = (x: number, y: number) => P(`M${x - 14} ${y - 6}H${x + 14}M${x - 14} ${y + 6}H${x + 14}`) + P(`M${x} ${y - 24}V${y - 6}M${x} ${y + 6}V${y + 24}`);
const gnd = (x: number, y: number) => P(`M${x} ${y}v8M${x - 12} ${y + 8}h24M${x - 7} ${y + 14}h14M${x - 3} ${y + 20}h6`);
const arrow = (x: number, y: number, dir = 0, c = "ft") => `<path class="${c}" transform="translate(${x} ${y}) rotate(${dir})" d="M-5 -5 L5 0 L-5 5Z"/>`;
const spkBox = (x: number, y: number, w: number, h: number) => Re(x, y, w, h, 5) + Ci(x + w / 2, y + h / 2, Math.min(w, h) * 0.32) + Ci(x + w / 2, y + h / 2, Math.min(w, h) * 0.1, "fc");
const knob = (x: number, y: number, r = 7) => Ci(x, y, r, "k fp") + P(`M${x} ${y}L${x} ${y - r + 2}`);
const map = <T>(xs: readonly T[], f: (x: T, i: number) => string) => xs.map(f).join("");

const D: Record<string, (o?: string) => string> = {
  cloud: () => Re(16, 46, 44, 58, 6, "k bc") + knob(30, 62, 6) + knob(46, 62, 6) + Ci(38, 90, 6, "c") + P("M60 52 L120 20M60 98 L120 120", "k th ds")
    + map([52, 38, 26, 15], (r, i) => Ci(150, 70, r, "ft").replace("/>", ` opacity="${[0.12, 0.18, 0.26, 0.4][i]}"/>`)) + Ci(150, 70, 5, "fc")
    + map([[120, 52], [178, 58], [160, 100], [134, 92], [170, 36]] as const, ([x, y]) => Ci(x, y, 2.6, "ft")) + Tx(150, 134, "0.1 nm"),
  atom: () => Ci(120, 70, 9, "fc") + map([22, 40, 58], (r, i) => Ci(120, 70, r, i === 2 ? "t" : "k th"))
    + map([[142, 70], [98, 70], [120, 30], [120, 110], [154, 50], [86, 90]] as const, ([x, y]) => Ci(x, y, 3.4, "fk"))
    + map([0, 1, 2, 3], (i) => { const a = i * Math.PI / 2 + 0.5; return Ci(120 + 58 * Math.cos(a), 70 + 58 * Math.sin(a), 4.5, "ft"); }),
  bands: () => P("M22 40H58M22 100H58") + map([0, 1, 2], (i) => P(`M84 ${34 + i * 6}H122M84 ${94 + i * 6}H122`, "k th")) + Re(150, 26, 72, 22, 3) + Re(150, 92, 72, 22, 3, "k bt")
    + P("M186 52V88", "c") + arrow(186, 52, -90, "fc") + arrow(186, 88, 90, "fc") + Tx(200, 74, "gap", "b", "start") + Tx(40, 128, "1 atom") + Tx(103, 128, "3 atoms") + Tx(186, 128, "a crystal"),
  lattice: (o) => {
    let s = ""; const X = [40, 80, 120, 160, 200], Y = [30, 70, 110];
    for (const y of Y) s += P(`M40 ${y}H200`, "k th");
    for (const x of X) s += P(`M${x} 30V110`, "k th");
    for (const y of Y) for (const x of X) s += Ci(x, y, 9, x === 120 && y === 70 && o === "dope" ? "k fc" : "k fp");
    if (o === "free") s += Ci(100, 52, 4, "ft") + P("M104 48 L122 40", "t") + arrow(124, 39, -24) + Ci(140, 90, 6, "k ds");
    if (o === "dope") s += Ci(140, 52, 4, "ft") + P("M144 50 L168 44", "t") + arrow(170, 43, -14);
    return s;
  },
  junction: () => Re(16, 28, 104, 84, 6, "k bt") + Re(120, 28, 104, 84, 6, "k bc") + Re(100, 28, 40, 84, 0, "fp") + P("M100 28V112M140 28V112", "k th ds")
    + map([[36, 50], [60, 70], [40, 92], [78, 50], [70, 96]] as const, ([x, y]) => Ci(x, y, 3.5, "ft"))
    + map([[164, 50], [188, 74], [166, 96], [204, 50], [202, 98]] as const, ([x, y]) => Ci(x, y, 4, "c"))
    + map([48, 70, 92], (y) => Tx(110, y + 4, "+", "b") + Tx(130, y + 4, "−", "b")) + Tx(40, 130, "N", "b") + Tx(200, 130, "P", "b"),
  iv: (o) => o === "break"
    ? P("M20 70H224M120 16V128", "k th") + P("M120 70 C170 70 182 66 194 18", "t") + P("M120 70 C90 71 72 72 62 74 C56 76 54 100 52 128", "c") + Tx(196, 40, "forward", "", "start") + Tx(70, 118, "breakdown", "", "end")
    : P("M30 116H224M40 126V16", "k th") + P("M40 114 C120 114 140 110 160 92 C176 74 184 40 190 16", "t") + P("M150 116V24", "c ds") + Tx(150, 134, "0.6 V") + Tx(200, 104, "V") + Tx(52, 26, "I", "", "start"),
  bjt: () => wave(sin(2), 12, 56, 70, 7, "t th") + P("M58 70H96") + Ci(120, 70, 36) + P("M100 46V94") + P("M100 58L140 38V12M100 82L140 102V128") + arrow(132, 97, 30, "fk") + wave(sin(2), 156, 232, 40, 22, "c"),
  fet: () => P("M40 96H96V48") + P("M108 44V96") + P("M108 54H150V14M108 86H150V128") + P("M120 54V86", "t ds") + arrow(136, 86, 0, "fk") + Tx(64, 88, "gate") + wave(sin(2), 168, 230, 70, 20, "c"),
  tube: () => Re(78, 14, 84, 104, 40) + Re(98, 30, 44, 10, 2, "k fp") + P("M96 64 Q106 56 116 64 T136 64 T156 64", "k ds") + P("M104 96H136")
    + `<ellipse class="fc" cx="120" cy="96" rx="22" ry="7" opacity=".45"/>` + P("M96 118v12M112 118v12M128 118v12M144 118v12", "k th")
    + Tx(182, 40, "plate", "", "start") + Tx(182, 68, "grid", "", "start") + Tx(182, 100, "cathode", "", "start"),
  clip: (o) => {
    const ff = sin(1.5), cl = (u: number) => Math.max(-0.48, Math.min(0.48, ff(u))), so = (u: number) => Math.tanh(1.8 * ff(u)) / Math.tanh(1.8) * 0.6;
    return wave(ff, 16, 224, 70, 46, "k th ds") + (o === "hard" ? wave(cl, 16, 224, 70, 46, "c") : o === "soft" ? wave(so, 16, 224, 70, 46, "t") : wave(so, 16, 224, 70, 46, "t") + wave(cl, 16, 224, 70, 46, "c"))
      + (o === "both" ? Tx(30, 132, "soft", "", "start") + Tx(210, 132, "hard", "", "end") : "");
  },
  loop: () => Re(40, 28, 160, 84, 10) + P("M28 62H52M34 76H46") + zig(200, 46, 48, true) + map([90, 140], (x) => arrow(x, 28, 0)) + arrow(140, 112, 180) + Tx(22, 58, "+", "b") + Tx(150, 20, "current"),
  ohm: () => P("M120 16 L206 124 L34 124Z") + P("M62 88H178M120 88V124", "k th") + Tx(120, 72, "V", "b") + Tx(92, 114, "I", "b") + Tx(148, 114, "R", "b") + wave(sin(2.5), 20, 70, 30, 4, "c th") + wave(sin(2.5), 170, 220, 30, 4, "c th"),
  sp: () => P("M14 36H40") + zig(40, 36, 40) + P("M80 36H96") + zig(96, 36, 40) + P("M136 36H152") + zig(152, 36, 40) + P("M192 36H226") + P("M40 76H200M40 128H200")
    + map([70, 120, 170], (x) => zig(x, 84, 36, true) + P(`M${x} 76V84M${x} 120V128`)),
  db: () => map([0, 6, 12, 18, 24], (d, i) => Re(24 + i * 42, 118 - (d + 6) * 3.2, 30, (d + 6) * 3.2, 4, i === 4 ? "k bc" : "k bt") + Tx(39 + i * 42, 134, d ? "+" + d : "0")) + Tx(20, 26, "dB", "b", "start"),
  rc: () => cap(44, 70) + wave((u) => 1 - Math.exp(-4 * u), 84, 224, 112, 80, "t") + P("M84 30H224", "k th ds") + P("M84 112H224M84 112V24", "k th") + Tx(154, 24, "full"),
  coil: () => P("M14 40H40 a10 10 0 0 1 20 0 a10 10 0 0 1 20 0 a10 10 0 0 1 20 0 a10 10 0 0 1 20 0 H140") + wave(sin(1.5), 20, 224, 100, 22, "t") + wave((u) => Math.sin(u * Math.PI * 3 - 1.2), 20, 224, 100, 22, "c"),
  hum: () => Re(20, 30, 60, 40, 6) + Re(160, 30, 60, 40, 6) + knob(40, 50) + knob(60, 50) + Ci(190, 50, 9) + P("M80 50H160") + gnd(50, 70) + gnd(190, 70) + P("M50 70 Q50 112 120 112 Q190 112 190 70", "c ds") + wave(sin(4), 96, 144, 96, 6, "c"),
  opamp: () => P("M86 26V114L170 70Z") + P("M40 50H86M40 90H86M170 70H218") + Tx(98, 55, "−", "b") + Tx(98, 95, "+", "b") + P("M60 50V16H196V70", "k th") + zig(110, 16, 40),
  gain3: () => Re(12, 48, 40, 44, 6, "k bc") + knob(32, 62, 5) + P("M52 70H72") + P("M72 46V94L112 70Z") + P("M112 70H134") + P("M134 30V110L196 70Z") + P("M196 70H228") + Tx(88, 74, "×1", "b") + Tx(152, 74, "×10", "b") + Tx(120, 132, "gains multiply"),
  tone: () => P("M20 100H224M20 20V100", "k th") + P("M20 46 C60 46 80 50 100 74 C116 92 132 92 148 70 C168 44 190 36 224 34", "t") + map([60, 120, 180], (x, i) => knob(x, 122, 9) + Tx(x + 16, 126, "BMT"[i]!, "", "start")),
  pedals: () => map([0, 1, 2], (i) => Re(28 + i * 66, 38, 50, 70, 7, i === 1 ? "k bc" : "k bt") + knob(42 + i * 66, 54, 5) + knob(64 + i * 66, 54, 5) + Ci(53 + i * 66, 90, 7)) + P("M78 72H94M144 72H160", "c") + P("M8 72H28M210 72H232", "c") + arrow(228, 72, 0, "fc"),
  classes: () => map([[u => Math.sin(u * Math.PI * 2), "A"], [u => Math.max(0, Math.sin(u * Math.PI * 2)), "B"], [u => Math.sin(u * Math.PI * 16) > 0 ? 1 : -1, "D"]] as [(u: number) => number, string][],
    ([f, n], i) => Re(10 + i * 76, 24, 68, 84, 8, "k fp") + wave(f, 18 + i * 76, 70 + i * 76, 70, 24, i === 1 ? "c" : "t", i === 2 ? 240 : 60) + (i === 1 ? wave((u) => Math.min(0, Math.sin(u * Math.PI * 2)), 94, 146, 70, 24, "t") : "") + Tx(44 + i * 76, 126, n, "b")),
  heat: () => Re(80, 70, 80, 40, 4, "k bc") + map([0, 1, 2, 3, 4, 5, 6], (i) => P(`M${86 + i * 11} 70V30`)) + map([96, 120, 144], (x) => P(`M${x} 24 q6 -6 0 -12 q-6 -6 0 -12`, "c th")) + P("M20 80H70M20 100H70", "t") + Tx(20, 74, "+V", "", "start") + Tx(20, 124, "−V", "", "start"),
  xfmr: () => Ci(34, 50, 14) + Ci(34, 92, 14) + P("M48 50H80M48 92H80") + P("M80 30 a10 10 0 0 1 0 20 a10 10 0 0 1 0 20 a10 10 0 0 1 0 20 a10 10 0 0 1 0 20") + P("M112 26V114M120 26V114")
    + P("M152 40 a8 8 0 0 0 0 16 a8 8 0 0 0 0 16 a8 8 0 0 0 0 16") + P("M152 40H184M152 88H184") + P("M184 52L204 36V104L184 88Z", "k bc"),
  spk: (o) => Re(20, 50, 22, 40, 3, "k fk") + P("M42 56L80 24V116L42 84Z", "k bc") + (o === "buzz"
    ? map([0, 1, 2], (i) => P(`M${100 + i * 18} ${50 - i * 8} Q${112 + i * 18} 70 ${100 + i * 18} ${90 + i * 8}`, "t"))
    : P("M110 112H226M110 112V20", "k th") + P("M110 70 C130 70 136 24 146 24 C156 24 160 80 176 82 C196 84 210 60 226 40", "t") + Tx(146, 18, "resonance")),
  stack: () => spkBox(24, 74, 64, 52) + spkBox(92, 74, 64, 52) + spkBox(36, 24, 40, 46) + spkBox(104, 24, 40, 46) + Re(184, 60, 40, 30, 4, "k bc") + knob(196, 75, 5) + knob(212, 75, 5) + P("M156 100 Q172 100 184 80", "c") + Tx(204, 112, "4 Ω", "b"),
  schem: () => P("M16 50H40") + zig(40, 50, 36) + P("M76 50H110V40") + cap(110, 64) + P("M110 88V98") + gnd(110, 98) + Ci(110, 50, 3, "fk")
    + map([["N1  R1 C1", 48], ["N2  C1 GND", 72], ["N3  R1 IN", 96]] as const, ([s, y]) => `<text class="m s" x="150" y="${y}">${s}</text>`),
  layout: () => Re(16, 16, 208, 108, 12, "k bt") + Re(96, 48, 48, 44, 3, "k fk") + map([56, 66, 76, 86], (y) => P(`M90 ${y}h6M144 ${y}h6`, "k th"))
    + P("M90 56H60L44 40M90 76H40M150 66H180L196 50M150 86H176L200 110", "c") + map([[44, 40], [40, 76], [196, 50], [200, 110], [60, 100], [180, 30]] as const, ([x, y]) => Ci(x, y, 5, "fc")),
  plane: () => Re(16, 30, 208, 84, 10, "k bt") + P("M40 56H200", "c") + P("M200 84H40", "t ds") + arrow(200, 56, 0, "fc") + arrow(40, 84, 180) + Tx(120, 48, "signal") + Tx(120, 104, "its return, right under it"),
  fab: (o) => map([0, 1, 2], (i) => P(`M${50 + i * 14} ${92 - i * 26}L${170 + i * 14} ${92 - i * 26}L${150 + i * 14} ${118 - i * 26}L${30 + i * 14} ${118 - i * 26}Z`, i === 1 ? "k bc" : "k bt"))
    + (o === "drill" ? map([60, 90, 120, 150], (x) => Ci(x + 20, 52, 3, "fk")) : "") + Tx(214, 104, "bottom", "", "end") + Tx(228, 78, "core", "", "end") + Tx(228, 52, "top", "", "end"),
  solder: () => P("M150 14 L104 74") + `<path class="fk" d="M104 74 L98 86 L112 80Z"/>` + Re(40, 100, 160, 10, 2, "k bt") + P("M120 30V100") + P("M100 100 Q120 70 140 100Z", "k fc") + P("M70 70 q6 -8 0 -16 q-6 -8 0 -16", "c th"),
  meter: () => Re(16, 40, 100, 70, 10, "k bt") + map([[40, 60], [90, 90]] as const, ([x, y]) => Ci(x, y, 5, "fc")) + Re(150, 24, 72, 100, 10) + Re(160, 34, 52, 26, 4, "k fp")
    + Mono(186, 53, "3.30", "m tl") + knob(186, 90, 12) + P("M40 60 Q90 10 162 112", "c") + P("M90 90 Q130 130 210 112", "k th"),
  mcu: () => Re(80, 30, 80, 80, 6, "k fk") + map([40, 52, 64, 76, 88, 100], (v) => P(`M70 ${v}h10M160 ${v}h10M${v + 50} 20v10M${v + 50} 110v10`, "k th")) + Mono(120, 76, "MCU", "m inv") + P("M20 52H70M170 88H220", "c"),
  adc: () => wave(sin(1), 16, 224, 70, 44, "t") + (() => {
    let d = "";
    for (let i = 0; i < 16; i++) { const x = 16 + i * 13, y = 70 - 44 * Math.round(Math.sin((i + 0.5) / 16 * Math.PI * 2) * 4) / 4; d += (i ? "L" : "M") + x + " " + y + "H" + (x + 13); }
    return P(d, "c");
  })(),
  fw: () => Re(16, 46, 46, 46, 8, "k bc") + P("M28 58H50", "k th") + arrow(78, 69, 0, "fk") + Mono(138, 74, "1001 0000") + arrow(198, 69, 0, "fk") + Ci(214, 84, 7, "fk") + P("M221 84V44L230 48"),
  midi: () => Ci(66, 70, 44) + Ci(66, 70, 36, "k th") + map([200, 155, 110, 65, 20], (a) => { const r = a * Math.PI / 180; return Ci(66 + 24 * Math.cos(r), 70 + 24 * Math.sin(r), 4, "fk"); })
    + Re(60, 108, 12, 8, 1, "k fp") + Mono(176, 76, "90 3C 64", "m tl") + Tx(176, 98, "note on, C4, loud"),
  guitar: () => Ci(46, 84, 24, "k bc") + Ci(70, 70, 18, "k bc") + P("M82 62L150 24") + Re(148, 14, 18, 14, 3, "k fk") + Ci(56, 80, 5) + P("M40 104 Q90 136 160 104", "c") + Re(160, 60, 66, 64, 6)
    + knob(176, 72, 4) + knob(192, 72, 4) + knob(208, 72, 4) + Re(168, 84, 50, 32, 4, "k th bt"),
  chain: () => Ci(20, 70, 8, "fc") + map([60, 112], (x, i) => Re(x, 46, 40, 48, 6, i ? "k bc" : "k bt")) + Re(166, 40, 40, 60, 5) + P("M28 70H60M100 70H112M152 70H166", "c") + map([44, 108, 160], (x) => arrow(x, 70, 0, "fc")) + P("M206 56L226 44V96L206 84"),
  meterbar: () => map([0, 1, 2], (i) => map([0, 1, 2, 3, 4, 5, 6, 7, 8, 9], (j) => Re(40 + i * 60, 116 - j * 10, 30, 7, 2, j > 7 ? "fc" : j > 5 ? "bc" : "bt")) + Tx(55 + i * 60, 134, ["input", "pedal", "amp"][i]!)),
  knob: () => P("M80 108 A50 50 0 1 1 160 108", "k th") + P("M80 108 A50 50 0 0 1 96 36", "t") + Ci(120, 72, 30, "k fp") + P("M120 72L100 50") + Tx(70, 128, "quiet") + Tx(170, 128, "loud"),
  pa: () => map([30, 170], (x) => Re(x, 22, 40, 56, 5) + Ci(x + 20, 44, 10) + P(`M${x + 20} 78V108M${x + 20} 108L${x + 4} 128M${x + 20} 108L${x + 36} 128`)) + Re(98, 90, 44, 26, 4, "k bc") + map([108, 120, 132], (x) => knob(x, 103, 3)) + P("M98 100 Q80 90 70 70M142 100 Q160 90 170 70", "c"),
  xlr: () => Ci(84, 70, 48) + Ci(84, 70, 40, "k th") + map([[64, 58], [104, 58], [84, 92]] as const, ([x, y], i) => Ci(x, y, 7, "fc") + Tx(x, y + 4, String(i + 1), "b")) + Re(78, 18, 12, 8, 2, "k fp")
    + Tx(150, 52, "1 ground", "", "start") + Tx(150, 74, "2 hot", "", "start") + Tx(150, 96, "3 cold", "", "start"),
  rack: () => Re(56, 14, 128, 112, 6) + map([0, 1, 2], (i) => Re(64, 22 + i * 34, 112, 28, 3, i ? "k bt" : "k bc") + knob(80, 36 + i * 34, 5) + knob(96, 36 + i * 34, 5) + Ci(160, 36 + i * 34, 3, "ft")) + P("M184 30H220M184 64H220", "c"),
  patch: () => map(["OSC", "FILTER", "LEVEL"], (s, i) => Re(16 + i * 72, 30, 64, 84, 6, "k fp") + Tx(48 + i * 72, 48, s) + knob(48 + i * 72, 72, 9) + Ci(48 + i * 72, 100, 5, "fk")) + P("M48 100 Q84 136 120 100", "c") + P("M120 100 Q156 136 192 100", "t"),
  amp: () => Re(16, 30, 208, 60, 10, "k bc") + map([44, 76, 108, 140, 172, 200], (x) => knob(x, 60, 10)) + Re(16, 94, 208, 30, 6, "k th") + Tx(120, 24, "gain · bass · mid · treble · presence · master"),
  swap: () => Re(16, 40, 208, 84, 10, "k bt") + P("M40 80H96M144 80H200", "c") + Re(100, 24, 40, 18, 3, "k ds") + Re(100, 74, 40, 14, 3, "k fc") + P("M120 46V66") + arrow(120, 66, 90, "fk"),
  beat: () => map([0, 1, 2, 3], (r) => map([...Array(16).keys()], (c) => {
    const on = r === 0 ? c % 4 === 0 : r === 1 ? c % 8 === 4 : r === 2 ? c % 2 === 1 : c === 14;
    return Re(16 + c * 13.2, 24 + r * 24, 10, 18, 2, on ? (r === 1 ? "fc" : "ft") : "k th");
  })),
  decks: () => map([54, 186], (x) => Ci(x, 64, 40) + Ci(x, 64, 6, "fk") + Ci(x, 64, 26, "k th")) + Re(96, 108, 48, 10, 4) + Re(112, 102, 14, 22, 3, "k fc") + P("M54 64L82 40", "c"),
  field: () => Re(96, 14, 48, 20, 3, "k fk") + map([70, 170], (x) => Re(x - 8, 32, 16, 16, 2, "k fc")) + P("M70 40 L20 130 A120 120 0 0 0 130 130Z", "bt") + P("M170 40 L110 130 A120 120 0 0 0 226 120Z", "bt")
    + map([...Array(18).keys()], (i) => Ci(60 + (i * 37) % 130, 86 + (i * 19) % 40, 2.6, "fk")),
  cond: () => Re(20, 30, 200, 26, 13, "k bc") + map([40, 70, 100, 130, 160, 190], (x) => Ci(x, 43, 3.5, "ft")) + arrow(212, 43, 0) + Re(20, 88, 200, 26, 13, "k th") + Tx(120, 132, "metal moves electrons, plastic holds them"),
  diode: () => P("M20 70H96") + P("M96 40V100L150 70Z", "k bt") + P("M150 40V100") + P("M150 70H220") + arrow(60, 70, 0) + arrow(196, 70, 0),
  acdc: () => P("M20 46H220", "c") + Tx(20, 32, "steady push", "", "start") + wave(sin(2.5), 20, 220, 100, 20, "t") + Tx(20, 136, "swinging", "", "start"),
  res: () => P("M20 70H80") + zig(80, 70, 80) + P("M160 70H220") + map([40, 60, 200], (x) => Ci(x, 70, 4, "ft")) + Tx(120, 110, "fewer get through"),
  lamps: () => {
    const lamp = (x: number, y: number) => Ci(x, y, 10, "k bc") + P(`M${x - 6} ${y - 6}L${x + 6} ${y + 6}M${x + 6} ${y - 6}L${x - 6} ${y + 6}`, "k th");
    return P("M20 36H220") + lamp(80, 36) + lamp(150, 36) + P("M40 84H200M40 124H200") + map([80, 120, 160], (x) => P(`M${x} 84V124`) + lamp(x, 104));
  },
  sound: () => P("M20 50H36L56 30V110L36 90H20Z", "k bc") + map([0, 1, 2, 3, 4], (i) => P(`M${76 + i * 30} ${40 - i * 4} Q${90 + i * 30} 70 ${76 + i * 30} ${100 + i * 4}`, i % 2 ? "k th" : "t")),
  mic: () => Re(24, 40, 26, 44, 13, "k bc") + P("M37 84V110M24 110H50") + wave(sin(3), 60, 150, 62, 12, "t") + P("M160 50H176L196 30V94L176 74H160Z", "k bc") + P("M206 46 Q216 62 206 78", "t"),
  faders: (o) => map([0, 1, 2, 3], (i) => { const x = 48 + i * 48, y = [44, 62, 88, 74][i]!; return P(`M${x} 22V112`, "k th") + Re(x - 13, y - 8, 26, 16, 4, i === 0 ? "k fc" : "k bt") + (o === "top" ? P("M20 30H220", "c ds") : ""); }),
  pan: () => spkBox(20, 74, 34, 48) + spkBox(186, 74, 34, 48) + P("M44 66 C80 16 160 16 196 66", "k th ds") + Ci(120, 30, 8, "fc") + Ci(76, 44, 6, "ft") + Ci(164, 44, 6, "ft") + P("M120 126V100M112 108L120 98L128 108"),
  bell: (o) => P("M20 70H220", "k th ds") + (o === "cut" ? P("M20 70 C100 70 104 70 112 100 C116 116 124 116 128 100 C136 70 140 70 220 70", "t") + Ci(120, 112, 6, "fc") : P("M20 44 C64 44 70 70 96 70 C112 70 124 52 140 52 C156 52 164 70 176 58 C190 40 200 36 220 36", "t") + Ci(48, 46, 6, "fc") + Ci(140, 52, 6, "fc") + Ci(196, 38, 6, "fc")),
  squeeze: (o) => o === "two"
    ? P("M14 72H226", "c ds") + map([0, 1, 2, 3], (i) => P(`M${22 + i * 26} 116V${[34, 60, 40, 66][i]}`, "k th") + P(`M${22 + i * 26} 116V${[62, 69, 64, 71][i]}`, "c")) + map([0, 1, 2, 3], (i) => Re(134 + i * 24, [40, 78, 54, 86][i]!, 14, 116 - [40, 78, 54, 86][i]!, 2, "k ds") + Re(134 + i * 24, [64, 74, 68, 76][i]!, 14, 116 - [64, 74, 68, 76][i]!, 2, "bt"))
    : P("M40 120H200M40 120V16", "k th") + P("M40 120L144 16", "k th ds") + P("M40 120L96 64L200 38", "t") + Ci(96, 64, 6, "fc") + P("M168 24V42", "c") + arrow(168, 44, 90, "fc"),
  echoes: () => P("M16 116H226", "k th") + map([0, 1, 2, 3, 4], (i) => P(`M${24 + i * 48} 116V22`, "k th ds")) + Re(18, 28, 12, 88, 2, "k fk") + map([1, 2, 3, 4], (i) => Re(18 + i * 36, 116 - 76 * 0.62 ** (i - 1), 12, 76 * 0.62 ** (i - 1), 2, "ft")),
  bus: () => map([28, 56, 84, 112], (y, i) => Ci(24, y, 7, i ? "ft" : "fc") + P(`M32 ${y}C80 ${y} 80 70 116 70`)) + Re(116, 50, 50, 40, 5, "k bc") + knob(141, 70, 9) + P("M166 70H214", "c") + arrow(216, 70, 0, "fc"),
  small: () => Re(20, 16, 50, 108, 8, "k bt") + P("M38 26H52", "k") + P("M90 112H226", "k th") + map([88, 70, 50, 38, 30, 22], (h, i) => Re(94 + i * 22, 112 - h, 14, h, 2, i < 2 ? "k ds" : "ft")),
  room: () => Re(24, 14, 192, 112, 4, "k bt") + P("M56 112A64 64 0 0 1 184 112", "c ds") + Ci(120, 112, 6, "fk") + Ci(98, 84, 8, "fc") + Ci(150, 66, 7, "ft") + Ci(104, 30, 6, "ft") + map([0, 1, 2], (i) => Ci(104, 30, 11 + i * 6, "t th")),
  ear: () => P("M20 112H220", "k th") + map([24, 40, 62, 80, 74, 58, 40, 26, 14], (y, i) => Re(26 + i * 22, 112 - y, 14, y, 2, i % 3 ? "bt" : "bc")) + P("M22 104 C70 60 120 34 160 28 C184 26 200 34 218 50", "t ds"),
};

/** Each lesson's plate: a drawing in D, with an option after a colon. A lesson not listed has no plate. */
export const PLATE: Readonly<Record<string, string>> = {
  electron: "cloud", atoms: "atom", bands: "bands", silicon: "lattice:free", doping: "lattice:dope",
  "pn-junction": "junction", "diode-drop": "iv", breakdown: "iv:break",
  bjt: "bjt", fet: "fet", tube: "tube", "soft-hard-clipping": "clip:both",
  "voltage-current": "loop", "ohms-law": "ohm", "series-parallel": "sp", decibels: "db", "capacitors-rc": "rc", "inductors-impedance": "coil", "ground-hum": "hum",
  "op-amp": "opamp", "buffers-gain": "gain3", "tone-stack": "tone", clipping: "clip:hard", "pedal-floor": "pedals",
  "power-amp-classes": "classes", "rails-heat": "heat", "tube-output-stage": "xfmr", "speaker-load": "spk", "wire-a-stack": "stack",
  "schematic-netlist": "schem", "layout-routing": "layout", "ground-planes": "plane", "fab-files": "fab", soldering: "solder", "board-test": "meter",
  microcontroller: "mcu", "adc-dac": "adc", firmware: "fw", midi: "midi",
  "mix-what": "faders", "mix-headroom": "faders:top", "mix-pan": "pan", "mix-ear": "ear", "mix-cut": "bell:cut", "mix-shape": "bell",
  "mix-comp": "squeeze", "mix-comp-two": "squeeze:two", "mix-room": "room", "mix-delay": "echoes", "mix-bus": "bus", "mix-small": "small",
  guitar: "guitar", signal: "chain", gain: "meterbar", safe: "knob", pa: "pa", plugs: "xlr", rack: "rack", voice: "patch",
  wall: "patch", split: "pedals", loop: "loop", subs: "stack", sheet: "fab",
  amp: "amp", build: "swap", beat: "beat", mix: "decks", plan: "field",
  "explore-electricity": "loop", "explore-conductors": "cond", "explore-silicon": "lattice:free", "explore-diode": "diode", "explore-squash": "clip:soft",
  "explore-push-flow": "acdc", "explore-resistor": "res", "explore-row-side": "lamps", "explore-capacitor": "rc", "explore-decibels": "db", "explore-speaker": "spk:buzz",
  "explore-schematic": "schem", "explore-route": "layout", "explore-layers": "fab", "explore-fab": "fab:drill", "explore-solder": "solder", "explore-test": "meter",
  "explore-sound": "sound", "explore-mic": "mic", "explore-gain": "meterbar", "explore-hum": "hum", "explore-filter": "tone",
};

/** A lesson's plate as SVG markup, or "" when it has none. */
export function plate(id: string): string {
  const spec = PLATE[id];
  if (!spec) return "";
  const [name, opt] = spec.split(":"), draw = D[name!];
  return draw ? `<svg viewBox="0 0 240 140" aria-hidden="true">${draw(opt)}</svg>` : "";
}
