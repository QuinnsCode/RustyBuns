// The decks' remote (/surface.html?room=<sesh>, #7465): a phone or tablet in the room as a control surface for the
// booth's decks. The model is src/dj/remote-surface.ts; this draws the deck's controls with the decks' own face and
// Edit layout (surface-face.ts, kept in this browser), and sends each press over the room socket to the deck's player.
// It makes no sound: the deck plays where it was loaded, and the World turns a press away from anyone who may not play.
import "../brand.css";
import "./surface.css";
import { eqosys } from "@rustybuns/util/eqosys";
import { APP, EQOSYS, SIGN_IN_FROM } from "../account.ts";
import { connect, type NetStatus } from "../ui/net.ts";
import { localMe, myKey } from "../ui/me.ts";
import type { GrantServer } from "../grants.ts";
import { keepScheme } from "../scheme-client.ts";
import { mountShell } from "../shell.ts";
import { mountWay } from "../way.ts";
import { rights } from "./remote.ts";
import { Booth, waveFrom, type Press } from "../dj/booth.ts";
import { button, el, svg } from "../dj/dom.ts";
import { keepLayout, mountSurface } from "../dj/surface-face.ts";
import { DECK, signalName, type SignalId } from "../dj/surface.ts";
import { cuePlay } from "../dj/cue-play.ts";
import { DEFAULT_REMOTE_LAYOUT, pressFor, pressTo, readouts, REMOTE_PRESSES, REMOTE_SIGNALS } from "../dj/remote-surface.ts";

const $ = (id: string) => { const e = document.getElementById(id); if (!e) throw new Error(`#${id} is missing`); return e; };
const eq = eqosys({ app: APP, url: EQOSYS, from: SIGN_IN_FROM, prefix: "qollab-studio" });
void eq.finishSignIn().then((back) => { if (back?.login) location.reload(); });
await eq.ready;
const token = () => { const l = eq.login(); return l && eq.fresh(l, 5_000) ? l.token : null; };
keepScheme({ token });
const shell = mountShell({ slim: true, search: "Search the deck remote", account: false });
mountWay("surface", { into: ".qs-name" });
shell.slot("name").append($("net"));
eq.accountChip(shell.slot("account"), { onSignIn: () => location.reload(), onSignOut: () => location.reload() });
const name = eq.login()?.name || localMe().name || "Someone";

let status: NetStatus = { state: "connecting", peers: 0 };
let grants: GrantServer | null = null;
let me: string | null = null;
let side: 0 | 1 = 0;
const booth = new Booth();
const may = () => rights(grants, status.floor?.state ?? null, me).play;

// ---- the deck's controls, one a signal, in the decks' own face
const ICON = {
  play: svg('<polygon points="6 3 20 12 6 21 6 3"/>', 40),
  pause: svg('<rect x="14" y="4" width="4" height="16" rx="1"/><rect x="6" y="4" width="4" height="16" rx="1"/>', 40),
  back: svg('<path d="m11 17-5-5 5-5"/><path d="m18 17-5-5 5-5"/>', 28),
  fwd: svg('<path d="m6 17 5-5-5-5"/><path d="m13 17 5-5-5-5"/>', 28),
};
const label: Partial<Record<SignalId, string>> = { play: ICON.play, cue: "CUE", sync: "SYNC", "jump-back": ICON.back, "jump-forward": ICON.fwd, "hot-cue-1": "1", "hot-cue-2": "2", "hot-cue-3": "3", "hot-cue-4": "4" };
const nameEl = el("div", { class: "dj-name" }), bpmKeyEl = el("div", { class: "dj-info" }), timesEl = el("div", { class: "dj-info dj-times" });
const wave = el("canvas", { class: "sf-wave", width: "460", height: "52", role: "slider", "aria-label": "The whole track: tap to jump there (stopped)" });
const controls = new Map<SignalId, HTMLElement>([["track-name", nameEl], ["bpm-key", bpmKeyEl], ["times", timesEl], ["overview", wave]]);
const pads = new Map<SignalId, HTMLButtonElement>();
/** Send a press to whoever plays the chosen deck; false when nobody does or you may not. */
function press(p: Press, x?: number): boolean {
  const msg = pressTo(booth.sides[side], side, p, x);
  if (!msg || !may() || surface.editing()) return false;
  net.live(msg);
  return true;
}
for (const id of REMOTE_SIGNALS) {
  if (!(id in REMOTE_PRESSES) && id !== "cue") continue;
  const b = button(label[id] ?? signalName(id), signalName(id), `sf-pad sf-${id}`);
  pads.set(id, b);
  controls.set(id, b);
  if (id === "cue" || id === "play") continue; // the pair is cuePlay's, below
  // a press goes as the finger lands, not on the click after it
  b.addEventListener("pointerdown", (e) => { const p = pressFor(id); if (p && press(p)) { e.preventDefault(); b.classList.add("down"); } });
  const up = () => b.classList.remove("down");
  // a key (Enter, Space) clicks with no pointer
  b.addEventListener("click", (e) => { if (e.detail !== 0) return; const p = pressFor(id); if (p) press(p); });
  b.addEventListener("pointerup", up); b.addEventListener("pointercancel", up); b.addEventListener("pointerleave", up);
}
cuePlay(pads.get("cue")!, pads.get("play")!, press);
wave.addEventListener("click", (e) => { const r = wave.getBoundingClientRect(); press("seek", Math.min(1, Math.max(0, (e.clientX - r.left) / r.width))); });

const keeper = keepLayout(DECK, { key: "qdj.remote-layout", fallback: DEFAULT_REMOTE_LAYOUT });
const box = $("deck");
const surface = mountSurface({ box, what: "the remote's controls", controls, keeper });
box.append(surface.bar, surface.stage);

// ---- which deck
const pick = $("pick");
const deckB = ([0, 1] as const).map((s) => {
  const b = button(`Deck ${s ? "B" : "A"}`, `Drive deck ${s ? "B" : "A"}`, "sf-side");
  b.addEventListener("click", () => { side = s; draw(); });
  pick.append(b);
  return b;
});

// ---- drawing: the readouts every frame, the rest when something changes
function draw() {
  $("net").title = status.state === "online" ? `Online, ${status.peers} in the room` : status.state === "full" ? "The room turned this remote away" : status.state === "offline" ? "Offline: trying again" : "Connecting";
  $("net").className = `dot ${status.state}`;
  for (const s of [0, 1] as const) { deckB[s]!.classList.toggle("on", s === side); deckB[s]!.setAttribute("aria-pressed", String(s === side)); }
  const ok = may(), there = !!booth.sides[side];
  for (const b of pads.values()) b.disabled = !ok || !there;
  $("why").hidden = ok && there;
  $("why").textContent = !ok ? "Listening only: the host hasn't let you play the decks" : `Nobody has a track on deck ${side ? "B" : "A"} yet: load one on the decks, then drive it from here`;
}
let shown = false;
function frame() {
  const t = booth.sides[side], r = readouts(t, t ? performance.now() - t.got : 0);
  if (nameEl.textContent !== r.name) nameEl.textContent = r.name;
  bpmKeyEl.textContent = r.bpmKey;
  timesEl.textContent = r.times;
  if (r.playing !== shown) { shown = r.playing; pads.get("play")!.innerHTML = r.playing ? ICON.pause : ICON.play; }
  pads.get("play")!.classList.toggle("on", r.playing);
  const g = wave.getContext("2d");
  if (g) {
    const peaks = t ? waveFrom(t.say.wave) : new Float32Array(0), w = wave.width, h = wave.height, css = getComputedStyle(wave);
    g.clearRect(0, 0, w, h);
    g.fillStyle = css.getPropertyValue("--sf-wave").trim() || "#888";
    peaks.forEach((v, i) => { const bh = Math.max(1, v * h); g.fillRect((i / peaks.length) * w, (h - bh) / 2, Math.max(1, w / peaks.length - 1), bh); });
    if (r.len) { g.fillStyle = css.getPropertyValue("--sf-head").trim() || "#fff"; g.fillRect((r.pos / r.len) * w - 1, 0, 2, h); }
  }
  requestAnimationFrame(frame);
}
setInterval(() => { const n = performance.now(); const had = booth.sides.map((s) => !!s); booth.sweep(n); if (booth.sides.some((s, i) => !!s !== had[i])) draw(); }, 1000);

// the socket last: it says how it stands at once, and draw() needs everything above
const net = connect({
  onSnapshot() {},
  onOp() {},
  onLive(from, e) { if (e.t === "deck") { booth.heard(from, e, performance.now(), false); draw(); } },
  onGone(from) { booth.gone(from); draw(); },
  onStatus(s) { status = s; draw(); },
  onChat(m) { if (m.t === "chat") { me = m.you; draw(); } },
  onGrants(m) { grants = m; draw(); },
  onTakeBytes() {},
  hello: () => ({ key: myKey(), name }),
  token,
});
draw();
requestAnimationFrame(frame);

// what a probe or a test reads (bun run probe fm-daw /surface.html?room=<sesh> --js "qsurface.state()")
Object.assign(window, { qsurface: {
  state: () => ({ net: status.state, side, may: may(), decks: booth.sides.map((t) => (t ? { owner: t.owner, name: t.say.name, playing: t.say.playing } : null)), layout: keeper.now(), editing: surface.editing() }),
  side: (s: 0 | 1) => { side = s; draw(); },
  edit: (on: boolean) => surface.edit(on),
} });
