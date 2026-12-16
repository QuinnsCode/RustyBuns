// The jam room's Room box (#6420, #7385). The setup is the event's, decided when it was made (the Stage Builder's build for the
// studio, speakers and tops, #6053; the room's password), and with no event the desert gathering: nobody picks it at the
// door. Only the owner sees it: the picked studio on a third of the width, then Studio and Speakers as plain text lists
// in their own scroll boxes (a gamepad walks them), what the tops sit on, and who can come in (anyone with the link, or
// with the room's password); a change goes on the sesh, so it reaches everyone in the room. Your own settings (sound,
// controls, look, character, plug in) are the You menu's (../you-menu.ts).
import { SYSTEM_IDS, SYSTEMS, type SystemId } from "@rustybuns/gear";
import { TOPS, type Tops } from "../project.ts";
import type { Studio } from "./door.ts";
import { shot } from "./picker.ts";
import { homeFirst } from "../you.ts";
import { homeStar, homeStudio, withStar } from "../home-star.ts";

export const TOPS_WORDS: Record<Tops, string> = { subs: "The subs", pole: "A pole over the subs", stands: "Their own stands" };
const TOPS_CHIP: Record<Tops, string> = { subs: "tops on the subs", pole: "tops on poles", stands: "tops on stands" };
/** The shortest and longest password the World takes for a room (world.ts setLock). */
export const CODE_MIN = 4, CODE_MAX = 32;
/** One short line per rig, no spec sheet. */
const RIG_LINES: Record<SystemId, string> = {
  "dance-stack": "Punchy, forward, throws far", synergy: "Flat, coherent, very low", sculpted: "Deep floor, sweet open top",
  "tri-amp": "Mid-forward, long-throwing", "line-array": "Very wide and even",
};
/** One short line per studio, no paragraph: the mockup's for the rooms it named, else the first clause of its `about`. */
const STUDIO_LINES: Record<string, string> = {
  "desert-gathering": "Open air under a full moon: a booth on the sand, fire, vans, a crowd",
  "sound-stage": "Late-night TV studio: band riser, host desk, lights overhead",
  "live-room": "Our own room: wood floor, brick wall, tile ceiling",
  "mixing-room": "The big desk, monitors in the wall, an empty room past the glass",
  "console-room": "A big analog desk, racks of gear, monitors, a couch",
  "desk-concert": "A band crammed behind an office desk, shelves all round",
  "orchestra-room": "Huge wooden room, a balcony, a grand piano",
  "scoring-hall": "Tall wood hall for film scores, curtains for the ring",
  basement: "Concrete walls, a rug, a dry drum booth",
  "stone-room": "Stone and brick, a booming kit",
  barn: "Old wooden barn, high rafters, warm",
};
export const studioLine = (s: Pick<Studio, "id" | "about">) => STUDIO_LINES[s.id] ?? s.about.split(/[.:;]/)[0]?.trim() ?? "";

/** The gathering as it stands: the sesh's choices, with what the room shows when the owner hasn't picked yet. */
export interface Setup { studio: string; rig: SystemId | null; tops: Tops; locked: boolean }
export interface SettingsDeps {
  /** May this viewer change the gathering (the owner, or alone in an offline room)? */
  owner(): boolean;
  setup(): Setup;
  studios(): Studio[];
  pickStudio(id: string): void;
  pickRig(id: SystemId): void;
  pickTops(t: Tops): void;
  /** Lock the room with this password, or open it to anyone with the link (""). */
  setPassword(code: string): void;
  onClose(): void;
}

const $ = (id: string) => { const e = document.getElementById(id); if (!e) throw new Error(`#${id} is missing`); return e; };
/** One pick in a list: its name, a line under it, pressed when it's the one picked (You > Look's graphics use it too). */
export function row(name: string, line: string, on: boolean, pick: () => void, font?: string) {
  const b = document.createElement("button");
  b.type = "button"; b.className = "set-row"; b.setAttribute("aria-pressed", String(on));
  const n = document.createElement("b"); n.textContent = name;
  if (font) n.style.fontFamily = `"${font}", sans-serif`;
  b.append(n);
  if (line) { const l = document.createElement("small"); l.textContent = line; b.append(l); }
  b.addEventListener("click", pick);
  return b;
}
function chip(name: string, on: boolean, pick: () => void) {
  const b = document.createElement("button");
  b.type = "button"; b.className = "set-chip"; b.setAttribute("aria-pressed", String(on)); b.textContent = name;
  b.addEventListener("click", pick);
  return b;
}
/** Fill `host` with `kids`, keeping its scroll (a pick redraws the list under the pointer). */
function fill(host: HTMLElement, kids: HTMLElement[]) { const top = host.scrollTop; host.replaceChildren(...kids); host.scrollTop = top; }

/** The Room box over the room (the #settings section in jam.html), the owner's alone: open, close, redraw when the sesh changes. */
export function mountSettings(d: SettingsDeps) {
  const box = $("settings");
  const isOpen = () => !box.hidden;
  function render() {
    if (!isOpen()) return;
    // the owner left, or handed the room on: nothing here is theirs to change now
    if (!d.owner()) { close(); return; }
    room();
  }
  function room() {
    const s = d.setup(), list = d.studios(), here = list.find((x) => x.id === s.studio) ?? list[0];
    if (here) {
      $("set-shot").replaceChildren(shot(here.def));
      $("set-studio-name").textContent = here.name;
      $("set-studio-about").textContent = here.about;
    }
    const outdoor = !!here?.def.outdoor;
    $("set-chip-rig").hidden = !outdoor || !s.rig;
    $("set-chip-rig").textContent = s.rig ? `${SYSTEMS[s.rig].name}, ${TOPS_CHIP[s.tops]}` : "";
    $("set-chip-door").textContent = s.locked ? "Password to come in" : "Anyone with the link";
    // your home studio first, each with its star (#8094)
    fill($("set-studios"), homeFirst(list, homeStudio(), (x) => x.id).map((x) => withStar(row(x.name, studioLine(x), x.id === s.studio, () => d.pickStudio(x.id)), homeStar(x.id, x.name, render))));
    // speakers stand out of doors only: a room indoors has its own
    $("set-speakers").hidden = !outdoor;
    fill($("set-rigs"), SYSTEM_IDS.map((id) => row(SYSTEMS[id].name, RIG_LINES[id], id === s.rig, () => d.pickRig(id))));
    fill($("set-tops"), TOPS.map((t) => chip(TOPS_WORDS[t], t === s.tops, () => d.pickTops(t))));
    $("set-open").setAttribute("aria-pressed", String(!s.locked));
    $("set-lock").setAttribute("aria-pressed", String(s.locked));
    $("set-lock").textContent = s.locked ? "Change password" : "Password";
  }
  function open() { if (!d.owner()) return; box.hidden = false; render(); $("settings-done").focus(); }
  function close() { if (!isOpen()) return; box.hidden = true; d.onClose(); }
  $("settings-done").addEventListener("click", close);
  // who can come in: anyone with the link, or with the room's password (the World's sesh code, world.ts locked)
  const code = $("set-code");
  $("set-open").addEventListener("click", () => { d.setPassword(""); $("set-code-form").hidden = true; render(); });
  $("set-lock").addEventListener("click", () => { $("set-code-form").hidden = false; code.focus(); });
  $("set-code-form").addEventListener("submit", (e) => {
    e.preventDefault();
    const v = code instanceof HTMLInputElement ? code.value.trim() : "";
    if (v.length < CODE_MIN) return;
    d.setPassword(v);
    if (code instanceof HTMLInputElement) code.value = "";
    $("set-code-form").hidden = true;
    render();
  });
  return {
    open, close, isOpen, render,
    /** For the harness: open or not, whether it's this viewer's to change, and the gathering's setup as it stands. */
    state: () => ({ open: isOpen(), owner: d.owner(), setup: d.setup() }),
  };
}
