// rustybuns.config.ts checked at load, by every command. config.ts's types only help an editor
// or a type checker someone remembers to run, and an agent editing the config often runs
// neither, so a typo'd binding type or a missing databaseName used to generate a stack and fail
// minutes later on Cloudflare's side (or never). This mirrors config.ts, adds the ranges its
// docs state, and rejects unknown keys. It lives apart from config.ts so an app's config, which
// imports defineConfig, never loads effect.
import { Effect, Schema, SchemaAST, SchemaIssue } from "effect";
import { PERSONAS, type Persona } from "@rustybuns/shell-bun/priority";
import { isRecord } from "@rustybuns/shell-bun/guard";
import { forStage, type RustyBunsConfig } from "./config.ts";
import { PgDoEdge } from "./pg-do.ts";
import { STATE_URL_ENV, StateStore } from "./state-store.ts";
import { Bad } from "@rustybuns/shell-bun/guard";

const opt = Schema.optional;
const Str = Schema.String;
const Strs = Schema.Array(Str);
const Bool = Schema.Boolean;
const StrMap = Schema.Record(Str, Str);
const int = (minimum: number, maximum: number) => Schema.Number.check(Schema.isInt(), Schema.isBetween({ minimum, maximum }));
const Port = int(1, 65535);
const Rate = Schema.Number.check(Schema.isBetween({ minimum: 0, maximum: 1 }));

const Priority = Schema.Literals(["realtime", "high", "normal", "low"]);
const QueueConsumer = Schema.Struct({
  batchSize: opt(int(1, 100)),
  maxWaitTimeMs: opt(int(0, 60_000)),
  maxRetries: opt(int(0, 100)),
  retryDelay: opt(int(0, 86_400)),
  maxConcurrency: opt(int(1, 250)),
  deadLetterQueue: opt(Str),
  priority: opt(Priority),
});

const Binding = Schema.Union([
  Schema.Struct({ type: Schema.Literal("d1"), databaseName: Str, migrationsDir: opt(Str), renamedFrom: opt(Str), protect: opt(Bool), app: opt(Str) }),
  Schema.Struct({ type: Schema.Literal("kv"), protect: opt(Bool) }),
  Schema.Struct({ type: Schema.Literal("r2"), bucketName: Str, protect: opt(Bool) }),
  Schema.Struct({ type: Schema.Literal("durable_object"), className: Str, scriptName: opt(Str), protect: opt(Bool), app: opt(Str), transferredFrom: opt(Str) }),
  Schema.Struct({ type: Schema.Literal("service"), app: Str, entrypoint: opt(Str), optional: opt(Bool) }),
  Schema.Struct({ type: Schema.Literal("artifacts"), namespace: Str }),
  Schema.Struct({ type: Schema.Literal("images") }),
  Schema.Struct({ type: Schema.Literal("send_email"), allowedSenderAddresses: opt(Strs) }),
  Schema.Struct({
    type: Schema.Literal("ratelimit"),
    namespaceId: Str.check(Schema.isPattern(/^[1-9]\d*$/, { expected: "a positive integer as a string, like \"1001\"" })),
    simple: Schema.Struct({ limit: int(1, Number.MAX_SAFE_INTEGER), period: Schema.Literals([10, 60]) }),
  }),
  Schema.Struct({
    type: Schema.Literal("vectorize"), indexName: Str, protect: opt(Bool), dimensions: int(1, 1536),
    metric: opt(Schema.Literals(["cosine", "euclidean", "dot-product"])),
    metadataIndexes: opt(Schema.Record(Str, Schema.Literals(["string", "number", "boolean"]))),
  }),
  Schema.Struct({ type: Schema.Literal("ai"), gateway: opt(Schema.Struct({
    id: Str.check(Schema.isPattern(/^[a-z0-9_-]{1,64}$/, { expected: "1 to 64 lowercase letters, digits, _ or -" })),
    cacheTtl: opt(int(1, 31_536_000)),
    rateLimit: opt(Schema.Struct({ limit: int(1, Number.MAX_SAFE_INTEGER), seconds: int(1, 86_400) })),
    spendCap: opt(Schema.Struct({ cents: int(1, Number.MAX_SAFE_INTEGER),
      window: Str.check(Schema.isPattern(/^\d+ (second|minute|hour|day|week)s?$/, { expected: "a window like \"1 day\" or \"6 hours\"" })) })),
  })) }),
  Schema.Struct({ type: Schema.Literal("browser") }),
  Schema.Struct({ type: Schema.Literal("container"), className: Str, dockerfile: Str, maxInstances: opt(int(1, 1000)), instanceType: opt(Str), egress: opt(Schema.Struct({ module: Str, hosts: Schema.Array(Str) })), protect: opt(Bool) }),
  Schema.Struct({ type: Schema.Literal("queue"), queueName: Str, protect: opt(Bool), renamedFrom: opt(Str), consumer: opt(Schema.Union([QueueConsumer, Schema.Literal(false)])), producer: opt(Schema.Literal(false)) }),
  Schema.Struct({ type: Schema.Literal("workflow"), className: Str, scriptName: opt(Str) }),
  Schema.Struct({ type: Schema.Literal("analytics_engine"), dataset: opt(Str) }),
  Schema.Struct({ type: Schema.Literal("worker_loader") }),
  Schema.Struct({
    type: Schema.Literal("hyperdrive"), urlSecret: opt(Str), protect: opt(Bool), configName: opt(Str),
    origin: opt(Schema.Struct({ neon: Schema.Struct({
      project: opt(Str), branch: opt(Str), region: opt(Str), pgVersion: opt(Schema.Literals([14, 15, 16, 17, 18])), apiKeyOp: opt(Str),
    }) })),
    caching: opt(Schema.Union([Schema.Literal(false), Schema.Struct({ maxAge: opt(int(1, 3600)), staleWhileRevalidate: opt(int(0, 3600)) })])),
    local: opt(Schema.Literal("pglite")), migrationsDir: opt(Str),
    edge: opt(Schema.Unknown),   // PgDoEdge (pg-do.ts) checks it below, the guard the generator reads it with
  }),
  Schema.Struct({ type: Schema.Literal("var"), value: Str }),
  Schema.Struct({ type: Schema.Literal("secret"), op: opt(Str), optional: opt(Bool), boxOnly: opt(Bool) }),
]);

const DesktopOs = Schema.Literals(["darwin-arm64", "darwin-x64", "linux-x64", "linux-arm64", "windows-x64", "windows-arm64"]);
const AppServer = Schema.Struct({ entry: Str, paths: Strs.check(Schema.isMinLength(1)), port: opt(Port), env: opt(StrMap) });
const DesktopTarget = Schema.Struct({
  mode: opt(Schema.Literals(["spa", "worker"])),
  clientBuild: opt(Str), clientDir: opt(Str),
  world: opt(Schema.Union([Str, Schema.Literal(false)])),
  host: opt(Str), headers: opt(StrMap),
  server: opt(Schema.Union([AppServer, Schema.Array(AppServer).check(Schema.isMinLength(1))])),
  native: opt(Schema.Union([Strs, Schema.Literal(false)])),
  worldPath: opt(Str), identity: opt(StrMap),
  listen: opt(Schema.Struct({ hostname: opt(Str), port: opt(Port) })),
  guests: opt(Schema.Struct({ join: opt(Str), max: opt(int(1, 10_000)), version: opt(Schema.Union([Str, Schema.Literal(false)])) })),
  targets: opt(Schema.Union([Schema.Literal("all"), Schema.Array(DesktopOs)])),
  window: opt(Schema.Literals(["app", "tab"])),
  dataDir: opt(Str),
  actions: opt(Schema.Struct({ include: opt(Strs), exclude: opt(Strs) })),
  mounts: opt(StrMap), r2: opt(StrMap),
  storageCodec: opt(Schema.Literals(["json", "v8"])), sourceMaps: opt(Bool),
  advisories: opt(Str), define: opt(StrMap), workers: opt(Strs), warm: opt(int(0, Number.MAX_SAFE_INTEGER)),
});

const BoxCommon = { memMaxMb: opt(int(64, 1_048_576)), webmcp: opt(Bool), persona: opt(Schema.Literals(Object.keys(PERSONAS) as [Persona, ...Persona[]])), region: opt(Str), port: opt(Port) };
const BoxTarget = Schema.Union([
  Schema.Struct({ provider: Schema.Literal("hetzner"), ...BoxCommon, location: opt(Str), serverType: opt(Str), image: opt(Str), volumeSize: opt(int(10, 10_240)), allowLargeServer: opt(Bool),
    apps: opt(Schema.Array(Schema.Struct({ dir: Str, port: Port }))) }),
  Schema.Struct({ provider: Schema.Literal("railway"), ...BoxCommon, volume: opt(Bool), sleep: opt(Bool) }),
]);

// Cloudflare's rule for a Worker's name: lowercase letters, digits and dashes, 63 at most.
const WorkerName = Str.check(Schema.isPattern(/^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/, { expected: "a Worker name: lowercase letters, digits and dashes, at most 63, no dash at either end" }));

const AccountId = Str.check(Schema.isPattern(/^[0-9a-f]{32}$/, { expected: "a Cloudflare account id: 32 hex digits" }));
const Route = Schema.Struct({ pattern: Str, zoneName: opt(Str), zoneId: opt(Str) });

const WorkerVersion = Schema.Struct({
  traffic: int(0, 100),
  alias: opt(Str.check(Schema.isPattern(/^[a-z][a-z0-9-]*$/, { expected: "an alias: lowercase letters, digits and dashes, starting with a letter" }))),
  tag: opt(Str), message: opt(Str),
});
const WorkerAccess = Schema.Struct({
  emails: opt(Strs), emailDomains: opt(Strs), sessionDuration: opt(Str), previews: opt(Bool),
}).check(Schema.makeFilter((a) => (a.emails?.length || a.emailDomains?.length) ? undefined : "lets nobody in: give it emails or emailDomains"));
const EnvName = Str.check(Schema.isPattern(/^[A-Za-z_][A-Za-z0-9_]*$/, { expected: "an env name" }));
const WorkerTurnstile = Schema.Struct({
  domains: Strs.check(Schema.isMinLength(1)),
  mode: opt(Schema.Literals(["managed", "non-interactive", "invisible"])),
  siteKey: opt(EnvName), secret: opt(EnvName),
});

// A stage's overrides. What they make is checked again as the whole config each stage deploys.
const Stage = Schema.Struct({
  workerName: opt(WorkerName), accountId: opt(AccountId),
  domain: opt(Schema.Union([Str, Strs])), routes: opt(Schema.Array(Route)),
  workersDev: opt(Bool), previewUrls: opt(Bool), crons: opt(Strs), bootstrap: opt(Bool),
  access: opt(Schema.Union([WorkerAccess, Schema.Literal(false)])), version: opt(Schema.Union([WorkerVersion, Schema.Literal(false)])),
  bindings: opt(Schema.Record(Str, Schema.Union([Binding, Schema.Struct({
    value: opt(Str), databaseName: opt(Str), bucketName: opt(Str), queueName: opt(Str),
    indexName: opt(Str), protect: opt(Bool), dataset: opt(Str), namespaceId: opt(Str), configName: opt(Str),
  })]))),
});

export const ConfigSchema = Schema.Struct({
  name: Str.check(Schema.isMinLength(1)),
  source: opt(Schema.Struct({ dir: opt(Str), aliases: opt(StrMap), ignore: opt(Strs) })),
  worker: opt(Schema.Struct({
    main: opt(Str), builtMain: opt(Str), assets: opt(Str),
    notFoundHandling: opt(Schema.Literals(["single-page-application", "404-page", "none"])),
    runWorkerFirst: opt(Strs),
    desktopOpenPaths: opt(Strs),
    compatibilityDate: Str.check(Schema.isPattern(/^\d{4}-\d{2}-\d{2}$/, { expected: "a date as YYYY-MM-DD" })),
    compatibilityFlags: Strs,
    build: opt(Str),
    migrations: opt(Schema.Array(Schema.Struct({
      tag: Str, new_classes: opt(Strs), new_sqlite_classes: opt(Strs),
      renamed_classes: opt(Schema.Array(Schema.Struct({ from: Str, to: Str }))), deleted_classes: opt(Strs),
    }))),
    flaggedClasses: opt(StrMap),
    crons: opt(Strs), cronPriority: opt(Priority),
    connect: opt(Schema.Struct({ port: Port })),
    email: opt(Schema.Struct({ to: Strs, zone: opt(Str) })),
    cpuMs: opt(int(10, 300_000)),
    placement: opt(Schema.Struct({ mode: Schema.Literal("smart") })),
    codeUpdate: opt(Schema.Union([Schema.Literal("immediate"), Schema.Struct({ maxDelay: int(0, 86_400) })])),
    observability: opt(Schema.Struct({
      enabled: Bool, headSamplingRate: opt(Rate),
      logs: opt(Schema.Struct({ enabled: Bool, invocationLogs: opt(Bool), headSamplingRate: opt(Rate), persist: opt(Bool) })),
      traces: opt(Schema.Struct({ enabled: opt(Bool), headSamplingRate: opt(Rate), persist: opt(Bool) })),
    })),
    redactQueryStrings: opt(Bool), sourceMaps: opt(Bool), protect: opt(Bool),
    version: opt(WorkerVersion), access: opt(WorkerAccess), turnstile: opt(WorkerTurnstile),
  })),
  bindings: Schema.Record(Str, Binding),
  targets: Schema.Struct({
    edge: opt(Schema.Struct({ provider: Schema.Literal("cloudflare"), domain: opt(Schema.Union([Str, Strs.check(Schema.isMinLength(1))])),
      routes: opt(Schema.Array(Route)), adopt: opt(Bool), workerName: opt(WorkerName), renamedFrom: opt(Str),
      accountId: opt(AccountId), workersDev: opt(Bool), previewUrls: opt(Bool) })),
    box: opt(BoxTarget),
    desktop: opt(DesktopTarget),
    steam: opt(Schema.Struct({
      appId: int(1, 4_294_967_295),
      depots: opt(Schema.Struct({ windows: opt(int(1, 4_294_967_295)), darwin: opt(int(1, 4_294_967_295)), linux: opt(int(1, 4_294_967_295)) })),
      title: opt(Str),
      targets: opt(Schema.Array(Schema.Literals(["windows-x64", "darwin-arm64", "linux-x64"])).check(Schema.isMinLength(1))),
    })),
  }),
  stages: opt(Schema.Record(Str, Stage)),
  // StateStore (state-store.ts) checks it, the guard the generator reads it with.
  state: opt(Schema.Unknown.check(Schema.makeFilter((v) => guardProblem(StateStore, v) ?? true))),
  experimental: opt(Schema.Struct({ wheel: opt(Schema.Literals(["agent", "human"])) })),
});

// Drift guard: a config that satisfies config.ts's types must also satisfy the schema's. A field
// added to config.ts and not here fails this line (and an unknown key fails at load).
type _ConfigFitsSchema = RustyBunsConfig extends Schema.Schema.Type<typeof ConfigSchema> ? true : never;
const _drift: _ConfigFitsSchema = true;

const effectFormat = SchemaIssue.makeFormatterDefault();

/** The values a union's members take at `key` (`type` for a binding, `provider` for a target). */
function tags(ast: SchemaAST.Union, key: string): unknown[] {
  return ast.types.flatMap((t) => t._tag !== "Objects" ? [] : t.propertySignatures
    .filter((p) => p.name === key && p.type._tag === "Literal").map((p) => (p.type as SchemaAST.Literal).literal));
}

/** One line per problem: `bindings.KV.type: "kvv" isn't one of d1, kv, …`. */
export function formatIssues(issue: SchemaIssue.Issue): string[] {
  const lines: string[] = [];
  const show = (v: unknown) => { const s = JSON.stringify(v); return s === undefined ? String(v) : s.length > 60 ? s.slice(0, 59) + "…" : s; };
  const at = (path: ReadonlyArray<PropertyKey>) => path.map(String).join(".") || "(config)";
  // Effect's own first line ("Expected number | undefined, got \"50\""), minus the undefined
  // an optional field adds, which nobody wrote.
  const say = (path: ReadonlyArray<PropertyKey>, i: SchemaIssue.Issue) =>
    lines.push(`${at(path)}: ${effectFormat(i).split("\n")[0]!.replace(/ \| undefined\b/, "").replace(/^Expected/, "expected")}`);
  const walk = (i: SchemaIssue.Issue, path: ReadonlyArray<PropertyKey>): void => {
    switch (i._tag) {
      case "Pointer": return walk(i.issue, [...path, ...i.path]);
      case "Composite": for (const c of i.issues) walk(c, path); return;
      case "Encoding": return walk(i.issue, path);
      case "MissingKey": lines.push(`${at(path)}: missing`); return;
      case "UnexpectedKey": lines.push(`${at(path)}: not a config key`); return;
      case "AnyOf": {
        // A tagged object whose tag names no member: say that, not "expected <13 shapes>".
        const v = SchemaIssue.hasInput(i) ? i.input : undefined;
        for (const key of ["type", "provider"]) {
          const known = tags(i.ast, key);
          if (known.length && isRecord(v) && key in v && !known.includes(v[key]))
            { lines.push(`${at([...path, key])}: ${show(v[key])} isn't one of ${known.join(", ")}`); return; }
        }
        // Otherwise the member that matched the tag says what's wrong inside it.
        if (i.issues.length) { walk(i.issues.at(-1)!, path); return; }
        return void say(path, i);
      }
      default: return void say(path, i);
    }
  };
  walk(issue, []);
  return [...new Set(lines)];
}

export class ConfigInvalid extends Schema.TaggedError<ConfigInvalid>()("ConfigInvalid", { problems: Schema.Array(Str) }) {
  override get message() {
    return `rustybuns.config.ts has ${this.problems.length === 1 ? "a problem" : `${this.problems.length} problems`}:\n${this.problems.map((p) => `  ${p}`).join("\n")}`;
  }
}

/** Check a loaded config. Fails with every problem at once, so one fix-and-rerun covers them all. */
export const decodeConfig = (input: unknown): Effect.Effect<RustyBunsConfig, ConfigInvalid> =>
  checkOne(input).pipe(
    // A bad stage name, or an override for a binding the config lacks (say so, not "expected one of 18 shapes").
    Effect.filterOrElse((c) => !stageProblems(c).length, (c) => Effect.fail(new ConfigInvalid({ problems: stageProblems(c) }))),
    // Each stage again, as it deploys.
    Effect.flatMap((c) => Effect.forEach(Object.keys(c.stages ?? {}), (s) => checkOne(forStage(c, s)).pipe(
      Effect.mapError((e) => new ConfigInvalid({ problems: e.problems.map((p) => `stages.${s} (as deployed): ${p}`) })))).pipe(Effect.as(c))),
  );

/** A stage name `--stage` can't take, or an override for a binding the config lacks. */
const stageProblems = (c: RustyBunsConfig) => Object.entries(c.stages ?? {}).flatMap(([s, st]) => [
  ...(/^[A-Za-z0-9][A-Za-z0-9_-]*$/.test(s) ? [] : [`stages.${s}: a stage name is letters, digits, _ and -, starting with a letter or digit`]),
  ...Object.entries(st.bindings ?? {}).filter(([k, o]) => !o.type && !c.bindings[k])
    .map(([k]) => `stages.${s}.bindings.${k}: bindings has no ${k} for this to change; give it a type to add one in this stage`),
]);

const checkOne = (input: unknown): Effect.Effect<RustyBunsConfig, ConfigInvalid> =>
  Schema.decodeUnknownEffect(ConfigSchema)(input, { errors: "all", onExcessProperty: "error", reportInput: true }).pipe(
    Effect.mapError((e) => new ConfigInvalid({ problems: formatIssues(e.issue) })),
    // With an edge Worker and no targets.edge.workerName, `name` is the Worker's name.
    Effect.filterOrFail(
      (c) => !((c.worker || c.targets.edge) && !c.targets.edge?.workerName) || Schema.is(WorkerName)(c.name),
      (c) => new ConfigInvalid({ problems: [`name: ${JSON.stringify(c.name)} is the Worker's name, so it needs to be lowercase letters, digits and dashes (at most 63), or set targets.edge.workerName`] }),
    ),
    // A Hyperdrive's origin URL comes from a secret binding, so the wheel and the box get it too.
    Effect.flatMap((c) => {
      const b = c.bindings;
      // Or the stack owns a Neon branch, and urlSecret is only the twin's.
      const bad = Object.entries(b).flatMap(([n, h]) => h.type !== "hyperdrive" ? []
        : h.edge !== undefined && edgeProblem(h.edge) ? [`bindings.${n}.edge: ${edgeProblem(h.edge)}`]
        : h.urlSecret === undefined && !h.origin?.neon && h.edge === undefined ? [`bindings.${n}: needs urlSecret (a secret with the postgres:// URL), origin: { neon: {} }, or edge: "do"`]
        : h.urlSecret !== undefined && b[h.urlSecret]?.type !== "secret"
          ? [`bindings.${n}.urlSecret: ${JSON.stringify(h.urlSecret)} isn't a secret binding; add ${h.urlSecret}: { type: "secret" } with the postgres:// URL`]
        : h.migrationsDir && h.local !== "pglite"
          ? [`bindings.${n}.migrationsDir: only a PGlite twin takes migrations at boot; add local: "pglite", or migrate your Postgres yourself`] : []);
      // A dead-letter queue is another queue binding, by key, so its name follows the stack's.
      for (const [n, q] of Object.entries(b)) {
        const dlq = q.type === "queue" && q.consumer ? q.consumer.deadLetterQueue : undefined;
        if (dlq !== undefined && (b[dlq]?.type !== "queue" || dlq === n))
          bad.push(`bindings.${n}.consumer.deadLetterQueue: ${JSON.stringify(dlq)} isn't another queue binding; add ${dlq}: { type: "queue", queueName: "...", producer: false, consumer: false }`);
      }
      if (StateStore(c.state).kind === "postgres" && !c.experimental?.wheel)
        bad.push(`state: "postgres" reads its URL from ${STATE_URL_ENV} through .env.schema, which needs experimental.wheel ("agent" or "human")`);
      return bad.length ? Effect.fail(new ConfigInvalid({ problems: bad })) : Effect.succeed(c);
    }),
    Effect.as(input as RustyBunsConfig),   // the schema only checks; the config stays what the developer wrote
  );

/** What's wrong with a hyperdrive's `edge`, by the guard the generator reads it with; null when it's fine. */
function edgeProblem(v: unknown): string | null {
  return guardProblem(PgDoEdge, v);
}

/** What guard `g` finds wrong with `v`, or null. */
function guardProblem(g: (v: unknown) => unknown, v: unknown): string | null {
  try { g(v); return null; } catch (e) { if (e instanceof Bad) return e.message; throw e; }
}
