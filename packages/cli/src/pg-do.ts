// A hyperdrive binding's edge twin as Postgres in a Durable Object (#5866 step 4, #6205): `edge: "do"`.
// In an EPHEMERAL stage (a preview, pr-<n>) the generated stack makes no Hyperdrive and no Neon branch. The app's
// env.NAME is a JSON binding in Hyperdrive's shape whose URL names the person's Pg Durable Object (its host) and the
// stage's env in it (its database, run as schema env_<stage>). The Pg class lives in a Worker of its own (the host,
// `rustybuns-pg` unless `worker` says), bound as RB_PG; pgDoPlugin routes the app's `import postgres` through
// pg-do-runtime.js, which opens those connections on the DO stub instead of TCP. A REAL stage keeps its Hyperdrive.
//
// The generated stack imports this file, and it is checked with lib ESNext alone: no `node:` imports here.
import { Bad, obj, opt, said, str, type Of } from "@rustybuns/shell-bun/guard";

/** The host Worker whose `Pg` class holds each person's Postgres. */
export const PG_DO_WORKER = "rustybuns-pg";
/** The env key the app's Worker reaches that class by. */
export const PG_DO_BINDING = "RB_PG";
/** The host suffix that marks a URL as the DO's (pg-do-runtime.js reads it; any other URL goes out over TCP). */
export const PG_DO_HOST = ".rustybuns-do";

const lowerDashed = (max: number) => said(str(max, { re: /^[a-z0-9][a-z0-9-]*$/ }), `lowercase letters, digits and dashes, at most ${max}`);
const DoProps = obj({ person: opt(lowerDashed(48)), worker: opt(lowerDashed(63)) });
export type PgDo = Of<typeof DoProps>;

/** A hyperdrive binding's `edge`: "do", or `{ do: { person?, worker? } }`. The config reader and the generator both read it here. */
export const PgDoEdge = (v: unknown): PgDo => {
  if (v === "do") return {};
  if (typeof v === "object" && v !== null && !Array.isArray(v) && Object.keys(v).join() === "do") return obj({ do: DoProps })(v).do;
  throw new Bad(`"do", or { do: { person?, worker? } }`);
};

/** The env an app's stage runs as in the DO: wire.ts takes lowercase letters, digits and dashes, up to 48. */
export function pgDoEnv(stage: string): string {
  const env = stage.toLowerCase().replaceAll("_", "-");
  if (!/^[a-z0-9][a-z0-9-]{0,47}$/.test(env)) throw new Error(`stage ${JSON.stringify(stage)} can't name an env in the Durable Object's Postgres: at most 48 letters, digits, dashes`);
  return env;
}

/** env.NAME as the app sees it: Hyperdrive's fields, for the person's DO and this stage's env. */
export function pgDoBinding(person: string, stage: string) {
  const host = person + PG_DO_HOST, database = pgDoEnv(stage);
  return { connectionString: `postgres://postgres@${host}:5432/${database}`, host, port: 5432, user: "postgres", password: "", database };
}

declare const process: { cwd(): string };

/** The bits of a rolldown plugin context this uses. */
interface Resolver { resolve(source: string, importer?: string, o?: { skipSelf?: boolean }): Promise<{ id: string } | null> }

/**
 * The rolldown plugin the stack hands Alchemy's bundle: the app's `postgres` becomes pg-do-runtime.js, and that
 * file's own `postgres` resolves from `main` (the app's), so the app's code runs unchanged.
 */
export function pgDoPlugin(main: string) {
  const from = main.startsWith("/") ? main : `${process.cwd()}/${main}`;
  const runtime = decodeURIComponent(new URL("./pg-do-runtime.js", import.meta.url).pathname);
  return {
    name: "rustybuns-pg-do",
    async resolveId(this: Resolver, source: string, importer?: string): Promise<string | { id: string } | null> {
      if (source !== "postgres") return null;
      return importer === runtime ? this.resolve("postgres", from, { skipSelf: true }) : runtime;
    },
  };
}
