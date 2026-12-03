// postgres.js for the DO-backed host (app.ts). app.jsonc aliases the app's `import postgres from "postgres"` here,
// so borg-postgres's own src/worker.ts runs unchanged while its connections open on a Pg Durable Object through
// the stub's connect() instead of TCP: the URL's host names the person's DO, its database the env in it (wire.ts).
// Step 4 (#6205) replaces this with a hyperdrive binding whose edge twin is the DO.
import { Buffer } from "node:buffer";
import { EventEmitter } from "node:events";
import { env } from "cloudflare:workers";
import type Postgres from "postgres";
// The package's workerd build by path: importing "postgres" here would come back to this file through the alias.
import real from "../../node_modules/postgres/cf/src/index.js";
import type { Pg } from "./worker.ts";

interface Bindings { PG: DurableObjectNamespace<Pg> }
const pg = real as typeof Postgres;

/** A workerd socket as the Node-style one postgres.js's `socket` option wants: write, end, destroy, data and close events. */
function nodeSocket(raw: Socket) {
  const writer = raw.writable.getWriter();
  const s = Object.assign(new EventEmitter(), {
    readyState: "open",   // postgres.js sends Terminate on end() only to an open socket
    write(data: Uint8Array, cb?: () => void) { writer.write(data).then(() => cb?.(), (e: unknown) => s.emit("error", e)); return true; },
    end(data?: Uint8Array) { (data ? writer.write(data) : Promise.resolve()).then(() => writer.close()).catch(() => {}); },
    destroy() { s.end(); },
  });
  void (async () => {
    const reader = raw.readable.getReader();
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      s.emit("data", Buffer.from(value));
    }
  })().catch((e: unknown) => s.emit("error", e)).finally(() => { s.readyState = "closed"; s.emit("close"); });
  return s;
}

const bindings: Bindings = env;
const socket = (o: { host: string[] }) => nodeSocket(bindings.PG.getByName(o.host[0] ?? "main").connect("pg:5432"));

const postgres = ((url: string, opts?: Postgres.Options<Record<string, Postgres.PostgresType>>) =>
  pg(url, { ...opts, socket: opts?.socket ?? socket })) as typeof Postgres;
export default Object.assign(postgres, pg);
