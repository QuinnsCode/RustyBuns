// #6882: the conductor on the floor and on its card. A conductor is a worker the owner elected to orchestrate (it mostly
// hires and oversees), and nothing but the owner sends it home (live/conductor.ts).
//   card     the 3D office's hint bar, when you look at a worker: "⚡ conductor · oversees …" and J to elect it or stand it
//            down; /lite's worker cards: the same label and a button. Both send `worker.conduct` on the page's own socket,
//            which the office takes from an admin (the owner) only.
//   floor    electric bolts rise from the ground round a conductor's desk, many at once, leaning out like a hedgehog's
//            spines. Flat ribbons in the office's toon look, re-jagged about 12 times a second: one small mesh per
//            conductor, so it is cheap to leave on. None under prefers-reduced-motion.
import {
  BufferAttribute, BufferGeometry, DoubleSide, Group, Mesh, MeshBasicMaterial, Vector3,
  type Object3D, type Scene,
} from "three";
import { arr, check, maybe, num, obj, str, type Of } from "@rustybuns/util/guard";

const Worker = obj({
  id: str(100), name: str(200), kind: maybe(str(20)), deskId: maybe(str(100)), createdBy: maybe(str(200)),
  conductor: maybe(obj({ by: str(64), at: num(0, 1e15) })), pr: maybe(obj({ number: num(1, 1e9) })),
});
type Worker = Of<typeof Worker>;
const Msg = obj({ t: str(100), workers: maybe(arr(Worker, 500, { drop: true })), worker: maybe(Worker), workerId: maybe(str(100)), conductWhy: maybe(str(300)) });

const workers = new Map<string, Worker>();
let sock: WebSocket | undefined;
/** Why this page can't elect or stand down a conductor (the welcome says; #6906), else undefined. */
let why: string | undefined;

function hear(data: unknown) {
  if (typeof data !== "string" || !data.startsWith("{")) return;
  let raw: unknown;
  try { raw = JSON.parse(data); } catch { return; }
  const m = check(Msg, raw);
  if (!m) return;
  if (m.t === "welcome") why = m.conductWhy;
  if ((m.t === "welcome" || m.t === "floor.enter") && m.workers) { workers.clear(); for (const w of m.workers) workers.set(w.id, w); }
  else if (m.t === "worker.update" && m.worker) workers.set(m.worker.id, m.worker);
  else if (m.t === "worker.remove" && m.workerId) workers.delete(m.workerId);
  else return;
  changed();
}

const Native = window.WebSocket;
window.WebSocket = class extends Native {
  constructor(url: string | URL, protocols?: string | string[]) {
    super(url, protocols);
    sock = this;
    this.addEventListener("message", (e) => hear(e.data));
  }
};

/** Elects `w` or stands it down; the office says no to anyone but the owner. */
function toggle(w: Worker) {
  if (why || !sock || sock.readyState !== Native.OPEN) return;
  sock.send(JSON.stringify({ t: "worker.conduct", workerId: w.id, on: !w.conductor }));
}

/** Whom a conductor hired that is still here, with their linked PRs. */
function oversees(c: Worker) {
  return workers.values().filter((w) => w.id !== c.id && w.createdBy === c.name)
    .map((w) => `${w.name}${w.pr ? ` #${w.pr.number}` : ""}`).toArray();
}
const overseesLine = (c: Worker) => { const o = oversees(c); return o.length ? `oversees ${o.join(", ")}` : "oversees nobody yet"; };

// ---- the card -------------------------------------------------------------------------------------------------

/** A span or div with inline style, for the few bits added to the office's own markup. */
function bit<K extends "span" | "div" | "strong" | "small" | "button">(tag: K, css: string, ...kids: (Node | string)[]) {
  const e = document.createElement(tag);
  if (css) e.style.cssText = css;
  e.append(...kids);
  return e;
}
/** The bit this script added, marked with what it shows so a redraw only happens when that changes. */
function mark<E extends HTMLElement>(e: E, k: string) {
  e.classList.add("rb-conduct");
  e.dataset.k = k;
  return e;
}

/** The worker a hint bar or card title names ("🪧 Desk 3 · Byte · Working"). */
function named(text: string): Worker | undefined {
  const parts = new Set(text.split(" · ").map((s) => s.trim()));
  return [...workers.values()].find((w) => w.kind !== "shell" && parts.has(w.name));
}

let hinted: Worker | undefined;
function hintBar(hint: HTMLElement) {
  const title = hint.querySelector(".title")?.textContent ?? "";
  hinted = hint.classList.contains("hidden") ? undefined : named(title);
  const mine = hint.querySelector(".rb-conduct");
  const want = hinted ? `${hinted.id}:${!!hinted.conductor}:${hinted.conductor ? overseesLine(hinted) : ""}` : "";
  if (mine?.getAttribute("data-k") === want) return;
  mine?.remove();
  if (!hinted) return;
  const key = bit("span", "");
  key.className = "key";
  key.append("J");
  hint.append(mark(bit("span", "",
    ...(hinted.conductor ? [bit("span", "font-weight:700;color:#ffd84a", "⚡ conductor"), bit("span", "opacity:.75;font-weight:600;margin:0 8px", overseesLine(hinted))] : []),
    why ? bit("span", "opacity:.75", why) : bit("span", "", key, hinted.conductor ? "Stand down" : "Conductor")), want));
}

addEventListener("keydown", (e: KeyboardEvent) => {
  if (e.key.toLowerCase() !== "j" || e.metaKey || e.ctrlKey || e.altKey || e.repeat) return;
  const t = e.target as HTMLElement | null;
  if (t && (t.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName) || t.closest(".xterm"))) return;
  if (hinted) toggle(hinted);
});

/** /lite: each worker's card gets the label, who it oversees, and the switch. */
function liteCards() {
  for (const li of document.querySelectorAll<HTMLElement>("li.lite-worker")) {
    const w = named(li.querySelector(".lite-name")?.textContent ?? "");
    const mine = li.querySelector(".rb-conduct");
    const want = w ? `${w.id}:${!!w.conductor}:${w.conductor ? overseesLine(w) : ""}` : "";
    if (mine?.getAttribute("data-k") === want) continue;
    mine?.remove();
    if (!w) continue;
    const button = bit("button", "", w.conductor ? "Stand down" : "⚡ Conductor");
    button.type = "button";
    button.className = "btn";
    button.title = why ?? "Only the owner elects a conductor; nothing but the owner sends one home";
    button.disabled = !!why;
    button.addEventListener("click", () => toggle(w));
    // the card is a row: the switch takes a row of its own under it, or it squeezes the card's text to a column
    li.style.flexWrap = "wrap";
    li.append(mark(bit("div", "display:flex;flex:1 0 100%;flex-wrap:wrap;gap:8px;align-items:center;padding:2px 8px 6px",
      ...(w.conductor ? [bit("strong", "color:#c98a00", "⚡ conductor"), bit("small", "", overseesLine(w))] : []), button,
      ...(why ? [bit("small", "opacity:.7", why)] : [])), want));
  }
}

function changed() {
  const hint = document.getElementById("hint");
  if (hint) hintBar(hint);
  liteCards();
}

function watch() {
  new MutationObserver(() => changed()).observe(document.body, { childList: true, subtree: true });
  changed();
}
if (document.body) watch();
else document.addEventListener("DOMContentLoaded", watch, { once: true });

// ---- the floor: bolts from the ground round a conductor's desk --------------------------------------------------

const BOLTS = 18, KINKS = 6, RATE = 1 / 12; // bolts a desk, kinks a bolt, seconds between re-jags
const CORE = new MeshBasicMaterial({ color: "#fff6b0", side: DoubleSide, depthWrite: false });
const GLOW = new MeshBasicMaterial({ color: "#58c8ff", side: DoubleSide, transparent: true, opacity: 0.55, depthWrite: false });

interface Desk { def: { id: string }; group: Object3D }
interface App { office: { group: Group; desks: Map<string, Desk> } }
interface Stage { scene: Scene }

const still = matchMedia("(prefers-reduced-motion: reduce)");
let root: Group | null = null;
const rigs = new Map<string, { group: Group; core: BufferGeometry; glow: BufferGeometry; seed: number }>();
let jaggedAt = 0;

/** Two ribbons a bolt (core, and a wider glow behind it), each kink a quad; 6 floats a vertex pair. */
function ribbon() {
  const g = new BufferGeometry();
  g.setAttribute("position", new BufferAttribute(new Float32Array(BOLTS * KINKS * 6 * 3), 3));
  return g;
}

/** A fresh jag for every bolt round a desk: from the floor, leaning out, some short, some tall, a few dark this frame. */
function jag(core: BufferGeometry, glow: BufferGeometry, seed: number, t: number) {
  let s = (seed ^ Math.floor(t / RATE)) >>> 0;
  const rnd = () => ((s = (Math.imul(s, 1664525) + 1013904223) >>> 0) / 4294967296);
  const c = core.getAttribute("position") as BufferAttribute, g = glow.getAttribute("position") as BufferAttribute;
  const p = new Vector3(), q = new Vector3(), side = new Vector3(), out = new Vector3();
  let i = 0;
  for (let b = 0; b < BOLTS; b++) {
    const a = (b / BOLTS) * Math.PI * 2 + rnd() * 0.25;
    const lit = rnd() > 0.2; // most at once, a few flicker off
    const r = 1.25 + rnd() * 0.35, tall = lit ? 0.55 + rnd() * 0.9 : 0, lean = 0.35 + rnd() * 0.35;
    out.set(Math.cos(a), 0, Math.sin(a));
    side.set(-out.z, 0, out.x);
    p.set(out.x * r, 0.02, out.z * r);
    for (let k = 0; k < KINKS; k++) {
      const f = (k + 1) / KINKS;
      q.copy(out).multiplyScalar(r + lean * tall * f).addScaledVector(side, (rnd() - 0.5) * 0.22);
      q.y = 0.02 + tall * f;
      const w = 0.035 * (1 - f * 0.7);
      for (const [attr, width] of [[c, w], [g, w * 3]] as const) {
        attr.setXYZ(i, p.x - side.x * width, p.y, p.z - side.z * width);
        attr.setXYZ(i + 1, p.x + side.x * width, p.y, p.z + side.z * width);
        attr.setXYZ(i + 2, q.x + side.x * width, q.y, q.z + side.z * width);
        attr.setXYZ(i + 3, p.x - side.x * width, p.y, p.z - side.z * width);
        attr.setXYZ(i + 4, q.x + side.x * width, q.y, q.z + side.z * width);
        attr.setXYZ(i + 5, q.x - side.x * width, q.y, q.z - side.z * width);
      }
      i += 6;
      p.copy(q);
    }
  }
  c.needsUpdate = true;
  g.needsUpdate = true;
  core.computeBoundingSphere();
  glow.computeBoundingSphere();
}

const at = new Vector3();
((globalThis as { __rbOfficeTicks?: unknown[] }).__rbOfficeTicks ??= []).push((app: App, stage: Stage, _dt: number, t: number) => {
  if (!root || root.parent !== stage.scene) {
    root = new Group();
    root.name = "rb-conductor-bolts";
    stage.scene.add(root); // beside the office's group, not in it: the crosshair aims through
    rigs.clear();
  }
  const desks = new Map(workers.values().filter((w) => w.conductor && w.deskId).map((w) => [w.deskId!, w]));
  root.visible = !still.matches && app.office.group.visible && !!app.office.group.parent;
  for (const [id, rig] of rigs) if (!desks.has(id) || !app.office.desks.has(id)) { rig.group.removeFromParent(); rig.core.dispose(); rig.glow.dispose(); rigs.delete(id); }
  if (!root.visible) return;
  const due = t - jaggedAt >= RATE;
  if (due) jaggedAt = t;
  for (const id of desks.keys()) {
    const desk = app.office.desks.get(id);
    if (!desk) continue;
    let rig = rigs.get(id);
    if (!rig) {
      const core = ribbon(), glow = ribbon(), group = new Group();
      group.add(new Mesh(glow, GLOW), new Mesh(core, CORE));
      group.renderOrder = 2;
      root.add(group);
      rig = { group, core, glow, seed: [...id].reduce((h, ch) => Math.imul(h ^ ch.charCodeAt(0), 16777619), 2166136261) };
      rigs.set(id, rig);
      jag(core, glow, rig.seed, t);
    }
    desk.group.getWorldPosition(at);
    rig.group.position.set(at.x, at.y, at.z);
    if (due) jag(rig.core, rig.glow, rig.seed, t);
  }
});
