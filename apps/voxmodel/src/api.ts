// The two routes the page uses. Plain Request in, Response out, so tests call them without a Worker.
import { json, readJson } from "@rustybuns/util/http";
import { enginesFor, type EngineEnv } from "./engines/index.ts";
import { EngineError } from "./engines/types.ts";
import { RenderRequest, type EngineList, type ErrorReply } from "./wire.ts";

const fail = (error: string, status: number) => json({ error } satisfies ErrorReply, status, { "cache-control": "no-store" });

/** GET /api/engines: each engine, whether it's ready, and its voices. */
export async function handleEngines(env: EngineEnv): Promise<Response> {
  const engines = await Promise.all(enginesFor(env).map((e) => e.info()));
  return json({ engines } satisfies EngineList, 200, { "cache-control": "no-store" });
}

/** POST /api/render: { engine, voice, text } in, the audio out. */
export async function handleRender(req: Request, env: EngineEnv): Promise<Response> {
  if (req.method !== "POST") return fail("POST a render request.", 405);
  const body = await readJson(req, RenderRequest);
  if (!body) return fail("Send { engine, voice, text }: text 1 to 1500 characters.", 400);
  const engine = enginesFor(env).find((e) => e.id === body.engine);
  if (!engine) return fail(`No engine "${body.engine}".`, 404);
  try {
    const audio = await engine.render(body.text, body.voice, req.signal);
    return new Response(audio.bytes, { headers: { "content-type": audio.type, "cache-control": "no-store" } });
  } catch (e) {
    if (e instanceof EngineError) return fail(e.message, e.status);
    throw e;
  }
}
