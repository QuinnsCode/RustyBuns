// The takedown's pieces of the HUD: the launch reveal (each side's craft as symbols with counts), their jump drive
// spooling, the warning that a carrier is about to go cornered cat, and the drive and engine bars. Symbols and numbers,
// words only in the tooltips.
import { createElement, Cog, Orbit, TriangleAlert, Zap, ZapOff, type IconNode } from "lucide";
import { esc } from "@rustybuns/util";
import { CRAFT_NAME, type Role } from "../names.ts";
import { boardable, mix, spooling, type Ship, type World } from "../sim/world.ts";

/** Seconds the reveal stays up from the start of a battle. */
const REVEAL = 8;
const svg = (n: IconNode, size = 18) => { const e = createElement(n); e.setAttribute("width", String(size)); e.setAttribute("height", String(size)); return e.outerHTML; };
const pct = (v: number) => `${Math.round(Math.max(0, Math.min(1, v)) * 100)}%`;
const meter = (v: number, cls: string) => `<span class="meter ${cls}"><i style="width:${pct(v)}"></i></span>`;
const put = (id: string, html: string) => {
  const el = document.getElementById(id)!;
  el.hidden = !html;
  if (el.innerHTML !== html) el.innerHTML = html;
};

export function drawTakedown(w: World, roleIcon: Record<Role, IconNode>) {
  // In the fog you don't get to see what they field.
  put("reveal", w.field || w.t >= REVEAL ? "" : (["navy", "rim"] as const).map((side) => {
    const n = mix(w, side);
    return `<p class="${side}">${(Object.keys(n) as Role[]).filter((r) => n[r]).map((r) => `<span title="${esc(`${n[r]} ${CRAFT_NAME[side][r]}`)}" data-role="${r}">${svg(roleIcon[r], 30)}<b>${n[r]}</b></span>`).join("")}</p>`;
  }).join(""));
  const s = spooling(w), dying = w.ships.find((o) => !o.dead && o.core?.diesAt);
  let html = "";
  if (s) {
    const c = s.core!, dead = c.drive <= 0, left = Math.ceil(c.spool - c.spooled);
    html += `<span class="spool${dead ? " stopped" : ""}" title="${esc(dead ? `${s.name}'s drive is dead: she can't jump` : `${s.name} jumps when this fills`)}">${svg(dead ? ZapOff : Orbit)}${meter(c.spooled / c.spool, "jmp")}<b class="num">${dead ? "" : `${left}s`}</b></span>`;
  }
  if (dying) html += `<span class="cornered" title="${esc(`${dying.name}'s engines are going: she'll launch everything`)}">${svg(TriangleAlert, 20)}<b class="num">${Math.ceil(dying.core!.diesAt - w.t)}</b></span>`;
  put("jump", html);
}

/** A capital ship's drive and engine bars, under its shield and hull bars. */
export function coreBars(s: Ship) {
  const c = s.core;
  if (!c) return "";
  return `<span class="core${boardable(s) ? " boardable" : ""}"><span title="Jump drive">${svg(Zap, 12)}${meter(c.drive / c.driveMax, "dr")}</span><span title="Engines">${svg(Cog, 12)}${meter(c.engine / c.engineMax, "en")}</span></span>`;
}
