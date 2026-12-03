// The app's `postgres` in a Worker whose hyperdrive binding has `edge: "do"` (pg-do.ts's pgDoPlugin puts this file
// in its place in the bundle). A URL whose host ends in ".rustybuns-do" opens on the person's Pg Durable Object
// through the RB_PG stub's connect(), which speaks the Postgres wire protocol (apps/borg-postgres/do/src/wire.ts);
// any other URL goes out over TCP as before. Plain JS: it runs in workerd, beside the app's own postgres.js.
import { Buffer } from "node:buffer";
import { EventEmitter } from "node:events";
import { env } from "cloudflare:workers";
import real from "postgres";

const SUFFIX = ".rustybuns-do";

/** A workerd Socket as the Node-style one postgres.js's `socket` option wants: write, end, destroy, data and close. */
function nodeSocket(raw) {
  const writer = raw.writable.getWriter();
  const s = Object.assign(new EventEmitter(), {
    readyState: "open",   // postgres.js sends Terminate on end() only to an open socket
    write(data, cb) { writer.write(data).then(() => cb?.(), (e) => s.emit("error", e)); return true; },
    end(data) { (data ? writer.write(data) : Promise.resolve()).then(() => writer.close()).catch(() => {}); },
    destroy() { s.end(); },
  });
  void (async () => {
    const reader = raw.readable.getReader();
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      s.emit("data", Buffer.from(value));
    }
  })().catch((e) => s.emit("error", e)).finally(() => { s.readyState = "closed"; s.emit("close"); });
  return s;
}

/** The person's DO for a connection whose host is `<person>.rustybuns-do`. */
const socket = (o) => {
  const ns = env.RB_PG;
  if (!ns) throw new Error("this Worker has no RB_PG binding: the stack binds it with a hyperdrive's edge: \"do\"");
  return nodeSocket(ns.getByName(o.host[0].slice(0, -SUFFIX.length)).connect("pg:5432"));
};

/** postgres(url, opts) or postgres(opts), as postgres.js takes them. */
function postgres(a, b) {
  const [url, opts] = typeof a === "string" ? [a, b] : [undefined, a];
  const host = opts?.host ?? (url ? /@([^:/?#]+)/.exec(url)?.[1] : undefined);
  const mine = typeof host === "string" && host.endsWith(SUFFIX) && !opts?.socket;
  return url === undefined ? real(mine ? { ...opts, socket } : opts) : real(url, mine ? { ...opts, socket } : opts);
}
export default Object.assign(postgres, real);
