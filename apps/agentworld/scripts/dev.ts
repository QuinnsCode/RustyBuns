// `bun run dev`: the page and its relay in one Bun server, so an agent on this machine connects the way it would to
// the deployed one (http://localhost:4799/r/<room>, the Connect box's lines). Bun bundles index.html itself. Rooms,
// their saved worlds and Agent Galaxy live in memory for as long as the server runs, and each room's Artifacts repo
// in a temp folder that goes with it (needs `git`). `--port 4799` (or `--port 0`).
// `--with-parent` (the tests): exit once whoever started it has, so a bailed test run, which skips `afterAll`, doesn't
// leave this holding its output open until CI's 10 minute kill.
// Sign-in tokens are checked against EQOSYS_URL's keys (a local eqosys, or a test's), else the live eqosys's.
import { onPortOrFree, portArg } from "@rustybuns/util/ports";
import { json, parseJson } from "@rustybuns/util/http";
import { TokenBucket } from "@rustybuns/util/limits";
import type { ServerWebSocket } from "bun";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { gitHttp, LocalArtifacts } from "../../../packages/shell-bun/src/bindings/artifacts.ts";
import about from "../about.html";
import index from "../index.html";
import viewer from "../view.html";
import privacy from "../privacy.html";
import yourData from "../your-data.html";
import { AGENT_MCP, keyedRoom, toRoom } from "../src/agentKey.ts";
import { Galaxy, type FromGalaxy, type Hub, joined, left, memoryKv, walked, type Walker } from "../src/galaxy.ts";
import { LIB_HEADERS } from "../src/kitLibs.ts";
import { fromPage, linksFor, Relay } from "../src/relay.ts";
import { Budget, MODELS_MAX, roomSpend } from "../src/budget.ts";
import { filesHttp, memoryBucket } from "../src/files.ts";
import { Home } from "../src/home.ts";
import { KEEP_AFTER_MS, Saved } from "../src/saved.ts";
import { pictureBucket, pictureHttp, type Pictures, roomPictures, shareHttp, viewHttp, withCard } from "../src/share.ts";
import { agentStream } from "../src/stream.ts";
import { ROOM } from "../src/tools.ts";
import { EQOSYS, whoSent } from "../src/who.ts";
import { kitLibs } from "./kit-libs.ts";

const port = portArg(process.argv[process.argv.indexOf("--port") + 1], "agentWorld");
if (process.argv.includes("--with-parent")) {
  const parent = process.ppid;
  setInterval(() => { if (process.ppid !== parent) process.exit(0); }, 500).unref();
}
/** A socket is a room's page, or a player walking the galaxy (the same limits as the Durable Object's). */
type Tag = { room: string; walker?: Walker; bucket?: TokenBucket };

const repoDir = mkdtempSync(join(tmpdir(), "agentworld-artifacts-"));
process.once("exit", () => rmSync(repoDir, { recursive: true, force: true }));
for (const s of ["SIGINT", "SIGTERM"] as const) process.once(s, () => process.exit(0));
const artifacts = new LocalArtifacts(repoDir, "agentworld");
const git = Bun.serve({ port: 0, hostname: "127.0.0.1", fetch: (req) => gitHttp(req, [artifacts]) });
artifacts.remoteBase = `http://127.0.0.1:${git.port}`;
// The Galaxy's count of what has been stored, for every room.
const budget = new Budget(memoryKv()), modelBudget = new Budget(memoryKv(), MODELS_MAX);
// The R2 bucket, in memory.
const bucket = memoryBucket();
const rooms = new Map<string, { relay: Relay; saved: Saved; home: Home; pages: ServerWebSocket<Tag>[]; pictures: Pictures; uploads: ReturnType<typeof pictureBucket> }>();
const roomFor = (id: string) => {
  let r = rooms.get(id);
  if (!r) {
    const pages: ServerWebSocket<Tag>[] = [];
    let picture: Uint8Array<ArrayBuffer> | undefined;
    // The Durable Object's alarm: one timer at a time.
    let timer: ReturnType<typeof setTimeout> | undefined;
    const later = () => { timer ??= setTimeout(() => { timer = undefined; void saved.keep().catch((e: unknown) => console.warn(`keeping ${id}: ${e}`)); }, KEEP_AFTER_MS); };
    const kv = memoryKv(), spend = roomSpend(kv, budget.spend);
    const pictures = roomPictures({ get: async () => picture, put: async (bytes) => { picture = bytes; } }, kv);
    const saved: Saved = new Saved(kv, { repos: artifacts, spend, later });
    const home = new Home(kv, saved, id, { bucket, repos: artifacts, spend: roomSpend(kv, modelBudget.spend, "r:models"), free: modelBudget.free });
    r = { pages, pictures, uploads: pictureBucket(), saved, home, relay: new Relay(() => { const p = pages.at(-1); return p ? Object.assign((frame: string) => { p.send(frame); }, { drop: () => p.close(4000, "not answering") }) : null; }, undefined, home) };
    rooms.set(id, r);
  }
  return r;
};

/** Each view link's room, and each shared room's view. */
const views = new Map<string, string>(), shared = new Map<string, string>();

/** The bundled page (at /__page) with its link preview, as the Worker serves the built one. */
const card = async (req: Request, srv: { url: URL }) =>
  withCard(await fetch(new URL(new URL(req.url).pathname.startsWith("/v/") ? "/__view" : "/__page", srv.url)), new URL(req.url), async (picture) => {
    const [, api, id = ""] = picture.match(/^\/api\/(r|view)\/([^/]+)/) ?? [];
    return (await rooms.get((api === "view" ? views.get(id) : id) ?? "")?.pictures.get()) !== undefined;
  });

const galaxy = new Galaxy(memoryKv(), (req) => whoSent(req, { eqosys: process.env.EQOSYS_URL || EQOSYS }), artifacts);
const walkers = new Set<ServerWebSocket<Tag>>();
const hub: Hub<ServerWebSocket<Tag>> = {
  list: () => [...walkers].flatMap((s) => (s.data.walker ? [{ s, p: s.data.walker }] : [])),
  save: (s, p) => { s.data.walker = p; },
  send: (s, m: FromGalaxy) => s.send(JSON.stringify(m)),
};
/** A room's own doors: its picture, its saved world, the agents' tools. The Galaxy asks the first two for a plot. */
const roomHttp = (req: Request, room: string, rest: string) => {
  const r = roomFor(room);
  if (rest === "/share") return shareHttp(req, async () => shared.get(room), async (view) => { shared.set(room, view); views.set(view, room); }, async (view) => { shared.delete(room); views.delete(view); });
  if (rest === "/picture") return pictureHttp(req, r.pictures, r.uploads);
  if (rest === "/world") return r.saved.http(req);
  if (rest === "/made") return r.saved.http(req, true);
  if (rest === "/files" || rest.startsWith("/files/")) return filesHttp(req, r.home.models, r.home.uploads, room, rest);
  return r.relay.http(req, rest, linksFor(new URL(req.url).origin, room));
};

/** The kit's three.js, as the build writes it for Cloudflare. */
const libs = Object.fromEntries(Object.entries(await kitLibs()).map(([path, js]) => [path, () => new Response(js, { headers: { ...LIB_HEADERS, "Content-Type": "text/javascript" } })]));

const { server, moved } = onPortOrFree(port, (p) => Bun.serve<Tag>({
  port: p,
  // This Mac only: the room link is the key, so other machines on the same Wi-Fi shouldn't get a door at all.
  hostname: "127.0.0.1",
  routes: { ...libs, "/about": about, "/privacy": privacy, "/your-data": yourData, "/__page": index, "/__view": viewer, "/v/:view": card, "/": card, "/r/:room": card, "/world": card, "/og.jpg": () => new Response(Bun.file(new URL("../public/og.jpg", import.meta.url))) },
  async fetch(req, srv) {
    const url = new URL(req.url);
    if (url.pathname.startsWith("/.well-known/")) return json({ error: "no sign-in: the room's link is its key" }, 404);
    if (url.pathname === "/api/galaxy" || url.pathname.startsWith("/api/galaxy/") || url.pathname === "/api/me/world" || url.pathname.startsWith("/api/me/folder")) {
      const rest = url.pathname.startsWith("/api/me/") ? url.pathname.slice("/api".length) : url.pathname.slice("/api/galaxy".length);
      if (rest === "/socket") {
        const w = await galaxy.seat(req);
        if (w instanceof Response) return w;
        return srv.upgrade(req, { data: { room: "", walker: w, bucket: new TokenBucket(12, 24, Date.now()) } }) ? undefined : json({ error: "this is the galaxy's socket" }, 426);
      }
      return galaxy.http(req, rest, (room, path) => roomHttp(new Request(`${url.origin}/api/r/${room}${path}`), room, path));
    }
    // An agent's open stream is quiet between pings: Bun's idle timeout would cut it.
    const hold = (room: string) => {
      srv.timeout(req, 0);
      const { relay } = roomFor(room);
      return agentStream(req, (id, open) => (open ? relay.hold(id) : relay.release(id)));
    };
    // The keyed door, as the Worker has it.
    if (url.pathname === AGENT_MCP) {
      const k = await keyedRoom(req, (key) => galaxy.keyRoom(key));
      if (k instanceof Response) return k;
      if (req.method === "GET") return hold(k.room);
      return roomHttp(await toRoom(req, k.room, k.key), k.room, "/mcp");
    }
    if (url.pathname.startsWith("/api/view/")) return viewHttp(req, async (view) => views.get(view), (room, rest, init) => roomHttp(new Request(`${url.origin}/api/r/${room}${rest}`, init), room, rest));
    const m = url.pathname.match(/^\/api\/r\/([^/]+)(\/.*)?$/);
    if (!m || !ROOM.test(m[1]!)) return json({ error: "not a room: /api/r/<room>/tools" }, 404);
    const [, room, rest = ""] = m;
    if (rest === "/socket" && !fromPage(req)) return json({ error: "only this site's page may hold the room" }, 403);
    if (rest === "/socket") return srv.upgrade(req, { data: { room: room! } }) ? undefined : json({ error: "this is the page's socket" }, 426);
    if (rest === "/mcp" && req.method === "GET") return hold(room!);
    return roomHttp(req, room!, rest);
  },
  websocket: {
    open(ws) {
      const w = ws.data.walker;
      if (!w) { const r = roomFor(ws.data.room); r.pages.push(ws); void r.relay.greet((frame) => ws.send(frame)); return; }
      // One socket per player: another tab of the same room takes the character over.
      for (const o of walkers) if (o.data.walker?.id === w.id) { walkers.delete(o); o.close(4001, "replaced"); }
      walkers.add(ws);
      joined(hub, ws, w);
    },
    message(ws, raw) {
      if (typeof raw !== "string") return;
      if (!ws.data.walker) { roomFor(ws.data.room).relay.heard(parseJson(raw)); return; }
      if (raw.length <= 256 && ws.data.bucket?.take(Date.now())) walked(hub, ws, parseJson(raw));
    },
    close(ws) {
      const w = ws.data.walker;
      if (!w) { const r = roomFor(ws.data.room); r.pages.splice(r.pages.indexOf(ws), 1); return; }
      if (walkers.delete(ws)) left(hub, ws, w);
    },
  },
  development: true,
}));

console.log(`Agent World: http://127.0.0.1:${server.port}${moved ? ` (${port} was taken)` : ""}`);
