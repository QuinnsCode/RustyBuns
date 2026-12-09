// What the rack does to Q Amp's board: every change goes through the page's own footswitch, grip and knobs
// (../amp/main.ts), so the rack, the flat board and the 3D one are one board. The page hands over what it keeps.
import { AMPS, PEDALS, turnKey, type AmpDef, type Knobs } from "../circuit/amps.ts";
import { freshLoop, type Loop } from "../amp/loop-state.ts";
import { AMP_SLOT, isMachine, MACHINES, tidyOrder, type MachineId } from "../amp/pedalboard.ts";
import { allPresets, dropPreset, isFactory, savePreset, stepName, type RackPreset } from "./presets.ts";

/** The parts of Q Amp's state that are the board's sound. */
export interface BoardState {
  amp: string;
  knobs: Record<string, Knobs>;
  pedal: string | null;
  drive: Record<string, number>;
  loop?: Loop;
  order: string[];
  lit: string[];
  racked: string[];
  preset: string;
  micAt: number;
  micAngle: number;
  level: number;
  source: "riff" | "guitar";
}

/** The page's side of it. */
export interface RackPage {
  state: BoardState;
  /** A pedal's or the bench's footswitch. */
  footswitch(id: string, on: boolean): void;
  /** A tile to place `to` on the whole board. */
  move(id: string, to: number): void;
  /** The page's own controls take up the state's values, and the audio thread gets them. */
  redraw(): void;
  /** `redraw`, with the cables run again in the state's order. */
  relay(): void;
  setAmp(id: string): void;
  setSource(src: "riff" | "guitar", device?: string): Promise<void>;
  setLevel(db: number): void;
  start(): Promise<void>;
  started(): boolean;
  devices(): { id: string; label: string; on: boolean }[];
  /** The bench's board by name, or null while it holds none that plays. */
  bench(): string | null;
  /** The input's and the output's peaks now, 0 to 1. */
  meters(): { in: number; out: number };
}

export interface RackKnob { key: string; label: string; value: number; dflt: number }
export interface RackTile { id: string; name: string; on: boolean; inLoop: boolean; knobs: RackKnob[]; mode?: string }

const MACHINE_NAMES: Record<MachineId, string> = { bbd: "Q Bucket", tape: "Q Tape", spring: "Q Spring" };
const MACHINE_BLURBS: Record<MachineId, string> = { bbd: "Chorus, flanger or a dark delay.", tape: "Tape echo with wow and flutter.", spring: "A spring reverb tank." };
const MACHINE_KNOBS: Record<MachineId, [key: string, label: string, dflt: number][]> = {
  bbd: [["rate", "Rate", 3], ["depth", "Depth", 5]],
  tape: [["time", "Time", 4], ["repeats", "Repeats", 4], ["mix", "Mix", 4]],
  spring: [["dwell", "Dwell", 5], ["mix", "Mix", 4]],
};
export const AMP_KNOBS: [key: keyof Knobs, label: string][] = [["gain", "Gain"], ["bass", "Bass"], ["mid", "Middle"], ["treble", "Treble"], ["master", "Master"], ["noise", "Noise"], ["rate", "Rate"], ["depth", "Depth"]];

export type RackHost = ReturnType<typeof rackHost>;

/** What the page does besides keeping a board in this browser: signed in, it goes on your Profile too (#6741). */
export interface RackKeeps { saved(p: RackPreset): void; forgot(name: string): void }

export function rackHost(page: RackPage, keeps?: RackKeeps) {
  const S = page.state;
  const ampDef = (): AmpDef => AMPS.find((a) => a.id === S.amp) ?? AMPS[0];
  const loop = () => (S.loop ??= freshLoop());
  const nameOf = (id: string): string | null => {
    if (id === AMP_SLOT) return ampDef().name;
    if (isMachine(id)) return MACHINE_NAMES[id];
    if (id === "bench") return page.bench();
    return PEDALS.find((p) => p.id === id)?.name ?? null;
  };
  const isOn = (id: string) => (isMachine(id) ? loop()[id].on === 1 : S.lit.includes(id));
  const onRack = (id: string) => id === AMP_SLOT || S.racked.includes(id) || isOn(id);
  /** The rack's tiles, in chain order, the amp one of them. */
  const rackIds = () => S.order.filter(onRack);

  /** A machine's knob, read or (given `v`) turned. */
  function machineKnob(id: MachineId, key: string, v?: number): number | null {
    const l = loop();
    if (id === "bbd" && (key === "rate" || key === "depth")) return (l.bbd[key] = v ?? l.bbd[key]);
    if (id === "tape" && (key === "time" || key === "repeats" || key === "mix")) return (l.tape[key] = v ?? l.tape[key]);
    if (id === "spring" && (key === "dwell" || key === "mix")) return (l.spring[key] = v ?? l.spring[key]);
    return null;
  }
  function knobsOf(id: string): RackKnob[] {
    if (id === AMP_SLOT) {
      const amp = ampDef(), k = S.knobs[amp.id] ?? amp.knobs;
      return AMP_KNOBS.filter(([key]) => amp.trem || (key !== "rate" && key !== "depth")).map(([key, label]) => ({ key, label, value: k[key], dflt: amp.knobs[key] }));
    }
    if (isMachine(id)) return MACHINE_KNOBS[id].map(([key, label, dflt]) => ({ key, label, value: machineKnob(id, key) ?? dflt, dflt }));
    const def = PEDALS.find((p) => p.id === id);
    if (!def) return [];
    // its other knobs (Q Boost's Tilt...) beside the first, in the page's knob map under `turnKey`
    const more = (def.more ?? []).map((k) => ({ key: k.key, label: k.name, value: S.drive[turnKey(id, k.key)] ?? k.dflt, dflt: k.dflt }));
    return [{ key: "drive", label: def.knob ?? "Drive", value: S.drive[id] ?? 5, dflt: 5 }, ...more];
  }
  const cab = (): RackKnob[] => [{ key: "mic", label: "Mic", value: S.micAt, dflt: 3 }, { key: "angle", label: "Angle", value: S.micAngle, dflt: 0 }];

  /** A tile's footswitch (`on` left out: the other way). False for a tile that isn't one, or a bench with no board. */
  function toggle(id: string, on = !isOn(id)): boolean {
    if (id === AMP_SLOT || !nameOf(id)) return false;
    if (!S.racked.includes(id)) S.racked.push(id);
    if (isMachine(id)) { loop()[id].on = on ? 1 : 0; page.redraw(); } else page.footswitch(id, on);
    return isOn(id) === on;
  }
  function remove(id: string): boolean {
    if (id === AMP_SLOT || !onRack(id)) return false;
    S.racked = S.racked.filter((x) => x !== id);
    if (isMachine(id)) loop()[id].on = 0; else if (S.lit.includes(id)) page.footswitch(id, false);
    page.redraw();
    return true;
  }
  /** The tile to place `to` on the rack (0 is first, next to the guitar). */
  function move(id: string, to: number): boolean {
    const ids = rackIds();
    const there = ids[Math.max(0, Math.min(ids.length - 1, Math.round(to)))];
    if (!ids.includes(id) || there === undefined) return false;
    if (there !== id) page.move(id, S.order.indexOf(there));
    return true;
  }
  /** Turn `key` on a tile (or "cab") to `v`, 0 to 10. */
  function knob(id: string, key: string, v: number): boolean {
    const at = Math.round(Math.max(0, Math.min(10, v)) * 100) / 100;
    if (!Number.isFinite(at)) return false;
    if (id === "cab") {
      if (key === "mic") S.micAt = at; else if (key === "angle") S.micAngle = at; else return false;
    } else if (!knobsOf(id).some((k) => k.key === key)) return false;
    else if (id === AMP_SLOT) {
      const k = AMP_KNOBS.find(([name]) => name === key);
      if (k) (S.knobs[S.amp] ??= { ...ampDef().knobs })[k[0]] = at;
    } else if (isMachine(id)) machineKnob(id, key, at);
    else S.drive[key === "drive" ? id : turnKey(id, key)] = at;
    page.redraw();
    return true;
  }
  /** The chorus box's next mode. */
  function mode(): void {
    const modes = ["chorus", "flanger", "delay"] as const;
    loop().bbd.mode = modes[(modes.indexOf(loop().bbd.mode) + 1) % modes.length] ?? "chorus";
    page.redraw();
  }

  /** The board as it stands, under `name`. */
  const snapshot = (name: string): RackPreset => ({
    name, amp: S.amp, knobs: { ...(S.knobs[S.amp] ?? ampDef().knobs) }, order: [...S.order], lit: [...S.lit], racked: rackIds().filter((id) => id !== AMP_SLOT),
    drive: Object.fromEntries(S.lit.concat(S.racked).flatMap((id) => [id, ...(PEDALS.find((p) => p.id === id)?.more ?? []).map((k) => turnKey(id, k.key))])
      .flatMap((key) => (S.drive[key] === undefined ? [] : [[key, S.drive[key]]]))), loop: structuredClone(loop()),
  });
  function load(name: string): boolean {
    const p = allPresets().find((x) => x.name.toLowerCase() === name.trim().toLowerCase());
    return p ? apply(p) : false;
  }
  /** Take up a board, from here or from your Profile. */
  function apply(p: RackPreset): boolean {
    S.knobs[p.amp] = { ...p.knobs };
    Object.assign(S.drive, p.drive);
    S.loop = structuredClone(p.loop);
    S.lit = [...p.lit];
    S.racked = [...p.racked];
    S.pedal = S.lit[S.lit.length - 1] ?? null;
    S.order = tidyOrder(p.order);
    S.preset = p.name;
    page.setAmp(p.amp);
    page.relay();
    return true;
  }
  function step(by: 1 | -1): string {
    load(stepName(allPresets().map((p) => p.name), S.preset, by));
    return S.preset;
  }
  function save(name: string): boolean {
    const as = name.trim().slice(0, 40);
    const board = snapshot(as);
    if (!savePreset(board)) return false;
    keeps?.saved(board);
    S.preset = as;
    page.redraw();
    return true;
  }
  function forget(name: string): boolean {
    if (!dropPreset(name)) return false;
    keeps?.forgot(name);
    if (S.preset === name) S.preset = "";
    page.redraw();
    return true;
  }

  const state = () => {
    const ids = rackIds(), amp = ids.indexOf(AMP_SLOT);
    return {
      tiles: ids.map((id, i): RackTile => ({ id, name: nameOf(id) ?? "Bench", on: id === AMP_SLOT || isOn(id), inLoop: i > amp, knobs: knobsOf(id), mode: id === "bbd" ? loop().bbd.mode : undefined })),
      spare: [...PEDALS.map((p) => p.id), ...MACHINES, "bench"].filter((id) => !onRack(id)).flatMap((id) => {
        const name = nameOf(id);
        return name ? [{ id, name, blurb: isMachine(id) ? MACHINE_BLURBS[id] : PEDALS.find((p) => p.id === id)?.blurb.split(/(?<=\.) /)[0] ?? "" }] : [];
      }),
      amp: S.amp, amps: AMPS.map((a) => ({ id: a.id, name: a.name })), cab: cab(),
      preset: S.preset, presets: allPresets().map((p) => ({ name: p.name, own: !isFactory(p.name) })),
      started: page.started(), source: S.source, devices: page.devices(), level: S.level,
    };
  };

  return {
    state, toggle, add: (id: string) => !onRack(id) && toggle(id, true), remove, move, knob, mode, load, apply, step, save, forget,
    setAmp: page.setAmp, setSource: page.setSource, setLevel: page.setLevel, start: page.start, meters: page.meters,
  };
}
