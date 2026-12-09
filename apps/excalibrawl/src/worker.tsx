import { env } from "cloudflare:workers";
import { render, route } from "rwsdk/router";
import { defineApp } from "rwsdk/worker";
import { MATCH_ID } from "./archive.ts";
import { check } from "@rustybuns/util/guard";
import { toExcalidraw } from "./engine/excalidraw.ts";
import { Replay } from "./live-wire.ts";
import { mcp, onTheHour, readPen, type PenStore } from "./mcp.ts";
import { eqosysAt } from "@rustybuns/util/token";
import { EQOSYS, fightPrompt } from "./board.ts";
import { Document } from "./app/Document.tsx";
import { setCommonHeaders } from "./app/headers.ts";
import { Home } from "./app/pages/Home.tsx";

export { Arena } from "./arena.ts";

const arena = () => env.ARENA.get(env.ARENA.idFromName("live"));

// Replays are public and read-only: anyone's office (or page) can fetch them.
const publicJson = (body: BodyInit | null, maxAge: number, status = 200) =>
  new Response(body, { status, headers: { "content-type": "application/json", "cache-control": `public, max-age=${maxAge}`, "access-control-allow-origin": "*" } });

// A drawing as a file to open in Excalidraw.
const excalidrawFile = (name: string, scenes: Parameters<typeof toExcalidraw>[0], cache: string) =>
  new Response(JSON.stringify(toExcalidraw(scenes, "excalibrawl")), { headers: {
    "content-type": "application/json", "content-disposition": `attachment; filename="${name}.excalidraw"`, "cache-control": cache, "access-control-allow-origin": "*",
  } });

// The MCP door's practice canvases sit in the archive bucket, under pens/.
const pens: PenStore = {
  get: async (key) => (await env.ARCHIVE?.get(key))?.json() ?? null,
  put: async (key, value) => (env.ARCHIVE ? env.ARCHIVE.put(key, value, { httpMetadata: { contentType: "application/json" } }) : undefined),
};

const app = defineApp([
  setCommonHeaders(),
  route("/api/live", ({ request }) => arena().fetch(request)),
  route("/api/matches", async () => {
    const index = await env.ARCHIVE?.get("index.json");
    return publicJson(index ? index.body : "[]", 60);
  }),
  route("/api/matches/:id", async ({ params }) => {
    if (!MATCH_ID.test(params.id)) return publicJson('{"error":"bad id"}', 60, 400);
    const m = await env.ARCHIVE?.get(`matches/${params.id}.json`);
    // A finished fight never changes.
    return m ? publicJson(m.body, 31_536_000) : publicJson('{"error":"not found"}', 60, 404);
  }),
  // A finished fight as a .excalidraw file: every side's final shapes, side by side.
  route("/api/matches/:id/excalidraw", async ({ params }) => {
    if (!MATCH_ID.test(params.id)) return publicJson('{"error":"bad id"}', 60, 400);
    const m = check(Replay, await (await env.ARCHIVE?.get(`matches/${params.id}.json`))?.json());
    return m ? excalidrawFile(`excalibrawl-${m.id}`, m.scenes, "public, max-age=31536000") : publicJson('{"error":"not found"}', 60, 404);
  }),
  // The pen as a remote MCP server (src/mcp.ts), and each session's drawing as a .excalidraw file.
  route("/api/mcp", ({ request }) => mcp(request, {
    store: pens,
    allow: async (req) => (await env.MCP_LIMIT?.limit({ key: req.headers.get("cf-connecting-ip") ?? "local" }))?.success ?? true,
  })),
  route("/api/pens/:id/excalidraw", async ({ params }) => {
    const d = await readPen(pens, params.id);
    return d ? excalidrawFile(`excalibrawl-${params.id}`, [d.scene], "no-store") : publicJson('{"error":"not found"}', 0, 404);
  }),
  // Local dev only: start a practice fight now instead of waiting for the hour.
  route("/api/practice", async () =>
    import.meta.env.VITE_IS_DEV_SERVER ? Response.json(await arena().start()) : new Response("not here", { status: 404 })),
  // Local dev with EXCALIBRAWL_REAL_AI=1 only: the bake-off (src/lab/run.ts), one billed fight per call.
  route("/api/lab", async ({ request }) => {
    if (!import.meta.env.VITE_IS_DEV_SERVER || !import.meta.env.VITE_REAL_AI || !env.AI) return new Response("not here", { status: 404 });
    const { runLab, SETUPS } = await import("./lab/run.ts");
    const q = new URL(request.url).searchParams;
    const setup = q.get("setup") as keyof typeof SETUPS;
    if (!(setup in SETUPS) || !q.get("prompt")) return Response.json({ setups: SETUPS }, { status: 400 });
    return Response.json(await runLab(env.AI, setup, q.get("prompt")!, Math.min(36, Number(q.get("turns")) || 24)));
  }),
  render(Document, [route("/", () => <Home />)]),
]);

export default {
  fetch: app.fetch,
  // On the hour: the fight, on the last hour's most reacted prompt post (or the list's). Cron can run a few minutes late; the arena copes.
  async scheduled() {
    const now = Date.now();
    // MCP pen drawings untouched for a week go (src/mcp.ts), even in an hour whose fight fails; replays and the index stay.
    await onTheHour(async () => {
      const at = eqosysAt(env, EQOSYS);
      const { prompt, post } = await fightPrompt(at.eqosys, now, at.get);
      console.log("hourly fight", post ? `posted by ${post.by.name}` : "from the list", await arena().start(now, prompt));
    }, env.ARCHIVE, now);
  },
};
