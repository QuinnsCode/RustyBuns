// Cron Swanson on a plain Bun server: `bun src/main.ts`. One process holds the page, the API, the SQLite file
// and the ticker, so it runs the same on a laptop, under a desk or on Railway (Dockerfile, railway.json).
// Reads PORT, CRON_SWANSON_DB (default data/cron-swanson.sqlite; on Railway, a file on the mounted volume),
// CRON_SWANSON_OWNER (the email of the one eqosys account the page lets in; EQOSYS_URL says which eqosys, the live one
// unless set) and CRON_SWANSON_TOKEN (the bearer scripts and apps send, and the relay's secret). With neither of the
// two set, the API is open.
// CRON_SWANSON_RELAY (the relay Worker's URL, relay.ts) makes pages live: the server nudges it after each change.
// CRON_SWANSON_GATES=1 lets gate jobs run, on the owner's own machine only (gates.ts gatesOff).
// CRON_SWANSON_NTFY (an ntfy topic URL) pings the phone when a reminder fires.
import { mkdirSync } from "node:fs";
import { dirname } from "node:path";
import { TokenChecker } from "@rustybuns/util/token";
import page from "./page.html";
import { APP, EQOSYS } from "./api.ts";
import { api } from "./server.ts";
import { Store } from "./store.ts";
import { gatesOff, PARTS, withGates } from "./gates.ts";
import { deliver, startTicker, withPush } from "./ticker.ts";
import { relay } from "./live.ts";
import { ringPhone, startTimers } from "./timers.ts";
import { PORTS } from "@rustybuns/util/ports";

const file = process.env.CRON_SWANSON_DB ?? "data/cron-swanson.sqlite";
if (file !== ":memory:") mkdirSync(dirname(file), { recursive: true });
const store = new Store(file);
const token = process.env.CRON_SWANSON_TOKEN || undefined;
const email = process.env.CRON_SWANSON_OWNER?.trim() || undefined;
const owner = email ? { email, checker: new TokenChecker((process.env.EQOSYS_URL || EQOSYS).replace(/\/$/, ""), APP) } : undefined;
const relayUrl = process.env.CRON_SWANSON_RELAY || undefined;
const live = relayUrl ? relay(relayUrl, token) : null;
const topic = process.env.CRON_SWANSON_NTFY || undefined;
const nudge = live ? () => live.poke() : undefined;
const timers = startTimers(store, topic ? ringPhone(topic) : async () => "", console.error, nudge);
const changed = () => { timers.poke(); nudge?.(); };

// Open (neither set), it listens on this machine only, unless HOST says otherwise (HOST=0.0.0.0 for a box on the LAN).
const hostname = process.env.HOST || (token || owner ? undefined : "127.0.0.1");
const off = gatesOff(process.env, hostname), base = off ? deliver : withGates(deliver, PARTS);
const send = topic ? withPush(base, topic) : base;
const server = Bun.serve({
  idleTimeout: 255, // "Run now" on a gate answers when its script is done
  port: Number(process.env.PORT ?? PORTS.cronSwanson),
  ...(hostname && { hostname }),
  routes: { "/": page },
  fetch: api(store, { send, gates: !off, ...(token && { token }), ...(owner && { owner }), changed, ...(relayUrl && { live: new URL("/live", relayUrl.replace(/^http/, "ws")).href }) }),
  development: process.env.NODE_ENV !== "production",
});
startTicker(store, send, console.error, nudge);

console.log(`Cron Swanson on ${server.url} (bacron ticking each minute, ${file})`);
if (owner) console.log(`The page signs in through ${owner.checker.eqosys} and lets in ${owner.email} only.`);
if (relayUrl) console.log(`Pages go live through ${relayUrl}`);
if (topic) console.log("Reminders push to the ntfy topic in CRON_SWANSON_NTFY.");
if (!off) console.log("Gates are on: a gate job may run a checked-in script and wake an office worker.");
else if (process.env.CRON_SWANSON_GATES) console.warn(`Gates stay off: ${off}.`);
if (!token && !owner) console.warn("CRON_SWANSON_OWNER and CRON_SWANSON_TOKEN are unset: the API is open to anyone who can reach this port (never from another site, and only at localhost or an IP address).");
else if (!owner) console.warn("CRON_SWANSON_OWNER is unset: only callers with CRON_SWANSON_TOKEN get in, so the page can't sign in.");
