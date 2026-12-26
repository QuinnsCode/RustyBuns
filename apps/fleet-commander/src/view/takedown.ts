// The takedown's pieces of the HUD: the launch reveal (each side's craft as symbols with counts), their jump drive
// spooling, the warning that a carrier is about to go cornered cat, and the drive and engine bars. Each bar says what
// it is in a few words ("They jump in 4:21"); the longer line is in the tooltip.
import { Cog, Orbit, TriangleAlert, Users, Zap, ZapOff, type IconNode } from "lucide";
import { CRAFT_NAME, type Role } from "../names.ts";
import { boardable, capturing, mix, spooling, type Ship, type World } from "../sim/world.ts";
import { anomalyChips } from "./anomalies.ts";
import { icon as svg, tip } from "./hud.ts";

/** Seconds the reveal stays up from the start of a battle. */
const REVEAL = 8;
const mmss = (t: number) => `${Math.floor(t / 60)}:${String(Math.max(0, t) % 60).padStart(2, "0")}`;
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
    return `<p class="${side}">${(Object.keys(n) as Role[]).filter((r) => n[r]).map((r) => `<span ${tip(`${n[r]} ${CRAFT_NAME[side][r]}`)} data-role="${r}">${svg(roleIcon[r], 30)}<b>${n[r]}</b></span>`).join("")}</p>`;
  }).join(""));
  const s = spooling(w), dying = w.ships.find((o) => !o.dead && o.core?.diesAt);
  let html = "";
  if (s) {
    const c = s.core!, dead = c.drive <= 0, left = Math.ceil(c.spool - c.spooled);
    html += `<span class="spool${dead ? " stopped" : ""}" ${tip(dead ? "Drive dead" : "Jump drive", dead ? `${s.name} can't jump` : w.ground?.exits ? `${s.name} jumps from their lane exit once this fills` : `${s.name} jumps when this fills`)}>${svg(dead ? ZapOff : Orbit)}<em>${dead ? "Their drive is dead" : left > 0 ? "They jump in" : "They run for their lane"}</em>${meter(c.spooled / c.spool, "jmp")}<b class="num">${dead || left <= 0 ? "" : mmss(left)}</b></span>`;
  }
  if (dying) html += `<span class="cornered" ${tip("Cornered", `${dying.name}'s engines are going: she'll launch everything`)}>${svg(TriangleAlert, 20)}<em>All her fighters in</em><b class="num">${Math.ceil(dying.core!.diesAt - w.t)}</b></span>`;
  // The marines aboard: their capture clock, the way the jump bar is shown.
  const cap = capturing(w);
  if (cap) html += `<span class="capture" ${tip("Boarding", `${cap.ship.name} is ours when this fills. Their fighters near her break it.`)}>${svg(Users)}<em>Boarding</em>${meter(cap.done, "cap")}<b class="num">${Math.ceil(cap.left)}s</b></span>`;
  put("jump", html + anomalyChips(w));
}

/** A capital ship's drive and engine bars, under its shield and hull bars. */
export function coreBars(s: Ship) {
  const c = s.core;
  if (!c) return "";
  return `<span class="core${boardable(s) ? " boardable" : ""}"><span ${tip("Jump drive")}>${svg(Zap, 12)}${meter(c.drive / c.driveMax, "dr")}</span><span ${tip("Engines")}>${svg(Cog, 12)}${meter(c.engine / c.engineMax, "en")}</span></span>`;
}
