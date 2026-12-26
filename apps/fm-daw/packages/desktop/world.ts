// The world: the project lives here. On the desktop the host runs it in-process
// with sqlite storage, so your groove survives a restart. On Cloudflare the same
// class is a Durable Object, so everyone in a room edits one groove live and hears
// each other play, with a copy in an R2 bucket in case the Durable Object is reset.
// A class with a Durable Object's shape and no base class.
import { apply, decodeClient, lettingGo, sanitize, unstamped, type Floor, type Full, type Project, type ServerMsg } from "../../src/project.ts";
import { decodeChatClient, empty, personId, rename, sanitizeChat, say, unsay, type Chat, type ChatClient, type ChatServer } from "../../src/chat.ts";
import { applyStudio, boardsIn, decodeStudioClient, emptyStudio, letGo, sanitizeBoards, sanitizePatch, withBoard, type Board, type Studio, type StudioOp, type StudioServer } from "../../src/studio.ts";
import { applyLantern, decodeLanternClient, dropLanterns, noLanterns, sanitizeLanterns, type LanternClient, type Lanterns, type LanternServer } from "../../src/lanterns.ts";
import { decodeOnTrackClient, tracksOn, type OnTrackServer } from "../../src/presence.ts";
import { decodeDesignClient, MAX_STUDIO_DESIGNS, putDesign, sanitizeDesigns, type Design, type DesignClient, type DesignServer } from "../../src/studio/designs.ts";
import { decodeSharedClient, sanitizeShared, share, unshare, type Shared, type SharedClient, type SharedServer } from "../../src/shared-instruments.ts";
import { Sockets, type RoomCtx, type RoomSocket } from "@rustybuns/util/room";
import { TokenBucket } from "@rustybuns/util/limits";
import { arr, bool, check, int, maybe, num, obj, oneOf, opt, raw, rec, str } from "@rustybuns/util/guard";
import { closesAt, Session, tier as tierRow, tierNamed, type Tier } from "../../src/tiers.ts";
import { decodeGrantClient, floorCans, voice, grant, handOn, isMuted, leaders, MAX_GRANTED, mute, needs, noGrants, queued, rankOf, reorder, trackOf, sanitizeGrants, type Can, type GrantClient, type Grants, type GrantServer } from "../../src/grants.ts";
import { act, guestList, GuestList, type GuestAct } from "@rustybuns/util/guests";
import { EventDoor } from "@rustybuns/util/events";
import { EQOSYS } from "../../src/account.ts";
import { eqosysAt, type EqosysBinding } from "@rustybuns/util/token";
import { EventSlot } from "../../src/lobby.ts";
import { decodeGuestClient, eventCans, listFor, mayHere, nightOf, STUDIO_ROLES, withNewPerms, withSecurity, type GuestServer } from "../../src/guest-list.ts";
import { applySpin, decodeSpinClient, leave as leaveSpin, mayDeck, noSpin, onNow, sanitizeSpin, stepUp, type Spin, type SpinOp, type SpinServer } from "../../src/spin.ts";
import type { DeckPress, DeckSay, MixSay } from "../../src/dj/booth.ts";
import { decodeRtcClient, type RtcClient, type RtcServer } from "../../src/guitar.ts";
import { JUMP_MS, decodeClockClient, type ClockClient, type ClockServer } from "../../src/clock.ts";
import { rankIn } from "../../src/stamps.ts";
import { MAX_CHUNKS, MAX_TAKES, TakeBytesGuard, soundIds, type TakeBytes } from "../../src/take.ts";
import { BackupLadder, LadderGuard, MAX_SNAPS, MINUTE, pick, thin, type Ladder, type Rung } from "../../src/rewind.ts";

const SAVE_AFTER_MS = 500;
// A room holds this many sockets (ROOM_SEATS online); past it a socket is told so and closed.
export const MAX_SOCKETS = 32;
// Over budget the socket is closed; the client reconnects and takes the snapshot.
export const CLOSE_FLOOD = 4008;
// No seat in this room, or no room free on the edge: the page stops trying and offers the sign-up list.
export const CLOSE_FULL = 4009;
// The same page came back on a new socket: its old one, still open here, is closed with this and leaves no one.
export const CLOSE_RESUMED = 4010;
// A page that names itself (?tab=) and drops is held this long before the room hears it left: a socket blip or a
// hibernating room's wake-up keeps its peer number, so its PA call, its decks and its seat carry on through it.
export const LEAVE_GRACE_MS = 20_000;
/** Queue orders the World remembers back (src/stamps.ts): edits in flight over this many reorders at once are put at their maker's place now. */
const WAS_ORDERS = 8;
/** The page's own random name for itself, made once per page load (src/ui/net.ts). */
const TAB = /^[A-Za-z0-9]{16,64}$/;
/** A named page's peer number: the same on every reconnect, and after a deploy (no memory needed). */
const peerOf = (tabHash: string) => 1 + (parseInt(tabHash.slice(0, 8), 16) % 2 ** 31);
// Per socket: a knob drag sends an op per pointer move; a big message costs more.
const BYTES_PER_TOKEN = 16 * 1024;
// Chat lines a second per socket, and how many can come at once.
const CHAT_RATE = 1, CHAT_BURST = 5;
const LIMITS = {
  maxBytes: 256 * 1024, rate: 120, burst: 240,
  cost: (bytes: number) => 1 + Math.floor(bytes / BYTES_PER_TOKEN),
  onFlood: (ws: RoomSocket) => { try { ws.close(CLOSE_FLOOD, "too many messages"); } catch { /* closing */ } },
};

const REFUSED: Record<Full, string> = {
  room: "this room is full", rooms: "every room is taken", closed: "the maker closed this sesh", code: "this sesh needs its code", tries: "too many wrong codes", blocked: "you can't come in here",
  rsvp: "this event lets in those who RSVPed", invite: "this event is invite only", unchecked: "the event's list couldn't be read",
  over: "this event's time is up", busy: "the maker's other event is open", early: "the doors aren't open yet",
  time: "this room's time is up", day: "today's practice rooms are used",
};
/** The Lobby's answer to a room checking in: no, with why and the cap it met when a tier turned it away (src/tiers.ts). */
const Admit = obj({ ok: bool(), why: opt(oneOf(["rooms", "day"] as const)), n: opt(num(0, 1e9)) });

interface Stub { fetch(url: string, init?: RequestInit): Promise<Response> }
interface Bucket {
  get(k: string): Promise<{ text(): Promise<string>; arrayBuffer(): Promise<ArrayBuffer>; customMetadata?: Record<string, string> } | null>;
  put(k: string, v: string | ArrayBuffer, o?: { customMetadata?: Record<string, string> }): Promise<unknown>;
  delete(k: string): Promise<unknown>;
}
// The bucket copy is a few minutes behind at worst during a jam, and current once the room empties.
export const BACKUP_EVERY_MS = 5 * 60 * 1000;
const backupKey = (room: string) => `sesh/${room}.json`;
/** The sesh's last bounce, a WAV with its tempo beside it, for a DJ's decks to play (Sound Guy Simulator's live set). */
const bounceKey = (room: string) => `sesh/${room}/bounce.wav`;
/** A bounce this big at most: two minutes of 48 kHz 16-bit stereo, a long song bounced once. */
export const MAX_BOUNCE_BYTES = 24 * 2 ** 20;
/** A Qollab event's id (`@rustybuns/util/events`), as the maker's page brings it on ?event=. */
const EVENT = /^[\w-]{1,40}$/;
/** A room's name, as every page makes one (a sesh name, a party's, a studio's id). No slash: the room names its bucket keys,
 *  so `<sesh>/take/<id>` would be another sesh's take copy, written over by its backup and deleted when it went idle. */
const ROOM = /^[\w.-]{1,64}$/;
const HASH = str(64, { re: /^[0-9a-f]{64}$/ });
/** The bucket copy: the groove, its maker's key hash, the floor, the room code's hash, the studio's patch, who may do what and the wind-back ladder. An older copy is the project alone. */
const Backup = obj({ project: raw, host: maybe(HASH), floor: maybe(oneOf(["free", "held", "closed"])), lock: maybe(HASH), event: maybe(str(40, { re: EVENT })), studio: raw, boards: raw, designs: maybe(raw), instruments: maybe(raw), grants: raw, spin: maybe(raw), guests: maybe(raw), ladder: raw });
/** One rung of the wind-back ladder in storage: the groove at the start of that minute (src/rewind.ts). */
const snapKey = (minute: number) => `snap:${minute}`;
// Takes kept at once, used or not: the ones on tracks, plus what undo may bring back until the room empties.
// The ladder's takes come on top, so an old groove on it never stops a new recording.
const MAX_STORED_TAKES = MAX_TAKES * 3;
const takeKey = (id: string, i: number) => `take:${id}:${i}`;
const TakeIndex = rec(int(1, MAX_CHUNKS), MAX_STORED_TAKES + MAX_SNAPS * MAX_TAKES);
/** The leader's clock skew in storage, so a World woken from hibernation still reads guests' stamps on the leader's clock (#8052). */
const LeaderSkew = obj({ peer: int(1, 2 ** 31), ms: num(-1e12, 1e12) });
/** How far a fresh reading may wander from the stored skew before it is written again: well inside JUMP_MS. */
const SKEW_SAVE_MS = JUMP_MS / 10;
/** A whole take in the bucket, written once (a take never changes): its chunks in order. */
const bucketTakeKey = (room: string, id: string) => `sesh/${room}/take/${id}.json`;
const BucketTake = arr(str(Math.ceil((MAX_CHUNKS * 96 * 1024 * 4) / 3), { min: 1 }), MAX_CHUNKS, { min: 1 });
// A private sesh lets one address get its code wrong this often a minute, then says so instead of checking.
export const MAX_WRONG = 5;
const WRONG_MS = 60_000;
/** The bindings the edge hands a room (rustybuns.config.ts). The desktop host hands it none. */
export interface WorldEnv {
  LOBBY?: { idFromName(n: string): unknown; get(id: unknown): Stub };
  /** Every sesh's groove, copied out of the Durable Object, so a reset one gets it back. */
  BACKUP?: Bucket;
  ROOM_SEATS?: string;
  /** How long a named page's drop is held before the room hears it left (LEAVE_GRACE_MS when unset). */
  LEAVE_GRACE_MS?: string;
  /** Where eqosys is, whose event an event's room follows at its door (#6428); unset, the live one. */
  EQOSYS_URL?: string;
  /** eqosys's Worker, bound when it is deployed beside this one. */
  EQOSYS?: EqosysBinding;
}
/** `peer` numbers a socket for the live line; 0 is one that was turned away. `host`: it's the sesh's maker. */
/** A deck someone's machine plays, as the World last heard it. */
type DeckHeld = { peer: number; who: string | undefined; name: string; playing: boolean };
/** `invite`: the code the page brought on ?invite=, run as a join once its hello names the person. `tab`: the hash of the
 *  page's own name for itself, when it sent one: a reconnect with the same name gets its peer number back. */
type Seat = { userId: string; peer: number; room: string; host: boolean; me?: string; invite?: string; tab?: string; /** What they last said they plugged in is their mic. */ mic?: boolean; /** The channels their level plays at the room's event, when its door named them. */ tracks?: number[]; /** Their role on the room's event, as its door said. */ role?: string; /** The track their page has selected (src/presence.ts). */ on?: number | null };
/** An invite code as a page brings it. */
const INVITE = /^[A-Za-z0-9_-]{4,40}$/;
/** An invite's code: random and too long to guess. */
const inviteCode = () => crypto.randomUUID().replace(/-/g, "").slice(0, 20);
/** The maker's browser keeps a random key per sesh and sends it as ?key=; the world keeps only its hash. */
const KEY = /^[a-z0-9]{16,64}$/;
const hashKey = async (k: string) =>
  [...new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(k)))].map((b) => b.toString(16).padStart(2, "0")).join("");
/** A room code is kept only as a hash, salted with the room so two seshes with one code don't match. */
const hashCode = (room: string, code: string) => hashKey(`${room}\n${code}`);

interface Ctx extends RoomCtx {
  storage: { get(k: string): Promise<unknown>; put(k: string, v: unknown): Promise<void>; delete(k: string): Promise<unknown>; setAlarm(at: number): Promise<void>; deleteAlarm(): Promise<void> };
  blockConcurrencyWhile(f: () => Promise<void>): void;
}

export default class World {
  private project: Project | null = null;
  private dirty = false;
  private sockets: Sockets<Seat, ServerMsg | ChatServer | StudioServer | GrantServer | SpinServer | RtcServer | ClockServer | LanternServer | GuestServer | DesignServer | SharedServer | OnTrackServer>;
  /** The studio in this sesh: its patch is saved with the groove, who holds what only lives while they're in. */
  private studio: Studio = emptyStudio();
  private studioDirty = false;
  /** An open-air room's lanterns (src/lanterns.ts), saved with the studio; where each body last stood, to drop a carrier's. */
  private lanterns: Lanterns = noLanterns("");
  private stood = new Map<number, [number, number]>();
  /** The bench pedals' boards (src/studio.ts): what circuit each bench box in the patch is, for everyone who comes in. */
  private boards: Board[] = [];
  /** The studio's own designs (src/studio/designs.ts): everyone in it sees them and changes them live. */
  private designs: Design[] = [];
  /** The instruments people shared with this sesh (src/shared-instruments.ts): beside the groove, so a new song still has them. */
  private instruments: Shared[] = [];
  private chat: Chat = empty();
  private chatDirty = false;
  private talk = new WeakMap<RoomSocket, TokenBucket>();
  private lobby: Stub | null;
  private bucket: Bucket | null;
  private seats: number;
  /** Online, the room's time in the tier of whoever opened it (src/tiers.ts): its seats and when it closes. Null on the desktop and in an event's room. */
  private session: Session | null = null;
  /** Online, the room's name (the Worker says it), which names its backup. */
  private room = "";
  private backupDirty = false;
  private backedUpAt = 0;
  // Online only (the Worker says how long): a room left empty this long is deleted.
  // The desktop never sets it, so your own groove stays.
  private idleMs = 0;
  private idleAt = 0;
  /** The hash of the maker's key: the first visitor with a key claims the sesh. The desktop sends none, so it's always free. */
  private host = "";
  private floor: Floor = "free";
  /** Who the leader let do what (src/grants.ts), kept beside the groove; the raised hands only live while their people are in. */
  private grants: Grants = noGrants();
  private asks: Record<string, Can> = {};
  /** The queue order before its last few changes (WAS_ORDERS): an edit made just before one still carries its maker's rank from then. */
  private wasOrders: Grants["order"][] = [];
  /** How far the leader's clock reads from the World's, from its last answer to a ping (onClock): which leader, and ms ahead. */
  private leaderSkew: { peer: number; ms: number } | null = null;
  /** The guest list (src/guest-list.ts): who the maker (its owner) and their mods let in, as what, and who's blocked. Made at the maker's first hello. */
  private guests: GuestList | null = null;
  /** Who may spin (src/spin.ts): the decks' mode, moderators, refused people and lineup, kept beside the grants. */
  private spin: Spin = noSpin();
  /** Which peer last said it has a track on each deck, and whether it plays: the next DJ cues up only on a free one. */
  private deckSides: [DeckHeld | null, DeckHeld | null] = [null, null];
  /** The maker's room code, hashed: "" is a public sesh. */
  private lock = "";
  /** The Qollab event this room is (#6428), as the maker's page named it: "" is no event. Its door is the event's. */
  private event = "";
  /** Whose event room this is, for one open event at a time: the maker's eqosys id, or their key's hash signed out. */
  private by = "";
  /** When the event's four hours end (the Lobby says, at the first guest): everyone but the maker is sent out then. 0: not running. */
  private until = 0;
  private eqosys: ReturnType<typeof eqosysAt>;
  /** When each address last got the code wrong. */
  private wrong = new Map<string, number[]>();
  /** Every whole take in storage, id to how many chunks it is. */
  private takes: Record<string, number> = {};
  /** Takes still coming in: the chunk numbers here so far. */
  private arriving = new Map<string, { n: number; got: Set<number> }>();
  /** The wind-back ladder: which minutes' grooves are kept, and when the groove last changed. */
  private ladder: Ladder = { snaps: [], edited: 0 };
  /** Takes kept for the ladder alone (on no track since the room last emptied): not counted against MAX_STORED_TAKES. */
  private ladderTakes = new Set<string>();
  /** Named pages that dropped and are held for LEAVE_GRACE_MS: by peer, their tab's hash and the timer that lets them go. */
  private leaving = new Map<number, { tab: string; timer: ReturnType<typeof setTimeout> }>();
  private graceMs: number;

  constructor(private ctx: Ctx, env: WorldEnv = {}) {
    this.sockets = new Sockets(ctx, LIMITS);
    this.graceMs = env.LEAVE_GRACE_MS !== undefined && Number(env.LEAVE_GRACE_MS) >= 0 ? Number(env.LEAVE_GRACE_MS) : LEAVE_GRACE_MS;
    this.lobby = env.LOBBY ? env.LOBBY.get(env.LOBBY.idFromName("lobby")) : null;
    this.bucket = env.BACKUP ?? null;
    this.seats = Number(env.ROOM_SEATS) > 0 ? Number(env.ROOM_SEATS) : MAX_SOCKETS;
    this.eqosys = eqosysAt(env, EQOSYS);
    ctx.blockConcurrencyWhile(async () => {
      this.project = sanitize(await ctx.storage.get("project"));
      this.chat = sanitizeChat(await ctx.storage.get("chat"));
      this.studio = { patch: sanitizePatch(await ctx.storage.get("studio")), held: {} };
      this.boards = sanitizeBoards(await ctx.storage.get("boards"));
      this.designs = sanitizeDesigns(await ctx.storage.get("designs"));
      this.instruments = sanitizeShared(await ctx.storage.get("instruments"));
      this.lanterns = sanitizeLanterns(await ctx.storage.get("lanterns"));
      this.room = String((await ctx.storage.get("room")) ?? "");
      this.idleMs = Number(await ctx.storage.get("idleMs")) || 0;
      this.idleAt = Number(await ctx.storage.get("idleAt")) || 0;
      this.host = String((await ctx.storage.get("host")) ?? "");
      const floor = await ctx.storage.get("floor");
      if (floor === "held" || floor === "closed") this.floor = floor;
      this.lock = String((await ctx.storage.get("lock")) ?? "");
      this.event = String((await ctx.storage.get("event")) ?? "");
      this.by = String((await ctx.storage.get("eventBy")) ?? "");
      this.until = Number(await ctx.storage.get("eventUntil")) || 0;
      this.grants = sanitizeGrants(await ctx.storage.get("grants"));
      this.spin = sanitizeSpin(await ctx.storage.get("spin"));
      const kept = check(GuestList, await ctx.storage.get("guests"));
      this.guests = kept && withNewPerms(kept);
      this.session = check(Session, await ctx.storage.get("session")) ?? null;
      this.takes = check(TakeIndex, await ctx.storage.get("takes")) ?? {};
      this.ladder = check(LadderGuard, await ctx.storage.get("ladder")) ?? this.ladder;
      this.leaderSkew = check(LeaderSkew, await ctx.storage.get("leaderSkew")) ?? null;
      this.ladderTakes = this.offTracks(await this.ladderTakeIds());
    });
  }

  async fetch(request: Request): Promise<Response> {
    const named = request.headers.get("X-Room");
    if (named && !ROOM.test(named)) return new Response("no such room", { status: 400 });
    if (new URL(request.url).pathname === "/bounce") return this.onBounce(request);
    if (request.headers.get("Upgrade") !== "websocket") return new Response("websocket only", { status: 400 });
    const userId = request.headers.get("X-User-Id");
    if (!userId) return new Response("Unauthenticated", { status: 401 });
    const room = request.headers.get("X-Room") ?? "";
    const key = new URL(request.url).searchParams.get("key") ?? "";
    const hash = KEY.test(key) ? await hashKey(key) : "";
    // a page that names itself: its old socket, if this is a reconnect the World hasn't seen close yet, gives its seat back
    const tabName = new URL(request.url).searchParams.get("tab") ?? "";
    const tab = TAB.test(tabName) ? await hashKey(`${room}\n${tabName}`) : "";
    const stale = tab ? this.sockets.open().filter((w) => this.sockets.who(w)?.tab === tab) : [];
    // before anyone claims it: a reset sesh gets its maker and floor back along with the groove
    if (!this.project && this.bucket && room) await this.restore(this.bucket, room);
    // an event's night (guest-list.ts nightRoom): the room is the event's, so only the event's owner opens it, from any
    // browser they're signed in on; anyone else waits till they have
    const night = nightOf(room), token = request.headers.get("X-Eqosys-Token");
    const knock = night && !(hash && hash === this.host) ? await this.eventDoor(night, token) : null;
    if (knock) {
      const owner = !!hash && knock.role === "owner";
      if (!this.host && !owner) return this.refuse(userId, knock.why ?? "early");
      if (owner) { this.host = hash; this.backupDirty = true; await this.ctx.storage.put("host", hash); }
    }
    if (hash && !this.host) { this.host = hash; this.backupDirty = true; await this.ctx.storage.put("host", hash); }
    const host = !!hash && hash === this.host;
    if (this.floor === "closed" && !host) return this.refuse(userId, "closed");
    let here = this.sockets.open().length - stale.length;
    // a tiered room past its time (its alarm closes it; this is the late case): the next one in opens it again
    if (this.session && Date.now() >= this.session.until) { await this.timeUp(); here = 0; }
    const seats = this.session ? Math.min(this.seats, this.session.people) : this.seats;
    if (here >= seats) return this.refuse(userId, "room", this.session ? seats : undefined);
    // the maker never needs the code; checked before the Lobby, so a wrong one never holds an edge room open
    const locked = !host && room ? await this.locked(room, request) : null;
    if (locked) return this.refuse(userId, locked);
    // an event's room: the maker's page names the event, and everyone else comes in only if the event lets them (#6428)
    const event = night ?? new URL(request.url).searchParams.get("event") ?? "";
    if (host && room && EVENT.test(event) && event !== this.event) {
      this.event = event; this.backupDirty = true; await this.ctx.storage.put("event", event);
      await this.setUntil(0);
      // an event's guests come to watch: they speak and listen until the leader grants more (or sets the floor free)
      if (this.floor === "free") { this.floor = "held"; await this.ctx.storage.put("floor", this.floor); }
    }
    if (host && this.event) {
      const by = token ? `u:${userId}`.slice(0, 80) : this.by || `k:${hash}`;
      if (by !== this.by) { this.by = by; await this.ctx.storage.put("eventBy", by); }
    }
    const door = !host && room && this.event ? knock ?? await this.eventDoor(this.event, token) : null;
    if (door?.why) return this.refuse(userId, door.why);
    if (night && door?.opens && Date.now() < door.opens) return this.refuse(userId, "early", Math.ceil((door.opens - Date.now()) / 60_000));
    // online, a room that isn't an event's opens in the tier of whoever walks into it empty, and stays in it until its
    // last one leaves or its time is up (src/tiers.ts). An event's room has no tier, so anyone the event lets in walks
    // in; its maker opening it signed out still gets a guest's, or naming an event would be the way round the guest tier.
    const tier = tierNamed(request.headers.get("X-Tier"));
    const tiered = !this.event || (host && tier?.name === "guest");
    const opening = tier && tiered && !this.session && !here ? tier : null;
    const away = this.lobby ? await this.admitted(this.lobby, room, opening, request.headers.get("X-Addr")) : null;
    if (away) return this.refuse(userId, away.why, away.n);
    // an event's four hours, and one event at a time: the Lobby keeps both (online only)
    const late = door && !door.gone && this.lobby ? await this.eventSlot(this.lobby, room) : null;
    if (late) {
      if (!this.sockets.open().length) void this.release(room);
      return this.refuse(userId, late);
    }
    if (opening) {
      const at = Date.now();
      this.session = { tier: opening.name, people: opening.people, at, until: closesAt(opening, at) };
      await this.ctx.storage.put("session", this.session);
      // a save that is waiting has the alarm; it hands it on to the room's closing time when it is done
      if (!this.dirty && !this.chatDirty && !this.studioDirty) await this.ctx.storage.setAlarm(this.session.until);
    }
    const idle = Number(request.headers.get("X-Room-Idle-Ms"));
    if (idle > 0) this.idleMs = idle;
    if (room && room !== this.room) { this.room = room; await this.ctx.storage.put("room", room); }
    const invite = new URL(request.url).searchParams.get("invite") ?? "";
    const peer = this.peerFor(tab);
    const { server, response } = this.sockets.upgrade({ userId, peer, room, host, ...(INVITE.test(invite) ? { invite } : {}), ...(tab ? { tab } : {}), ...(door?.role ? { role: door.role } : {}), ...(door?.tracks ? { tracks: door.tracks } : {}) });
    // back within the grace: nobody heard it go, so nothing is said now; its old socket closes without a word
    const back = this.leaving.get(peer);
    if (back) { clearTimeout(back.timer); this.leaving.delete(peer); }
    if (tab) this.sockets.replace(server, (a) => a.tab === tab, CLOSE_RESUMED, "resumed");
    this.sockets.send(server, { t: "snapshot", project: this.project });
    if (this.host) this.sockets.send(server, { t: "floor", state: this.floor, host });
    if (room) this.sockets.send(server, { t: "lock", on: !!this.lock });
    if (this.session) this.sockets.send(server, { t: "session", ...this.session });
    void this.sendTakes(soundIds(this.project), [server]);
    // the boards first, so the patch's bench boxes are pedals by the time it comes
    for (const board of this.boards) this.sockets.send(server, { t: "studio-board", board } satisfies StudioServer);
    if (this.studioUsed()) this.sockets.send(server, this.studioAll(server));
    if (this.designs.length) this.sockets.send(server, { t: "designs", designs: this.designs } satisfies DesignServer);
    if (this.instruments.length) this.sockets.send(server, this.instrumentsMsg());
    if (Object.keys(this.lanterns.moved).length) this.sockets.send(server, this.lanternsMsg(server));
    this.broadcastPeers();
    return response;
  }

  /**
   * The sesh's bounce: PUT files the WAV someone in it just bounced (?bpm= its tempo), GET hands it out with its tempo in
   * X-Bpm. A private sesh's takes the code (X-Sesh-Code) either way, unless the maker's key comes with it.
   */
  private async onBounce(request: Request): Promise<Response> {
    const room = request.headers.get("X-Room") ?? "", url = new URL(request.url);
    if (!this.bucket || !room) return new Response("no bounces here", { status: 404 });
    if (!this.project) await this.restore(this.bucket, room);
    const key = url.searchParams.get("key") ?? "";
    const host = KEY.test(key) && !!this.host && (await hashKey(key)) === this.host;
    if (!host && (await this.locked(room, request))) return new Response("this sesh needs its code", { status: 403 });
    if (request.method === "GET") {
      const got = await this.bucket.get(bounceKey(room));
      const bpm = Number(got?.customMetadata?.bpm);
      if (!got || !(bpm >= 40 && bpm <= 240)) return new Response("no bounce yet", { status: 404 });
      return new Response(await got.arrayBuffer(), { headers: { "Content-Type": "audio/wav", "X-Bpm": String(bpm) } });
    }
    if (request.method !== "PUT") return new Response("GET or PUT", { status: 405 });
    if (!this.project) return new Response("no groove to bounce", { status: 404 });
    const bpm = Number(url.searchParams.get("bpm"));
    if (!(bpm >= 40 && bpm <= 240)) return new Response("bpm 40 to 240", { status: 400 });
    if (Number(request.headers.get("Content-Length")) > MAX_BOUNCE_BYTES) return new Response("bounce too big", { status: 413 });
    const wav = await request.arrayBuffer();
    if (wav.byteLength > MAX_BOUNCE_BYTES) return new Response("bounce too big", { status: 413 });
    const head = new TextDecoder().decode(new Uint8Array(wav, 0, Math.min(12, wav.byteLength)));
    if (!head.startsWith("RIFF") || head.slice(8) !== "WAVE") return new Response("a WAV, please", { status: 415 });
    await this.bucket.put(bounceKey(room), wav, { customMetadata: { bpm: String(bpm) } });
    return new Response(null, { status: 204 });
  }

  /** Storage came back empty but the bucket has the groove: the Durable Object was reset, not the sesh. */
  private async restore(bucket: Bucket, room: string) {
    try {
      const got = await bucket.get(backupKey(room));
      const v: unknown = got && JSON.parse(await got.text());
      const b = check(Backup, v);
      const p = sanitize(b?.project) ?? sanitize(v);
      // a studio with no groove yet is a sesh too
      if (b?.studio && !this.studioUsed()) {
        this.studio = { patch: sanitizePatch(b.studio), held: {} };
        this.boards = boardsIn(sanitizeBoards(b.boards), this.studio.patch);
        this.saveStudio();
      }
      if (b?.designs && !this.designs.length) { this.designs = sanitizeDesigns(b.designs); await this.ctx.storage.put("designs", this.designs); }
      if (b?.instruments && !this.instruments.length) { this.instruments = sanitizeShared(b.instruments); await this.ctx.storage.put("instruments", this.instruments); }
      if (!p || this.project) return;
      this.project = p;
      this.save();
      await this.restoreTakes(bucket, room, soundIds(p));
      if (b?.host && !this.host) { this.host = b.host; await this.ctx.storage.put("host", b.host); }
      if (b?.floor && b.floor !== "free") { this.floor = b.floor; await this.ctx.storage.put("floor", b.floor); }
      if (b?.lock && !this.lock) { this.lock = b.lock; await this.ctx.storage.put("lock", b.lock); }
      if (b?.event && !this.event) { this.event = b.event; await this.ctx.storage.put("event", b.event); }
      if (b?.grants) { this.grants = sanitizeGrants(b.grants); await this.ctx.storage.put("grants", this.grants); }
      if (b?.spin) { this.spin = sanitizeSpin(b.spin); await this.ctx.storage.put("spin", this.spin); }
      const gl = check(GuestList, b?.guests);
      if (gl) { this.guests = withNewPerms(gl); await this.ctx.storage.put("guests", this.guests); }
      const ladder = check(BackupLadder, b?.ladder);
      if (ladder) {
        const snaps: number[] = [];
        for (const { at, project } of ladder.snaps) {
          const was = sanitize(project);
          if (was) { await this.ctx.storage.put(snapKey(at), was); snaps.push(at); }
        }
        this.ladder = { edited: ladder.edited, snaps: thin(snaps, Math.floor(Date.now() / MINUTE)) };
        await this.ctx.storage.put("ladder", this.ladder);
        const kept = this.offTracks(await this.ladderTakeIds());
        await this.restoreTakes(bucket, room, kept);
        this.ladderTakes = kept;
      }
    } catch { /* no copy, or a bad one: the room starts empty */ }
  }

  /** A private sesh lets in whoever brings its code (X-Sesh-Code); null is come in. */
  private async locked(room: string, request: Request): Promise<Full | null> {
    if (!this.lock) return null;
    const code = request.headers.get("X-Sesh-Code") ?? "";
    if (!code) return "code";                        // no guess spent: the page asks for it
    const ip = request.headers.get("CF-Connecting-IP") ?? "", now = Date.now();
    const recent = (this.wrong.get(ip) ?? []).filter((at) => now - at < WRONG_MS);
    if (recent.length >= MAX_WRONG) return "tries";
    if ((await hashCode(room, code)) === this.lock) return null;
    this.wrong.delete(ip);                           // re-insert: the oldest address is first to go
    this.wrong.set(ip, [...recent, now]);
    if (this.wrong.size > 1000) this.wrong.delete(this.wrong.keys().next().value!);
    return "code";
  }

  /**
   * An event's door: eqosys says who the event lets in and whether this is one of them (GET /q/events/<id>/door, with the
   * guest's own token, X-Eqosys-Token from the Worker). No `why` is come in, as the `role` eqosys names (a guest when it
   * names none), from when its level may (`opens`) and with the channels it plays (`tracks`); an event that's
   * `gone` lets everyone in (its room stays a room).
   * eqosys out of reach shuts the door rather than opening an invite-only event to anyone.
   */
  private async eventDoor(id: string, token: string | null): Promise<{ why?: Full; role?: string; gone?: boolean; opens?: number | undefined; tracks?: number[] | undefined }> {
    const { eqosys, get = fetch } = this.eqosys;
    const r = await get(`${eqosys}/q/events/${encodeURIComponent(id)}/door`,{ headers: token ? { authorization: `Bearer ${token}` } : {} }).catch(() => null);
    if (r?.status === 404) { await this.setUntil(0); return { gone: true }; }
    const d = r?.ok ? check(EventDoor, await r.json().catch(() => null)) : null;
    if (!d) return { why: "unchecked" };
    return d.in ? { role: d.role ?? "guest", opens: d.opens, tracks: d.channels } : { why: d.access === "anyone" ? "blocked" : d.access };
  }

  /** Why the Lobby won't let one more guest into this room's event now, or null: then `until` is when it ends. */
  private async eventSlot(lobby: Stub, room: string): Promise<Full | null> {
    try {
      const r = await lobby.fetch("https://lobby/event", { method: "POST", body: JSON.stringify({ by: this.by || `k:${this.host}`, event: this.event, room }) });
      const s = check(EventSlot, await r.json());
      if (s && !s.ok) return s.why ?? "over";
      if (s?.until) await this.setUntil(s.until);
    } catch { /* a Lobby hiccup doesn't lock everyone out */ }
    return null;
  }

  private async setUntil(until: number) {
    if (until === this.until) return;
    this.until = until;
    await this.ctx.storage.put("eventUntil", until);
    this.wake();
  }

  /** Set the alarm for the event's end, unless a save is due first (it comes back here after saving). */
  private wake() {
    if (this.until && !this.dirty && !this.chatDirty && !this.studioDirty) void this.ctx.storage.setAlarm(this.until);
  }

  /** The event's time is up: everyone but the maker is sent out. The room stays the maker's. */
  private async endEvent() {
    await this.setUntil(0);
    for (const ws of this.sockets.open()) {
      const seat = this.sockets.who(ws);
      if (!seat?.peer || seat.host) continue;
      this.sockets.send(ws, { t: "full", why: "over" });
      try { ws.close(CLOSE_FULL, REFUSED.over); } catch { /* closing */ }
    }
  }

  private release(room: string) {
    return this.lobby?.fetch("https://lobby/release", { method: "POST", body: JSON.stringify({ room }) }).catch(() => {});
  }

  /** The maker sets, changes or clears the code; everyone in gets the new one so their reconnects work. */
  private async setLock(code: string) {
    if (!this.room) return;                          // the desktop's one world has no door
    this.lock = code ? await hashCode(this.room, code) : "";
    this.backupDirty = true;
    if (this.lock) await this.ctx.storage.put("lock", this.lock);
    else await this.ctx.storage.delete("lock");
    this.broadcast({ t: "lock", on: !!this.lock, code });
  }

  /** A browser can't read why an upgrade failed, so the answer goes down the socket before it closes. */
  private refuse(userId: string, why: Full, n?: number): Response {
    const { server, response } = this.sockets.upgrade({ userId, peer: 0, room: "", host: false });
    this.sockets.send(server, { t: "full", why, ...(n ? { n } : {}) });
    try { server.close(CLOSE_FULL, REFUSED[why]); } catch { /* closing */ }
    return response;
  }

  /**
   * Online, the Lobby says whether a room may open (or stay open: each arrival renews its lease): null, or why not.
   * `opening`: the tier an empty room opens in, with a guest's address hash, so the Lobby holds it to that tier's caps.
   */
  private async admitted(lobby: Stub, room: string, opening: Tier | null, addr: string | null): Promise<{ why: Full; n?: number } | null> {
    try {
      const ask = { room, ...(opening ? { tier: opening.name } : {}), ...(opening?.name === "guest" && addr ? { addr } : {}) };
      const r = await lobby.fetch("https://lobby/admit", { method: "POST", body: JSON.stringify(ask) });
      const v = check(Admit, await r.json());
      return v?.ok ? null : { why: v?.why ?? "rooms", n: v?.n };
    } catch { return null; }                         // a Lobby hiccup doesn't lock everyone out
  }

  /** A tiered room's time is up: everyone hears why and is let out. Its groove stays, and whoever comes next opens it again. */
  private async timeUp() {
    const was = this.session;
    if (!was) return;
    this.session = null;
    await this.ctx.storage.delete("session");
    for (const ws of this.sockets.open()) {
      if (!this.sockets.who(ws)?.peer) continue;
      this.sockets.send(ws, { t: "full", why: "time", n: tierRow(was.tier).hours });
      try { ws.close(CLOSE_FULL, REFUSED.time); } catch { /* closing */ }
    }
    if (this.room) void this.release(this.room);
  }

  webSocketMessage(ws: RoomSocket, raw: string | ArrayBuffer) {
    const frame = this.sockets.frame(ws, raw);
    if (!frame) return;
    const msg = decodeClient(frame.value);
    if (!msg) {
      const ck = decodeClockClient(frame.value);
      if (ck) { this.onClock(ws, ck); return; }
      const rtc = decodeRtcClient(frame.value);
      if (rtc) { this.onRtc(ws, rtc); return; }
      const dz = decodeDesignClient(frame.value);
      if (dz) { void this.onDesign(ws, dz); return; }
      const ins = decodeSharedClient(frame.value);
      if (ins) { void this.onInstrument(ws, ins); return; }
      const st = decodeStudioClient(frame.value);
      if (st) { if (st.t === "studio") this.onStudio(ws, st.op); else this.onBoard(ws, st.board); return; }
      const ot = decodeOnTrackClient(frame.value);
      if (ot) { this.onTrack(ws, ot.track); return; }
      const lan = decodeLanternClient(frame.value);
      if (lan) { this.onLantern(ws, lan); return; }
      const sp = decodeSpinClient(frame.value);
      if (sp) { void this.onSpin(ws, sp.op); return; }
      const gc = decodeGuestClient(frame.value);
      if (gc) { void this.onGuest(ws, gc.a); return; }
      const g = decodeGrantClient(frame.value);
      if (g) { void this.onGrant(ws, g); return; }
      const c = decodeChatClient(frame.value);
      if (c) void this.onChat(ws, c);
      return;
    }
    const seat = this.sockets.who(ws);
    // every message is checked against what its sender may do, here and not only in the page
    const allowed = this.may(seat, needs(msg), trackOf(msg)) || (voice(msg) && this.may(seat, "speak"));
    if (msg.t === "floor") { if (allowed) void this.setFloor(msg.state); return; }
    if (msg.t === "lock") { if (allowed) void this.setLock(msg.code); return; }
    // a look back is for this page alone, so anyone in may ask, whatever their grants
    if (msg.t === "rewind") { if (seat?.peer) void this.rewind(ws, msg.ago); return; }
    if (msg.t === "live") {
      // the live line: in the order it came, to everyone else, kept nowhere (no play grant lets one only let go);
      // someone the leader muted moves and dresses as ever, but none of their notes go on
      const muted = (msg.e.t === "on" || msg.e.t === "sound") && isMuted(this.grants, seat?.me);
      // where each body stands, so a lantern's carrier who leaves drops it there
      if (seat?.peer && msg.e.t === "body") { if (msg.e.room) this.stood.delete(seat.peer); else this.stood.set(seat.peer, [msg.e.at[0], msg.e.at[2]]); }
      // a mic or a guitar: which of the two their calls carry from here (onRtc)
      if (seat?.peer && msg.e.t === "guitar") this.sockets.attach(ws, { ...seat, mic: allowed && !!msg.e.mic && msg.e.track !== null });
      if (msg.e.t === "deck" || msg.e.t === "press" || msg.e.t === "mix") { if (seat?.peer) this.onDeck(ws, seat, msg.e); return; }
      if (seat?.peer && !muted && (allowed || lettingGo(msg.e))) this.broadcast({ t: "live", from: seat.peer, e: msg.e }, ws);
      return;
    }
    if (msg.t === "takeBytes") { if (allowed) this.onTakeBytes(ws, msg); return; }
    if (!allowed) {
      // no grant for it: the edit goes nowhere, and its sender is put back in step
      if (this.project) this.sockets.send(ws, { t: "snapshot", project: this.project });
      return;
    }
    if (msg.t === "init") {
      // first client in an empty world seeds it; later ones get the snapshot instead
      if (this.project) { this.sockets.send(ws, { t: "snapshot", project: this.project }); return; }
      this.project = msg.project;
      this.save();
      this.broadcast({ t: "op", op: { t: "replace", project: msg.project } }, ws);
      return;
    }
    if (msg.t !== "op" || !this.project) return;
    // a take (or a clip of one) goes on a track only once all of its sound is here
    const lands = msg.op.t === "take" ? (msg.op.take ? [msg.op.take] : []) : msg.op.t === "clips" ? msg.op.clips : [];
    if (lands.some((c) => !this.takes[c.id])) { this.sockets.send(ws, { t: "snapshot", project: this.project }); return; }
    // a stamp may rank its maker no higher in the queue than they are (or were, before the last few changes): one that
    // does is put at their place, and they get the groove back, as their screen set it on the higher one
    const rank = Math.min(rankOf(this.grants, seat?.me), ...this.wasOrders.map((o) => rankIn(o, seat?.me)));
    const over = "s" in msg.op && !!msg.op.s && msg.op.s.rank < rank;
    // and a stamp may be no further ahead of the shared clock than its error (JUMP_MS): one that is is put at now, so
    // a page can't hold a knob from the future; they get the groove back the same way (#8041)
    const now = "s" in msg.op && msg.op.s ? this.leaderNow(seat) : null;
    const ahead = now !== null && "s" in msg.op && !!msg.op.s && msg.op.s.at > now + JUMP_MS;
    const edit = (over || ahead) && "s" in msg.op && msg.op.s
      ? { ...msg.op, s: { at: ahead && now !== null ? now : msg.op.s.at, rank: Math.max(rank, msg.op.s.rank) } } : msg.op;
    const had = soundIds(this.project);
    const next = apply(this.project, edit);
    if (next !== this.project) {
      this.capture(this.project);
      this.project = next;
      this.save();
      // rebroadcast the sanitized result for replace, the op itself otherwise
      const op = edit.t === "replace" ? { t: "replace" as const, project: next } : edit;
      // an undo can bring back a take the others never heard: its sound goes before the edit
      if (edit.t === "replace") void this.sendTakes(new Set([...soundIds(next)].filter((id) => !had.has(id))), this.sockets.open().filter((w) => w !== ws));
      this.broadcast({ t: "op", op }, ws);
    }
    if (over || ahead) this.sockets.send(ws, { t: "snapshot", project: this.project });
  }

  /**
   * The shared clock now, as the World sees it: the leader's last reading carried on by the World's own clock, or the
   * World's clock when no leader is in (it answers the pings then). Null for the leader itself before anyone has
   * pinged it: its own clock is the time, and the World can't read it yet.
   */
  private leaderNow(seat: Seat | null): number | null {
    const leader = this.sockets.open().map((w) => this.sockets.who(w)).find((s) => s?.host && s.peer);
    if (!leader) return Date.now();
    if (this.leaderSkew?.peer === leader.peer) return Date.now() + this.leaderSkew.ms;
    return seat?.host ? null : Date.now();
  }

  /**
   * The first edit of each minute puts the groove as it was before it on the ladder (as of that minute's start),
   * and the ladder is thinned to its rungs. A minute nobody edits adds nothing: the groove was the one before.
   */
  private capture(was: Project) {
    const m = Math.floor(Date.now() / MINUTE);
    const last = this.ladder.snaps.at(-1);
    if (last !== undefined && last >= m) return;
    const kept = thin([...this.ladder.snaps, m], m);
    const s = this.ctx.storage;
    void s.put(snapKey(m), was);
    for (const at of this.ladder.snaps) if (!kept.includes(at)) void s.delete(snapKey(at));
    this.ladder = { ...this.ladder, snaps: kept };
    void s.put("ladder", this.ladder);
    this.backupDirty = true;
  }

  /** The groove `ago` minutes back, to this socket only, with the sound of any take on it the page hasn't had. */
  private async rewind(ws: RoomSocket, ago: Rung) {
    const now = Date.now(), got = pick(this.ladder, now, ago);
    const project = got === "now" ? this.project : got === null ? null : sanitize(await this.ctx.storage.get(snapKey(got)));
    const at = typeof got === "number" ? got * MINUTE : Math.max(0, now - ago * MINUTE);
    this.sockets.send(ws, { t: "rewound", ago, at, project });
    const have = soundIds(this.project);
    if (project) await this.sendTakes(new Set([...soundIds(project)].filter((id) => !have.has(id))), [ws]);
  }

  /** A chunk of a take's sound: kept, and passed on so the others have it before the take lands on a track. */
  private onTakeBytes(ws: RoomSocket, m: TakeBytes) {
    if (this.takes[m.id]) return;                    // already whole
    let a = this.arriving.get(m.id);
    if (!a || a.n !== m.n) {
      if (Object.keys(this.takes).filter((id) => !this.ladderTakes.has(id)).length + this.arriving.size >= MAX_STORED_TAKES) return;
      this.arriving.set(m.id, (a = { n: m.n, got: new Set() }));
    }
    a.got.add(m.i);
    void this.ctx.storage.put(takeKey(m.id, m.i), m.data);
    this.broadcast(m, ws);
    if (a.got.size < a.n) return;
    this.arriving.delete(m.id);
    this.takes = { ...this.takes, [m.id]: m.n };
    void this.ctx.storage.put("takes", this.takes);
    void this.backUpTake(m.id, m.n);
  }

  /** A whole take's sound to the bucket, so a reset Durable Object gets it back with the groove. */
  private async backUpTake(id: string, n: number) {
    if (!this.bucket || !this.room) return;
    const chunks: string[] = [];
    for (let i = 0; i < n; i++) {
      const data = await this.ctx.storage.get(takeKey(id, i));
      if (typeof data !== "string") return;
      chunks.push(data);
    }
    await this.bucket.put(bucketTakeKey(this.room, id), JSON.stringify(chunks)).catch(() => {});
  }

  /** The takes on a restored groove, out of the bucket and back into storage. */
  private async restoreTakes(bucket: Bucket, room: string, ids: Set<string>) {
    for (const id of ids) {
      try {
        const got = await bucket.get(bucketTakeKey(room, id));
        const chunks = check(BucketTake, got && JSON.parse(await got.text()));
        // each chunk is checked as the socket would check it
        if (!chunks || chunks.some((data, i) => !check(TakeBytesGuard, { t: "takeBytes", id, i, n: chunks.length, data }))) continue;
        for (let i = 0; i < chunks.length; i++) await this.ctx.storage.put(takeKey(id, i), chunks[i]);
        this.takes = { ...this.takes, [id]: chunks.length };
      } catch { /* no copy: the take stays named on its track, silent */ }
    }
    await this.ctx.storage.put("takes", this.takes);
  }

  /** These takes' sound, chunk by chunk, to these sockets. */
  private async sendTakes(ids: Set<string>, to: RoomSocket[]) {
    for (const id of ids) {
      const n = this.takes[id];
      if (!n || !to.length) continue;
      for (let i = 0; i < n; i++) {
        const data = await this.ctx.storage.get(takeKey(id, i));
        if (typeof data !== "string") break;
        for (const ws of to) this.sockets.send(ws, { t: "takeBytes", id, i, n, data });
      }
    }
  }

  /** The take ids on every groove the ladder holds. */
  private async ladderTakeIds() {
    const ids = new Set<string>();
    for (const at of this.ladder.snaps) for (const id of soundIds(sanitize(await this.ctx.storage.get(snapKey(at))))) ids.add(id);
    return ids;
  }

  /** These takes less the ones on the groove's tracks. */
  private offTracks(ids: Set<string>) {
    const on = soundIds(this.project);
    return new Set([...ids].filter((id) => !on.has(id)));
  }

  /** Takes in storage that aren't in `keep` go. Chunks still arriving are dropped too: their sender left. */
  private async dropTakes(keep: Set<string>) {
    const s = this.ctx.storage;
    const gone = Object.entries(this.takes).filter(([id]) => !keep.has(id));
    for (const [id, a] of this.arriving) gone.push([id, a.n]);
    this.arriving.clear();
    if (!gone.length) return;
    for (const [id, n] of gone) {
      for (let i = 0; i < n; i++) await s.delete(takeKey(id, i));
      if (this.bucket && this.room) await this.bucket.delete(bucketTakeKey(this.room, id)).catch(() => {});
    }
    this.takes = Object.fromEntries(Object.entries(this.takes).filter(([id]) => keep.has(id)));
    if (Object.keys(this.takes).length) await s.put("takes", this.takes); else await s.delete("takes");
  }
  /**
   * The studio: the world is the one that says who got the amp, so each op is applied here first and passed on
   * to everyone (the player who did it too) only when it changed something. Refused, or a guest while the maker
   * holds the floor, the player gets the whole studio back to put them in step.
   */
  /**
   * A guitar call's setup (src/guitar.ts), passed to the one person it is for and kept nowhere. Only someone who may
   * play sends their own guitar out; anyone in may listen, and ask a player to call them.
   */
  private onRtc(ws: RoomSocket, m: RtcClient) {
    const seat = this.sockets.who(ws);
    if (!seat?.peer || m.to === seat.peer) return;
    // sending sound (a guitar, a set on the PA) needs the play grant, or for a mic said on the live line, speak;
    // asking to hear one never does
    if (m.line === "pa-out" && !this.may(seat, "play")) return;
    if (m.line === "out" && !this.may(seat, "play") && !(seat.mic && this.may(seat, "speak"))) return;
    this.sockets.broadcast({ t: "rtc", from: seat.peer, line: m.line, s: m.s } satisfies RtcServer, ws, (a) => a.peer === m.to);
  }

  /**
   * The shared clock (src/clock.ts): a ping goes to the leader (the maker's first socket in), whose answer goes back
   * to the one who asked. With no leader in, the World answers with its own clock, so the band keeps one time.
   */
  private onClock(ws: RoomSocket, m: ClockClient) {
    const seat = this.sockets.who(ws);
    if (!seat?.peer) return;
    if (m.t === "tock") {
      // the leader's reading, as it reaches the World: late by its one-way trip at most, well inside JUMP_MS
      if (seat.host) {
        const was = this.leaderSkew, skew = { peer: seat.peer, ms: m.at - Date.now() };
        this.leaderSkew = skew;
        // kept across hibernation, written only when it moves: a tock comes every couple of seconds (#8052)
        if (was?.peer !== skew.peer || Math.abs(was.ms - skew.ms) > SKEW_SAVE_MS) void this.ctx.storage.put("leaderSkew", skew);
      }
      if (seat.host) this.sockets.broadcast({ t: "tock", n: m.n, sent: m.sent, at: m.at, by: "leader" } satisfies ClockServer, ws, (a) => a.peer === m.to);
      return;
    }
    const leader = this.sockets.open().find((w) => w !== ws && this.sockets.who(w)?.host && this.sockets.who(w)?.peer);
    if (leader && !seat.host) this.sockets.send(leader, { t: "tick", from: seat.peer, n: m.n, sent: m.sent } satisfies ClockServer);
    else this.sockets.send(ws, { t: "tock", n: m.n, sent: m.sent, at: Date.now(), by: "world" } satisfies ClockServer);
  }

  /** One design kept or binned, by anyone who may play here; turned down (or no room), the sender gets the list again. */
  private async onDesign(ws: RoomSocket, m: DesignClient) {
    const seat = this.sockets.who(ws);
    if (!seat?.peer) return;
    const next = !this.may(seat, "play") ? null : m.t === "design-bin" ? this.designs.filter((d) => d.id !== m.id) : putDesign(this.designs, m.design, MAX_STUDIO_DESIGNS);
    if (!next) { this.sockets.send(ws, { t: "designs", designs: this.designs } satisfies DesignServer); return; }
    this.designs = next;
    this.saveStudio();
    this.broadcast(m satisfies DesignServer);
    await this.ctx.storage.put("designs", next);
  }

  /**
   * An instrument shared with the sesh by someone who may edit, or taken out by whoever shared it or a leader. A track
   * already playing it keeps its sound. Turned down (or no room), the asker gets the list again.
   */
  private async onInstrument(ws: RoomSocket, m: SharedClient) {
    const seat = this.sockets.who(ws);
    if (!seat?.peer || !seat.me) return;             // nobody's yet: the hello says who shares it
    const next = m.t === "instrument-share" ? (this.may(seat, "edit") ? share(this.instruments, { who: seat.me, name: m.name, params: m.params }) : null)
      : m.who === seat.me || this.may(seat, "lead") ? unshare(this.instruments, m.who, m.name) : null;
    if (!next) { this.sockets.send(ws, this.instrumentsMsg()); return; }
    this.instruments = next;
    this.saveStudio();
    this.broadcast(this.instrumentsMsg());
    await this.ctx.storage.put("instruments", next);
  }

  private instrumentsMsg(): SharedServer { return { t: "instruments", list: this.instruments }; }

  private onStudio(ws: RoomSocket, op: StudioOp) {
    const seat = this.sockets.who(ws);
    if (!seat?.peer) return;                         // turned away: not in the room
    const next = this.may(seat, "play") ? applyStudio(this.studio, seat.peer, op) : this.studio;
    if (next === this.studio) { this.sockets.send(ws, this.studioAll(ws)); return; }
    const saved = next.patch !== this.studio.patch;
    this.studio = next;
    // a bench box binned: its board goes with the last box of its kind
    if (op.t === "bin") this.boards = boardsIn(this.boards, next.patch);
    if (saved) this.saveStudio();
    this.broadcast({ t: "studio-op", from: seat.peer, op });
  }

  /** A bench pedal's board from whoever dropped it: kept (the first for its gear id) and passed on to the others. */
  private onBoard(ws: RoomSocket, board: Board) {
    const seat = this.sockets.who(ws);
    if (!seat?.peer || !this.may(seat, "play")) return;
    const next = withBoard(this.boards, board, this.studio.patch);
    if (next === this.boards) return;
    this.boards = next;
    this.saveStudio();
    this.broadcast({ t: "studio-board", board }, ws);
  }

  /** The whole studio for one socket, with its own number on the live line (which hand in `held` is its own). */
  private studioAll(ws: RoomSocket): StudioServer {
    const you = this.sockets.who(ws)?.peer;
    return { t: "studio-all", studio: this.studio, ...(you ? { you } : {}) };
  }

  /**
   * A lantern taken or set down. Anyone in the room may carry one (no grant: it changes nothing in the groove), in the
   * room the sesh is in; whoever asks second for one gets the lanterns back as they are.
   */
  private onLantern(ws: RoomSocket, m: LanternClient) {
    const seat = this.sockets.who(ws);
    if (!seat?.peer) return;
    const next = !this.project?.studio || this.project.studio === m.room ? applyLantern(this.lanterns, seat.peer, m) : this.lanterns;
    if (next === this.lanterns) { this.sockets.send(ws, this.lanternsMsg(ws)); return; }
    this.lanterns = next;
    this.saveStudio();
    for (const w of this.sockets.open()) this.sockets.send(w, this.lanternsMsg(w));
  }

  private lanternsMsg(ws: RoomSocket): LanternServer {
    const you = this.sockets.who(ws)?.peer;
    return { t: "lanterns", lanterns: this.lanterns, ...(you ? { you } : {}) };
  }

  private studioUsed() { return this.studio.patch.placed.length > 0 || Object.keys(this.studio.held).length > 0; }

  /** The chat: `hello` says who a socket is; lines, renames and deletions only count after it. */
  private async onChat(ws: RoomSocket, m: ChatClient) {
    const seat = this.sockets.who(ws);
    if (!seat?.peer) return;                         // turned away: not in the room
    const me = m.t === "hello" ? await personId(m.key) : seat.me;
    if (!me) return;
    const was = this.chat;
    if (m.t === "hello") {
      // blocked: turned away at the door, before the chat or anyone hears they came
      if (this.guests?.blocked[me]) { this.turnAway(ws); return; }
      // read again: what the page said while its id was being worked out (its track) stays
      this.sockets.attach(ws, { ...(this.sockets.who(ws) ?? seat), me });
      // A new key is a new person: the hand the old one raised goes down, or hellos pile hands up past what a page reads.
      if (seat.me && seat.me !== me && !this.sockets.open().some((w) => w !== ws && this.sockets.who(w)?.me === seat.me)) delete this.asks[seat.me];
      this.chat = rename(this.chat, me, m.name);
      const { lines, names } = this.chat;
      this.sockets.send(ws, { t: "chat", lines, names, you: me, host: seat.host });
      if (this.chat.names !== was.names) this.broadcast({ t: "named", who: me, name: this.chat.names[me] }, ws);
      // the maker's key names the maker's person, who leads; everyone hears who may do what once they're named
      // and they join the queue order (src/stamps.ts) at the bottom, the first time they come
      const named = seat.host && this.grants.maker !== me ? { ...this.grants, maker: me } : this.grants;
      const next = this.host ? queued(named, me, this.grantsMsg().here) : named;
      if (next !== this.grants) await this.setGrants(next);
      else if (this.host) this.broadcast(this.grantsMsg());
      this.sockets.send(ws, { t: "spin", spin: this.spin });
      // someone new is in: everyone's strip lists them
      this.broadcast(this.tracksOnMsg());
      await this.helloGuests(ws, seat, me);
      await this.seatEvent(seat, me);
    } else {
      if (m.t === "say") {
        if (!this.may(seat, "speak")) return;
        const bucket = this.talk.get(ws) ?? new TokenBucket(CHAT_RATE, CHAT_BURST, Date.now());
        this.talk.set(ws, bucket);
        if (!bucket.take(Date.now())) return;
        this.chat = say(this.chat, me, m.text, Date.now());
        if (this.chat !== was) this.broadcast({ t: "line", line: this.chat.lines[this.chat.lines.length - 1] });
      } else if (m.t === "rename") {
        this.chat = rename(this.chat, me, m.name);
        if (this.chat !== was) this.broadcast({ t: "named", who: me, name: this.chat.names[me] });
      } else {
        if (this.may(seat, "lead")) this.chat = unsay(this.chat, m.id);
        if (this.chat !== was) this.broadcast({ t: "unsaid", id: m.id });
      }
    }
    if (this.chat !== was) this.saveChat();
  }

  /** The maker's call. Closed, everyone else is sent away with the closed card. */
  private async setFloor(state: Floor) {
    this.floor = state;
    this.backupDirty = true;
    await this.ctx.storage.put("floor", state);
    for (const ws of this.sockets.open()) {
      const seat = this.sockets.who(ws);
      if (!seat?.peer) continue;
      if (state === "closed" && !seat.host) {
        this.sockets.send(ws, { t: "full", why: "closed" });
        try { ws.close(CLOSE_FULL, "the maker closed this sesh"); } catch { /* closing */ }
      } else this.sockets.send(ws, { t: "floor", state, host: seat.host });
    }
    // held after a free spell: the event's people who came in meanwhile get what their level plays
    if (state === "held") for (const ws of this.sockets.open()) { const seat = this.sockets.who(ws); if (seat?.me) await this.seatEvent(seat, seat.me); }
    this.broadcastPeers();
  }

  /** Whether this socket's person may do this now (on this track, for a note: src/grants.ts); null needs nothing. Turned away, nothing. */
  private may(seat: Seat | null | undefined, can: Can | null, track?: number): boolean {
    if (!seat?.peer) return false;
    return can === null || mayHere(this.guests, this.grants, this.floor, seat.me, seat.host, can, track);
  }

  /** What someone's role on the event gives them here, unless the leader or the room's list has had a say: security goes on
   *  the room's list, artists and crew get their grant, and a guest or a VIP the channels their level plays. */
  private async seatEvent(seat: Seat, me: string) {
    if (!seat.role || seat.host || !this.host) return;
    if (this.guests) {
      const l = withSecurity(this.guests, me, this.chat.names[me] || "Someone", seat.role, Date.now());
      if (l !== this.guests) await this.setGuests(l);
    }
    if (this.guests?.guests[me] || this.grants.who[me]) return;
    const cans = eventCans(seat.role, this.floor), some = seat.tracks?.length && this.floor !== "free" ? seat.tracks : null;
    if (!cans && !some) return;
    await this.setGrants(grant(this.withSpace(), me, cans ?? ["speak"], some ?? undefined));
  }
  /** The grants with room for one more: a full list forgets a gone guest's channels, which they walk back in with. */
  private withSpace(): Grants {
    const ids = Object.keys(this.grants.who);
    if (ids.length < MAX_GRANTED) return this.grants;
    const here = new Set(this.sockets.open().map((w) => this.sockets.who(w)?.me));
    const gone = ids.find((id) => !here.has(id) && this.grants.tracks?.[id] && this.grants.who[id]?.join() === "speak");
    return gone ? grant(this.grants, gone, null) : this.grants;
  }

  /**
   * The guest list at a hello: the maker's first one makes it (they own it, with Qollab Studio's roles), an invite the page
   * brought (?invite=) runs as a join, and the page gets the list as it may see it.
   */
  private async helloGuests(ws: RoomSocket, seat: Seat, me: string) {
    const name = this.chat.names[me] || "Someone";
    if (seat.host && !this.guests) return this.setGuests(guestList(me, name, STUDIO_ROLES));
    if (this.guests && seat.invite) {
      const r = act(this.guests, me, { t: "join", code: seat.invite, name }, Date.now());
      this.sockets.send(ws, r.ok ? { t: "guest-said", ok: true, list: listFor(r.list, me) } : { t: "guest-said", ok: false, why: r.why });
      if (r.ok && r.list !== this.guests) return this.setGuests(r.list);
    }
    if (this.guests) this.sockets.send(ws, { t: "guests", list: listFor(this.guests, me) });
  }

  /** One act on the guest list from a named person: the list says whether they may. The asker hears the answer, everyone the new list. */
  private async onGuest(ws: RoomSocket, a: GuestAct) {
    const seat = this.sockets.who(ws), me = seat?.me;
    if (!seat?.peer || !me) return;
    if (!this.guests) { this.sockets.send(ws, { t: "guest-said", ok: false, why: "This sesh has no maker yet." }); return; }
    // whoever leads by a grant isn't on the list, so the list's ranks don't cover them: only another leader blocks one
    if (a.t === "block" && leaders(this.grants).includes(a.who) && !this.may(seat, "lead")) { this.sockets.send(ws, { t: "guest-said", ok: false, why: "They run this room." }); return; }
    const r = act(this.guests, me, a, Date.now(), a.t === "invite" ? inviteCode() : "");
    if (!r.ok) { this.sockets.send(ws, { t: "guest-said", ok: false, why: r.why }); return; }
    await this.setGuests(r.list);
    this.sockets.send(ws, { t: "guest-said", ok: true, list: listFor(r.list, me) });
    // blocked: every tab they have in the room goes, and their hello is turned away from now on
    if (a.t === "block") for (const w of this.sockets.open()) if (this.sockets.who(w)?.me === a.who) this.turnAway(w);
  }

  private async setGuests(l: GuestList) {
    if (l !== this.guests) {
      this.guests = l;
      this.backupDirty = true;
      await this.ctx.storage.put("guests", l);
    }
    for (const w of this.sockets.open()) {
      const s = this.sockets.who(w);
      if (s?.peer && s.me) this.sockets.send(w, { t: "guests", list: listFor(l, s.me) });
    }
  }

  /** Sent away with the blocked card. */
  private turnAway(ws: RoomSocket) {
    this.sockets.send(ws, { t: "full", why: "blocked" });
    try { ws.close(CLOSE_FULL, REFUSED.blocked); } catch { /* closing */ }
  }

  /** The leader grants, hands on the lead or answers a hand; anyone raises one. Each change reaches everyone. */
  private async onGrant(ws: RoomSocket, m: GrantClient) {
    const seat = this.sockets.who(ws);
    const me = seat?.me;
    if (!me || !this.host) return;                   // named people in a sesh with a maker only
    if (m.t === "ask") {
      if (this.may(seat, m.can) || this.asks[me] === m.can) return;
      this.asks = { ...this.asks, [me]: m.can };
      this.broadcast(this.grantsMsg());
      return;
    }
    if (!this.may(seat, "lead")) return;
    if (m.t === "order") { await this.setGrants(reorder(this.grants, m.who)); return; }
    const { [m.who]: asked, ...rest } = this.asks;
    let next = this.grants;
    if (m.t === "grant") next = grant(next, m.who, m.can, m.tracks);
    else if (m.t === "handOn") next = handOn(next, me, m.who);
    else if (m.t === "mute") next = mute(next, m.who, m.on);
    else if (asked && m.yes) {
      const had = next.who[m.who] ?? floorCans(this.floor);
      next = grant(next, m.who, [...had, asked]);
    }
    if (m.t !== "answer" || asked) this.asks = rest;
    await this.setGrants(next);
  }

  /**
   * A deck command (what's on a deck, a press on someone's, or where their mixer's controls sit) goes on only when the spin rules let its sender
   * (src/spin.ts), checked here and not only in the page. In open decks the first one carrying a track steps them up.
   */
  private onDeck(ws: RoomSocket, seat: Seat, e: DeckSay | DeckPress | MixSay) {
    const who = seat.me, lead = this.may(seat, "lead"), play = this.may(seat, "play");
    const side = e.t === "mix" ? null : this.deckSides[e.side];
    const freeSide = !side || side.peer === seat.peer || !side.playing;
    const holds = e.t === "deck" && !!side && side.peer === seat.peer && side.name === e.name;
    if (!mayDeck(this.spin, who, { lead, play, now: Date.now(), e, freeSide, holds }).ok) return;
    if (e.t === "deck") this.deckSides[e.side] = e.name ? { peer: seat.peer, who, name: e.name, playing: e.playing } : side?.peer === seat.peer ? null : side;
    this.broadcast({ t: "live", from: seat.peer, e }, ws);
    // a new track steps them up in open decks; one they were already playing out doesn't
    if (who && e.t === "deck" && e.name && !holds && !lead) void this.setSpin(stepUp(this.spin, who));
  }

  /** A spin op: the host and moderators run the decks, anyone allowed asks or steps up and down. Each change reaches everyone. */
  private async onSpin(ws: RoomSocket, op: SpinOp) {
    const seat = this.sockets.who(ws);
    if (!seat?.me) return;                           // named people only
    const now = Date.now(), was = this.spin;
    const next = applySpin(was, op, seat.me, { lead: this.may(seat, "lead"), play: this.may(seat, "play"), now });
    // taken off or refused: what they hold on the decks is no longer theirs to play out, and their page stops
    const off = next === was ? undefined : op.o === "off" ? (op.who ?? onNow(was, now) ?? undefined) : op.o === "refuse" && op.on ? op.who : undefined;
    if (off) for (const s of [0, 1] as const) if (this.deckSides[s]?.who === off) this.deckSides[s] = null;
    await this.setSpin(next, off);
  }

  private async setSpin(s: Spin, off?: string) {
    if (s === this.spin) return;
    this.spin = s;
    this.backupDirty = true;
    await this.ctx.storage.put("spin", s);
    this.broadcast(off ? { t: "spin", spin: s, off } : { t: "spin", spin: s });
  }

  private async setGrants(g: Grants) {
    if (g !== this.grants) {
      if (g.order !== this.grants.order) this.wasOrders = [...this.wasOrders, this.grants.order].slice(-WAS_ORDERS);
      this.grants = g;
      this.backupDirty = true;
      await this.ctx.storage.put("grants", g);
    }
    this.broadcast(this.grantsMsg());
  }

  /** A page said which track it's on: everyone hears it, once it changed (src/presence.ts). */
  private onTrack(ws: RoomSocket, track: number | null) {
    const seat = this.sockets.who(ws);
    if (!seat?.peer || seat.on === track) return;
    this.sockets.attach(ws, { ...seat, on: track });
    // before its hello names it, the track is kept for the hello's own message
    if (seat.me) this.broadcast(this.tracksOnMsg());
  }

  /** Who's in and the track each is on. `gone`: a socket on its way out, not counted in. */
  private tracksOnMsg(gone?: RoomSocket): OnTrackServer {
    return tracksOn(this.sockets.open().flatMap((w) => { const s = w !== gone && this.sockets.who(w); return s && s.me && s.peer ? [{ me: s.me, on: s.on ?? null }] : []; }));
  }

  /** `gone`: a socket on its way out, not counted in. */
  private grantsMsg(gone?: RoomSocket) {
    const seats = this.sockets.open().flatMap((w) => { const s = w !== gone && this.sockets.who(w); return s && s.me && s.peer ? [{ peer: s.peer, me: s.me }] : []; });
    const here = [...new Set(seats.map((s) => s.me))];
    const peers = Object.fromEntries(seats.map((s) => [s.peer, s.me]));
    return { t: "grants" as const, grants: this.grants, asks: this.asks, here, peers } satisfies GrantServer;
  }

  webSocketClose(ws: RoomSocket) { this.left(ws); }
  webSocketError(ws: RoomSocket) { this.left(ws); }

  /** A socket's peer number: a named page's own (unless someone else's page holds it), else a random one. */
  private peerFor(tab: string): number {
    const taken = (p: number) => this.sockets.open().some((w) => { const s = this.sockets.who(w); return s?.peer === p && s.tab !== tab; })
      || (this.leaving.has(p) && this.leaving.get(p)?.tab !== tab);
    if (tab && !taken(peerOf(tab))) return peerOf(tab);
    let p = 0;
    do p = 1 + Math.floor(Math.random() * 2 ** 31); while (taken(p) || this.leaving.has(p));
    return p;
  }

  /** A socket closed. A named page's drop is held a while first, so a reconnect carries on as if it never went. */
  private left(ws: RoomSocket) {
    const seat = this.sockets.who(ws);
    if (!seat?.peer) return;                         // turned away: never counted in
    // the same page is in again on a newer socket (the resumed one): this one leaves no one
    if (this.sockets.open().some((w) => w !== ws && this.sockets.who(w)?.peer === seat.peer)) return;
    if (!seat.tab || !this.graceMs) return this.gone(ws, seat);
    const was = this.leaving.get(seat.peer);
    if (was) clearTimeout(was.timer);
    const timer = setTimeout(() => {
      if (this.leaving.get(seat.peer)?.timer !== timer) return;
      this.leaving.delete(seat.peer);
      if (!this.sockets.open().some((w) => this.sockets.who(w)?.peer === seat.peer)) this.gone(ws, seat);
    }, this.graceMs);
    this.leaving.set(seat.peer, { tab: seat.tab, timer });
  }

  /** Someone left for good: the room hears it, and what they held lets go. */
  private gone(ws: RoomSocket, seat: Seat) {
    this.broadcast({ t: "gone", from: seat.peer }, ws);
    if (seat.me) this.broadcast(this.tracksOnMsg(ws), ws);
    // who's in changed, and a raised hand goes down with the last tab its person has in the room
    if (seat.me && this.host) {
      if (!this.sockets.open().some((w) => w !== ws && this.sockets.who(w)?.me === seat.me)) delete this.asks[seat.me];
      this.broadcast(this.grantsMsg(ws), ws);
      // the decks they had are free, and off the decks and out of the queue with their last tab
      if (!this.sockets.open().some((w) => w !== ws && this.sockets.who(w)?.me === seat.me)) void this.setSpin(leaveSpin(this.spin, seat.me));
    }
    for (const s of [0, 1] as const) if (this.deckSides[s]?.peer === seat.peer) this.deckSides[s] = null;
    // what they carried stays where it was; a lead they held falls out of their hand (the others drop it on "gone")
    this.studio = letGo(this.studio, seat.peer);
    const lit = dropLanterns(this.lanterns, seat.peer, this.stood.get(seat.peer));
    this.stood.delete(seat.peer);
    if (lit !== this.lanterns) {
      this.lanterns = lit;
      this.saveStudio();
      for (const w of this.sockets.open()) if (w !== ws) this.sockets.send(w, this.lanternsMsg(w));
    }
    this.broadcastPeers();
    if (this.sockets.open().some((w) => w !== ws)) return;
    // the last one out: save now, start the idle clock, and give the room's slot back
    // and the stamps that settled who won each knob (src/stamps.ts) go: the saved song doesn't carry them
    if (this.project?.stamps) { this.project = unstamped(this.project); this.save(); }
    if (this.session) { this.session = null; void this.ctx.storage.delete("session"); }
    void this.alarm(true);
    void this.release(seat.room);
  }

  async alarm(lastOut = false) {
    const s = this.ctx.storage;
    if (this.until && Date.now() >= this.until) await this.endEvent();
    if (this.dirty && this.project) {
      this.dirty = false;
      await s.put("project", this.project);
      await s.put("ladder", this.ladder);
    }
    if (this.chatDirty) {
      this.chatDirty = false;
      await s.put("chat", this.chat);
    }
    if (this.studioDirty) {
      this.studioDirty = false;
      await s.put("studio", this.studio.patch);
      if (this.boards.length) await s.put("boards", this.boards); else await s.delete("boards");
      // saved as if every carrier set theirs down where they stand: a hand doesn't outlive the room
      let lit = this.lanterns;
      for (const w of this.sockets.open()) { const p = this.sockets.who(w)?.peer; if (p) lit = dropLanterns(lit, p, this.stood.get(p)); }
      if (Object.keys(lit.moved).length) await s.put("lanterns", lit); else await s.delete("lanterns");
    }
    if (this.bucket && this.room && (this.project || this.studioUsed()) && this.backupDirty && (lastOut || Date.now() - this.backedUpAt >= BACKUP_EVERY_MS)) {
      this.backupDirty = false;
      this.backedUpAt = Date.now();
      try {
        const snaps: { at: number; project: unknown }[] = [];
        for (const at of this.ladder.snaps) { const p = await s.get(snapKey(at)); if (p) snaps.push({ at, project: p }); }
        const ladder = snaps.length ? { edited: this.ladder.edited, snaps } : undefined;
        await this.bucket.put(backupKey(this.room), JSON.stringify({ project: this.project, host: this.host, floor: this.floor, lock: this.lock || undefined, event: this.event || undefined, studio: this.studioUsed() ? this.studio.patch : undefined, boards: this.boards.length ? this.boards : undefined, designs: this.designs.length ? this.designs : undefined, instruments: this.instruments.length ? this.instruments : undefined, grants: this.grants, spin: this.spin, guests: this.guests ?? undefined, ladder }));
      } catch { this.backupDirty = true; }
    }
    // the last one out: undo goes with them, so only the takes on tracks and on the ladder are kept
    if (lastOut) {
      this.ladderTakes = this.offTracks(await this.ladderTakeIds());
      await this.dropTakes(new Set([...soundIds(this.project), ...this.ladderTakes]));
    }
    // a tiered room with people in it: this alarm is its closing time, or a save that now hands the alarm back to it
    if (this.session && this.sockets.open().length) {
      if (Date.now() >= this.session.until) await this.timeUp();
      else if (!this.dirty && !this.chatDirty && !this.studioDirty) await s.setAlarm(this.until ? Math.min(this.until, this.session.until) : this.session.until);
      return;
    }
    if (this.sockets.open().length) this.wake();
    if (!this.idleMs || this.sockets.open().length) return;
    if (!lastOut && this.idleAt && Date.now() >= this.idleAt) {
      // nobody came back: the room goes, groove and all
      await s.deleteAlarm();
      await this.dropTakes(new Set());
      this.ladderTakes.clear();
      for (const k of ["project", "chat", "studio", "boards", "designs", "instruments", "lanterns", "idleMs", "idleAt", "room", "host", "floor", "lock", "event", "eventBy", "eventUntil", "grants", "spin", "guests", "ladder", ...this.ladder.snaps.map(snapKey)]) await s.delete(k);
      this.ladder = { snaps: [], edited: 0 };
      if (this.bucket && this.room) for (const k of [backupKey(this.room), bounceKey(this.room)]) await this.bucket.delete(k).catch(() => {});
      this.project = null;
      this.chat = empty();
      this.studio = emptyStudio();
      this.boards = [];
      this.designs = [];
      this.instruments = [];
      this.lanterns = noLanterns("");
      this.idleAt = 0;
      this.host = "";
      this.floor = "free";
      this.lock = "";
      this.event = this.by = "";
      this.until = 0;
      this.grants = noGrants();
      this.guests = null;
      this.spin = noSpin();
      this.deckSides = [null, null];
      this.asks = {};
      return;
    }
    if (!this.project && !this.studioUsed() && !this.designs.length && !this.instruments.length) return; // nothing stored, nothing to clean up
    if (lastOut || !this.idleAt) {
      this.idleAt = Date.now() + this.idleMs;
      await s.put("idleMs", this.idleMs);
      await s.put("idleAt", this.idleAt);
    }
    await s.setAlarm(this.idleAt);
  }

  private save() {
    this.backupDirty = true;
    this.ladder = { ...this.ladder, edited: Date.now() };
    if (this.dirty) return;
    this.dirty = true;
    void this.ctx.storage.setAlarm(Date.now() + SAVE_AFTER_MS);
  }

  private saveStudio() {
    this.backupDirty = true;
    if (this.studioDirty) return;
    this.studioDirty = true;
    void this.ctx.storage.setAlarm(Date.now() + SAVE_AFTER_MS);
  }

  private saveChat() {
    if (this.chatDirty) return;
    this.chatDirty = true;
    void this.ctx.storage.setAlarm(Date.now() + SAVE_AFTER_MS);
  }

  private broadcast(m: ServerMsg | ChatServer | StudioServer | GrantServer | SpinServer | DesignServer | SharedServer | OnTrackServer, except?: RoomSocket) { this.sockets.broadcast(m, except); }

  private broadcastPeers() {
    this.broadcast({ t: "peers", n: this.sockets.open().length });
  }
}
