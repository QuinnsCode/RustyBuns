// The world connection. On the desktop it's the host's in-process world, which
// saves the project to sqlite. On Cloudflare it's a Durable Object per room, so
// everyone in the room edits one groove and hears each other play (the live line).
// With no world (plain `vite dev`), the app still works; it just doesn't save.
import { connectSocket } from "@rustybuns/util/socket";
import { seshFromPath } from "../sesh.ts";
import { HeldEdits } from "../held-edits.ts";
import { Stamper } from "../stamps.ts";
import { decodeServer, type ClientMsg, type Floor, type Full, type Live, type Op, type Project, type ServerMsg } from "../project.ts";
import type { TakeBytes } from "../take.ts";
import type { Session } from "../tiers.ts";
import type { Rung } from "../rewind.ts";
import { decodeChatServer, type ChatClient, type ChatServer } from "../chat.ts";
import { decodeGrantServer, type GrantClient, type GrantServer } from "../grants.ts";
import { decodeSpinServer, type SpinClient, type SpinOp, type SpinServer } from "../spin.ts";
import { decodeRtcServer, type Line, type RtcClient, type RtcServer, type Signal } from "../guitar.ts";
import { decodeClockServer, type ClockClient, type ClockServer } from "../clock.ts";
import { decodeStudioServer, type Board, type StudioClient, type StudioOp, type StudioServer } from "../studio.ts";
import { decodeLanternServer, type LanternClient, type LanternServer } from "../lanterns.ts";
import { decodeGuestServer, type GuestClient, type GuestServer } from "../guest-list.ts";
import type { Acted, GuestAct, GuestList } from "@rustybuns/util/guests";
import { decodeDesignServer, type DesignClient, type DesignServer } from "../studio/designs.ts";
import { decodeSharedServer, type Shared, type SharedClient, type SharedServer } from "../shared-instruments.ts";
import { decodeOnTrackServer, type OnTrackClient, type OnTrackServer } from "../presence.ts";

/** `locked`: the sesh is private (it has a code). */
export type NetStatus = { state: "connecting" | "online" | "offline" | "full"; peers: number; full?: Full; fullN?: number; floor?: FloorState; locked?: boolean; /** offline: closes in a row, and the soonest the next try goes (ms since 1970) */ tries?: number; retryAt?: number };
/** Who may change the sesh, and whether that's you. None on the desktop or in a sesh with no maker. */
export type FloorState = { state: Floor; host: boolean };

export interface Net {
  /** This page's own edit stamped (src/stamps.ts), to put on its screen and send: two hands on one knob end the same everywhere. */
  stamp(op: Op): Op;
  send(op: Op): void;
  /** Seed an empty world with this project. */
  init(project: Project): void;
  /** One live event to everyone else in the room; dropped while offline (a late note is a wrong note). */
  live(e: Live): void;
  /** A chat message; dropped while offline (the room needs the hello that opens each socket first). */
  chat(m: ChatClient): void;
  /** The maker only (the world ignores anyone else): free, held or closed. */
  floor(state: Floor): void;
  /** A chunk of a take's sound, sent before the op that puts the take on a track. */
  take(m: TakeBytes): void;
  /** The maker only: make the sesh private with this code, or public again with "". */
  lock(code: string): void;
  /** A leader grants, hands on or answers; anyone asks. Dropped while offline, like chat. */
  grant(m: GrantClient): void;
  /** One act on the sesh's guest list, answered by the World (offline: refused). */
  guest(a: GuestAct): Promise<Acted>;
  /** Who may spin (src/spin.ts): the host's and moderators' calls, or your own ask, step up or down. Dropped while offline. */
  spin(op: SpinOp): void;
  /** Ask for the groove as it was `ago` minutes back, for this page alone; it comes back through onRewound. */
  rewind(ago: Rung): void;
  /** A guitar call's setup for one other person (src/guitar.ts); dropped while offline. */
  rtc(to: number, line: Line, s: Signal): void;
  /** The shared clock: a ping to the leader, or (the leader) an answer to one (src/clock.ts); dropped while offline. */
  clock(m: ClockClient): void;
  /** One thing done in the sesh's gear room (src/studio.ts); dropped while offline (the room is sent whole on the way back in). */
  studio(op: StudioOp): void;
  /** A bench pedal's board for everyone in the gear room (src/studio.ts), sent before the step that brings its box in. */
  board(board: Board): void;
  /** Keep or bin one of the studio's designs (src/studio/designs.ts); dropped while offline (the list is sent whole on the way back in). */
  design(m: DesignClient): void;
  /** Share an instrument with the sesh, or take one out (src/shared-instruments.ts); dropped while offline. */
  instrument(m: SharedClient): void;
  /** Take an open-air room's lantern or set yours down (src/lanterns.ts); dropped while offline. */
  lantern(m: LanternClient): void;
  /** The track this page is on, for everyone's strip (src/presence.ts); said again after each reconnect's hello. */
  onTrack(track: number | null): void;
  /** Waiting to try again after a drop: try now. */
  retry(): void;
  close(): void;
}

/** This browser's key to a sesh: the first one to bring a key to a sesh is its maker. */
function seshKey(room: string): string {
  const name = `fm-daw:key:${room}`;
  try {
    const had = localStorage.getItem(name);
    if (had && /^[a-z0-9]{16,64}$/.test(had)) return had;
  } catch { /* private window: a key for this visit only */ }
  const key = [...crypto.getRandomValues(new Uint8Array(16))].map((b) => b.toString(16).padStart(2, "0")).join("");
  try { localStorage.setItem(name, key); } catch { /* as above */ }
  return key;
}

/** The link that opens this sesh for a friend. */
export const seshLink = () => { const room = new URLSearchParams(location.search).get("room"); return location.origin + location.pathname + (!seshFromPath(location.pathname) && room ? `?room=${encodeURIComponent(room)}` : ""); };
/** Online the sesh is the path (/sesh/fuzzy-black-panda); the desktop has one world and no name. */
export const roomName = () => seshFromPath(location.pathname) ?? new URLSearchParams(location.search).get("room");

/** A private sesh's code, kept in this browser once typed (or set here), so a reconnect or a revisit gets in. */
const codeKey = (room: string) => `fm-daw:code:${room}`;
export function savedCode(room: string | null): string {
  try { return (room && localStorage.getItem(codeKey(room))) || ""; } catch { return ""; }
}
export function saveCode(room: string | null, code: string) {
  if (!room) return;
  try { if (code) localStorage.setItem(codeKey(room), code); else localStorage.removeItem(codeKey(room)); } catch { /* private window: ask again next time */ }
}

/**
 * A bounce filed with this sesh online, so a DJ's deck can play it (Sound Guy Simulator's live set): the sesh's name is
 * all the deck needs. Each bounce replaces the last. False on the desktop (no sesh) or when the edge said no.
 */
export async function shareBounce(wav: Uint8Array, bpm: number): Promise<boolean> {
  const room = seshFromPath(location.pathname);
  if (!room) return false;
  const url = new URL(`/sesh/${room}/bounce`, location.href);
  url.searchParams.set("bpm", String(bpm));
  url.searchParams.set("key", seshKey(room));
  const code = savedCode(room);
  if (code) url.searchParams.set("code", code);
  try { return (await fetch(url, { method: "PUT", body: wav as Uint8Array<ArrayBuffer>, headers: { "Content-Type": "audio/wav" } })).ok; } catch { return false; }
}

export function connect(opts: {
  /** Called with the saved project, or null when the world is empty. */
  onSnapshot(p: Project | null): void;
  onOp(op: Op): void;
  onLive(from: number, e: Live): void;
  /** Someone left: let go of whatever they were holding. */
  onGone(from: number): void;
  onStatus(s: NetStatus): void;
  onChat(m: ChatServer): void;
  /** Who may do what, who has a hand up, and who's in (the jam room has no use for it yet). */
  onGrants?(m: GrantServer): void;
  /** The sesh's guest list as this page may see it (src/guest-list.ts), on hello and on every change. */
  onGuests?(list: GuestList): void;
  /** The decks' mode, lineup and who's on (src/spin.ts). */
  onSpin?(m: SpinServer): void;
  /** A chunk of a take's sound (someone recorded one, or the room has it from before). */
  onTakeBytes(m: TakeBytes): void;
  /** The groove this page asked for (null: the sesh doesn't go back that far), as of `at` (ms). */
  onRewound?(ago: Rung, at: number, p: Project | null): void;
  /** A guitar call's setup from someone (the jam room's guitar line). */
  onRtc?(m: RtcServer): void;
  /** Someone's clock ping (you lead), or the answer to yours. */
  onClock?(m: ClockServer): void;
  /** The sesh's gear room: its bench pedals' boards and all of it on joining, then each thing someone does in it (src/studio.ts). */
  onStudio?(m: StudioServer): void;
  /** The studio's designs: all of them on joining, then each change (src/studio/designs.ts). */
  onDesign?(m: DesignServer): void;
  /** The sesh's own instruments, all of them: on joining a sesh that has some, then on each change. */
  onInstruments?(list: Shared[]): void;
  /** An open-air room's lanterns: who carries each, or where it stands (src/lanterns.ts). */
  onLanterns?(m: LanternServer): void;
  /** Online, the room's tier as it stands (src/tiers.ts): its seats and when it closes. */
  onSession?(s: Session): void;
  /** Who's in and the track each is on (src/presence.ts), whenever that changes. */
  onTracksOn?(on: Record<string, number | null>): void;
  /** Who this is, said on every open so the room knows the chat's people. */
  hello(): { key: string; name: string };
  /** An eqosys token, asked on every try (it lasts minutes): the Worker seats you under your eqosys id. Null plays as a guest. */
  token?: () => string | null;
  /** The sesh's shared clock (src/clock.ts) now, ms, or null while it isn't known yet: edits go unstamped till then. */
  now?: () => number | null;
}): Net {
  const room = roomName();
  const url = new URL(`ws${location.protocol === "https:" ? "s" : ""}://${location.host}/ws`);
  if (room) { url.searchParams.set("room", room); url.searchParams.set("key", seshKey(room)); }
  const code = savedCode(room);
  if (code) url.searchParams.set("code", code);
  // this page's own name for itself, made once: every reconnect brings it, so the World gives back the same peer number
  // and nobody hears this page leave over a blip. The PA's call, a DJ's decks and the music here carry on through it.
  url.searchParams.set("tab", crypto.randomUUID().replace(/-/g, ""));
  // a guest list invite (?invite= on the page): the World puts this person on the list once their hello names them
  const invite = new URLSearchParams(location.search).get("invite");
  if (invite) url.searchParams.set("invite", invite.slice(0, 40));
  // an event's room (Stage Builder's link, studio/page.ts eventLink): the maker's page names the event, whose door it keeps
  const event = new URLSearchParams(location.search).get("event");
  if (event) url.searchParams.set("event", event.slice(0, 40));
  // the World answers each guest act in the order it came
  const asked: ((r: Acted) => void)[] = [];
  // edits made while the line is down wait for the way back in, and go on top of the room's snapshot (held-edits.ts)
  const held = new HeldEdits<Op>();
  // who this page is and where it stands in the room's queue order, for its edits' stamps
  const stamper = new Stamper();
  let peers = 0;
  let floor: FloorState | undefined;
  let locked = false;
  let full: Full | null = null;
  let fullN: number | undefined;
  let onTrack: number | null | undefined;
  opts.onStatus({ state: "connecting", peers });
  const link = connectSocket<ServerMsg | ChatServer | GrantServer | SpinServer | RtcServer | ClockServer | StudioServer | LanternServer | GuestServer | DesignServer | SharedServer | OnTrackServer, ClientMsg | ChatClient | GrantClient | GuestClient | SpinClient | RtcClient | ClockClient | StudioClient | LanternClient | DesignClient | SharedClient | OnTrackClient>(() => {
    const t = opts.token?.();
    if (!t) return url;
    const signed = new URL(url);
    signed.searchParams.set("token", t);
    return signed;
  }, {
    decode: (v) => decodeServer(v) ?? decodeChatServer(v) ?? decodeGrantServer(v) ?? decodeSpinServer(v) ?? decodeRtcServer(v) ?? decodeClockServer(v) ?? decodeStudioServer(v) ?? decodeLanternServer(v) ?? decodeGuestServer(v) ?? decodeDesignServer(v) ?? decodeSharedServer(v) ?? decodeOnTrackServer(v), queue: 200,
    onMessage: (m) => {
      if (m.t === "chat" || m.t === "grants") stamper.heard(m);
      if (m.t === "snapshot") {
        opts.onSnapshot(m.project);
        for (const op of held.snapshot()) { opts.onOp(op); link.send({ t: "op", op }); }
        opts.onStatus({ state: "online", peers, floor, locked });
      }
      else if (m.t === "op") opts.onOp(m.op);
      else if (m.t === "live") opts.onLive(m.from, m.e);
      else if (m.t === "gone") opts.onGone(m.from);
      else if (m.t === "peers") { peers = m.n; opts.onStatus({ state: "online", peers, floor, locked }); }
      else if (m.t === "floor") { floor = { state: m.state, host: m.host }; opts.onStatus({ state: "online", peers, floor, locked }); }
      else if (m.t === "full") { full = m.why; fullN = m.n; }
      else if (m.t === "session") opts.onSession?.(m);
      else if (m.t === "takeBytes") opts.onTakeBytes(m);
      else if (m.t === "grants") opts.onGrants?.(m);
      else if (m.t === "spin") opts.onSpin?.(m);
      else if (m.t === "rewound") opts.onRewound?.(m.ago, m.at, m.project);
      else if (m.t === "rtc") opts.onRtc?.(m);
      else if (m.t === "tick" || m.t === "tock") opts.onClock?.(m);
      else if (m.t === "studio-all" || m.t === "studio-op" || m.t === "studio-board") opts.onStudio?.(m);
      else if (m.t === "lanterns") opts.onLanterns?.(m);
      else if (m.t === "designs" || m.t === "design-put" || m.t === "design-bin") opts.onDesign?.(m);
      else if (m.t === "instruments") opts.onInstruments?.(m.list);
      else if (m.t === "guests") opts.onGuests?.(m.list);
      else if (m.t === "tracks-on") opts.onTracksOn?.(m.on);
      else if (m.t === "guest-said") asked.shift()?.(m.ok && m.list ? { ok: true, list: m.list } : { ok: false, why: m.why ?? "That didn't go through." });
      else if (m.t === "lock") {
        // the maker changed it: keep the new one, or this tab's next reconnect is turned away
        if (m.code !== undefined) { saveCode(room, m.code); if (m.code) url.searchParams.set("code", m.code); else url.searchParams.delete("code"); }
        locked = m.on;
        opts.onStatus({ state: "online", peers, floor, locked });
      }
      else opts.onChat(m);
    },
    onClose: (e) => {
      held.down();
      for (const r of asked.splice(0)) r({ ok: false, why: "The connection dropped: try again." });
      // turned away: stay closed until the player asks again
      if (full) { opts.onStatus({ state: "full", peers: 0, full, fullN }); return null; }
      // a few quick retries (host restarting), then back off; no world just stays offline
      const wait = Math.min(1000 * 2 ** (e.tries - 1), 30000);
      // the socket adds up to half again at random: the clock shows the soonest it can be
      opts.onStatus({ state: "offline", peers: 0, tries: e.tries, retryAt: Date.now() + wait });
      return wait;
    },
    onOpen: () => { opts.onStatus({ state: "connecting", peers, floor }); opts.onInstruments?.([]); link.send({ t: "hello", ...opts.hello() }); if (onTrack !== undefined) link.send({ t: "on-track", track: onTrack }); },
  });
  return {
    stamp: (op) => stamper.stamp(op, opts.now?.() ?? null),
    send: (op) => { if (held.edit(op)) link.send({ t: "op", op }); },
    init: (project) => { link.send({ t: "init", project }); },
    live: (e) => { if (link.open) link.send({ t: "live", e }); },
    chat: (m) => { if (link.open) link.send(m); },
    floor: (state) => { link.send({ t: "floor", state }); },
    lock: (code) => { link.send({ t: "lock", code }); },
    grant: (m) => { if (link.open) link.send(m); },
    guest: (a) => {
      if (!link.open) return Promise.resolve({ ok: false, why: "Offline: try again in a moment." });
      link.send({ t: "guest", a });
      return new Promise((r) => asked.push(r));
    },
    spin: (op) => { if (link.open) link.send({ t: "spin", op }); },
    take: (m) => { link.send(m); },
    rewind: (ago) => { if (link.open) link.send({ t: "rewind", ago }); },
    rtc: (to, line, s) => { if (link.open) link.send({ t: "rtc", to, line, s }); },
    clock: (m) => { if (link.open) link.send(m); },
    studio: (step) => { if (link.open) link.send({ t: "studio", op: step }); },
    board: (board) => { if (link.open) link.send({ t: "studio-board", board }); },
    design: (m) => { if (link.open) link.send(m); },
    instrument: (m) => { if (link.open) link.send(m); },
    onTrack: (track) => { onTrack = track; if (link.open) link.send({ t: "on-track", track }); },
    lantern: (m) => { if (link.open) link.send(m); },
    retry: () => link.retry(),
    close: () => link.close(),
  };
}
