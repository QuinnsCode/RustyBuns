// The edge for walking together under workerd itself (#3706): `wrangler dev` runs src/edge/worker.ts and its Region
// Durable Objects with the real hibernation API, the ping auto-response, real upgrades and a real fetch to eqosys's
// JWKS. scripts/party.ts is the quick Bun stand-in with a meter on every room (the cost model's); this is the one that
// shows what only the runtime can, such as a Worker module the runtime refuses to start. Nothing here deploys.
//
//   bun scripts/edge.ts           serves /ws on :8790 with guests let in; `bun run dev` proxies the page's /ws here
//
// The page is served by vite (or not at all), so the assets directory only has to exist.
import { mkdirSync } from "node:fs";
import { join } from "node:path";
import { wranglerDev, wranglerIn } from "../../../scripts/wrangler-dev.ts";

const APP = new URL("..", import.meta.url).pathname;

/** The wrangler this app pins (package.json), or undefined before `bun install`. */
export const wranglerPath = () => wranglerIn(APP);

export interface EdgeOpts {
  /** `false` is the live door: every join needs an eqosys token. */
  guests?: boolean;
  /** The eqosys whose JWKS the Worker checks tokens against (a test's own). */
  eqosys?: string;
  /** How long a seat may go without a ping before the room closes it (the Region's DEAD_MS, 90 s live). */
  deadMs?: number;
  /** The account ids that may call a legend up (the Worker's OWNERS, edge/event.ts). */
  owners?: string;
  /** The wrangler to run (the pinned one by default). */
  bin?: string;
}

export interface Edge {
  url: string;
  /** What wrangler and the Worker have printed so far (the Region logs `region up with N seats` each time it is built). */
  log: () => string;
  stop: () => Promise<void>;
}

/** Start `wrangler dev` on `port` (a free one by default) and resolve once it is ready to take sockets. */
export async function serveEdge(port = 0, o: EdgeOpts = {}): Promise<Edge> {
  const bin = o.bin ?? wranglerPath();
  if (!bin) throw new Error("no wrangler: run bun install");
  mkdirSync(join(APP, "dist", "ui"), { recursive: true });
  const vars: Record<string, string> = { LOG_WAKES: "1" };
  if (o.guests !== false) vars.GUESTS = "1";
  if (o.eqosys) vars.EQOSYS_URL = o.eqosys;
  if (o.deadMs) vars.DEAD_MS = String(o.deadMs);
  if (o.owners) vars.OWNERS = o.owners;
  const { host, log, stop } = await wranglerDev({ bin, cwd: APP, port, vars });
  return { url: `ws://${host}`, log, stop };
}

if (import.meta.main) {
  const e = await serveEdge(Number(process.argv[2]) || 8790);
  console.log(`walking together under workerd: ${e.url}/ws (open the world with ?room=TEST1 in two tabs of \`bun run dev\`)`);
  process.on("SIGINT", () => void e.stop().then(() => process.exit(0)));
}
