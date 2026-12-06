// The deployed Worker: the relay's routes first, then the built page.
import { makeApp, type Env } from "./app.ts";

let app: ReturnType<typeof makeApp> | undefined;

export default {
  async fetch(req: Request, env: Env & { ASSETS: { fetch(r: Request): Promise<Response> } }): Promise<Response> {
    app ??= makeApp(env);
    return (await app(req)) ?? env.ASSETS.fetch(req);
  },
};
