// The rack's commands: one list, for Cmd+K and for an agent's WebMCP tools. Each does what a control on the rack does.
import { check, num, obj, opt, str, bool } from "@rustybuns/util/guard";
import type { Command, InputSchema } from "@rustybuns/util/commands";
import type { RackHost } from "./host.ts";
import type { RackView } from "./view.ts";

const Pedal = obj({ pedal: str(20) });
const Bypass = obj({ pedal: str(20), on: opt(bool()) });
const Move = obj({ pedal: str(20), to: num(0, 31) });
const Turn = obj({ pedal: str(20), knob: str(20), value: num(0, 10) });
const Name = obj({ name: str(40) });

const text = { type: "string" };
const input = (properties: InputSchema["properties"], required: string[]): InputSchema => ({ type: "object", properties, required, additionalProperties: false });
const PEDAL = { type: "string", description: "A tile's id: drive, fuzz, dist, phase, vibe, trem, wah, autowah, comp, octave, germ, boost, ring, sustain, grit, echo, bench, bbd, tape or spring" };

export function rackCommands(host: RackHost, view: RackView): Command[] {
  /** The rack after a change, or why there was none. */
  const after = (did: boolean, why: string) => {
    if (!did) return { ok: false, why };
    const s = host.state();
    return { ok: true, preset: s.preset, chain: s.tiles.map((t) => ({ id: t.id, on: t.on })) };
  };
  const list: Omit<Command, "group">[] = [
    { name: "rack_open", title: "Open the pedal rack", description: "The pedalboard as flat faces: guitar in, pedals in chain order, amp, cab, out.", execute: () => { view.open(); return after(true, ""); } },
    { name: "rack_state", title: "What is on the pedal rack", description: "The tiles in chain order with their knobs, the pedals not on it, the amp, the presets and the sound source.", annotations: { readOnlyHint: true }, palette: false, execute: () => host.state() },
    { name: "rack_add", title: "Add a pedal", description: "Put a pedal on the rack, switched on.", ask: "Pedal (drive, fuzz, tape, spring...)", inputSchema: input({ pedal: PEDAL }, ["pedal"]),
      execute: (a) => after(host.add(check(Pedal, a)?.pedal ?? ""), "That pedal is on the rack already, or there is no such one") },
    { name: "rack_remove", title: "Take a pedal off the rack", description: "Switch a pedal off and take it off the rack.", ask: "Pedal", inputSchema: input({ pedal: PEDAL }, ["pedal"]),
      execute: (a) => after(host.remove(check(Pedal, a)?.pedal ?? ""), "That pedal isn't on the rack") },
    { name: "rack_bypass", title: "Bypass a pedal, or switch it back on", description: "A pedal's footswitch. `on` left out flips it.", ask: "Pedal", inputSchema: input({ pedal: PEDAL, on: { type: "boolean" } }, ["pedal"]),
      execute: (a) => { const x = check(Bypass, a); return after(!!x && host.toggle(x.pedal, x.on), "No such pedal"); } },
    { name: "rack_move", title: "Move a pedal along the chain", description: "Move a tile to place `to` on the rack, 0 being next to the guitar. After the amp is in its effects loop.", inputSchema: input({ pedal: PEDAL, to: { type: "number" } }, ["pedal", "to"]), palette: false,
      execute: (a) => { const x = check(Move, a); return after(!!x && host.move(x.pedal, x.to), "That tile isn't on the rack"); } },
    { name: "rack_knob", title: "Turn a knob", description: "Set a knob 0 to 10. `pedal` is a tile's id, \"amp\" or \"cab\" (mic, angle); `knob` is its key as rack_state names it.", inputSchema: input({ pedal: text, knob: text, value: { type: "number" } }, ["pedal", "knob", "value"]), palette: false,
      execute: (a) => { const x = check(Turn, a); return after(!!x && host.knob(x.pedal, x.knob, x.value), "No such knob"); } },
    { name: "rack_next_preset", title: "Next board preset", description: "Load the next saved board.", keys: "]", execute: () => { host.step(1); return after(true, ""); } },
    { name: "rack_prev_preset", title: "Previous board preset", description: "Load the previous saved board.", keys: "[", execute: () => { host.step(-1); return after(true, ""); } },
    { name: "rack_load_preset", title: "Load a board preset", description: "Load a board by name: Clean, Crunch, Lead, Ambient or one you saved.", ask: "Preset name", inputSchema: input({ name: text }, ["name"]),
      execute: (a) => after(host.load(check(Name, a)?.name ?? ""), "No board of that name") },
    { name: "rack_save_preset", title: "Save this board", description: "Save the board as it stands under a name of your own (replacing yours of that name).", ask: "Name", inputSchema: input({ name: text }, ["name"]),
      execute: (a) => after(host.save(check(Name, a)?.name ?? ""), "Give it a name that isn't a ready-made board's") },
  ];
  return list.map((c) => ({ group: "Pedal rack", ...c }));
}
