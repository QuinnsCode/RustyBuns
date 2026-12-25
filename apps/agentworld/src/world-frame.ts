// The world's frame on the page, swapped for a fresh one each time its document changes: Chrome can drop a new srcdoc
// set while the last one is still loading. The old frame stops being drawn before it goes (#6517). Sealed frames share
// a renderer, and with no GPU (CI, a VM) removing one mid-draw can wedge it, so the new world never runs at all.
import { Html } from "@effect/ui/html";
import { check, field } from "@rustybuns/util/guard";
import { Schema } from "effect";
import { Went } from "./play.ts";
import { frameSound, onSound, soundButton } from "./sound.ts";
import { atLevel, MODEL_NAME, SAID_KEY } from "./world.ts";

/** Two of the page's frames, so a hidden frame has stopped drawing. A tab in the background draws neither (and gets
 *  no animation frames), and a covered window may not: neither holds the new world up. */
const undrawn = () => new Promise<void>((done) => {
  if (document.hidden) return done();
  setTimeout(done, 500);
  requestAnimationFrame(() => requestAnimationFrame(() => done()));
});

async function show(host: Element, doc: string, level = false) {
  const old = host.querySelector("iframe");
  if (old) {
    // No longer `.world` at once: nothing it still says is the new world's (agent.ts, pictures.ts).
    old.className = "";
    old.style.display = "none";
    await undrawn();
  }
  const frame = document.createElement("iframe");
  frame.className = "world";
  for (const [name, value] of Object.entries({ sandbox: "allow-scripts allow-pointer-lock", referrerpolicy: "no-referrer", title: "Your world", allow: "fullscreen" })) frame.setAttribute(name, value);
  frame.srcdoc = doc;
  if (level) frame.dataset.level = "";
  host.replaceChildren(frame);
  // Whoever walked through the door goes on walking.
  if (level) frame.focus();
}

/** What a world's frame says that its page answers: it makes sound (it is told on or off now, and the switch goes up),
 *  a visitor went through a level's door, someone started to speak to them, or it wants a model from `files`. */
export function answerFrame(e: MessageEvent, frame: Window, files: string, does: { noisy: () => void; level: (went: Went) => void; talk?: () => void }) {
  if (e.source !== frame || field(e.data, SAID_KEY) !== true) return;
  const kind = field(e.data, "kind");
  if (kind === "file") void hand(frame, files, String(field(e.data, "name")));
  else if (kind === "noisy") { tellSound(frame); does.noisy(); }
  else if (kind === "talk") does.talk?.();
  else if (kind === "level") { const went = check(Went, field(e.data, "went")); if (went) does.level(went); }
}
export const tellSound = (frame: Window) => frame.postMessage({ agentworld: true, sound: frameSound() }, "*");

/** A world asked for a model its room keeps (kit.ts's model): fetched here from `files`, as its sealed frame has no
 *  network, and only its bytes handed in. The room's link is its key, so nothing sent in names the room. With `share`,
 *  what all its models may weigh together: each one's bytes come off it, and one past what is left isn't handed in. */
export async function hand(to: Pick<Window, "postMessage">, files: string, name: string, share?: { left: number }) {
  const answer = (more: { bytes: ArrayBuffer } | { error: string }) => to.postMessage({ agentworld: true, file: name, ...more }, "*");
  if (!MODEL_NAME.test(name)) return answer({ error: "a model is a .glb with a plain lowercase name, like hero.glb" });
  try {
    const res = await fetch(`${files}${name}`);
    if (!res.ok) return answer({ error: res.status === 404 ? `the room keeps no ${name}` : `couldn't load it (${res.status})` });
    const tooBig = () => answer({ error: `${name} is more than a neighbour's plot may load (${share!.left / 1e6} MB left)` });
    // Turned away by its declared size before the body comes down, where it says one.
    const said = Number(res.headers.get("content-length") ?? 0);
    if (share && said > share.left) { void res.body?.cancel(); return tooBig(); }
    const bytes = await res.arrayBuffer();
    if (share && bytes.byteLength > share.left) return tooBig();
    if (share) share.left -= bytes.byteLength;
    answer({ bytes });
  } catch { answer({ error: "couldn't load it: no connection" }); }
}

/** `<world-frame>`: give it `doc` and it shows that document in a fresh frame, one swap after another, and hands that
 *  frame the models of `room` it asks for, the sound switch and the levels behind its doors. A custom element,
 *  not a mount: the page's scene tests render it without a browser and have nothing to acknowledge. */
export const WorldFrame = Html.customElement({ tag: "world-frame", properties: { room: Schema.String, doc: Schema.String } });

if (typeof customElements !== "undefined") customElements.define(WorldFrame.tag, class extends HTMLElement {
  private swaps = Promise.resolve();
  room = "";
  private world = "";
  private hush = () => {};
  private button: (() => void) | null = null;
  private frame = () => this.querySelector<HTMLIFrameElement>("iframe.world")?.contentWindow;
  // Listening from before there is a frame, so no world asks too early to be heard. Only the frame showing now.
  private heard = (e: MessageEvent) => {
    const frame = this.frame(), from = this.world;
    if (frame) answerFrame(e, frame, `/api/r/${this.room}/files/`, {
      talk: () => this.dispatchEvent(new Event("world-talk", { bubbles: true })),
      noisy: () => { this.button ??= soundButton(this); },
      // A door leads on from the world as it is now: one rebuilt meanwhile starts at its start.
      level: (went) => this.swap(() => (this.world === from ? atLevel(from, went) : null), true),
    });
  };
  private swap(doc: () => string | null, level: boolean) {
    this.swaps = this.swaps.then(async () => {
      const next = doc();
      if (next === null) return;
      this.button?.(); this.button = null;
      await show(this, next, level);
    });
  }
  connectedCallback() { addEventListener("message", this.heard); this.hush = onSound(() => { const f = this.frame(); if (f) tellSound(f); }); }
  disconnectedCallback() { removeEventListener("message", this.heard); this.hush(); this.button?.(); this.button = null; }
  set doc(doc: string) { this.world = doc; this.swap(() => doc, false); }
});
