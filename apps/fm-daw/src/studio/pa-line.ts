// The room's PA: one player's set (the DJ decks' master, src/dj/) out to everyone in the sesh, in stereo, by WebRTC,
// and everyone else's set in. The player says so on the live line ({ t: "pa", on }), each listener asks for a call
// (`want`), and the player calls them with the stream, Opus at 256 kb/s in stereo with no silence suppression, so a
// breakdown's quiet stays music. A set comes in through a media element (Chrome only lets a remote stream into Web
// Audio once one holds it), then its level (your mute, the room's PA level), into `to`: the room's speakers (pa-room.ts)
// play it from where they stand, heard from where you stand. You hear your own set from the decks, not from here.
// Signals go through the sesh's World (`send`), on the lines `pa-out` (the player's side) and `pa-in` (a listener's).
// A listener asks again for as long as the set is on; after LOST_AFTER tries that didn't connect the page says so (`lost`).
import { limiter, PEER_DEFAULT } from "./limiter.ts";
import { otherEnd, tuneOpus, type IceServer, type Line, type RtcServer, type Signal } from "../guitar.ts";

/** Opus's ceiling for a set, bits a second: a stereo mix wants twice a guitar's. */
export const PA_BITRATE = 256_000;
/** How long one try may take, ms. Chrome fails a call 15 s after its routes prove dead, but one with no route at all never says. */
export const TRY_MS = 16_000;
/** From a try that failed to the next, ms. */
const AGAIN_MS = 1500;
/** Tries that didn't connect before the listener is told. */
export const LOST_AFTER = 3;
/** How long an answer about the servers is used again, ms: GET /ice hands out six a minute to one address. */
const ICE_MS = 60_000;
/** What the page says while these players' sets can't get through to you ("" when they all can). */
export const lostWords = (names: string[]) => (names.length ? `${names.join(" and ")}'s set can't reach you. Still trying` : "");

interface Call { pc: RTCPeerConnection; peer: number; line: Line; early: RTCIceCandidateInit[] }
interface Heard { tag: HTMLAudioElement; src: MediaStreamAudioSourceNode; limit: ReturnType<typeof limiter>; gain: GainNode; name: string }

export class PaLine {
  private mine: MediaStream | null = null;
  private calls = new Map<string, Call>();
  private heard = new Map<number, Heard>();
  /** Who says they're playing a set, and what's on. */
  private live = new Map<number, string>();
  private levels = new Map<number, number>();
  /** The sets asked for and not here yet: how many tries didn't connect, and what comes next (this one's end, or another). */
  private tries = new Map<number, { failed: number; next: ReturnType<typeof setTimeout> }>();
  private servers: { at: number; list: Promise<IceServer[]> } | null = null;
  private last: Promise<void> = Promise.resolve();
  /** The room's PA level for every set coming in (0 to 1). */
  private master = 1;
  /** The listener's ceiling for anyone else's set or mic, dBFS (limiter.ts). */
  private peerDb = PEER_DEFAULT;

  constructor(private ctx: AudioContext, private to: AudioNode, private send: (to: number, line: Line, s: Signal) => void, private ice: () => Promise<IceServer[]>) {}

  /** The loudest anyone else's set may be for you, dBFS: each one through its own limiter before the room's speakers. */
  ceiling(db: number) {
    this.peerDb = db;
    for (const h of this.heard.values()) h.limit.set(db);
  }

  /** Play `stream` to the room: anyone who asks gets a call. Calls already up carry on with the new stream. */
  start(stream: MediaStream) {
    this.mine = stream;
    for (const c of this.calls.values()) if (c.line === "pa-out") for (const s of c.pc.getSenders()) { const t = stream.getAudioTracks()[0]; if (t) void s.replaceTrack(t); }
  }
  /** Stop playing to the room: every call carrying it hangs up. */
  stop() {
    this.mine = null;
    for (const c of [...this.calls.values()]) if (c.line === "pa-out") this.hang(c);
  }
  playing() { return !!this.mine; }

  /** `peer` says they're playing a set (or stopped): ask them for it, or let it go. */
  heardSay(peer: number, on: boolean, name = "") {
    if (on) { const had = this.live.has(peer); this.live.set(peer, name); if (!had || !this.heard.has(peer)) this.ask(peer); }
    else { this.live.delete(peer); this.settled(peer); this.drop(peer); }
  }
  /** Whose set is on and can't get here: LOST_AFTER tries failed and none has connected since. */
  lost(): number[] { return [...this.tries].filter(([, t]) => t.failed >= LOST_AFTER).map(([peer]) => peer); }
  /** Ask for `peer`'s set, and count it as failed if it isn't connected in TRY_MS. */
  private ask(peer: number) {
    this.wait(peer, TRY_MS, () => this.missed(peer));
    this.send(peer, "pa-in", { k: "want" });
  }
  /** That try didn't connect, or the call dropped: ask again while the set is still on, so a blip doesn't end the night. */
  private missed(peer: number) {
    const c = this.calls.get(key(peer, "pa-in"));
    if (c) this.hang(c);
    this.drop(peer);
    this.wait(peer, AGAIN_MS, () => this.ask(peer), 1);
  }
  private wait(peer: number, ms: number, then: () => void, failed = 0) {
    const t = this.tries.get(peer);
    clearTimeout(t?.next);
    this.tries.set(peer, { failed: (t?.failed ?? 0) + failed, next: setTimeout(then, ms) });
  }
  /** It connected, or it's over: nothing more to try. */
  private settled(peer: number) { clearTimeout(this.tries.get(peer)?.next); this.tries.delete(peer); }
  /** They left: every call with them goes. */
  gone(peer: number) { this.live.delete(peer); this.settled(peer); this.drop(peer); for (const l of ["pa-out", "pa-in"] as const) { const c = this.calls.get(key(peer, l)); if (c) this.hang(c); } }
  /** How loud `peer`'s set is for you (0 muted, 1 as played). */
  level(peer: number, v: number) { this.levels.set(peer, v); this.apply(peer); }
  /** The room's PA level, for every set. */
  setMaster(v: number) { this.master = Math.max(0, Math.min(1, v)); for (const p of this.heard.keys()) this.apply(p); }
  private apply(peer: number) { const h = this.heard.get(peer); if (h) h.gain.gain.setTargetAtTime(this.master * (this.levels.get(peer) ?? 1), this.ctx.currentTime, 0.02); }

  /** A signal from the World on a PA line. The line is the sender's side, so the call here is the other end of it. */
  signal(m: RtcServer): Promise<void> {
    // one at a time: a route that comes right behind its offer would find no call yet, and be lost
    const done = this.last.then(() => this.handle(m));
    this.last = done.catch(() => {});
    return done;
  }
  private iceServers(): Promise<IceServer[]> {
    if (!this.servers || Date.now() - this.servers.at > ICE_MS) this.servers = { at: Date.now(), list: this.ice() };
    return this.servers.list;
  }
  private async handle(m: RtcServer) {
    const { from, s } = m, here = otherEnd(m.line);
    if (s.k === "want") { if (here === "pa-out" && this.mine) await this.callOut(from, await this.iceServers()); return; }
    // an offer for a set that has since gone off, or after its player left, would be a call nobody hangs up
    if (s.k === "sdp" && s.type === "offer" && here === "pa-in") { if (this.live.has(from)) await this.answer(from, s.sdp, await this.iceServers()); return; }
    const c = this.calls.get(key(from, here));
    if (!c) return;
    if (s.k === "sdp" && s.type === "answer" && here === "pa-out") {
      await c.pc.setRemoteDescription({ type: "answer", sdp: s.sdp });
      for (const x of c.early.splice(0)) await c.pc.addIceCandidate(x).catch(() => {});
      return;
    }
    if (s.k === "ice") {
      const cand: RTCIceCandidateInit = { candidate: s.candidate, sdpMid: s.mid || null, sdpMLineIndex: s.index };
      if (c.pc.remoteDescription) await c.pc.addIceCandidate(cand).catch(() => {});
      else c.early.push(cand);
    }
  }

  /** The sets as data, for the harness: who's on and what, and each call's state. */
  state() {
    return {
      playing: !!this.mine,
      live: [...this.live].map(([peer, name]) => ({ peer, name, heard: this.heard.has(peer) })),
      lost: this.lost(),
      calls: [...this.calls.values()].map((c) => ({ peer: c.peer, line: c.line, state: c.pc.connectionState })),
    };
  }

  private async callOut(peer: number, ice: IceServer[]) {
    const was = this.calls.get(key(peer, "pa-out"));
    if (was) this.hang(was);
    const c = this.call(peer, "pa-out", ice);
    for (const t of this.mine?.getAudioTracks() ?? []) {
      const tx = c.pc.addTransceiver(t, { direction: "sendonly", streams: [this.mine!] });
      const p = tx.sender.getParameters();
      if (p.encodings?.length) { p.encodings[0].maxBitrate = PA_BITRATE; p.encodings[0].priority = "high"; }
      await tx.sender.setParameters(p).catch(() => {});
    }
    const offer = await c.pc.createOffer();
    const sdp = tuneOpus(offer.sdp ?? "", { stereo: true, bitrate: PA_BITRATE });
    await c.pc.setLocalDescription({ type: "offer", sdp });
    this.send(peer, "pa-out", { k: "sdp", type: "offer", sdp });
  }
  private async answer(peer: number, offer: string, ice: IceServer[]) {
    const was = this.calls.get(key(peer, "pa-in"));
    if (was) this.hang(was);
    const c = this.call(peer, "pa-in", ice);
    c.pc.ontrack = (e) => this.hear(peer, e.streams[0] ?? new MediaStream([e.track]));
    await c.pc.setRemoteDescription({ type: "offer", sdp: offer });
    for (const x of c.early.splice(0)) await c.pc.addIceCandidate(x).catch(() => {});
    const a = await c.pc.createAnswer();
    const sdp = tuneOpus(a.sdp ?? "", { stereo: true, bitrate: PA_BITRATE });
    await c.pc.setLocalDescription({ type: "answer", sdp });
    this.send(peer, "pa-in", { k: "sdp", type: "answer", sdp });
  }
  private hear(peer: number, stream: MediaStream) {
    this.drop(peer);
    const tag = new Audio(); tag.muted = true; tag.srcObject = stream; void tag.play().catch(() => {});
    const src = this.ctx.createMediaStreamSource(stream), limit = limiter(this.ctx, this.peerDb), gain = new GainNode(this.ctx, { gain: 0 });
    src.connect(limit.node).connect(gain).connect(this.to);
    this.heard.set(peer, { tag, src, limit, gain, name: this.live.get(peer) ?? "" });
    this.apply(peer);
  }
  private drop(peer: number) {
    const h = this.heard.get(peer);
    if (!h) return;
    h.src.disconnect(); h.limit.node.disconnect(); h.gain.disconnect(); h.tag.srcObject = null;
    this.heard.delete(peer);
    const c = this.calls.get(key(peer, "pa-in"));
    if (c) this.hang(c);
  }
  private call(peer: number, line: Line, iceServers: IceServer[]): Call {
    const pc = new RTCPeerConnection({ iceServers });
    const c: Call = { pc, peer, line, early: [] };
    pc.onicecandidate = (e) => this.send(peer, line, { k: "ice", candidate: e.candidate?.candidate ?? "", mid: e.candidate?.sdpMid ?? "", index: e.candidate?.sdpMLineIndex ?? 0 });
    pc.onconnectionstatechange = () => {
      if (this.calls.get(key(peer, line)) !== c) return;
      if (pc.connectionState === "connected" && line === "pa-in") this.settled(peer);
      if (pc.connectionState === "failed") { if (line === "pa-in" && this.live.has(peer)) this.missed(peer); else this.hang(c); }
    };
    this.calls.set(key(peer, line), c);
    return c;
  }
  private hang(c: Call) {
    if (this.calls.get(key(c.peer, c.line)) === c) this.calls.delete(key(c.peer, c.line));
    c.pc.ontrack = null; c.pc.onicecandidate = null; c.pc.onconnectionstatechange = null;
    c.pc.close();
  }
}

const key = (peer: number, line: Line) => `${peer}:${line}`;
