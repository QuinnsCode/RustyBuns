// The deployed Worker: the relay's routes first, then the built page.
// Live (RELAY_WORKER_KEY + BOARD_URL), every isolate reads the one board at BOARD_URL. The demo keeps its board in
// memory, and Cloudflare spreads visitors over many isolates, so its routes go to one Durable Object: one board for
// everyone, as in real use. It holds only the demo's throwaway keys.
import { makeApp, type Env } from "./app.ts";

type Stub = { fetch(r: Request): Promise<Response> };
type WorkerEnv = Env & {
  ASSETS: Stub;
  DEMO: { idFromName(name: string): unknown; get(id: unknown): Stub };
};

let app: ReturnType<typeof makeApp> | undefined;

/** The demo's one home. */
export class Demo {
  private app = makeApp();
  async fetch(req: Request): Promise<Response> {
    return (await this.app(req)) ?? new Response("not found", { status: 404 });
  }
}

export default {
  async fetch(req: Request, env: WorkerEnv): Promise<Response> {
    const live = Boolean(env.RELAY_WORKER_KEY && env.BOARD_URL);
    const { pathname } = new URL(req.url);
    if (!live && (pathname.startsWith("/api/") || pathname === "/board.json")) return env.DEMO.get(env.DEMO.idFromName("demo")).fetch(req);
    app ??= makeApp(env);
    return (await app(req)) ?? env.ASSETS.fetch(req);
  },
};
