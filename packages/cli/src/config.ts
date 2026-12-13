// The one file the developer owns. Everything else is generated from it.

import type { Persona } from "@rustybuns/shell-bun/priority";

/** An AI Gateway in front of a Workers AI binding: Alchemy's `Cloudflare.AI.Gateway`. */
export interface AiGateway {
  /** The gateway's id on the account: the `gateway: { id }` each call names. One per stage (override it in `stages`). */
  id: string;
  /** Seconds a repeated request is answered from the gateway's cache. Off when left out. */
  cacheTtl?: number;
  /** At most `limit` requests in each `seconds`, across every caller. */
  rateLimit?: { limit: number; seconds: number };
  /** At most `cents` of model spend in each `window` (`"1 day"`, `"1 hour"`); past it the gateway refuses calls. */
  spendCap?: { cents: number; window: string };
}

/** worker.version: a gradual rollout, Alchemy's Worker `version` without `parent`. */
export interface WorkerVersion {
  /** Percent of requests (0 to 100) the new version gets; 0 uploads it without deploying it. */
  traffic: number;
  /** A stable preview URL for the new version: lowercase letters, digits and dashes, starting with a letter. */
  alias?: string;
  /** A machine-readable label on the version, such as a commit SHA. */
  tag?: string;
  /** A human-readable note on the version. */
  message?: string;
}

/** worker.access: who gets past Cloudflare Access. At least one email or domain. */
export interface WorkerAccess {
  /** These exact addresses get in. */
  emails?: string[];
  /** Every address under these domains gets in (`"example.com"`). */
  emailDomains?: string[];
  /** How long a sign-in lasts (`"24h"`). Cloudflare's default when left out. */
  sessionDuration?: string;
  /** Gate the version preview URLs too. @default true */
  previews?: boolean;
}

/** worker.turnstile: the widget the stack makes, and the env names its keys land in. */
export interface WorkerTurnstile {
  /** The hostnames the widget runs on (`"example.com"`). */
  domains: string[];
  /** @default "managed" */
  mode?: "managed" | "non-interactive" | "invisible";
  /** @default "TURNSTILE_SITE_KEY" */
  siteKey?: string;
  /** @default "TURNSTILE_SECRET_KEY" */
  secret?: string;
}
/** Cloudflare's always-pass Turnstile test keys (developers.cloudflare.com/turnstile/troubleshooting/testing/), for local hosts. */
export const TURNSTILE_TEST_SITE_KEY = "1x00000000000000000000AA";
export const TURNSTILE_TEST_SECRET = "1x0000000000000000000000000000000AA";
/** The env names worker.turnstile's sitekey and secret land in. */
export const turnstileEnv = (t: WorkerTurnstile) => ({ siteKey: t.siteKey ?? "TURNSTILE_SITE_KEY", secret: t.secret ?? "TURNSTILE_SECRET_KEY" });

export type Binding =
  | {
      type: "d1";
      databaseName: string;
      migrationsDir?: string;
      /**
       * Keep this resource when the stack is destroyed (or its declaration is removed): `destroy` and
       * `plan` list it as KEPT and leave it on the account, with its data. The stack stops tracking it.
       * Takes effect from the next deploy, so deploy once after turning it on, before any destroy.
       */
      protect?: boolean;
      /**
       * The database's previous name, while renaming it. The desktop moves its
       * `<renamedFrom>.sqlite` over when there's no file under the new name yet.
       * On Cloudflare a rename replaces the database: copy its data into one
       * under the new name first, and adopt takes that over.
       */
      renamedFrom?: string;
      /**
       * Another rustybuns app's database, bound here as well: that app's stack (its `name`) owns it under this
       * same binding name and runs its migrations; this app only reads and writes it. Deploy that app first.
       */
      app?: string;
    }
  | { type: "kv"; protect?: boolean }
  | { type: "r2"; bucketName: string; protect?: boolean }
  /** `protect`: destroy leaves this Worker, so the class and its storage stay on the account (protect.ts). */
  | {
      type: "durable_object"; className: string; scriptName?: string; protect?: boolean;
      /** Hosted by another rustybuns app's Worker (that app's `name`): a cross-script binding, like `scriptName` but found through its stack. */
      app?: string;
      /**
       * The class lived in another rustybuns app's Worker (that app's `name`) and moves here with its data on this app's
       * next deploy (Cloudflare's `transferred_classes`). Deploy this app first; the other app then binds it with `app`.
       * Inert once the move is done, so it can stay.
       */
      transferredFrom?: string;
    }
  /**
   * Another rustybuns app's Worker (its `name`) as a service binding: `env.NAME.fetch(req)`, or RPC on its
   * `entrypoint` (a named `WorkerEntrypoint` export). Deploy that app first. Off the edge it has no twin.
   * `optional`: for a faster road to something that also answers over the internet. It is bound only when the
   * other app is deployed in the same stage (else left out, with a line saying so), and never in `dev` or
   * wrangler.jsonc, so `env.NAME` may be undefined and the Worker falls back to a plain `fetch`.
   */
  | { type: "service"; app: string; entrypoint?: string; optional?: boolean }
  /** Cloudflare Artifacts: git repos created at runtime. Locally, bare repos served over git HTTP. */
  | { type: "artifacts"; namespace: string }
  /**
   * Cloudflare Images: transform and convert images inside the Worker.
   * Off the edge it is a passthrough: the original image, header-read info().
   */
  | { type: "images" }
  /**
   * Cloudflare Email Sending: `env.NAME.send({ from, to, subject, text, html })`.
   * The `from` domain has to be onboarded to Email Sending first. Edge only:
   * the desktop has no twin, so the binding is left out there.
   */
  | { type: "send_email"; allowedSenderAddresses?: string[] }
  /**
   * Workers Rate Limiting: `await env.NAME.limit({ key })` answers `{ success }`,
   * counted per Cloudflare location in memory, so a check costs no storage write.
   * Free, and no resource behind it. Edge only: the desktop has no twin, so the
   * binding is left out there and the app runs without it.
   */
  | {
      type: "ratelimit";
      /** A positive integer, as a string, unique in the account: Workers sharing one share its counts. */
      namespaceId: string;
      /** `limit` requests per key in each `period` of 10 or 60 seconds. */
      simple: { limit: number; period: 10 | 60 };
    }
  /**
   * Cloudflare Vectorize: `env.NAME.upsert(vectors)`, `.query(values, { topK, filter })`,
   * `.getByIds(ids)` and `.deleteByIds(ids)`. `metadataIndexes` are the metadata properties
   * a query can filter on. On the desktop: an index in sqlite, queried by exact scan.
   */
  | {
      type: "vectorize";
      /** The index's name on Cloudflare (with targets.edge.adopt; Alchemy names it otherwise). */
      indexName: string;
      /**
       * Keep this resource when the stack is destroyed (or its declaration is removed): `destroy` and
       * `plan` list it as KEPT and leave it on the account, with its data. The stack stops tracking it.
       * Takes effect from the next deploy, so deploy once after turning it on, before any destroy.
       */
      protect?: boolean;
      /** Each vector's length: the embedding model's (bge-small-en-v1.5 makes 384). Fixed at creation. */
      dimensions: number;
      /** @default "cosine" */
      metric?: "cosine" | "euclidean" | "dot-product";
      /** Property name -> its type, for each property a query filters on. */
      metadataIndexes?: Record<string, "string" | "number" | "boolean">;
    }
  /**
   * Workers AI: `await env.NAME.run(model, inputs)`, e.g. embeddings for a vectorize
   * binding. No resource behind it. On the desktop there's no model: each call throws an error
   * that says it runs only on Cloudflare.
   *
   * `gateway` puts a Cloudflare AI Gateway in the stack and binds it as `env.NAME`. Calls that pass
   * `{ gateway: { id } }` (`env.NAME.run(model, inputs, { gateway: { id: "my-app" } })`) then go through
   * its cache, rate limit and spend cap. Calls that leave the option out skip the gateway.
   */
  | { type: "ai"; gateway?: AiGateway }
  /**
   * Browser Run: `await env.NAME.quickAction("markdown", { url, browser: "kitesurf" })` (screenshot, pdf,
   * content, links, scrape, json, snapshot), or `env.NAME.fetch` for a CDP session. `browser: "kitesurf"`
   * is Cloudflare's stateless agent browser (beta, free); leave it out for Chromium. No resource behind it.
   * On the desktop `content` and `links` are a plain fetch of the page (no script runs); every other
   * call throws an error that says it runs only on Cloudflare.
   */
  | { type: "browser" }
  /**
   * Cloudflare Containers: a Durable Object class exported by `main` with a
   * container image behind it (the class reaches it through `ctx.container`).
   * Edge only: the desktop has no twin, so the binding is left out there and
   * the app falls back to running on the machine itself.
   */
  | {
      type: "container";
      className: string;
      /** Path to the Dockerfile, relative to the app. Its directory is the build context. */
      dockerfile: string;
      /** Cap on instances running at once. @default 1 */
      maxInstances?: number;
      /** "lite" (1/16 vCPU, 256 MiB), "basic" (1/4 vCPU, 1 GiB), "standard-1" and up. @default "lite" */
      instanceType?: string;
      /**
       * What `rustybuns containers run --prod-like` gates the container's HTTP and HTTPS with: a module
       * (path relative to the app) exporting `allowed(host, list)` and `refused(host)`, the same ones the
       * deployed gate uses, and the host list this container gets in production.
       */
      egress?: { module: string; hosts: string[] };
      /** destroy leaves the container application and this Worker, so the class's storage stays (protect.ts). */
      protect?: boolean;
    }
  /**
   * Cloudflare Queues: `env.NAME.send(body, { delaySeconds })` and `sendBatch`,
   * and this Worker as the queue's consumer: its `queue(batch, env, ctx)` gets
   * the messages in batches, and one it doesn't ack is retried. Off the edge it
   * is a sqlite-backed queue in the host process, with the same retries and delays.
   */
  | {
      type: "queue";
      /** The queue's name on Cloudflare (with targets.edge.adopt; Alchemy names it otherwise). */
      queueName: string;
      /**
       * Keep this resource when the stack is destroyed (or its declaration is removed): `destroy` and
       * `plan` list it as KEPT and leave it on the account, with its data. The stack stops tracking it.
       * Takes effect from the next deploy, so deploy once after turning it on, before any destroy.
       */
      protect?: boolean;
      /**
       * The queue's previous name, while renaming it. The desktop carries
       * messages still waiting under it over to the new name. On Cloudflare a
       * rename replaces the queue, so drain the old one first.
       */
      renamedFrom?: string;
      /** How this Worker consumes it, or false to only send to it. @default {} */
      consumer?: QueueConsumer | false;
      /**
       * false: the Worker only consumes it, and `env` gets no binding for it (wrangler's
       * consumer-only queue, a dead-letter queue's own consumer, say). The key is only a name then.
       * @default true
       */
      producer?: false;
    }
  /**
   * Cloudflare Workflows: `await env.NAME.create({ params })` starts an instance of the
   * `WorkflowEntrypoint` class `main` exports (or `scriptName`'s), whose steps are retried
   * and persisted. Alchemy names the workflow `<worker>-<class>-<hash>`, not wrangler's `name`, so
   * instances started under a wrangler deploy stay with that one. On the desktop the class runs
   * in-process, its instances and step results in sqlite.
   */
  | { type: "workflow"; className: string; scriptName?: string }
  /**
   * Workers Analytics Engine: `env.NAME.writeDataPoint({ blobs, doubles, indexes })` into a
   * dataset, made on first write (no resource to provision). On the desktop points land in analytics.sqlite.
   */
  | { type: "analytics_engine"; /** @default the binding's name */ dataset?: string }
  /**
   * Dynamic Worker Loader: `env.NAME.get(id, () => ({ mainModule, modules, ... }))` runs code
   * in a Worker isolate made at runtime. No resource behind it. On the desktop the code runs in
   * the host's own process: no isolate, no sandbox.
   */
  | { type: "worker_loader" }
  /**
   * Cloudflare Hyperdrive: a pooled, cached route to a Postgres the app already has (Supabase,
   * Neon, RDS). `env.NAME.connectionString` goes to `pg`, `postgres` or Drizzle as is. Off the
   * edge there is no pool to go through, so the desktop and box hand the app the secret's URL
   * itself, in the same shape (connectionString, host, port, user, password, database).
   */
  | {
      type: "hyperdrive";
      /**
       * The `secret` binding holding the origin's URL, postgres://user:password@host:port/database.
       * Required unless `origin.neon`; with it, the desktop and box read this secret (a dev branch,
       * say) instead of the stack's branch.
       */
      urlSecret?: string;
      /**
       * Keep this resource when the stack is destroyed (or its declaration is removed): `destroy` and
       * `plan` list it as KEPT and leave it on the account, with its data. The stack stops tracking it.
       * Takes effect from the next deploy, so deploy once after turning it on, before any destroy.
       */
      protect?: boolean;
      /**
       * A Postgres the stack owns instead of a URL: a Neon project (and branch) made at deploy and
       * gone on destroy, its origin wired into Hyperdrive. Alchemy reads the Neon API key from
       * NEON_API_KEY. Off the edge the app reads `NAME_URL` (or `urlSecret`); a box in the same
       * stack gets the branch's URL there.
       */
      origin?: { neon: NeonOrigin };
      /** The Hyperdrive config's name on Cloudflare (with targets.edge.adopt; Alchemy names it otherwise). */
      configName?: string;
      /** Query caching, on by default (60 s, 15 s stale-while-revalidate). false turns it off. */
      caching?: false | { maxAge?: number; staleWhileRevalidate?: number };
      /**
       * "pglite": when the URL is unset off the edge (an offline desktop), run PGlite in the data dir
       * and hand the app its 127.0.0.1 URL instead. Needs @electric-sql/pglite and
       * @electric-sql/pglite-socket in the app's dependencies; the binary embeds PGlite (~16 MB).
       */
      local?: "pglite";
      /** With local "pglite": SQL migrations applied to it at boot, Drizzle's (0000_name.sql) or
       *  Prisma's (<timestamp>_name/migration.sql), tracked in rb_migrations. */
      migrationsDir?: string;
      /**
       * "do": in an EPHEMERAL stage (a preview, `--stage pr-<n>`) the edge twin is Postgres in a Durable Object instead
       * of Hyperdrive: no Neon branch, no NEON_API_KEY, nothing made at deploy. env.NAME keeps Hyperdrive's shape; its
       * URL names the person's DO (`person`, the app's name unless set) and the stage's env in it (schema env_<stage>).
       * The `Pg` class runs in a Worker of its own (`worker`, "rustybuns-pg" unless set), deployed once. A REAL stage
       * keeps the Hyperdrive over `urlSecret` or `origin.neon`. The Worker needs to be bundled by the stack (no builtMain).
       */
      edge?: "do" | { do: { person?: string; worker?: string } };
    }
  | { type: "var"; value: string }
  | {
      type: "secret";
      /**
       * experimental.wheel only: a 1Password reference ("op://vault/item/field",
       * from "Copy Secret Reference"). plan/deploy fetch it through varlock, so
       * the value never sits on disk. Who unlocks 1Password is the wheel.
       */
      op?: string;
      /**
       * Bound only when it has a value. With `op`, a missing 1Password item
       * resolves to nothing instead of failing plan/deploy. For keys you may not use.
       */
      optional?: boolean;
      /**
       * Only the box gets it, not the edge Worker: a secret for the host itself,
       * like RB_PROF_SECRET, which turns on /__rb/prof (see `rustybuns prof`).
       */
      boxOnly?: boolean;
    };

/** A Neon Postgres the stack makes for a `hyperdrive` binding. */
export interface NeonOrigin {
  /** The Neon project's name (Alchemy names it otherwise). */
  project?: string;
  /** A branch of that name off the project's default branch, fronted instead of the default branch. */
  branch?: string;
  /** Where the project lives, e.g. "aws-us-east-2". Fixed once made. */
  region?: string;
  /** Postgres major version. Fixed once made. */
  pgVersion?: 14 | 15 | 16 | 17 | 18;
  /** experimental.wheel only: a 1Password reference for NEON_API_KEY, fetched through varlock at plan/deploy. */
  apiKeyOp?: string;
}

/** A queue consumer's settings, as wrangler's `queues.consumers` has them. */
export interface QueueConsumer {
  /** Messages per batch (up to 100). @default 10 */
  batchSize?: number;
  /** How long a batch may wait to fill, in ms (up to 60000). On the desktop a send is delivered at once. @default 5000 */
  maxWaitTimeMs?: number;
  /** Retries after the first delivery before a message is dropped (up to 100). @default 3 */
  maxRetries?: number;
  /** Seconds before a retry when `retry()` doesn't say. @default 0 */
  retryDelay?: number;
  /** Most batches the edge runs at once (up to 250); unset, it scales with the backlog. The desktop runs one at a time. */
  maxConcurrency?: number;
  /**
   * Another queue binding's key: a message still unacked after maxRetries goes there instead
   * of being dropped (wrangler's `dead_letter_queue`). The desktop moves it there too.
   */
  deadLetterQueue?: string;
  /**
   * Desktop and box only: the priority class each batch runs at on the host's scheduler, which
   * shares a budget (`RB_PERSONA` at launch) among the host's background work. The edge ignores it.
   * @default "low"
   */
  priority?: "realtime" | "high" | "normal" | "low";
}

/**
 * One step of a Worker's Durable Object migration history, in wrangler's shape.
 * Cloudflare applies each tag once, in order, so a deployed tag never changes.
 */
export interface DoMigration {
  tag: string;
  new_classes?: string[];
  new_sqlite_classes?: string[];
  renamed_classes?: { from: string; to: string }[];
  deleted_classes?: string[];
}

export type DesktopOs = "darwin-arm64" | "darwin-x64" | "linux-x64" | "linux-arm64" | "windows-x64" | "windows-arm64";

/** One of desktop.server's servers. */
export interface DesktopServer {
  entry: string;
  /** vite server.proxy keys: "/api" is a prefix, "^/ws/.*" a regex. */
  paths: string[];
  /** A server that ignores PORT: the port it always listens on. */
  port?: number;
  /** More env for it (ORIGIN, say). The host's own env and PORT, DATA_DIR come first. */
  env?: Record<string, string>;
}

/** desktop.server as a list, empty when there's none. */
export const desktopServers = (d: DesktopTarget | undefined): DesktopServer[] => d?.server ? [d.server].flat() : [];

export interface DesktopTarget {
  /**
   * "spa": your own Vite SPA build + a world class; the RWSDK worker never runs.
   *        This is the honest desktop for a one-player app (default).
   * "worker": run the full worker bundle under Bun with sqlite bindings.
   */
  mode?: "spa" | "worker";
  /** spa: command that builds the client (e.g. "vite build --config vite.desktop.config.ts"). */
  clientBuild?: string;
  /** spa: where that build lands. Embedded into the binary. */
  clientDir?: string;
  /**
   * spa: module whose default export is a DO-shaped class:
   *   new (ctx, env) => { fetch(req), webSocketMessage?, webSocketClose?, alarm? }
   * No `extends DurableObject` needed. It is bound in-process with sqlite storage.
   */
  world?: string | false;
  /**
   * spa: module whose default export is `{ fetch(req, ctx) }`, for your own
   * host routes (files, native calls, exports). Return null to fall through
   * to a 404. ctx: { env, dataDir, identity, reporter }. This is how a plain
   * Vite app gets a backend without pretending to be a Worker.
   */
  host?: string;
  /**
   * spa: the app's own Node server, run beside the host. The build bundles `entry` with Bun
   * (its imports and node_modules with it) into the binary; the host starts it as a child with
   * PORT (a free port, or `port`) and DATA_DIR (the host's data dir), and proxies `paths` to it,
   * WebSocket upgrades too, as the Vite dev server's server.proxy did:
   *   server: { entry: "../api/server.js", paths: ["/api"] }
   * A list when the proxy sent paths to more than one server; the first whose paths match wins:
   *   server: [{ entry: "../api/server.js", paths: ["/api"] }, { entry: "../media/index.js", paths: ["/img", "/gif"] }]
   * A native addon (.node) it requires by a fixed path, or finds through bindings, node-gyp-build
   * or sharp's and better-sqlite3's loaders (a build per target, fetched the way prebuild-install
   * or npm would when the package doesn't ship it), ships beside it; one found any other way, or
   * one not built for a target, stops the build.
   * Desktop and box only: a Worker can't run a node:http server, so the edge needs it ported.
   */
  server?: DesktopServer | DesktopServer[];
  /**
   * Response header overrides. The default is full cross-origin isolation
   * (COEP require-corp) for SharedArrayBuffer; apps that load CDN resources
   * without CORP headers want { "Cross-Origin-Embedder-Policy": "credentialless" }.
   */
  headers?: Record<string, string>;
  /**
   * Which crates from native/dist/<name>/<os-arch>/ to embed (default: every
   * built crate, minus those whose Cargo.toml sets
   * `[package.metadata.rustybuns] desktop = false`). Each is built by
   * native/build.ts; only the target OS's library goes into each binary, where
   * loadNative() finds it. A named crate that was never built is an error. false
   * leaves native/ out of the binary entirely, so cross targets need no native build.
   */
  native?: string[] | false;
  /** spa: path the client's WorldSocket connects to. */
  worldPath?: string;
  /** spa: headers the host vouches at upgrade, like your CF middleware would. */
  identity?: Record<string, string>;
  /**
   * Where the desktop host listens. Default 127.0.0.1 on a random port, which
   * only this machine can reach. `RB_LISTEN=host:port` or `--listen host:port`
   * at launch override it, and the running host can move with POST /__rb/host.
   */
  listen?: { hostname?: string; port?: number };
  /**
   * spa: let other machines join the world. A guest reaches only `worldPath`,
   * with `?join=<passphrase>` on the upgrade and no cookie; the SPA, assets and
   * actions stay token-only. Each guest brings its own `?uid=&name=` identity
   * (trust on first use); the host's own socket keeps the local identity.
   *   guests: { max: 8 }                 closed until the UI opens it
   *   guests: { join: "pass", max: 8 }   open from launch (RB_JOIN / --join override)
   * No TLS: this is ws:// on a LAN. See README "Multiplayer on a LAN".
   */
  guests?: {
    /** Passphrase at launch. Unset = closed until POST /__rb/host { join }. */
    join?: string;
    /** Concurrent guest sockets. @default 8 */
    max?: number;
    /** Guests must send `?v=` equal to this; default the build's RB_VERSION. false skips the check. */
    version?: string | false;
  };
  /**
   * Read-only paths any client may GET with no token or passphrase, so a peer
   * node can read a discovery document or catalog. Exact, or a prefix ending
   * in `*`. Everything else stays token-only. Pair it with a public URL (tunnel).
   *   publicPaths: ["/.well-known/terraviz.json", "/api/v1/catalog/*"]
   */
  publicPaths?: string[];
  /** "all" or a list. TS-only builds cross-compile; Rust cdylibs need a per-OS matrix. */
  targets?: "all" | DesktopOs[];
  window?: "app" | "tab";
  dataDir?: string;
  /**
   * Which "use server" modules the desktop host imports and runs for real.
   * Globs on the module path. Excluded actions keep a client proxy that
   * rejects with "not available on desktop" instead of reaching the host, so
   * the UI degrades instead of crashing and the host never bundles their deps.
   *   actions: { include: ["src/app/actions/game/**"] }
   *   actions: { exclude: ["**\/user/functions.ts", "**\/social/**"] }
   */
  actions?: { include?: string[]; exclude?: string[] };
  /**
   * Extra static mounts on the host: URL prefix -> directory, embedded into the
   * binary. The desktop twin of "the worker serves R2 at /asset/:key":
   *   mounts: { "/asset": ".asset-cache/asset" }
   * Sync the directory from R2 in clientBuild; content-hashed keys never go stale.
   */
  mounts?: Record<string, string>;
  /**
   * Which directory backs each R2 binding on the desktop (defaults to the data
   * dir). Point it at a mount's directory so host-side bucket reads see the
   * same files the route serves:
   *   r2: { ASSETS_BUCKET: ".asset-cache/asset" }
   */
  r2?: Record<string, string>;
  /** DO storage codec: "json" (readable) or "v8" (structured clone, keeps TypedArrays). */
  storageCodec?: "json" | "v8";
  /** Embed the client build's .map files in the binary. Off by default: only DevTools reads them, and they can be a third of the assets. */
  sourceMaps?: boolean;
  /**
   * URL of this app's own advisories.json: releases of the app to move off.
   * At launch (once a day, never blocking) the host checks the app's version
   * (package.json) against it and, on a listed one, tells the app's users how
   * to move, in release builds too: one log line, and `update` in /__rb/info.
   *   { "latest": "1.4.0", "download": "https://example.com/app",
   *     "advisories": [{ "versions": "1.3.0", "do": "upgrade", "to": "latest", "why": "saves are lost on quit" }] }
   * Same range rules as RustyBuns' own advisories.json.
   */
  advisories?: string;
  /** Extra --define values baked into the binary (RB_VERSION is always set). */
  define?: Record<string, string>;
  /**
   * Worker-thread modules the host starts, as project paths. Each is bundled on
   * its own and shipped beside the host, and host code that names one with
   * `new URL("./worker.ts", import.meta.url)` is pointed at that copy, so
   * `new Worker(url)` or `hostScheduler().worker(priority, url, data)` find it
   * in the binary too:
   *   workers: ["src/rig/worker.ts"]
   */
  workers?: string[];
  /**
   * Finished workers the host's scheduler keeps loaded for the next job on the same module, as
   * `RB_WARM`, which overrides it. A warm worker skips the thread's startup and keeps its JIT'd
   * code (auto-rig rigs about twice as fast), but each idle one counts against the memory budget.
   * @default 0
   */
  warm?: number;
}

/** The operating systems a Steam build ships, one depot each. */
export type SteamOs = "windows-x64" | "darwin-arm64" | "linux-x64";

/**
 * targets.steam: `rustybuns build steam` wraps the desktop host binary (targets.desktop) in an
 * Electron window with steamworks.js, one SteamPipe depot folder per OS, plus app_build.vdf.
 * No user Chrome is involved: the window is the Chromium Electron ships.
 *   steam: { appId: 480 }   // Spacewar, Valve's test app, until Steamworks gives yours
 */
export interface SteamTarget {
  /** The Steamworks App ID. */
  appId: number;
  /** Depot ID per OS. @default appId + 1 (windows), + 2 (darwin), + 3 (linux) */
  depots?: Partial<Record<"windows" | "darwin" | "linux", number>>;
  /** Window title and the macOS .app name. @default name */
  title?: string;
  /** Which depots to build. @default every SteamOs */
  targets?: SteamOs[];
}

/**
 * targets.box: one server running the same Bun host the desktop build uses.
 *
 * Hetzner: one Hetzner Cloud server running the same Bun host the desktop build uses,
 * public on 0.0.0.0:<port>, with sqlite on an attached Volume.
 */
export interface HetznerBoxTarget {
  provider: "hetzner";
  /** RSS ceiling in MB. Above it the box writes a heap snapshot to <data>/heap and exits, so it restarts before it runs out. RB_MEM_MAX_MB overrides. Unset: watch only (/__rb/mem). */
  memMaxMb?: number;
  /**
   * Triage tools on the box's pages, over WebMCP: an agent in the browser gets mem_stats,
   * and take_cpu_profile and mem_history once the visitor opens the page with #rb_prof=<RB_PROF_SECRET>.
   * It adds a script tag to every HTML page the box serves. @default false
   */
  webmcp?: boolean;
  /**
   * The budget the box's background work (crons, queue batches) shares, as `RB_PERSONA`, which
   * overrides it: `background-burner` for a build box that should use all but a core.
   * @default "balanced" (60% of CPU, 50% of memory)
   */
  persona?: Persona;
  /** `nbg1`, `fsn1`, `hel1`, `ash`, `hil`, `sin`. Changing it replaces the server. */
  location?: string;
  /** @deprecated use `location` */
  region?: string;
  /** `cpx12`, `cx23`, `cax11` (ARM)... Picks the binary's arch. Changing it replaces the server. */
  serverType?: string;
  /** @default "ubuntu-24.04" */
  image?: string;
  /** Port the host listens on. @default 3000 */
  port?: number;
  /** Volume size in GB for sqlite + R2 dirs (min 10). 0 keeps data on the server's own disk. @default 10 */
  volumeSize?: number;
  /** Required for ccx (dedicated) or tier 3+ types like cpx31. Small tiers need nothing. See COSTS.md. */
  allowLargeServer?: boolean;
  /**
   * Other apps that share this server, each as its own systemd unit on its own port, its data in
   * its own folder on the same Volume: `[{ dir: "../hippo-tycoon", port: 3001 }]`. `dir` is the
   * app's folder (its rustybuns.config.ts), from this one. This app's deploy builds and ships them.
   */
  apps?: BoxApp[];
}

/** An app on another app's Hetzner server (`targets.box.apps`). */
export interface BoxApp {
  /** The app's folder, from this config's. */
  dir: string;
  /** Its port on the server: not this app's, nor another's. */
  port: number;
}

/**
 * One Railway Service running the same Bun host, as a plain bundle on the
 * oven/bun image (a compiled binary is over Railway's 32 MiB upload limit).
 * sqlite + R2 dirs live on a Railway Volume. Billed by usage, so it sleeps
 * when idle unless told otherwise.
 */
export interface RailwayBoxTarget {
  provider: "railway";
  /** RSS ceiling in MB. Above it the box writes a heap snapshot to <data>/heap and exits, so it restarts before it runs out. RB_MEM_MAX_MB overrides. Unset: watch only (/__rb/mem). */
  memMaxMb?: number;
  /**
   * Triage tools on the box's pages, over WebMCP: an agent in the browser gets mem_stats,
   * and take_cpu_profile and mem_history once the visitor opens the page with #rb_prof=<RB_PROF_SECRET>.
   * It adds a script tag to every HTML page the box serves. @default false
   */
  webmcp?: boolean;
  /**
   * The budget the box's background work (crons, queue batches) shares, as `RB_PERSONA`, which
   * overrides it: `background-burner` for a build box that should use all but a core.
   * @default "balanced" (60% of CPU, 50% of memory)
   */
  persona?: Persona;
  /** `us-west2`, `us-east4`, `europe-west4`, `asia-southeast1`. Railway picks when unset. */
  region?: string;
  /** Port the host listens on (Railway routes the public domain to it). @default 3000 */
  port?: number;
  /** Keep sqlite + R2 dirs on a Railway Volume at /data. false keeps them in the container, lost on redeploy. @default true */
  volume?: boolean;
  /**
   * Sleep the service when it has no traffic, so an idle box costs close to
   * nothing. The first request after a sleep wakes it (a cold start of a
   * second or two). In-memory world state is lost on sleep; sqlite is not.
   * @default true
   */
  sleep?: boolean;
}

export type BoxTarget = HetznerBoxTarget | RailwayBoxTarget;

export interface RustyBunsConfig {
  name: string;
  /**
   * Where the app's source lives and how it's aliased. Inferred from tsconfig
   * paths / vite aliases when omitted; set it when your layout is unusual:
   *   source: { dir: "app", aliases: { "~": "app", "#lib": "lib" } }
   */
  source?: { dir?: string; aliases?: Record<string, string>; ignore?: string[] };
  /** The Workers side. Omitted for desktop-only apps (plain Vite, no Cloudflare). */
  worker?: {
    /** Entry as wrangler sees it (RWSDK: src/worker.tsx). Omitted: an assets-only Worker, a static site with no code of its own. */
    main?: string;
    /** Prebuilt worker bundle after `vite build`; deployed byte-for-byte. */
    builtMain?: string;
    /** Built client assets after `vite build`. */
    assets?: string;
    /** A path no asset matches: index.html (an SPA's client-side routes), the nearest 404.html, or a plain 404. */
    notFoundHandling?: "single-page-application" | "404-page" | "none";
    runWorkerFirst?: string[];
    /** Desktop only: URL prefixes that reach the Worker without the host's cookie, for clients that bring their own auth (an MCP client, OAuth). */
    desktopOpenPaths?: string[];
    compatibilityDate: string;
    compatibilityFlags: string[];
    /** Command that produces builtMain + assets. */
    build?: string;
    /**
     * Durable Object migration steps that can't be inferred: removing a class
     * (`deleted_classes`, which deletes its data) or renaming one
     * (`renamed_classes`). The history already in wrangler.jsonc is kept, steps
     * here with a tag it lacks are appended, and a newly bound class gets its
     * own `v<n+1>` tag on its own. Use a tag after the last one in wrangler.jsonc:
     *   migrations: [{ tag: "v3", deleted_classes: ["OldRoom"] }]
     * Only wrangler.jsonc reads this. Alchemy works its migrations out from the
     * deployed Worker, and treats a binding whose class changed as a rename.
     */
    migrations?: DoMigration[];
    /**
     * Durable Object classes bound only when a flag is set, and the flag that binds each:
     *   flaggedClasses: { AgentSandbox: "MYAPP_AGENTS=1" }
     * A run with the flag off stops before deploying, and the error says to set the flag
     * rather than suggesting `deleted_classes`, which would wipe the class's live data.
     */
    flaggedClasses?: Record<string, string>;
    /**
     * Cron Triggers: when the Worker's `scheduled(controller, env, ctx)` runs,
     * as five-field cron expressions in UTC ("0 * * * *" is hourly). On the edge
     * they are the Worker's Cron Triggers; the desktop and box hosts run their
     * own minute timer and call the same handler.
     */
    crons?: string[];
    /**
     * Desktop and box only: the priority class the crons run at on the host's scheduler, as for a
     * queue consumer's `priority`. The edge ignores it. @default "low"
     */
    cronPriority?: "realtime" | "high" | "normal" | "low";
    /**
     * Inbound TCP: the Worker exports `connect(socket, env, ctx)`, and `port` is where local dev
     * listens for it (wrangler.jsonc's `"connect": [{ "protocol": "tcp", "port": 8788 }]`; HTTP stays
     * where it was). `rustybuns dev` opens the port itself and hands each connection to `connect()`.
     * On the edge a Spectrum app (`traffic_type: "worker"`) on a Pro zone or above sends one public
     * port to it; that app is a step the zone's owner runs once (REFERENCE.md, "Inbound TCP").
     */
    connect?: { port: number };
    /**
     * Inbound email: mail to each address in `to` reaches the Worker's `email(message, env, ctx)`
     * (read it with `onEmail` from `@rustybuns/util/mail-in`). The stack makes one Email Routing rule
     * per address on `zone` (the addresses' own domain when left out), its action this Worker. The
     * zone needs Email Routing on first: that onboarding is the owner's step, outside the stack.
     * The desktop and box hosts take `POST /__rb/email?from=&to=` with the raw message as its body (a box only
     * with `Authorization: Bearer $RB_EMAIL_SECRET`, a 16+ character secret binding).
     */
    email?: { to: string[]; zone?: string };
    /**
     * CPU time one invocation may use, in ms (`limits.cpu_ms`). Workers Paid
     * defaults to 30,000 and allows up to 300,000; the free plan is fixed at 10.
     * Billed per CPU ms used, not per ms allowed. The desktop and box hosts
     * refuse a request over it with the edge's 503 (RB_CPU_MS overrides it there).
     */
    cpuMs?: number;
    /**
     * Where the Worker runs (`placement`). `{ mode: "smart" }` is Smart Placement:
     * Cloudflare runs it near the D1 database and Durable Objects it calls rather than
     * near the visitor, which pays off when a request makes several round trips.
     * Free on every plan. The desktop and box hosts ignore it.
     */
    placement?: { mode: "smart" };
    /**
     * How a deploy reaches Durable Objects that are busy (wrangler's
     * `durable_objects.code_update_strategy`). Left out, Cloudflare's default holds: a busy
     * object keeps its old code until it goes idle, at most 300 seconds. `{ maxDelay: 60 }`
     * caps that wait (0 to 86400 seconds); `"immediate"` restarts busy objects on the new code
     * at once, dropping their WebSockets and in-flight requests. While an object waits, the new
     * Worker can call it on the old code, so a change to its routes, RPC or storage layout has
     * to work with both. The desktop and box hosts ignore it.
     */
    codeUpdate?: "immediate" | { maxDelay: number };
    /**
     * A gradual rollout (Alchemy's Worker `version`): each deploy's new version takes `traffic`
     * percent (0 to 100) and the live version keeps the rest, instead of a 100% cutover. Deploy
     * again without it (or at 100) to finish. `alias` gives the new version a stable preview URL
     * (`<alias>-<worker>.<subdomain>.workers.dev`); `tag` and `message` label it in the dashboard.
     * A deploy that adds, renames or deletes a Durable Object class can't ride a rollout: Alchemy
     * refuses it, so ship that one at 100% first. Both versions reach the same Durable Objects
     * while it runs, so, as with codeUpdate, their routes, RPC and storage must work with both.
     * Override it per stage. The desktop and box hosts ignore it.
     */
    version?: WorkerVersion;
    /**
     * Cloudflare Access in front of the whole Worker (Alchemy's Worker `access`): its domain,
     * routes, workers.dev URL and preview URLs. A visitor signs in with a one-time PIN (or the
     * account's identity provider) and gets in when their email is listed or under a listed
     * domain. Typical use: gate a preview stage (`stages.preview.access`), or an admin-only app.
     * The policy is the owner's: a change to a live app's Access is a MANUAL RUN. The desktop and
     * box hosts ignore it.
     */
    access?: WorkerAccess;
    /**
     * A Turnstile widget made with the stack, instead of by hand in the dashboard. Its sitekey
     * lands in env as `siteKey` (default TURNSTILE_SITE_KEY) and its secret as `secret` (default
     * TURNSTILE_SECRET_KEY), for the page and for siteverify. The desktop host gets Cloudflare's
     * always-pass test keys under the same names; the box target doesn't make the widget.
     */
    turnstile?: WorkerTurnstile;
    /**
     * Workers Logs and traces (wrangler's `observability`). `{ enabled: true }` keeps every
     * invocation's logs; a `headSamplingRate` below 1 keeps that share of requests. The
     * desktop and box hosts ignore it.
     */
    observability?: {
      enabled: boolean;
      headSamplingRate?: number;
      logs?: { enabled: boolean; invocationLogs?: boolean; headSamplingRate?: number; persist?: boolean };
      traces?: { enabled?: boolean; headSamplingRate?: number; persist?: boolean };
    };
    /**
     * Workers Logs keep each request's URL without its query string
     * (`observability.redact_query_string`), so codes and tokens passed in a URL
     * aren't logged. It goes up with the Worker (Alchemy's
     * `observability.redactQueryString`); without `observability`, logs stay on.
     */
    redactQueryStrings?: boolean;
    /**
     * Upload the `.map` files beside builtMain with the script (wrangler's
     * `upload_source_maps`), so Workers Logs traces of a minified bundle name the
     * source. Alchemy's `bundle: false` leaves maps out unless asked. Cloudflare
     * keeps them for remapping traces; they aren't served.
     */
    sourceMaps?: boolean;
    /**
     * destroy leaves the Worker on the account, and with it every Durable Object class it hosts
     * and their storage (protect.ts). `protect: true` on a durable_object or container binding does the same.
     */
    protect?: boolean;
  };
  bindings: Record<string, Binding>;
  targets: {
    edge?: {
      provider: "cloudflare";
      /**
       * Custom domains the Worker serves on, DNS and certificate managed; their zones must
       * be in the account. A list serves on each, the first being the Worker's URL.
       */
      domain?: string | string[];
      /**
       * Zone routes that send matching requests to the Worker, as wrangler's `routes`:
       *   routes: [{ pattern: "example.com/api/*", zoneName: "example.com" }]
       * The zone needs a proxied DNS record for the host already. The desktop ignores them.
       */
      routes?: { pattern: string; zoneName?: string; zoneId?: string }[];
      /**
       * Give the Worker the config's `name`, D1 its `databaseName` and R2 its
       * `bucketName`, and take over ones that already exist under those names
       * (made with wrangler, or left behind by a lost Alchemy state).
       * Off, Alchemy names them `<app>-<id>-<stage>-<random>` itself. Don't turn
       * it on for a stack Alchemy already deployed: the names change, so those
       * resources are replaced.
       */
      adopt?: boolean;
      /**
       * The Worker's name on Cloudflare, when it differs from the app's `name`
       * (which also names the Alchemy state and the desktop's data dir, so it
       * stays put). With `adopt` on, changing it replaces the Worker: Alchemy
       * makes the new one, then deletes the old one and its workers.dev URL.
       * @default name
       */
      workerName?: string;
      /**
       * The Worker's previous name, while renaming it with `workerName`. Each
       * Durable Object it bound moves to the new Worker with its data
       * (Cloudflare's `transferred_classes`). Container classes can't move:
       * theirs start empty. Inert once the move is done, so it can stay.
       */
      renamedFrom?: string;
      /**
       * The Cloudflare account to deploy to (wrangler's `account_id`). Unset, it's the
       * login's: CLOUDFLARE_ACCOUNT_ID, or the one account wrangler's login reaches.
       * An exported CLOUDFLARE_ACCOUNT_ID that names another account is refused.
       */
      accountId?: string;
      /** Serve the Worker at `<name>.<subdomain>.workers.dev` (wrangler's `workers_dev`). @default true */
      workersDev?: boolean;
      /** A preview URL on workers.dev for each uploaded version (wrangler's `preview_urls`). @default true */
      previewUrls?: boolean;
    };
    box?: BoxTarget;
    desktop?: DesktopTarget;
    /** Steam: the desktop host inside a bundled Chromium window (Electron), laid out as SteamPipe depots. */
    steam?: SteamTarget;
  };
  /**
   * What changes per Alchemy stage, by stage name: `rustybuns deploy --stage staging`
   * deploys the config with `stages.staging` laid over it. A stage with no entry here
   * gets the config as written. `init` writes one per wrangler `env.<name>` block.
   *   stages: { staging: { workerName: "app-staging", bindings: { DB: { databaseName: "app-staging" }, API_URL: { value: "https://staging.example.com" } } } }
   * With `targets.edge.adopt`, give each stage its own resource names, or the stages
   * take over the same Worker and databases.
   */
  stages?: Record<string, Stage>;
  /**
   * Where Alchemy keeps this app's deploy state. "shared" (the default) links
   * `.alchemy/state` into the repo's git dir, so every worktree and the main
   * checkout share it and deleting a worktree doesn't lose it; one deploy at a
   * time holds it. "project" keeps it in this directory's `.alchemy/state`. "postgres" keeps it in
   * Postgres (Alchemy's postgresState), so CI and every machine see one state; its URL is
   * ALCHEMY_STATE_DATABASE_URL, named in .env.schema (needs experimental.wheel), and
   * `{ postgres: { urlOp } }` resolves it from 1Password. Read by state-store.ts's StateStore guard.
   */
  state?: "shared" | "project" | "postgres" | { postgres: { urlOp?: string } };
  /** Opt-in features that may change or go away between releases. */
  experimental?: {
    /**
     * Who holds the keys to this stack's `secret` bindings.
     *
     * "agent": take the wheel. For stacks that come and go (tests, CI, previews).
     *   A secret without `op` is minted on create (Alchemy.Random), kept in the
     *   stack's state across deploys, and gone on destroy: create, test, destroy,
     *   as often as you like, nothing to rotate. A secret with `op` is read from
     *   1Password with a service account token in OP_TOKEN (scope it to one vault).
     *
     * "human": in the loop. For prod. A secret with `op` is read from 1Password
     *   by the 1Password app on your machine, behind your Touch ID or passkey;
     *   no token is accepted. A secret without `op` comes from the shell or
     *   .dev.vars, as without this flag.
     *
     * Every secret is listed in a generated .env.schema at the app root, by
     * name and source, never value: commit it and the same secrets resolve on
     * any machine, CI job or agent, each behind its own wheel. Remove its
     * "# GENERATED" header to own it.
     *
     * `op` secrets are fetched by varlock, which ships with the CLI; "human"
     * also needs the 1Password CLI, `op`.
     */
    wheel?: "agent" | "human";
  };
}

/** Returns the config as written, keeping its binding names and types so `EnvOf<typeof config>` can read them. */
export function defineConfig<C extends RustyBunsConfig>(c: C): C { return c; }

/**
 * The bindings object your fetch handler gets, read off the config: a var is a string, a secret a string
 * (or undefined when `optional`), and every other binding is `Shapes[type]`, or `unknown` when you give none.
 * Delete a binding from the config and every use of it fails `bun run typecheck`.
 *   import type config from "../rustybuns.config";
 *   type Bindings = EnvOf<typeof config, { d1: D1Database; kv: KVNamespace; r2: R2Bucket }>;
 */
export type EnvOf<C extends { bindings: Record<string, { type: string }> }, Shapes extends { [type: string]: unknown } = {}> = {
  -readonly [K in keyof C["bindings"]]: C["bindings"][K] extends { type: "var" } ? string
    : C["bindings"][K] extends { type: "secret"; optional: true } ? string | undefined
    : C["bindings"][K] extends { type: "secret" } ? string
    : C["bindings"][K] extends { type: "service"; optional: true } ? (Shapes extends { service: infer S } ? S : unknown) | undefined
    : C["bindings"][K]["type"] extends keyof Shapes ? Shapes[C["bindings"][K]["type"]] : unknown;
};

/** The Worker's name on Cloudflare: `targets.edge.workerName`, else the app's `name`. */
export function workerName(c: Pick<RustyBunsConfig, "name" | "targets">): string { return c.targets.edge?.workerName ?? c.name; }

/** The env var a hyperdrive binding's desktop and box twin reads its Postgres URL from. */
export function hyperdriveUrlEnv(name: string, b: { urlSecret?: string }): string { return b.urlSecret ?? `${name}_URL`; }

/**
 * One stage's overrides. Each key replaces the config's; `bindings` merges into each
 * binding by key (`{ databaseName }`, `{ value }` for a var), or adds a whole binding.
 */
export interface Stage {
  /** targets.edge.workerName in this stage. */
  workerName?: string;
  accountId?: string;
  /** targets.edge.domain; `[]` serves on none. */
  domain?: string | string[];
  /** targets.edge.routes; `[]` has none. */
  routes?: { pattern: string; zoneName?: string; zoneId?: string }[];
  workersDev?: boolean;
  previewUrls?: boolean;
  /** worker.crons; `[]` has none. */
  crons?: string[];
  /** worker.access in this stage; `false` turns it off (Access on a preview stage only, say). */
  access?: WorkerAccess | false;
  /** worker.version in this stage; `false` turns it off. */
  version?: WorkerVersion | false;
  /**
   * A stage two apps bind each other in (eqosys and qollab): neither can go first while the other has no state in it.
   * With this on, a binding into an app (`app`) not yet deployed in this stage is left out, with a line saying so;
   * deploy that app, then this one again.
   */
  bootstrap?: boolean;
  bindings?: Record<string, StageBinding>;
}

/** Fields laid over a binding of the same key, or (with a `type` it doesn't have) a binding of its own. */
export type StageBinding = Binding | {
  type?: undefined;
  value?: string; databaseName?: string; bucketName?: string; queueName?: string; protect?: boolean;
  indexName?: string; dataset?: string; namespaceId?: string; configName?: string;
};

/** The config as stage `stage` deploys it: `stages[stage]` laid over the rest, and `stages` gone. */
export function forStage(c: RustyBunsConfig, stage: string): RustyBunsConfig {
  const { stages, ...base } = c;
  const s = stages?.[stage];
  if (!s) return base;
  const bindings = { ...base.bindings };
  for (const [k, o] of Object.entries(s.bindings ?? {})) {
    const b = bindings[k];
    bindings[k] = (o.type && o.type !== b?.type) || !b ? o as Binding : { ...b, ...o } as Binding;
  }
  const edge = base.targets.edge && { ...base.targets.edge };
  if (edge) {
    for (const k of ["workerName", "accountId", "workersDev", "previewUrls", "domain", "routes"] as const)
      if (s[k] !== undefined) Object.assign(edge, { [k]: s[k] });
    // renamedFrom moves the old Worker's Durable Object data over; a stage with a Worker of its own must not take the live one's.
    if (s.workerName !== undefined) delete edge.renamedFrom;
    if (Array.isArray(edge.domain) && !edge.domain.length) delete edge.domain;
    if (edge.routes && !edge.routes.length) delete edge.routes;
  }
  let worker = base.worker;
  if (worker && s.crons !== undefined) { const { crons: _, ...w } = worker; worker = s.crons.length ? { ...w, crons: s.crons } : w; }
  for (const k of ["access", "version"] as const) {
    const o = s[k];
    if (!worker || o === undefined) continue;
    const { [k]: _, ...w } = worker;
    worker = o === false ? w : { ...w, [k]: o };
  }
  return { ...base, ...(worker ? { worker } : {}), bindings, targets: { ...base.targets, ...(edge ? { edge } : {}) } };
}
