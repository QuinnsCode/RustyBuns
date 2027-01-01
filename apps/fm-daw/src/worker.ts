// Cloudflare shell. / and /green-room are one page (door.html: the landing page, or home once signed in); /desk serves the DAW at a new
// /sesh/<name>, and routes /ws?room=<name> to a World Durable Object, the same class the desktop
// host runs in-process. Each sesh is one shared groove. Visitors are anonymous: the Worker vouches a random id,
// the way the desktop host vouches its one local user. The Lobby counts the open
// rooms (MAX_ROOMS at once) and keeps the sign-up list for when they're all taken. A sesh can
// be private: the World keeps its code (hashed) and lets in only who brings it (?code= on /ws). GET /ice hands a guitar
// call its servers: a short-lived pass to Cloudflare's TURN relay when the TURN key is set, else STUN alone.
import World, { type WorldEnv } from "../packages/desktop/world.ts";
import Lobby, { IDLE_MS } from "./lobby.ts";
import { bounceFromPath, DOOR, seshFromPath, seshName } from "./sesh.ts";
import { HOME_FILE, MOVED } from "./page-names.ts";
import Profile from "./profile.ts";
import { partyOwner, PARTIES_MAX } from "./party-store.ts";
import { DESIGN_MAX } from "./studio/designs.ts";
import { isKind } from "./kept.ts";
import { isKeptPath, keptMax } from "./layout-store.ts";
import { STAGE_MAX } from "./stage-store.ts";
import { personId } from "./chat.ts";
import { RoomMintGate } from "@rustybuns/util/limits";
import { eqosysAt, peek, whoIs } from "@rustybuns/util/token";
import { sha256 } from "@rustybuns/util/bytes";
import { tierOf } from "./tiers.ts";
import { APP, EQOSYS } from "./account.ts";
import { browserIce, STUN, type IceReply } from "./guitar.ts";
import { privateJson } from "@rustybuns/util/http";
import Listen from "./listen.ts";
import { setFromPath } from "./dj/live-wire.ts";
export { World, Lobby, Profile, Listen };

const mintGate = new RoomMintGate();
// A few sign-ups a minute from one address (each one a new key, so the gate counts them all).
const signupGate = new RoomMintGate(3);
// Seshes one address files bounces for a minute (each a few MB in the bucket; a sesh's next bounce replaces its last).
const bounceGate = new RoomMintGate(6);
// New profiles saved a minute from one address (a profile is one person's key).
const profileGate = new RoomMintGate(10);
const KEY = /^[0-9a-f]{32,64}$/;
// Party saves a minute from one address: the builder saves a second or so after each change, so a busy minute is a few dozen.
const partyGate = new RoomMintGate(60);
// Relay passes a minute from one address: a page asks once when it opens, and again only after half a day.
const iceGate = new RoomMintGate(6);
// Listen links one address goes live on a minute (one per DJ; a few for a DJ trying tabs), and listeners it opens.
const liveGate = new RoomMintGate(3);
const earGate = new RoomMintGate(30);
// Sample files one address fetches a minute, each fetch counted: a sampled instrument is about 180 files, once (the browser keeps them).
const sampleGate = new RoomMintGate(600);
/** A sampler zone's address: /samples/<library>/<file> (src/sampler/library.ts `zoneUrl`). */
const SAMPLE_PATH = /^\/samples\/([a-z0-9-]{1,32})\/([A-Za-z0-9-]{1,40}\.wav)$/;
/** How long a relay pass lasts. A call set up on it stays up; a page asks again before it runs out. */
export const ICE_TTL_S = 86_400;

interface Env extends WorldEnv {
  ASSETS: { fetch(r: Request): Promise<Response> };
  WORLD: { idFromName(n: string): unknown; get(id: unknown): { fetch(r: Request): Promise<Response> } };
  LOBBY: NonNullable<WorldEnv["LOBBY"]>;
  /** One per person: their name and chat layout (src/profile.ts). */
  PROFILE: { idFromName(n: string): unknown; get(id: unknown): { fetch(r: Request): Promise<Response> } };
  /** One per live set: relays the DJ's stream to its listen link (src/listen.ts). */
  LISTEN: { idFromName(n: string): unknown; get(id: unknown): { fetch(r: Request): Promise<Response> } };
  /** Bearer token for GET /signups and GET /usage. Unset, neither can be read from outside. */
  SIGNUPS_TOKEN?: string;
  /** Cloudflare Realtime's TURN key: its id and API token. Unset, a call gets STUN alone. */
  TURN_KEY_ID?: string;
  TURN_KEY_API_TOKEN?: string;
  /** The sampler's recordings (src/sampler/library.ts). Unset (local dev without the bucket), /samples/ is a 404. */
  SAMPLES?: { get(key: string): Promise<{ body: ReadableStream; httpEtag: string } | null> };
}

/** The servers a guitar call may use: a TURN pass from Cloudflare when the key is set and answers, else STUN alone. */
async function iceServers(env: Env): Promise<IceReply> {
  if (env.TURN_KEY_ID && env.TURN_KEY_API_TOKEN) {
    const r = await fetch(`https://rtc.live.cloudflare.com/v1/turn/keys/${encodeURIComponent(env.TURN_KEY_ID)}/credentials/generate-ice-servers`, {
      method: "POST",
      headers: { Authorization: `Bearer ${env.TURN_KEY_API_TOKEN}`, "Content-Type": "application/json" },
      body: JSON.stringify({ ttl: ICE_TTL_S }),
    }).catch(() => null);
    const got = r?.ok ? browserIce(await r.json().catch(() => null)) : null;
    if (got) return { iceServers: got, ttl: ICE_TTL_S };
  }
  // no pass to keep: the page asks again for its next call, so a relay that comes back is used
  return { iceServers: STUN, ttl: 0 };
}

const sha = async (s: string) => new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(s)));
async function sameToken(given: string, want: string) {
  const [a, b] = await Promise.all([sha(given), sha(want)]);
  return a.every((x, i) => x === b[i]);
}

export default {
  async fetch(req: Request, env: Env) {
    const url = new URL(req.url);
    const ip = req.headers.get("CF-Connecting-IP");
    const lobby = () => env.LOBBY.get(env.LOBBY.idFromName("lobby"));
    if (url.pathname === "/ws") {
      const room = (url.searchParams.get("room") ?? "lobby").slice(0, 64);
      if (ip && !mintGate.allow(ip, room, Date.now())) return new Response("too many new rooms, try again in a minute", { status: 429, headers: { "Retry-After": "60" } });
      const headers = new Headers(req.headers);
      // signed in with eqosys (Qollab Studio): the room knows you by your eqosys id and name; anyone else is a random guest
      headers.delete("X-User-Name");
      // an event's room asks eqosys whether the event lets this guest in, with their own token (world.ts eventDoor)
      headers.delete("X-Eqosys-Token");
      // the tier a room opens in when this person is first into it (src/tiers.ts): a guest's, an account's, or the one
      // a role on their account names. A guest's rooms are counted by their address, hashed.
      headers.delete("X-Addr");
      let tier = tierOf(null);
      if (url.searchParams.has("token")) {
        const who = await whoIs(url, { app: APP, ...eqosysAt(env, EQOSYS), fallbackName: "Someone" });
        if (who instanceof Response) return who;
        headers.set("X-User-Id", who.uid);
        headers.set("X-User-Name", who.name);
        headers.set("X-Eqosys-Token", url.searchParams.get("token") ?? "");
        tier = tierOf(peek(url.searchParams.get("token") ?? "")?.access ?? []);   // whoIs checked its signature
      } else {
        headers.set("X-User-Id", crypto.randomUUID());
        if (ip) headers.set("X-Addr", await sha256(`room ${ip}`));
      }
      headers.set("X-Tier", tier);
      headers.set("X-Room", room);
      headers.set("X-Room-Idle-Ms", String(IDLE_MS));
      // a private sesh's code, as the page sent it; only the World knows whether it's right
      headers.delete("X-Sesh-Code");
      const code = url.searchParams.get("code")?.slice(0, 32);
      if (code) headers.set("X-Sesh-Code", code);
      return env.WORLD.get(env.WORLD.idFromName(room)).fetch(new Request(req, { headers }));
    }
    if ((url.pathname === "/" || url.pathname === "/desk") && req.method === "GET") {
      // an old ?room= link keeps its groove under the new address
      const old = url.searchParams.get("room")?.toLowerCase().replace(/[^a-z0-9-]/g, "-").slice(0, 64);
      // a bare visit is the landing page; the desk lives at /desk, which hands out a new sesh
      if (!old && url.pathname === "/") return env.ASSETS.fetch(new Request(new URL(HOME_FILE + url.search, url), req));
      const to = new URL(`/sesh/${old || seshName()}`, url);
      // the jam room's Open in QDAW (src/studio/jam-take.ts) brings its way back along
      const back = url.searchParams.get("back");
      if (back) to.searchParams.set("back", back);
      // and the track you sat at there (studio/jam-take.ts trackAsked)
      const track = url.searchParams.get("track");
      if (track && /^\d{1,3}$/.test(track)) to.searchParams.set("track", track);
      // the front door's "Just record" picks (src/quick-start.ts): what you play comes along to the new sesh's Start card
      const play = url.searchParams.get("play");
      if (play && /^[a-z]{1,12}$/.test(play)) to.searchParams.set("play", play);
      return Response.redirect(to.href, 302);
    }
    if (url.pathname === DOOR) return env.ASSETS.fetch(new Request(new URL(HOME_FILE + url.search, url), req));
    if (MOVED.some((m) => m === url.pathname) && req.method === "GET") return Response.redirect(new URL(DOOR + url.search, url).href, 302);
    const bounce = bounceFromPath(url.pathname);
    if (bounce) {
      // Any page may play a sesh's bounce (a DJ's decks on another site), so the read is open to every origin.
      const cors = { "Access-Control-Allow-Origin": "*", "Access-Control-Expose-Headers": "X-Bpm" };
      if (req.method === "OPTIONS") return new Response(null, { status: 204, headers: { ...cors, "Access-Control-Allow-Methods": "GET" } });
      if (req.method === "PUT" && ip && !bounceGate.allow(ip, bounce, Date.now())) return new Response("try again in a minute", { status: 429, headers: { "Retry-After": "60" } });
      const headers = new Headers({ "X-Room": bounce });
      const code = url.searchParams.get("code")?.slice(0, 32);
      if (code) headers.set("X-Sesh-Code", code);
      if (ip) headers.set("CF-Connecting-IP", ip);
      const len = req.headers.get("Content-Length");
      if (len) headers.set("Content-Length", len);
      const key = url.searchParams.get("key")?.slice(0, 128);
      const to = new URL("https://world/bounce");
      if (key) to.searchParams.set("key", key);
      const bpm = url.searchParams.get("bpm");
      if (bpm) to.searchParams.set("bpm", bpm.slice(0, 16));
      const r = await env.WORLD.get(env.WORLD.idFromName(bounce)).fetch(new Request(to, { method: req.method, headers, body: req.method === "PUT" ? req.body : undefined }));
      const out = new Response(r.body, r);
      if (req.method === "GET") for (const [k, v] of Object.entries(cors)) out.headers.set(k, v);
      return out;
    }
    const set = setFromPath(url.pathname);
    if (set) {
      // the page at /listen/<id>; its socket at /listen/<id>/ws (?dj=<key> for the DJ going live). The page is asked for
      // without .html: Cloudflare redirects /listen.html to /listen, and the listener loses the id.
      if (!url.pathname.endsWith("/ws")) return env.ASSETS.fetch(new Request(new URL("/listen", url), req));
      const dj = url.searchParams.has("dj");
      if (ip && !(dj ? liveGate : earGate).allow(ip, dj ? set : crypto.randomUUID(), Date.now())) return new Response("try again in a minute", { status: 429, headers: { "Retry-After": "60" } });
      return env.LISTEN.get(env.LISTEN.idFromName(set)).fetch(req);
    }
    if (seshFromPath(url.pathname)) return env.ASSETS.fetch(new Request(new URL("/", url), req));
    if (url.pathname === "/me" && (req.method === "GET" || req.method === "PUT")) {
      // the key stays in the browser and this request; the profile is filed under its hash
      const key = req.headers.get("X-User-Key") ?? "";
      if (!KEY.test(key)) return new Response("no key", { status: 400 });
      const id = await personId(key);
      if (req.method === "PUT" && ip && !profileGate.allow(ip, id, Date.now())) return new Response("try again in a minute", { status: 429, headers: { "Retry-After": "60" } });
      const body = req.method === "PUT" ? (await req.text()).slice(0, 4096) : undefined;
      return env.PROFILE.get(env.PROFILE.idFromName(id)).fetch(new Request("https://profile/", { method: req.method, body }));
    }
    const kept = isKind(url.pathname.slice(1));
    const designs = url.pathname === "/designs" || kept;
    if ((url.pathname === "/parties" || url.pathname === "/stage-builds" || isKeptPath(url.pathname) || designs) && (req.method === "GET" || req.method === "PUT" || (designs && req.method === "DELETE"))) {
      // your Qevent parties (#5932), Stage Builder builds (#6583), designs (#6623), Green Room column and colour scheme on your eqosys account: only with a token (a bare uid is a guest's, and a guest has none)
      if (!url.searchParams.has("token")) return new Response("sign in with eqosys", { status: 401 });
      const who = await whoIs(url, { app: APP, ...eqosysAt(env, EQOSYS), fallbackName: "Someone" });
      if (who instanceof Response) return who;
      const owner = await partyOwner(who.uid);
      if (req.method !== "GET" && ip && !partyGate.allow(ip, crypto.randomUUID(), Date.now())) return new Response("try again in a minute", { status: 429, headers: { "Retry-After": "60" } });
      const body = req.method === "PUT" ? (await req.text()).slice(0, (designs ? DESIGN_MAX : url.pathname === "/parties" ? PARTIES_MAX : isKeptPath(url.pathname) ? keptMax(url.pathname) : STAGE_MAX) + 1) : undefined;
      return env.PROFILE.get(env.PROFILE.idFromName(`parties:${owner}`)).fetch(new Request(`https://profile${url.pathname}${designs ? `?id=${encodeURIComponent(url.searchParams.get("id") ?? "")}` : ""}`, { method: req.method, body, headers: { "X-Party-Owner": owner } }));
    }
    const liveOf = /^\/party\/([0-9a-f]{24})$/.exec(url.pathname)?.[1];
    if (liveOf && req.method === "GET") {
      // the live party as its join link reads it: the scene on stage, its time and its room
      return env.PROFILE.get(env.PROFILE.idFromName(`parties:${liveOf}`)).fetch(new Request("https://profile/live", { headers: { "X-Party-Owner": liveOf } }));
    }
    if (url.pathname === "/ice" && req.method === "GET") {
      // each ask its own key, so a burst in one millisecond counts every one
      if (ip && !iceGate.allow(ip, crypto.randomUUID(), Date.now())) return new Response("try again in a minute", { status: 429, headers: { "Retry-After": "60" } });
      return privateJson(await iceServers(env));
    }
    const sample = SAMPLE_PATH.exec(url.pathname);
    if (sample && req.method === "GET") {
      if (ip && !sampleGate.allow(ip, crypto.randomUUID(), Date.now())) return new Response("try again in a minute", { status: 429, headers: { "Retry-After": "60" } });
      const got = await env.SAMPLES?.get(`${sample[1]}/${sample[2]}`);
      if (!got) return new Response("not found", { status: 404 });
      // a recording never changes under its name: the browser keeps it
      return new Response(got.body, { headers: { "Content-Type": "audio/wav", "Cache-Control": "public, max-age=31536000, immutable", ETag: got.httpEtag } });
    }
    if (url.pathname === "/rooms" && req.method === "GET") return lobby().fetch("https://lobby/status");
    if (url.pathname === "/signup" && req.method === "POST") {
      if (ip && !signupGate.allow(ip, String(Date.now()), Date.now())) return new Response("try again in a minute", { status: 429, headers: { "Retry-After": "60" } });
      return lobby().fetch("https://lobby/signup", { method: "POST", body: (await req.text()).slice(0, 4096) });
    }
    if ((url.pathname === "/signups" || url.pathname === "/usage") && req.method === "GET") {
      // the sign-up lists (?list=paid for the paid waitlist, ?list=learn for who wants the lessons, &wants for a count of what) and the live sets' usage, for the owner's token only
      const given = req.headers.get("Authorization")?.replace(/^Bearer /, "") ?? "";
      if (!env.SIGNUPS_TOKEN || !(await sameToken(given, env.SIGNUPS_TOKEN))) return new Response("not found", { status: 404 });
      const list = url.searchParams.get("list");
      return lobby().fetch(`https://lobby${url.pathname}${url.pathname === "/signups" && list ? `?list=${encodeURIComponent(list.slice(0, 16))}${url.searchParams.has("wants") ? "&wants" : ""}` : ""}`);
    }
    return env.ASSETS.fetch(req);
  },
};
