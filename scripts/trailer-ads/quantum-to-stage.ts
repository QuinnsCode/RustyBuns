// "Quantum to stage", the relay's main ad (#7509): from an electron's cloud, up through the atom, the silicon crystal, a
// PN junction, a transistor and an op-amp, to a clipping pedal, the amp, and a band in the jam room. Each rung is the
// moving picture at the top of one of Learn's How it works lessons (learn.html?lesson=<id>), filling the frame.
import { BAND, calmThenBurst, noHud, studioTake, type Ad, type Step, type Take } from "../trailer-plans.ts";

/** A lesson's opening figure (it plays by itself), blown up to fill the window, the page's words hidden. */
const lesson = (id: string, secs = 10): Take => ({ name: id, path: `/learn.html?lesson=${id}`, wait: 6000, secs,
  css: `body{overflow:hidden!important}.lc-wonder .lc-big{position:fixed!important;inset:0!important;width:100vw!important;height:100vh!important;max-width:none!important;margin:0!important;border-radius:0!important;z-index:2147483000}` });

export const ad: Ad = {
  for: "fm-daw",
  takes: [
    lesson("electron", 22),
    lesson("atoms"), lesson("silicon"), lesson("pn-junction"), lesson("bjt"), lesson("op-amp"),
    lesson("clipping"), lesson("pedal-floor"),
    { name: "amp", path: "/amp.html", wait: 7000, secs: 14, setup: [{ js: `[...document.querySelectorAll("button")].find((e) => e.textContent.trim().toLowerCase().startsWith("plug in"))?.click()`, after: 1500 }, { js: "await qamp.stage?.(true)", after: 3000 }], steps: [{ at: 1, js: "qamp.pedal?.('q-drive')" }, { at: 6, js: "qamp.board?.(true)" }, { at: 11, js: "qamp.board?.(false)" }] },
    studioTake("basement", 12),
    // The live room, standing still: the band in front of you, the view drifting slowly across them while they play.
    { name: "band", path: "/jam.html?room=trailer&studio=live-room", wait: 7000, secs: 10, css: noHud(), setup: [{ js: "await qjam.start?.()", after: 6000 }, { js: BAND, after: 1200 }, { js: "qjam.cam(); qjam.look(-1.2, -0.12)", after: 300 }], steps: [
      ...Array.from({ length: 30 }, (_, i): Step => ({ at: i * 0.33, js: `qjam.look(${(-1.2 + i * 0.02).toFixed(2)}, -0.12)` })),
      ...Array.from({ length: 38 }, (_, i): Step => ({ at: 0.3 + i * 0.25, js: "__band.play()" })),
    ] },
  ],
  // Times are read off the takes' contact sheets. The electron zoom loops: the pedal at 12 s, its board 15, a diode 18,
  // the crystal 21 (and 3), one atom 6, the electron's cloud 10. Down the zoom first, then back up the lessons.
  reel: { title: "Quantum to stage", crf: 29, cuts: [
    { card: "From an electron to the stage", kicker: "Qollab Studio", len: 1.8 },
    ...calmThenBurst([
      { take: "electron", at: 12.2, len: 1.6, say: "Start with a pedal" },
      { take: "electron", at: 15.3, len: 1.4, say: "Its circuit board" },
      { take: "electron", at: 18.2, len: 1.4, say: "One diode" },
      { take: "electron", at: 3.2, len: 1.4, say: "Its silicon" },
      { take: "electron", at: 6.5, len: 1.4, say: "One atom" },
    ], [
      { take: "electron", at: 10, len: 1.8, say: "One electron", sub: "a billion times smaller" },
    ]),
    { card: "Now build it back up", len: 1.2 },
    { take: "atoms", at: 2, len: 1.3, fx: ["punch"], say: "The atom", sub: "14 electrons, 4 to share" },
    { take: "silicon", at: 3, len: 1.3, fx: ["push"], say: "The crystal" },
    { take: "pn-junction", at: 2, len: 1.3, fx: ["punch"], say: "A PN junction" },
    { take: "bjt", at: 3, len: 1.3, fx: ["push"], say: "A transistor" },
    { take: "op-amp", at: 2, len: 1.3, fx: ["punch"], say: "An op-amp" },
    { take: "clipping", at: 3, len: 1.3, fx: ["push"], say: "Clip the wave" },
    { take: "pedal-floor", at: 2, len: 1.6, fx: ["punch"], say: "A drive pedal", sub: "gain, clip, tone, level" },
    { take: "amp", at: 4, len: 1.6, fx: ["punch", "flash"], say: "Into the amp" },
    { take: "basement", at: 7, len: 2, fx: ["push"], say: "Into the band" },
    { take: "band", at: 7.4, len: 2.2, fx: ["push"], say: "Play it together", sub: "in a room you walk into" },
    { card: "Qollab Studio", kicker: "Quantum to stage", line: "Learn how it works. Then play it.", end: true, len: 2.4 },
  ] },
};
