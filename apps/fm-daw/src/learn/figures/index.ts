// Learn's figures: id → a loader for its file, one line each, so lesson workers add figures without touching the same
// lines. A figure file exports `mount`. It loads only when its figure comes on screen (page.ts), so three.js is fetched
// only for a 3D figure that is showing.
export interface FigureOptions {
  /** prefers-reduced-motion: draw one still frame and don't animate on your own. */
  still: boolean;
}
/** Draw into `el`; the returned function stops every loop and frees what it made. */
export type MountFigure = (el: HTMLElement, opts: FigureOptions) => () => void;

export const FIGURES = {
  "electron-zoom": () => import("./electron-zoom.ts"),
  "wire-drift": () => import("./wire-drift.ts"),
  // Explore's toys (#7361): one each, on toy-kit.ts
  "toy-wire": () => import("./toy-wire.ts"),
  "toy-conduct": () => import("./toy-conduct.ts"),
  "toy-silicon": () => import("./toy-silicon.ts"),
  "toy-led": () => import("./toy-led.ts"),
  "toy-squash": () => import("./toy-squash.ts"),
  "toy-buzz": () => import("./toy-buzz.ts"),
  "toy-fill": () => import("./toy-fill.ts"),
  "toy-loud": () => import("./toy-loud.ts"),
  "toy-lamps": () => import("./toy-lamps.ts"),
  "toy-resist": () => import("./toy-resist.ts"),
  "colour-code": () => import("./colour-code.ts"),
  "toy-swing": () => import("./toy-swing.ts"),
  // the making boards track (#7423), each on the real Q Dist board but toy-melt
  "toy-nets": () => import("./toy-nets.ts"),
  "toy-route": () => import("./toy-route.ts"),
  "toy-layers": () => import("./toy-layers.ts"),
  "toy-films": () => import("./toy-films.ts"),
  "toy-melt": () => import("./toy-melt.ts"),
  "toy-beep": () => import("./toy-beep.ts"),
  // the sound and signals track (#7422)
  "toy-air": () => import("./toy-air.ts"),
  "toy-mic": () => import("./toy-mic.ts"),
  "toy-gain": () => import("./toy-gain.ts"),
  "toy-hum": () => import("./toy-hum.ts"),
  "toy-filter": () => import("./toy-filter.ts"),
  // the Tour (#7509): one riff seen five ways, for "Every dimension"
  "riff-five": () => import("./riff-five.ts"),
  // the Tour (#7509): Q Dist to stomp and hear, and its parts list on the board, for "Build the pedal you played"
  "pedal-play": () => import("./pedal-play.ts"),
  "pedal-parts": () => import("./pedal-parts.ts"),
  "atom-shells": () => import("./atom-shells.ts"),
  "hydrogen-levels": () => import("./hydrogen-levels.ts"),
  "level-splitting": () => import("./level-splitting.ts"),
  "silicon-lattice": () => import("./silicon-lattice.ts"),
  "doped-crystal": () => import("./doped-crystal.ts"),
  "iv-curve": () => import("./iv-curve.ts"),
  "band-diagram": () => import("./band-diagram.ts"),
  "junction-bias": () => import("./junction-bias.ts"),
  "rc-filter": () => import("./rc-filter.ts"),
  "loop-flow": () => import("./loop-flow.ts"),
  "stretch-wire": () => import("./stretch-wire.ts"),
  "divider-pot": () => import("./divider-pot.ts"),
  "db-ladder": () => import("./db-ladder.ts"),
  "rc-charge": () => import("./rc-charge.ts"),
  "coil-resonance": () => import("./coil-resonance.ts"),
  "ground-loop": () => import("./ground-loop.ts"),
  "net-morph": () => import("./net-morph.ts"),
  "route-flow": () => import("./route-flow.ts"),
  "return-path": () => import("./return-path.ts"),
  "gerber-draw": () => import("./gerber-draw.ts"),
  "layer-stack": () => import("./layer-stack.ts"),
  "bjt-flow": () => import("./bjt-flow.ts"),
  "fet-channel": () => import("./fet-channel.ts"),
  "tube-emission": () => import("./tube-emission.ts"),
  "clip-compare": () => import("./clip-compare.ts"),
  "junction-form": () => import("./junction-form.ts"),
  "diode-clip": () => import("./diode-clip.ts"),
  avalanche: () => import("./avalanche.ts"),
  "power-classes": () => import("./power-classes.ts"),
  "heat-chain": () => import("./heat-chain.ts"),
  "tube-push-pull": () => import("./tube-push-pull.ts"),
  "speaker-impedance": () => import("./speaker-impedance.ts"),
  "stack-wiring": () => import("./stack-wiring.ts"),
  // the Tour (#7509): the stack you wired, on a stage, heard from where you stand, for "Stack it"
  "stack-stage": () => import("./stack-stage.ts"),
  // the Tour (#7509): a robot drummer (the desk's drum machine), a friend on bass and your pads, for "Wait, is that your robot?"
  "bot-jam": () => import("./bot-jam.ts"),
  // the Tour (#7509): every door you can walk into, and the Green Room's column on two screens, for "One account, every room."
  // the Tour (#7509): four friends from four places on the jam room's shared clock, for "Practice room"
  // the Tour (#7509): one song in a bedroom, the live room, the sound stage and a festival field, for "Bedroom to the big stage"
  "room-map": () => import("./room-map.ts"),
  "green-column": () => import("./green-column.ts"),
  "jam-clock": () => import("./jam-clock.ts"),
  "room-hear": () => import("./room-hear.ts"),
  // the Tour (#7509): the repo's real history, an agents' floor, a PR going green and the engine, for "Built by a room full of agents"
  "agent-floor": () => import("./agent-floor.ts"),
  "opamp-seesaw": () => import("./opamp-seesaw.ts"),
  // the chip catalog (#7685): one op-amp stage on 9 V and on a doubled 18 V rail
  headroom: () => import("./headroom.ts"),
  "buffer-load": () => import("./buffer-load.ts"),
  "tone-bend": () => import("./tone-bend.ts"),
  "clip-hard-soft": () => import("./clip-hard-soft.ts"),
  // the Tour (#7509): a riff through a real Q Amp head, for "Why it sounds like that"
  "amp-hear": () => import("./amp-hear.ts"),
  // the Tour (#7509): two decks and a mixer on QDJs' own parts, for "Decks"
  "deck-mix": () => import("./deck-mix.ts"),
  // the Tour (#7509): an electron at a wall, each one through a click, for "Quantum, honestly."
  "tunnel-hear": () => import("./tunnel-hear.ts"),
  // the Tour (#7509): one zoomable map from the electron to the crowd, every Tour page and lesson at its stop, for "The whole chain on one page"
  "chain-map": () => import("./chain-map.ts"),
  "pedal-flow": () => import("./pedal-flow.ts"),
  "solder-joint": () => import("./solder-joint.ts"),
  "board-probe": () => import("./board-probe.ts"),
  "mcu-inside": () => import("./mcu-inside.ts"),
  "sample-steps": () => import("./sample-steps.ts"),
  // the Tour (#7509): the riff turned into numbers and back, for "What is a sound?"
  "sample-hear": () => import("./sample-hear.ts"),
  "key-to-note": () => import("./key-to-note.ts"),
  "midi-wire": () => import("./midi-wire.ts"),
  // Sound and mixing (#8185): the desk's demo song in four parts, on mix-bench.ts
  "mix-faders": () => import("./mix-faders.ts"),
  "mix-headroom": () => import("./mix-headroom.ts"),
  "mix-pan": () => import("./mix-pan.ts"),
  "mix-ear": () => import("./mix-ear.ts"),
  "mix-cut": () => import("./mix-cut.ts"),
  "mix-shape": () => import("./mix-shape.ts"),
  "mix-comp": () => import("./mix-comp.ts"),
  "mix-comp-two": () => import("./mix-comp-two.ts"),
  "mix-room": () => import("./mix-room.ts"),
  "mix-delay": () => import("./mix-delay.ts"),
  "mix-bus": () => import("./mix-bus.ts"),
  "mix-small": () => import("./mix-small.ts"),
} satisfies Record<string, () => Promise<{ mount: MountFigure }>>;

export type FigureId = keyof typeof FIGURES;
