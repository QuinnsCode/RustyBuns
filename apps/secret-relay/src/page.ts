// The page: rotate, watch the Worker pick the new value up from the board, and try the five ways to break it.
// Every card asks the Worker to run the package's real open() on a doctored copy of the live board.
// Probe handle: window.secretRelay.{state, rotate, tryBreak, runAll}.
import { addCommands, buttonCommand } from "@rustybuns/util/commands";
import { getJson } from "@rustybuns/util/http";
import { mountPalette } from "@rustybuns/util/palette";
import { createElement, KeyRound, Newspaper, RotateCw, Server, type IconNode } from "lucide";
import { BreakReply, KINDS, RotateReply, State, type Kind } from "./board.ts";

const ICONS: Record<string, IconNode> = { key: KeyRound, rotate: RotateCw, board: Newspaper, server: Server };
for (const el of document.querySelectorAll<HTMLElement>("[data-icon]")) {
  const icon = ICONS[el.dataset.icon ?? ""];
  if (icon) el.replaceChildren(createElement(icon, { width: 18, height: 18, "aria-hidden": "true" }));
}

const CARDS: Record<Kind, { title: string; how: string }> = {
  replay: { title: "Replay an old note", how: "Serve yesterday's board, one note back." },
  signature: { title: "Fake signature", how: "The right lock, but someone else's signing keys." },
  fork: { title: "Two changes at once", how: "A second note on the head's parent." },
  skipped: { title: "Skip a number", how: "A real signature, numbered two ahead." },
  expired: { title: "Expired note", how: "A real note whose end time has passed." },
};

const $ = (id: string) => document.getElementById(id)!;
const ago = (t: number) => (t ? `checked the board ${Math.max(0, Math.round((Date.now() - t) / 1000))} s ago` : "not checked yet");
let last: State | undefined;
const results: Partial<Record<Kind, BreakReply>> = {};

$("cards").innerHTML = KINDS.map((k) => `
  <article class="card" id="card-${k}">
    <h3>${CARDS[k].title}</h3>
    <p class="muted small">${CARDS[k].how}</p>
    <div class="stamp" aria-live="polite"></div>
    <p class="why small">Not run yet.</p>
    <button id="try-${k}">Try it</button>
  </article>`).join("");

async function refresh(): Promise<State | null> {
  const s = await getJson("/api/state", State);
  if (!s) { $("worker-checked").textContent = "the Worker did not answer"; return null; }
  last = s;
  $("board-head").textContent = s.demo ? `note ${s.boardSeq}` : "at BOARD_URL";
  $("board-size").textContent = s.demo ? `${s.notes} notes, ${(s.bytes / 1024).toFixed(1)} KB, all locked` : "";
  $("worker-seq").textContent = s.seq ? `using note ${s.seq}` : "no value yet";
  $("worker-fp").textContent = s.fingerprint || "-";
  $("worker-checked").textContent = s.refused ? `kept note ${s.seq}: ${s.refused.why}` : ago(s.checkedAt);
  $("mode").textContent = s.demo
    ? "Demo: this Worker also plays the sealer and hosts the board, in memory. In real use you seal on your own machine and the board is any HTTPS file."
    : "Live: this Worker only reads the board. Rotate with `bun run relay seal` on your machine.";
  ($("rotate") as HTMLButtonElement).disabled = !s.demo;
  return s;
}

async function rotate() {
  const r = await getJson("/api/rotate", RotateReply, { method: "POST" });
  if (!r) { $("sealed").textContent = "The sealer did not answer."; return null; }
  $("sealed").textContent = `Sealed note ${r.seq} (fingerprint ${r.fingerprint}). The Worker reads it on its next look.`;
  return r;
}

async function tryBreak(kind: Kind): Promise<BreakReply | null> {
  const r = await getJson(`/api/break/${kind}`, BreakReply, { method: "POST" });
  if (!r) return null;
  results[kind] = r;
  const card = $(`card-${kind}`);
  const stamp = card.querySelector<HTMLElement>(".stamp")!;
  stamp.className = "stamp";
  void stamp.offsetWidth;
  stamp.className = `stamp on ${r.caught ? "no" : "miss"}`;
  stamp.textContent = r.caught ? "BLOCKED" : "MISSED";
  card.querySelector<HTMLElement>(".why")!.textContent = r.why;
  return r;
}

async function runAll() { for (const k of KINDS) await tryBreak(k); return results; }

$("rotate").addEventListener("click", () => void rotate());
for (const k of KINDS) $(`try-${k}`).addEventListener("click", () => void tryBreak(k));

addCommands([
  buttonCommand("#rotate", { name: "relay_rotate", title: "Rotate the secret", description: "Seal a new value onto the board; the Worker picks it up on its next look." }),
  ...KINDS.map((k) => buttonCommand(`#try-${k}`, { name: `relay_break_${k}`, title: `Try to break it: ${CARDS[k].title}`, description: CARDS[k].how })),
]);
mountPalette({ button: true });

declare global { interface Window { secretRelay: unknown } }
window.secretRelay = { state: () => ({ worker: last, cards: results }), refresh, rotate, tryBreak, runAll };

void refresh();
setInterval(() => void refresh(), 1000);
