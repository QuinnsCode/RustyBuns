// The DO-backed host for borg-postgres (#6204): the app's own src/worker.ts, unchanged, with HYPERDRIVE's URL naming
// a person's Pg Durable Object (the host) and an env in it (the database). postgres-do.ts opens the connections
// with the stub's connect(); the DO serves the wire protocol (wire.ts). Run it beside the DO's Worker:
//   (cd do && bunx wrangler@4.156.0 dev -c app.jsonc -c wrangler.jsonc --port 8798)
//   curl -X POST --data-binary @do/src/template.data 127.0.0.1:8798/seed && bun story.ts http://127.0.0.1:8798
import app from "../../src/worker.ts";
import type { Pg } from "./worker.ts";

interface Bindings { PG: DurableObjectNamespace<Pg>; PG_PERSON: string; PG_ENV: string }

export default {
  async fetch(req: Request, b: Bindings): Promise<Response> {
    const u = new URL(req.url);
    // New databases copy the __template DO; give it setup.ts's empty cluster first, as bench.ts does.
    if (u.pathname === "/seed" && req.method === "POST") return Response.json(await b.PG.getByName("__template").seed(new Uint8Array(await req.arrayBuffer())));
    if (u.pathname === "/q") return Response.json(await b.PG.getByName(b.PG_PERSON).query(u.searchParams.get("sql") ?? "select 1"));
    return app.fetch(req, { HYPERDRIVE: { connectionString: `postgres://postgres@${b.PG_PERSON}/${b.PG_ENV}` } });
  },
};
