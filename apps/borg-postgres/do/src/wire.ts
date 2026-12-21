// The Postgres wire protocol on a Durable Object's connect() socket (#5866 step 3). The DO is one person's;
// the StartupMessage's `database` names an env in it, which runs as schema env_<name>. Each message goes to
// the DO's SessionQueue (the desktop's, from @rustybuns/shell-bun/pglite-session), which sets that schema as
// search_path before each of the connection's turns. No password: only code holding the DO binding can call
// connect(), so the startup phase is answered here and PGlite gets a plain one in its place.
import type { PGlite } from "@electric-sql/pglite";
import { SchemaCapError, SessionQueue } from "@rustybuns/shell-bun/pglite-session";
import { Bad, obj, str } from "@rustybuns/util/guard";
import { MAX_ENVS } from "../memory.ts";

/** The two streams of a socket, as workerd's connect() hands them in. */
export interface WireSocket { readable: ReadableStream<Uint8Array>; writable: WritableStream<Uint8Array>; close?(): Promise<void> }
export type Queue = Pick<SessionQueue, "enqueue" | "clearQueueForHandler" | "scope">;

/** The DO's queue: an env past MAX_ENVS is refused before its schema is made. */
export const envQueue = (db: PGlite) => new SessionQueue(db, { prefix: "env_", max: MAX_ENVS });

const SSL_REQUEST = 80877103, GSSENC_REQUEST = 80877104, PROTOCOL_3 = 196608;
const MAX_STARTUP = 10_000;
const MAX_MESSAGE = 32 << 20;   // a big INSERT fits; a DO has 128 MB for everything
const enc = new TextEncoder();
const dec = new TextDecoder();

/** What a client may ask for at startup: an env is lowercase letters, digits and dashes. */
const Startup = obj({
  user: str(63),
  database: str(48, { re: /^[a-z0-9][a-z0-9-]*$/ }),
});

/** The env a StartupMessage asks for (its `database`), as schema env_<name>; throws Bad for a wrong shape. */
export function startupSchema(m: Uint8Array): string {
  const parts = dec.decode(m.subarray(8)).split("\0");
  if (parts.length < 2 || parts.at(-1) !== "" || parts.at(-2) !== "") throw new Bad("startup: parameters ending in two NULs");
  const params = Object.fromEntries(Array.from({ length: (parts.length - 2) >> 1 }, (_, i) => [parts[2 * i], parts[2 * i + 1]]));
  const { database } = Startup(params);
  return `env_${database.replaceAll("-", "_")}`;
}

/** The StartupMessage PGlite gets in place of the client's: it answers AuthenticationOk, settings, ReadyForQuery. */
const STARTUP = (() => {
  const body = enc.encode("user\0postgres\0database\0postgres\0\0");
  const m = new Uint8Array(8 + body.length);
  new DataView(m.buffer).setInt32(0, m.length);
  new DataView(m.buffer).setInt32(4, PROTOCOL_3);
  m.set(body, 8);
  return m;
})();

/** An ErrorResponse: FATAL, with a SQLSTATE and a message. */
export function errorResponse(code: string, message: string): Uint8Array {
  const body = enc.encode(`SFATAL\0VFATAL\0C${code}\0M${message}\0\0`);
  const m = new Uint8Array(5 + body.length);
  m[0] = 0x45;
  new DataView(m.buffer).setInt32(1, 4 + body.length);
  m.set(body, 5);
  return m;
}

let ids = 0;

/** Serve one connection until the client sends Terminate or hangs up, or a message has the wrong shape. */
export async function serveWire(socket: WireSocket, queue: Queue): Promise<void> {
  const id = ++ids;
  const reader = socket.readable.getReader();
  const writer = socket.writable.getWriter();
  // PGlite hands out views of its memory; copy before the next query reuses it. Writes go out in order.
  const send = (d: Uint8Array) => { void writer.write(d.slice()).catch(() => {}); };
  let buf = new Uint8Array(0);
  let started = false;
  const take = (n: number) => { const m = buf.slice(0, n); buf = buf.subarray(n); return m; };
  const int32 = (at: number) => new DataView(buf.buffer, buf.byteOffset).getInt32(at);
  try {
    for (;;) {
      // A client that hangs up without Terminate (postgres.js's end() timing out) makes read() throw: same as done.
      const got = await reader.read().catch(() => null);
      if (!got || got.done) return;
      const { value } = got;
      const next = new Uint8Array(buf.length + value.length);
      next.set(buf);
      next.set(value, buf.length);
      buf = next;
      for (;;) {
        if (!started) {
          if (buf.length < 8) break;
          const len = int32(0);
          if (len < 8 || len > MAX_STARTUP) { send(errorResponse("08P01", `startup message of ${len} bytes`)); return; }
          if (buf.length < len) break;
          const code = int32(4);
          const m = take(len);
          if (code === SSL_REQUEST || code === GSSENC_REQUEST) { send(enc.encode("N")); continue; }
          if (code !== PROTOCOL_3) return;   // a CancelRequest (one query at a time: nothing to cancel), or an old protocol
          let schema: string;
          try { schema = startupSchema(m); } catch (e) {
            if (!(e instanceof Bad)) throw e;
            send(errorResponse("3D000", `rustybuns: ${e.message} (the database names an env: lowercase letters, digits, dashes)`));
            return;
          }
          queue.scope(id, schema);
          started = true;
          try { await queue.enqueue(id, STARTUP, send); } catch (e) {
            if (!(e instanceof SchemaCapError)) throw e;
            send(errorResponse("53400", `rustybuns: ${e.message}. More could run the Durable Object out of memory; drop one you're done with (drop schema env_<name> cascade)`));
            return;
          }
          continue;
        }
        if (buf.length < 5) break;
        const len = int32(1);
        if (len < 4 || len > MAX_MESSAGE) { send(errorResponse("08P01", `message of ${len} bytes`)); return; }
        if (buf.length < 1 + len) break;
        const m = take(1 + len);
        if (m[0] === 0x58) return;   // Terminate
        await queue.enqueue(id, m, send);
      }
    }
  } finally {
    queue.clearQueueForHandler(id);
    reader.releaseLock();
    await writer.close().catch(() => {});
    await socket.close?.().catch(() => {});   // workerd's: closing the writer alone leaves the client waiting for close
  }
}
