// RustyBunsConfig -> .rustybuns/alchemy.run.ts
// Targets alchemy 2.0.0-beta.87 (Infrastructure-as-Effects). Async Worker
// form: no Effect in the app bundle; bindings declared via `env`, typed via
// Cloudflare.InferEnv. The generated file is readable and committable; the
// eject path is "keep this file, delete the config".

import { hyperdriveUrlEnv, turnstileEnv, workerName, type AiGateway, type WorkerAccess, type WorkerVersion, type Binding, type RustyBunsConfig } from "../config.ts";
import { BOX_DIR, RAILWAY_DATA, RAILWAY_DIR, boxDefaults, railwayDefaults, type BoxGuest } from "../box.ts";
import { checkWheel, mintedSecrets } from "../wheel.ts";
import { isProtected, workerKept } from "../protect.ts";
import { environmentOf } from "../environment.ts";
import { PG_DO_BINDING, PG_DO_WORKER, PgDoEdge, pgDoBinding, type PgDo } from "../pg-do.ts";
import { StateStore, stateLayer } from "../state-store.ts";

const ident = (s: string) => s.replace(/[^A-Za-z0-9_]/g, "_");
/** A guest's Service id, which also names its systemd unit. */
const guestId = (g: BoxGuest) => `App_${ident(g.name)}`;

/** `, { ... }` from the props that are set, or nothing. */
const propsArg = (props: Record<string, string | number | undefined>) => {
  const set = Object.entries(props).filter(([, v]) => v !== undefined);
  return set.length ? `, { ${set.map(([k, v]) => `${k}: ${JSON.stringify(v)}`).join(", ")} }` : "";
};

/** An `ai` binding's gateway in Cloudflare.AI.Gateway's props: caching and rate limiting stay off unless asked for. */
function gatewayProps(g: AiGateway): string {
  const props = {
    id: g.id,
    ...(g.cacheTtl ? { cacheTtl: g.cacheTtl } : {}),
    ...(g.rateLimit ? { rateLimitingLimit: g.rateLimit.limit, rateLimitingInterval: g.rateLimit.seconds } : {}),
    ...(g.spendCap ? { spendLimits: { enabled: true, rules: [{ limit: g.spendCap.cents, limitType: "cost", window: g.spendCap.window }] } } : {}),
  };
  return JSON.stringify(props);
}

/** worker.access as a dedicated Access application on the Worker: one allow policy for the listed emails and domains. */
function accessProps(a: WorkerAccess) {
  const include = [...(a.emails ?? []).map((email) => ({ email })), ...(a.emailDomains ?? []).map((emailDomain) => ({ emailDomain }))];
  return { policies: [{ decision: "allow", include }], ...(a.sessionDuration ? { sessionDuration: a.sessionDuration } : {}), ...(a.previews === false ? { previews: false } : {}) };
}

/** `adopt`: name D1 and R2 as the config does, so existing ones are found by name. */
function resource(name: string, b: Binding, adopt: boolean): string | null {
  const id = ident(name);
  switch (b.type) {
    case "d1":
      // Another app's database: a reference into its stack (same stage), which owns it and runs its migrations.
      if (b.app) return `export const ${id} = Cloudflare.D1.Database.ref("${name}", { stack: ${JSON.stringify(b.app)} });`;
      return `export const ${id} = Cloudflare.D1.Database("${name}"${propsArg({ name: adopt ? b.databaseName : undefined, migrations: b.migrationsDir })});`;
    case "kv":
      return `export const ${id} = Cloudflare.KV.Namespace("${name}");`;
    case "r2":
      return `export const ${id} = Cloudflare.R2.Bucket("${name}"${propsArg({ name: adopt ? b.bucketName : undefined })});`;
    case "artifacts":
      // A binding marker: namespaces appear with their first repo, nothing to provision.
      return `export const ${id} = Cloudflare.Artifacts.Namespace("${name}", { namespace: ${JSON.stringify(b.namespace)} });`;
    case "queue":
      // Bound in env as a producer; its consumer is attached to the Worker in the stack below.
      return `export const ${id} = Cloudflare.Queues.Queue("${name}"${propsArg({ name: adopt ? b.queueName : undefined })});`;
    case "images":
      // A Worker-only binding: no resource behind it.
      return `export const ${id} = Cloudflare.Images.Images("${name}");`;
    case "send_email":
      // Worker-only too: the domain is onboarded to Email Sending outside the stack.
      return `export const ${id} = Cloudflare.Email.SendEmail("${name}"${b.allowedSenderAddresses ? `, { allowedSenderAddresses: ${JSON.stringify(b.allowedSenderAddresses)} }` : ""});`;
    case "ratelimit":
      // Worker-only as well: the counters live in Cloudflare's network, not in a resource.
      return `export const ${id} = Cloudflare.RateLimit("${name}", { namespaceId: ${JSON.stringify(b.namespaceId)}, simple: ${JSON.stringify(b.simple)} });`;
    case "vectorize":
      // Its metadata indexes are made in the stack below, once the index exists.
      return `export const ${id} = Cloudflare.Vectorize.Index("${name}", { ${adopt ? `name: ${JSON.stringify(b.indexName)}, ` : ""}dimensions: ${b.dimensions}, metric: ${JSON.stringify(b.metric ?? "cosine")} });`;
    case "hyperdrive": {
      const caching = b.caching === false ? `, caching: { disabled: true }` : b.caching ? `, caching: ${JSON.stringify(b.caching)}` : "";
      const named = adopt && b.configName ? `name: ${JSON.stringify(b.configName)}, ` : "";
      // The stack's own Neon branch (neonResources, above): its origin, once it exists.
      if (b.origin?.neon) return [
        `export const ${id} = Effect.gen(function* () {`,
        `  const db = yield* ${neonDb(name)};`,
        `  return yield* Cloudflare.Hyperdrive.Connection("${name}", { ${named}origin: db.origin${caching} });`,
        `});`,
      ].join("\n");
      // The origin is the secret's URL, read as the stack deploys; the password stays redacted.
      return `export const ${id} = Cloudflare.Hyperdrive.Connection("${name}", { ${named}origin: Config.Redacted(${JSON.stringify(b.urlSecret)}).pipe(Config.map(pgOrigin))${caching} });`;
    }
    case "workflow":
      // Hosted by `main` unless scriptName says otherwise; Alchemy registers it once the Worker exists.
      return `export const ${id} = Cloudflare.Workflow("${name}", { className: ${JSON.stringify(b.className)}${b.scriptName ? `, scriptName: ${JSON.stringify(b.scriptName)}` : ""} });`;
    case "analytics_engine":
      // Worker-only: the dataset appears with its first data point.
      return `export const ${id} = Cloudflare.AnalyticsEngine.Dataset("${name}", { dataset: ${JSON.stringify(b.dataset ?? name)} });`;
    case "worker_loader":
      // Worker-only: loaded Workers are made at runtime.
      return `export const ${id} = Cloudflare.WorkerLoader("${name}");`;
    case "ai":
      // Worker-only: Workers AI has no resource to provision. With a gateway, the gateway is the resource and binds as the same `ai`.
      return b.gateway ? `export const ${id} = Cloudflare.AI.Gateway(${JSON.stringify(name)}, ${gatewayProps(b.gateway)});`
        : `export const ${id} = Cloudflare.Workers.AI(${JSON.stringify(name)});`;
    case "browser":
      // Worker-only: Browser Run has no resource to provision; Kitesurf is picked per call.
      return `export const ${id} = Cloudflare.Workers.Browser(${JSON.stringify(name)});`;
    case "durable_object":
      // Async Workers bind a DO exported by `main` with Cloudflare.DurableObject
      // in `env` (src/Cloudflare/Workers/DurableObject.ts, "Async Workers").
      // Not a top-level resource: it is created inline in env below. Its
      // migrations need no history here: Alchemy diffs the deployed Worker's
      // tags, appends the next tag, and treats a changed class as a rename.
      return null;
    case "container": {
      // The Container is the DO binding and its ContainerApplication together;
      // the image builds from the Dockerfile's directory at deploy. Alchemy's
      // ContainerProvider resolves `dockerfile` from the app, not from `context`,
      // so it gets the whole path (#247).
      const at = b.dockerfile.lastIndexOf("/");
      const context = at < 0 ? "." : b.dockerfile.slice(0, at);
      return `export const ${id} = Cloudflare.Container("${name}", { className: ${JSON.stringify(b.className)}, context: ${JSON.stringify(context)}, dockerfile: ${JSON.stringify(b.dockerfile)}, maxInstances: ${b.maxInstances ?? 1}, instanceType: ${JSON.stringify(b.instanceType ?? "lite")} });`;
    }
    case "var":
    case "secret":
    case "service":
      return null;
  }
}

/** The other rustybuns apps a config's bindings reach into, each by its stack's Worker. */
export function otherApps(bindings: Record<string, Binding>): string[] {
  const apps = Object.values(bindings).flatMap((b) => b.type === "service" ? [b.app] : b.type === "durable_object" ? [b.app, b.transferredFrom] : []);
  return [...new Set(apps.filter((a): a is string => !!a))].sort();
}
/** Every app whose stack this config refs: otherApps, plus another app's D1 (`app`). */
export const referencedApps = (bindings: Record<string, Binding>): string[] =>
  [...new Set([...otherApps(bindings), ...Object.values(bindings).flatMap((b) => b.type === "d1" && b.app ? [b.app] : [])])].sort();
/** Another app's Worker reference in the generated stack, and the name it is yielded as inside the Worker's Effect. */
const appRef = (app: string) => `App_${ident(app)}`;
const appVar = (app: string) => appRef(app).toLowerCase();

/** worker.email's addresses, each with its zone: `zone` when set, else the address's own domain. A malformed address throws. */
export function emailRules(e: { to: string[]; zone?: string } | undefined): { address: string; zone: string }[] {
  return (e?.to ?? []).map((address) => {
    const at = address.lastIndexOf("@");
    if (at < 1 || at === address.length - 1 || /[\s<>,;]/.test(address)) throw new Error(`worker.email.to: ${JSON.stringify(address)} is not an email address`);
    return { address, zone: e!.zone ?? address.slice(at + 1) };
  });
}

/** protect: destroy skips the provider's delete, so the resource and its data stay on the account. */
const keep = (decl: string) => decl.replace(/^(export const \w+ = )([\s\S]*);$/, "$1($2).pipe(Alchemy.RemovalPolicy.retain());");

/**
 * worker.observability in the upload's shape: logs need invocationLogs, which wrangler defaults to on.
 * worker.redactQueryStrings rides along as redactQueryString; alone, it keeps Alchemy's default (logs on).
 */
function observability(w: NonNullable<RustyBunsConfig["worker"]>) {
  const o = w.observability ?? { enabled: true, logs: { enabled: true } };
  return { ...o, ...(o.logs ? { logs: { ...o.logs, invocationLogs: o.logs.invocationLogs ?? true } } : {}), ...(w.redactQueryStrings ? { redactQueryString: true } : {}) };
}

/** The Neon resource a hyperdrive binding fronts: its branch, else its project's default branch. */
const neonDb = (name: string) => `${ident(name)}_Neon`;

/** `origin: { neon }`: the Neon project, and the branch off it when one is named. */
function neonResources(name: string, b: Extract<Binding, { type: "hyperdrive" }>): string[] {
  const n = b.origin!.neon;
  const project = `Neon.Project("${name}Neon"${propsArg({ name: n.project, region: n.region, pgVersion: n.pgVersion })})`;
  if (!n.branch) return [`export const ${neonDb(name)} = ${project};`];
  return [
    `export const ${neonDb(name)}Project = ${project};`,
    `export const ${neonDb(name)} = Neon.Branch("${name}NeonBranch", { project: ${neonDb(name)}Project, name: ${JSON.stringify(n.branch)} });`,
  ];
}

/**
 * The folder the worker's build writes, for the stack's Build resource: the top folder of its bundle (or its assets).
 * Alchemy fails a Build whose outdir isn't there, so a hardcoded "dist" broke every framework that builds elsewhere
 * (react-router's build/, Nuxt's .output/, SvelteKit's .svelte-kit/, OpenNext's .open-next/).
 */
export function buildOutdir(w: Pick<NonNullable<RustyBunsConfig["worker"]>, "builtMain" | "assets">): string {
  const top = (w.builtMain ?? w.assets)?.replace(/^\.\//, "").split("/")[0];
  return top && top !== "." && top !== ".." ? top : "dist";
}

/**
 * The config's routes plus `<domain>/*` for the Worker's custom domain. On Cloudflare a zone
 * route beats a Custom Domain on the same hostname, so another Worker's `*.zone/*` would take
 * every request (#4006); the most specific route wins, so the exact one brings them back.
 * Aliases only redirect, and redirect rules run before any route.
 */
function edgeRoutes(edge: RustyBunsConfig["targets"]["edge"]): { pattern: string; zoneName?: string; zoneId?: string }[] {
  const routes = [...(edge?.routes ?? [])];
  const name = Array.isArray(edge?.domain) ? edge.domain[0] : edge?.domain;
  const pattern = name && `${name}/*`;
  if (pattern && !routes.some((r) => r.pattern === pattern)) routes.push({ pattern });
  return routes;
}

/** How much of the commit a version's tag keeps: unique in this repo, and short enough for Cloudflare's tag field. */
export const COMMIT_TAG = 12;

/**
 * The Worker's `version` prop: worker.version (a gradual rollout) plus the commit this deploy ships as its tag and
 * message, so `bun scripts/rings.ts rollback <ring> <app> worker` can find the version a green commit deployed and
 * `wrangler rollback` to it. A tag alone, with no traffic, is a full deploy like any other. worker.version's own tag
 * or message wins.
 */
export function versionProps(v: WorkerVersion | undefined, commit: string | undefined): Partial<WorkerVersion> | undefined {
  if (!commit) return v;
  const tag = commit.slice(0, COMMIT_TAG);
  return { tag, message: `commit ${tag}`, ...v };
}

/** `guests`: the apps sharing a Hetzner box (`targets.box.apps`, read by loadGuests). */
/** `stage`: the stage this stack deploys (unset: the config as written, or rustybuns dev). A hyperdrive with `edge: "do"`
 *  reaches the Durable Object only in an EPHEMERAL stage, so it needs the name. */
/** `commit`: the clean commit a real deploy ships, tagged on the Worker version (see versionProps). */
export function generateAlchemy(c: RustyBunsConfig, guests: readonly BoxGuest[] = [], stage?: string, commit?: string): string {
  // Edge is on when asked for, or when nothing else is (configs from before targets.box).
  const edge = !!c.targets.edge || !c.targets.box;
  if (edge && !c.worker) throw new Error("this config has no worker section (desktop-only app); there is no edge stack to generate");
  const box = c.targets.box?.provider === "hetzner" ? boxDefaults(c.targets.box) : null;
  const rail = c.targets.box?.provider === "railway" ? railwayDefaults(c.targets.box) : null;
  const w = c.worker!;   // only read when edge is on, which requires it
  const adopt = edge && !!c.targets.edge?.adopt;
  const bindings = c.bindings ?? {};
  const renamedFrom = c.targets.edge?.renamedFrom;
  checkWheel(c);
  const store = StateStore(c.state);
  // experimental.wheel "agent": these secrets are minted by the stack itself.
  const minted = new Set(mintedSecrets(c));
  for (const [name, b] of Object.entries(bindings))
    if (b.type === "hyperdrive" && b.urlSecret && minted.has(b.urlSecret))
      throw new Error(`${name} reads its Postgres URL from ${b.urlSecret}, and experimental.wheel "agent" would mint that as a random value. Give ${b.urlSecret} an op reference.`);
  const onDo = edge ? pgDoBindings(c, stage) : new Map<string, PgDo>();
  const hyperdrives = Object.entries(bindings).flatMap(([n, b]) => b.type === "hyperdrive" && !onDo.has(n) ? [[n, b] as const] : []);
  const pg = edge && hyperdrives.some(([, b]) => !b.origin?.neon);
  const neon = hyperdrives.filter(([, b]) => b.origin?.neon);
  // A box in the stack reads the branch's URL where the desktop reads NAME_URL; a urlSecret twin is a secret already.
  const boxPg = neon.filter(([, b]) => !b.urlSecret).map(([n, b]) => [hyperdriveUrlEnv(n, b), neonDb(n)] as const);
  if (box && minted.size)
    throw new Error(`experimental.wheel "agent" can't mint secrets on a Hetzner box yet (${[...minted].join(", ")}). Give them an op reference or a value, or use the railway box.`);
  /** `export const Name = <ctor>(...)`, built inside an Effect when it needs minted secrets (or, `dbs`, Neon branches). */
  const withMinted = (name: string, ctor: string, body: string[], pipe = "", dbs: readonly (readonly [string, string])[] = []) => {
    if (!minted.size && !dbs.length) return [`export const ${name} = ${ctor}(${JSON.stringify(name)}, {`, ...body, `})${pipe};`];
    return [
      `export const ${name} = Effect.gen(function* () {`,
      ...(minted.size ? [`  // experimental.wheel "agent": minted on create, kept in stack state, gone on destroy.`] : []),
      ...[...minted].map((n) => `  const ${ident(n)} = yield* Alchemy.makeRandom(${JSON.stringify(n)});`),
      ...dbs.map(([, db]) => `  const ${db.toLowerCase()} = yield* ${db};`),
      `  return yield* ${ctor}(${JSON.stringify(name)}, {`,
      ...body.map((l) => "  " + l),
      `  })${pipe};`,
      `});`,
    ];
  };
  const lines: string[] = [];
  lines.push(`// GENERATED by rustybuns from rustybuns.config.ts. Edit the config, or eject:`);
  lines.push(`//   rustybuns eject   (keeps this file, you own it from then on)`);
  lines.push(`import * as Alchemy from "alchemy";`);
  if (edge) lines.push(`import * as Cloudflare from "@alchemy.run/cloudflare";`);
  if (edge) lines.push(`import { cloudflareRetry } from "@rustybuns/cli/cloudflare-retry";`);
  if (edge && w.build) lines.push(`import * as Command from "alchemy/Command";`);
  if (edge && w.assets && !w.notFoundHandling) lines.push(`import { spaFallback } from "@rustybuns/cli/spa-fallback";`);
  if (box) lines.push(`import * as Hetzner from "@alchemy.run/hetzner";`);
  if (rail) lines.push(`import * as Railway from "@alchemy.run/railway";`);
  if (neon.length) lines.push(`import * as Neon from "@alchemy.run/neon";`);
  if (onDo.size) lines.push(`import { pgDoPlugin } from "@rustybuns/cli/pg-do";`);
  lines.push(`import * as Effect from "effect/Effect";`);
  if (store.kind === "postgres") lines.push(`import { postgresState } from "@alchemy.run/sql/PostgresState";`);
  if (edge || store.kind === "postgres") lines.push(`import * as Config from "effect/Config";`);
  if (edge) lines.push(`import * as Context from "effect/Context";`);
  if (pg) lines.push(`import * as Redacted from "effect/Redacted";`);
  // Without the edge, Random's provider has to be named: Railway.providers() registers it but its type doesn't say so.
  const randomProvider = minted.size > 0 && !edge;
  const providerList = [edge && "Cloudflare.providers()", box ? "Hetzner.providers()" : rail ? "Railway.providers()" : null,
    randomProvider && "Alchemy.RandomProvider()", neon.length && "Neon.providers()"].filter((p): p is string => !!p);
  if (edge || providerList.length > 1) lines.push(`import * as Layer from "effect/Layer";`);
  lines.push(``);

  if (pg) {
    // A regex, not URL: the stack is checked with lib ESNext alone.
    lines.push(`/** A postgres://user:password@host:port/database URL as Hyperdrive's origin. */`);
    lines.push(`const pgOrigin = (url: Redacted.Redacted<string>) => {`);
    lines.push(`  const m = /^(postgres(?:ql)?):\\/\\/([^:@]*)(?::(.*))?@([^@:\\/?#]+)(?::(\\d+))?\\/([^?#]+)/.exec(Redacted.value(url));`);
    lines.push(`  if (!m) throw new Error("a Hyperdrive origin needs a postgres://user:password@host:port/database URL");`);
    lines.push(`  const [, scheme, user, password, host, port, database] = m as unknown as string[];`);
    lines.push(`  return { scheme: scheme as "postgres" | "postgresql", host: host!, port: Number(port || 5432), database: decodeURIComponent(database!),`);
    lines.push(`    user: decodeURIComponent(user!), password: Redacted.make(decodeURIComponent(password ?? "")) };`);
    lines.push(`};`);
    lines.push(``);
  }

  if (neon.length) {
    // origin: { neon }: the stack owns the Postgres. Made at deploy (NEON_API_KEY), gone on destroy.
    for (const [name, b] of neon) lines.push(...neonResources(name, b));
    lines.push(``);
  }

  if (edge) {
    const envEntries: string[] = [];
    // Another app's Worker, by its stack (same stage): yielded inside the Worker's Effect for its script name and service bindings.
    const others = otherApps(bindings);
    for (const app of others) lines.push(`export const ${appRef(app)} = Cloudflare.Worker.ref("Worker", { stack: ${JSON.stringify(app)} });`);
    // worker.turnstile: the widget, made before the Worker; its sitekey and secret ride in env.
    const ts = w.turnstile;
    if (ts) {
      const { siteKey, secret } = turnstileEnv(ts);
      for (const n of [siteKey, secret]) if (bindings[n]) throw new Error(`worker.turnstile puts ${n} in env, and a binding has that name too. Drop the binding, or name the key another way (worker.turnstile.${n === siteKey ? "siteKey" : "secret"}).`);
      lines.push(`export const Turnstile = Cloudflare.Turnstile.Widget("Turnstile", { domains: ${JSON.stringify(ts.domains)}, mode: ${JSON.stringify(ts.mode ?? "managed")} });`);
      envEntries.push(`${siteKey}: turnstile.sitekey`, `${secret}: turnstile.secret`);
    }
    for (const [name, b] of Object.entries(bindings)) {
      // edge: "do" in an ephemeral stage: Hyperdrive's shape as a JSON binding, its URL naming the person's DO and this stage's env.
      const pgDo = onDo.get(name);
      if (pgDo) { envEntries.push(`${name}: ${JSON.stringify(pgDoBinding(pgDo.person ?? c.name, stage!))}`); continue; }
      const decl = resource(name, b, adopt), r = decl && isProtected(b) && !(b.type === "d1" && b.app) ? keep(decl) : decl;
      // A consumer-only queue exists in the stack but not in env.
      if (r) { lines.push(r); if (!(b.type === "queue" && b.producer === false)) envEntries.push(`${name}: ${ident(name)}`); }
      else if (b.type === "durable_object")
        envEntries.push(`${name}: Cloudflare.DurableObject("${name}", { className: "${b.className}"${b.scriptName ? `, scriptName: "${b.scriptName}"`
          : b.app ? `, scriptName: ${appVar(b.app)}.workerName`
          : b.transferredFrom ? `, transferredFrom: ${appVar(b.transferredFrom)}.workerName`
          : renamedFrom ? `, transferredFrom: ${JSON.stringify(renamedFrom)}` : ""} })`);
      else if (b.type === "service")
        envEntries.push(`${name}: ${b.entrypoint ? `Cloudflare.WorkerEntrypoint(${appVar(b.app)}, { entrypoint: ${JSON.stringify(b.entrypoint)} })` : appVar(b.app)}`);
      else if (b.type === "var") envEntries.push(`${name}: ${JSON.stringify(b.value)}`);
      else if (b.type === "secret" && !b.boxOnly) envEntries.push(minted.has(name) ? `${name}: ${ident(name)}`
        : b.optional ? `...(process.env.${name} ? { ${name}: Config.Redacted("${name}") } : {})`
        : `${name}: Config.Redacted("${name}")`);
    }
    // The Pg class in its host Worker, deployed once; each person a DO, each env a schema in it (#5866).
    const pgHost = [...new Set([...onDo.values()].map((d) => d.worker ?? PG_DO_WORKER))];
    if (pgHost.length > 1) throw new Error(`hyperdrive bindings with edge: "do" name different host Workers (${pgHost.join(", ")}); one Worker's Pg class holds them all`);
    if (pgHost.length) {
      if (bindings[PG_DO_BINDING]) throw new Error(`a hyperdrive with edge: "do" binds the Durable Object as ${PG_DO_BINDING}, and a binding has that name too`);
      if (w.builtMain) throw new Error(`a hyperdrive with edge: "do" needs the stack to bundle the Worker, and worker.builtMain ships a prebuilt bundle: use the Hyperdrive in this stage, or drop builtMain`);
      envEntries.push(`${PG_DO_BINDING}: Cloudflare.DurableObject("${PG_DO_BINDING}", { className: "Pg", scriptName: ${JSON.stringify(pgHost[0])} })`);
    }
    lines.push(``);

    if (w.build) {
      // rustybuns plan/deploy/dev build before Alchemy hashes the bundle (#362), without the
      // deploy's logins (#1114, #1121), and set RUSTYBUNS_BUILT, so this only records the output instead
      // of rebuilding it under the upload (#424). The resource stays: dropping it would delete the output.
      const out = buildOutdir(w);
      lines.push(`// Build the app (RWSDK: vite build -> dist/worker + dist/client) before deploy.`);
      lines.push(`// Under rustybuns plan/deploy/dev the app is already built (RUSTYBUNS_BUILT), so this only records ${out}.`);
      lines.push(`export const Build = Command.Build("Build", { command: process.env.RUSTYBUNS_BUILT ? "true" : ${JSON.stringify(w.build)}, outdir: ${JSON.stringify(out)} });`);
      lines.push(``);
    }

    const wb: string[] = [];
    if (adopt) wb.push(`  name: ${JSON.stringify(workerName(c))},`);
    // No main: assets-only, and Cloudflare's asset layer answers every request.
    if (w.builtMain ?? w.main) wb.push(`  main: ${JSON.stringify(w.builtMain ?? w.main)},`);
    if (w.builtMain) wb.push(`  bundle: false,  // vite already produced a runtime-ready ESM bundle`);
    // worker.connect: a deploy ships main as it is and a Spectrum app calls its connect(). Under rustybuns dev
    // (RB_CONNECT_DEV set) the dev entry goes in front, and the HTTP port is pinned for dev's TCP bridge to reach.
    if (w.connect) wb.push(`  ...(process.env.RB_CONNECT_DEV ? { main: process.env.RB_CONNECT_DEV, dev: { host: "127.0.0.1", port: Number(process.env.RB_CONNECT_DEV_PORT), strictPort: true } } : {}),  // worker.connect: tcp ${w.connect.port} in dev`);
    // Alchemy's default module rules with the source maps added: given rules, it uses only those.
    if (w.builtMain && w.sourceMaps) wb.push(`  rules: [{ globs: ["**/*.js", "**/*.mjs"] }, { globs: ["**/*.wasm"] }, { globs: ["**/*.txt", "**/*.html", "**/*.sql"] }, { globs: ["**/*.bin"] }, { globs: ["**/*.map"] }],  // worker.sourceMaps`);
    if (w.assets) {
      wb.push(`  assets: {`);
      wb.push(`    directory: ${JSON.stringify(w.assets)},`);
      if (w.runWorkerFirst) wb.push(`    runWorkerFirst: ${JSON.stringify(w.runWorkerFirst)},`);
      if (w.notFoundHandling) wb.push(`    notFoundHandling: ${JSON.stringify(w.notFoundHandling)},`);
      else wb.push(`    ...spaFallback(${JSON.stringify(w.assets)}),  // a Pages app's \`/* /index.html 200\` becomes SPA mode`);
      wb.push(`  },`);
    }
    // edge: "do": the app's `import postgres` opens its connections on the DO stub (pg-do-runtime.js).
    if (onDo.size) wb.push(`  build: { input: { plugins: [pgDoPlugin(${JSON.stringify(w.main)})] } },  // hyperdrive edge: "do"`);
    wb.push(`  compatibility: { date: ${JSON.stringify(w.compatibilityDate)}, flags: ${JSON.stringify(w.compatibilityFlags)} },`);
    if (w.cpuMs) wb.push(`  limits: { cpuMs: ${w.cpuMs} },`);
    if (w.placement) wb.push(`  placement: ${JSON.stringify(w.placement)},  // Smart Placement: run near D1 and the Durable Objects`);
    if (w.codeUpdate) wb.push(`  codeUpdateStrategy: ${JSON.stringify(w.codeUpdate === "immediate" ? { mode: "immediate" } : { mode: "deferred", maxDelay: `${w.codeUpdate.maxDelay} seconds` })},  // worker.codeUpdate: busy Durable Objects`);
    // worker.version: a gradual rollout. Alchemy refuses one that changes Durable Object classes.
    // With no traffic it is a plain full deploy that only carries the commit tag.
    const version = versionProps(w.version, commit);
    if (version) wb.push(`  version: ${JSON.stringify(version)},  // ${w.version ? "worker.version: gradual rollout" : "the commit, for rings.ts rollback"}`);
    if (w.access) wb.push(`  access: ${JSON.stringify(accessProps(w.access))},  // worker.access: Cloudflare Access in front`);
    if (w.crons?.length) wb.push(`  crons: ${JSON.stringify(w.crons)},  // Cron Triggers: the Worker exports scheduled()`);
    if (w.observability || w.redactQueryStrings) wb.push(`  observability: ${JSON.stringify(observability(w))},`);
    const domain = c.targets.edge?.domain;
    if (typeof domain === "string") wb.push(`  domain: ${JSON.stringify(domain)},`);
    else if (domain) wb.push(`  domain: ${JSON.stringify({ name: domain[0], ...(domain.length > 1 ? { aliases: domain.slice(1) } : {}) })},`);
    const routes = edgeRoutes(c.targets.edge);
    if (routes.length) wb.push(`  routes: ${JSON.stringify(routes)},`);
    const edge = c.targets.edge;
    const dev = { ...(edge?.workersDev === undefined ? {} : { enabled: edge.workersDev }), ...(edge?.previewUrls === undefined ? {} : { previewsEnabled: edge.previewUrls }) };
    if (Object.keys(dev).length) wb.push(`  workersDev: ${JSON.stringify(dev)},  // targets.edge.workersDev / previewUrls`);
    wb.push(`  env: { ${envEntries.join(", ")} },`);
    // A wrangler-made Worker has no Alchemy tags, so plan and deploy refuse it as
    // someone else's unless this Worker opts in to taking it over.
    if (adopt) lines.push(`// targets.edge.adopt: an existing Worker named ${JSON.stringify(workerName(c))} is taken over, not duplicated.`);
    // worker.protect, or protect on a class it hosts: destroy leaves the Worker, its classes and their storage.
    const policies = [adopt ? "Alchemy.AdoptPolicy.adopt(true)" : "", workerKept(c) ? "Alchemy.RemovalPolicy.retain()" : ""].filter(Boolean);
    const deps = [...others.map((a) => [a, appRef(a)] as const), ...(ts ? [["turnstile", "Turnstile"] as const] : [])];
    lines.push(...withMinted("Worker", "Cloudflare.Worker", wb, policies.length ? `.pipe(${policies.join(", ")})` : "", deps));
    lines.push(``);
    lines.push(`/** The typed env the Worker AND the desktop shell compile against. */`);
    lines.push(`export type WorkerEnv = Cloudflare.InferEnv<typeof Worker>;`);
    lines.push(``);
  }

  const secrets = Object.entries(bindings).filter(([n, b]) => b.type === "secret" && !minted.has(n)).map(([n]) => n);
  if (box) {
    const env = [
      ...secrets.map((n) => `${n}: process.env[${JSON.stringify(n)}] ?? ""`),
      ...(box.volumeSize > 0 ? [] : [`DATA_DIR: ${JSON.stringify(`/var/lib/${c.name}`)}`]),
      ...boxPg.map(([env, db]) => `${env}: ${db.toLowerCase()}.connectionUri`),
    ];
    lines.push(`// ---- box target (Hetzner) ------------------------------------------------`);
    lines.push(`// One server running the compiled Bun host (\`rustybuns build box\`). Hetzner.Service`);
    lines.push(`// runs \`node launch.mjs\` under systemd; the launcher execs the binary beside it.`);
    lines.push(`// sqlite, KV and R2 dirs live on the Volume. Secrets land in /opt/<unit>/env.`);
    lines.push(`export const Box = Hetzner.Server("Box", { serverType: ${JSON.stringify(box.serverType)}, image: ${JSON.stringify(box.image)}, location: ${JSON.stringify(box.location)} });`);
    if (box.volumeSize > 0) {
      // Hetzner.Volume reads serverId off the CREATED Server; given the Server's
      // definition it attaches nothing and the launcher never finds the mount.
      lines.push(`export const Data = Effect.gen(function* () {`);
      lines.push(`  const box = yield* Box;`);
      lines.push(`  return yield* Hetzner.Volume("Data", { size: ${box.volumeSize}, format: "ext4", server: box, automount: true });`);
      lines.push(`});`);
    }
    lines.push(...withMinted("Service", "Hetzner.Service", [
      `  server: Box,`,
      `  main: ${JSON.stringify(`${BOX_DIR}/launch.mjs`)},`,
      `  extraFiles: [{ source: ${JSON.stringify(BOX_DIR)}, destination: "." }],`,
      `  isExternal: true,  // a finished program, not an Effect entry: pack it as-is`,
      `  port: ${box.port},`,
      `  env: { ${env.join(", ")} },`,
    ], "", boxPg));
    if (guests.length) lines.push(`// targets.box.apps: each its own unit on the same server, its data in its own folder on the Volume.`);
    for (const g of guests) {
      const dir = `${g.dir.replace(/\/+$/, "")}/${BOX_DIR}`;
      const genv = [
        ...g.secrets.map((n) => `${n}: process.env[${JSON.stringify(n)}] ?? ""`),
        ...(box.volumeSize > 0 ? [] : [`DATA_DIR: ${JSON.stringify(`/var/lib/${g.name}`)}`]),
      ];
      lines.push(`export const ${guestId(g)} = Hetzner.Service(${JSON.stringify(guestId(g))}, {`);
      lines.push(`  server: Box,`);
      lines.push(`  main: ${JSON.stringify(`${dir}/launch.mjs`)},`);
      lines.push(`  extraFiles: [{ source: ${JSON.stringify(dir)}, destination: "." }],`);
      lines.push(`  isExternal: true,`);
      lines.push(`  port: ${g.port},`);
      lines.push(`  env: { ${genv.join(", ")} },`);
      lines.push(`});`);
    }
    lines.push(``);
  }

  if (rail) {
    const env = [
      `DATA_DIR: ${JSON.stringify(rail.volume ? RAILWAY_DATA : `/var/lib/${c.name}`)}`,
      ...secrets.map((n) => `${n}: process.env[${JSON.stringify(n)}] ?? ""`),
      ...[...minted].map((n) => `${n}: ${ident(n)}`),
      ...boxPg.map(([env, db]) => `${env}: ${db.toLowerCase()}.connectionUri`),
    ];
    const region = rail.region ? `, region: ${JSON.stringify(rail.region)}` : "";
    lines.push(`// ---- box target (Railway) -----------------------------------------------`);
    lines.push(`// One Service running the host bundle (\`rustybuns build box\`) on oven/bun.`);
    lines.push(`// The context dir is uploaded as-is; Railway builds its Dockerfile. sqlite,`);
    lines.push(`// KV and R2 dirs live on the Volume. Secrets are service variables.`);
    lines.push(`export const Project = Railway.Project("Project");`);
    const sb: string[] = [];
    sb.push(`  project: Project,`);
    sb.push(`  context: ${JSON.stringify(RAILWAY_DIR)},`);
    sb.push(`  port: ${rail.port},`);
    if (rail.region) sb.push(`  region: ${JSON.stringify(rail.region)},`);
    sb.push(`  healthcheckPath: "/health",`);
    sb.push(`  sleepApplication: ${rail.sleep},  // idle = asleep = close to free; first request wakes it`);
    sb.push(`  env: { ${env.join(", ")} },`);
    lines.push(...withMinted("Service", "Railway.Service", sb, "", boxPg));
    if (rail.volume && (minted.size || boxPg.length)) {
      // Service is an Effect here, so attach the Volume to the created one.
      lines.push(`export const Data = Effect.gen(function* () {`);
      lines.push(`  const service = yield* Service;`);
      lines.push(`  return yield* Railway.Volume("Data", { project: Project, service, mountPath: ${JSON.stringify(RAILWAY_DATA)}${region} });`);
      lines.push(`});`);
    } else if (rail.volume)
      lines.push(`export const Data = Railway.Volume("Data", { project: Project, service: Service, mountPath: ${JSON.stringify(RAILWAY_DATA)}${region} });`);
    lines.push(``);
  }

  // Box secrets, optional Worker secrets and RUSTYBUNS_BUILT are read from the deploying shell. The
  // stack is checked with types: [], so declare the one piece of node it touches.
  const optional = edge && (!!w.build || Object.values(bindings).some((b) => b.type === "secret" && b.optional));
  if (((box || rail) && secrets.length) || (box && guests.some((g) => g.secrets.length)) || optional)
    lines.splice(lines.findIndex((l) => l === ""), 0, `declare const process: { env: Record<string, string | undefined> };`);

  const merged = providerList.length > 1 ? `Layer.mergeAll(${providerList.join(", ")})` : providerList[0]!;
  // Under and beside the providers: a call may look for its retry policy in either context.
  const providers = edge ? `${merged}.pipe(Layer.provideMerge(RateLimitWait))` : merged;
  const shared = box ? guests.map((g) => `${JSON.stringify(g.name)}: (yield* ${guestId(g)}).url`) : [];
  const out = [edge && "url: worker.url", (box || rail) && "box: service.url", shared.length && `apps: { ${shared.join(", ")} }`].filter(Boolean).join(", ");
  if (edge) {
    lines.push(`// A rate-limited Cloudflare call waits the 5 minute block out, instead of failing the deploy after 20 seconds.`);
    lines.push(`const RateLimitWait = Layer.succeed(Context.Service<unknown, unknown>("CloudflareRetry"), cloudflareRetry);`);
    lines.push(``);
  }
  lines.push(`export default Alchemy.Stack(`);
  lines.push(`  ${JSON.stringify(c.name)},`);
  lines.push(`  { providers: ${providers}, state: ${stateLayer(store)} },`);
  lines.push(`  Effect.gen(function* () {`);
  if (edge && w.build) lines.push(`    yield* Build;`);
  // Vectorize metadata indexes: the properties a query may filter on. Before the Worker:
  // Vectorize only indexes metadata of vectors written after the metadata index exists.
  for (const [name, b] of edge ? Object.entries(bindings) : []) {
    if (b.type !== "vectorize") continue;
    for (const [prop, type] of Object.entries(b.metadataIndexes ?? {}))
      lines.push(`    yield* Cloudflare.Vectorize.MetadataIndex(${JSON.stringify(`${name}_${prop}`)}, { indexName: (yield* ${ident(name)}).indexName, propertyName: ${JSON.stringify(prop)}, indexType: ${JSON.stringify(type)} });`);
  }
  if (edge) lines.push(`    const worker = yield* Worker;`);
  // worker.email: one Email Routing rule per address, its action this Worker's email(). The zone's
  // Email Routing is switched on outside the stack (the owner's step), so the stack makes only the rules.
  for (const to of edge ? emailRules(w.email) : []) {
    const rule = { zone: to.zone, name: `${c.name}: ${to.address}`, matchers: [{ type: "literal", field: "to", value: to.address }] };
    lines.push(`    yield* Cloudflare.Email.Rule(${JSON.stringify(`EmailTo_${ident(to.address)}`)}, { ...${JSON.stringify(rule)}, actions: [{ type: "worker", value: [worker.workerName] }] });`);
  }
  // Queues this Worker consumes: its queue() handler gets their batches.
  for (const [name, b] of edge ? Object.entries(bindings) : []) {
    if (b.type !== "queue" || b.consumer === false) continue;
    const s = b.consumer ?? {};
    const settings = Object.entries({ batchSize: s.batchSize, maxWaitTimeMs: s.maxWaitTimeMs, maxRetries: s.maxRetries, retryDelay: s.retryDelay, maxConcurrency: s.maxConcurrency })
      .filter(([, v]) => v !== undefined).map(([k, v]) => `${k}: ${v}`);
    const dlq = s.deadLetterQueue ? `, deadLetterQueue: (yield* ${ident(s.deadLetterQueue)}).queueName` : "";
    lines.push(`    yield* Cloudflare.Queues.Consumer(${JSON.stringify(`${name}Consumer`)}, { queueId: (yield* ${ident(name)}).queueId, scriptName: worker.workerName${dlq}${settings.length ? `, settings: { ${settings.join(", ")} }` : ""} });`);
  }
  if (box && box.volumeSize > 0) lines.push(`    yield* Data;  // attached and mounted before the unit starts`);
  if (box || rail) lines.push(`    const service = yield* Service;`);
  if (rail?.volume) lines.push(`    yield* Data;  // attaching it redeploys the service onto the mount`);
  lines.push(`    return { ${out} };`);
  lines.push(`  }),`);
  lines.push(`);`);
  return lines.join("\n") + "\n";
}

/** The hyperdrive bindings whose edge twin is the Durable Object in this stage: `edge` set, and the stage EPHEMERAL. */
function pgDoBindings(c: RustyBunsConfig, stage: string | undefined): Map<string, PgDo> {
  const out = new Map<string, PgDo>();
  for (const [n, b] of Object.entries(c.bindings ?? {})) {
    if (b.type !== "hyperdrive" || b.edge === undefined) continue;
    const d = PgDoEdge(b.edge);
    if (stage !== undefined && environmentOf(c, stage) === "ephemeral") out.set(n, d);
    else if (!b.urlSecret && !b.origin?.neon)
      throw new Error(`${n}: edge: "do" serves ephemeral stages only (previews), and ${stage === undefined ? "this stack has no --stage" : `stage ${stage} is REAL`}. Give it urlSecret or origin: { neon } for this one.`);
  }
  return out;
}
