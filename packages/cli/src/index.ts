#!/usr/bin/env bun
// rustybuns: init | generate | deploy | dev | build desktop | eject

import { $ } from "bun";
import { mkdir, rm } from "node:fs/promises";
import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import { dirname, join, relative, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { parseWrangler, parseWranglerToml, wranglerToConfig, wranglerStages, droppedWranglerKeys, embeddingDims } from "./wrangler.ts";
import { CLOUDFLARE_CONFIG, loadCloudflareConfig } from "./cloudflare-config.ts";
import { hasPagesFunctions, writePagesWorker, compilesAtStartup, EVAL_AT_STARTUP_DEFAULT_DATE, PAGES_ENTRY } from "./pages-functions.ts";
import { generateAlchemy, referencedApps } from "./gen/alchemy.ts";
import { generateWrangler } from "./gen/wrangler.ts";
import { buildDesktop } from "./build.ts";
import { buildSteam } from "./steam.ts";
import type { SteamOs } from "./config.ts";
import { smoke } from "./smoke.ts";
import { signDarwin } from "./sign.ts";
import { buildBox, buildGuests, checkBox, loadGuests } from "./box.ts";
import { watchDesktop } from "./watch.ts";
import { codeSecrets, eachSource, wranglerNames } from "./glue/secrets.ts";
import { buildEnv, emptyHome, hostCommand, withLocalBins, hostEnv, wantsSandbox } from "./sandbox.ts";
import { desktopServers, forStage, workerName, type RustyBunsConfig } from "./config.ts";
import { Effect } from "effect";
import { decodeConfig } from "./config-schema.ts";
import { AlchemyFailed, ConfigLoadFailed, DeployRefused, NodeTooOld, UsageError, closest, flag, intFlag, renderError, triagePrompt } from "./errors.ts";
import { homedir } from "node:os";
import { newestSupported, nodeFloors, nodeSupported } from "./node-version.ts";
import { infer, appsBelow, siblingServers, proxyServers, bunServerEntry } from "./glue/infer.ts";
import { unsupported } from "./glue/fit.ts";

// @sveltejs/adapter-cloudflare builds the Worker and the static assets into one directory.
const SVELTE_ASSETS = ".svelte-kit/cloudflare";
const SVELTE_WORKER = `${SVELTE_ASSETS}/_worker.js`;
const QWIK_ADAPTER = "adapters/cloudflare-pages/vite.config.ts";
// Frameworks whose own build writes the Worker the desktop runs: wrangler's main (or `main`) is that
// built file and its assets (or `assets`) the built static folder. `build` turns the build script
// init found into the Worker build. `fixed`: the adapter always writes `main` and `assets`, whatever
// wrangler names.
type BuiltWorker = { main: string; assets: string; build: (inf: ReturnType<typeof infer>, build: string | undefined) => string; fixed?: true };
const BUILT_WORKERS: Partial<Record<string, BuiltWorker>> = {
  // Nitro's cloudflare-module preset builds the Worker and the client next to each other in .output/.
  nuxt: { main: ".output/server/index.mjs", assets: ".output/public", build: (inf, b) => b || `${inf.execCmd("nuxt")} build` },
  // SolidStart 2 on Nitro 3's cloudflare_module preset: the same .output/ layout, built by Vite.
  solidstart: { main: ".output/server/index.mjs", assets: ".output/public", build: (inf, b) => b || `${inf.execCmd("vite")} build` },
  // Qwik City's cloudflare-pages adapter builds the client into dist/ and writes dist/_worker.js, a module
  // Worker over server/entry.cloudflare-pages.js. Its build is the client build, then the adapter's server
  // build (what `qwik build` runs, minus its tsc pass).
  qwik: {
    main: "dist/_worker.js", assets: "dist", fixed: true,
    build: (inf, b) => !b || /\bqwik build\b/.test(b) ? `${inf.execCmd("vite")} build && ${inf.execCmd("vite")} build -c ${QWIK_ADAPTER}` : b,
  },
  // OpenNext's Cloudflare adapter (Next.js) runs the app's build script (`next build`) itself, then writes
  // .open-next/worker.js and .open-next/assets. So the Worker build is OpenNext's command, not the build script.
  next: {
    main: ".open-next/worker.js", assets: ".open-next/assets",
    build: (inf) => inf.scripts.build?.includes("opennextjs-cloudflare") ? inf.runCmd("build") : `${inf.execCmd("opennextjs-cloudflare")} build`,
  },
};
const dotless = (p: string) => p.replace(/^\.\//, "");
import { planPort } from "./glue/port-vite.ts";
import { jekyllDefaults, jekyllExcludes, jekyllPagesPlugins, jekyllPlugins, staticBuild, type StaticSite } from "./glue/static-site.ts";
import { copySite, jekyllSiteFiles, staticSiteAt } from "./glue/site-files.ts";
import { jekyllPlan, type JekyllEnv } from "./glue/jekyll.ts";
import { sourceLayout, caseCollisions } from "./glue/source.ts";
import { analyze, report } from "./glue/boundary.ts";
import { generateBoundaryFiles, scaffoldDesktopPackage, wireBoundaryPlugin } from "./glue/desktop-scaffold.ts";
import { installCommand, applyOverrides, workspaceRoot, deployDeps, ownDeploySet, DEPLOY_DEPS } from "./glue/deploy-deps.ts";
import { depsOf, manifestOf, readManifest } from "./manifest.ts";
import { alchemyPackage, ensureDeployTools, toolsCommand } from "./deploy-tools.ts";
import { workspacePrebuild } from "./glue/workspace-build.ts";
import { Profiler } from "./profile.ts";
import { adoptProblem, adoptQuestion, confirmAdopt, forceFresh, isolationFlags, ISOLATION_ARGS, modeLine, stateHoldsAdopted } from "./isolation.ts";
import { adoptNote, alchemyStage, bootstrapped, deployedIn, linkReferencedStates, linkSharedState, lockState, noteChild, transferNote, unexportedClasses, unlinkSharedState, withoutAbsentOptional } from "./state.ts";
import { POSTGRES_STATE_DEPS, StateFile, StateStore, ownLock, stateMoveScript } from "./state-store.ts";
import { runScoped, spawnScoped, spawnScopedTee, step } from "./lifecycle.ts";
import { noPlanNote } from "./no-plan.ts";
import { formatPlanSummary, losses, readPlanRows, type PlanRow } from "./plan-summary.ts";
import { isProtected } from "./protect.ts";
import { commitsBehindMain, protectedClassDrops, statefulDeletes, strayState } from "./guard.ts";
import { checkSpend, costReport } from "./costs.ts";
import { cloudflareEnv, cloudflareProblem, withAccount, realTokenCheck, realWrangler, wranglerCli, PINNED_WRANGLER } from "./cloudflare-auth.ts";
import { cleanCommit, logDeploy, reportDeploy, versionHere } from "./report-deploy.ts";
import { tidySourceMaps } from "./sourcemaps.ts";
import { formatOfflinePlan, plannedResources } from "./offline-plan.ts";
import { infraGraph, infraText } from "./infra.ts";
import { driftRepairQuestion, ephemeralProblem, environmentBanner, realDestroyProblem, realDestroyQuestion, realReasons } from "./environment.ts";
import { estimate, formatEstimate, loadUsage, usageFlags } from "./usage-estimate.ts";
import { callDrain, drainFlags, oldCodeNote } from "./drain.ts";
import { ENV_SCHEMA, generateEnvSchema, schemaNeeds, unlockOnce } from "./wheel.ts";
import { runTests, testFlags } from "./test-run.ts";
import { PROF_SECRET, boxUrl, stateUrl, fetchHistory, fetchMem, fetchProfile, secretProblem, workerFromState, captureEdgeProfile } from "./prof.ts";
import { formatProfileSummary, summarizeProfile } from "@rustybuns/shell-bun/profsummary";
import { formatMemStats } from "@rustybuns/shell-bun/memwatch";
import { formatHistory } from "@rustybuns/shell-bun/history";
import { isRecord } from "@rustybuns/shell-bun/guard";
import { DEV_HTTP_PORT, bridgeConnect, connectUrl, portFree, writeConnectEntry } from "./connect-dev.ts";
import { CONTAINERS_USAGE, bindingsWhy, buildOne, containerBindings, contextHash, envFlags, freePort, prodLikeFlag, listText, needDocker, pick, readLedger, runOne, sizeTable, smokeOne } from "./containers.ts";
import { triage } from "./triage.ts";
import { rustybunsContext } from "./triage-context.ts";
import { skillCommand } from "./skill.ts";
import { mcpSkillCommand } from "./mcp-skill.ts";
import { checkDisabled, checkVersion } from "./advisories.ts";
import { BUN_CHECK_MIN, STACK_TSCONFIG, checkFlags, compactDiagnostics, pickChecker, runCheck, stackTsconfig, type CheckerName } from "./typecheck.ts";

const [cmd, ...rest] = process.argv.slice(2);
const VERSION = String((await Bun.file(new URL("../package.json", import.meta.url)).json()).version);

/**
 * rustybuns.config.ts, checked against config-schema.ts: a bad one stops here, naming each field.
 * With `stage`, as that stage deploys it: its `stages` entry laid over the rest.
 */
async function loadConfig(stage?: string): Promise<RustyBunsConfig> {
  const cfg = await loadRawConfig();
  if (stage === undefined) return cfg;
  if (cfg.stages && !cfg.stages[stage]) console.log(`stage ${stage}: no stages.${stage} in rustybuns.config.ts, so it deploys the config as written`);
  return forStage(cfg, stage);
}

/** `--fresh` on this run: whatever the config says, nothing already on the account is taken over (isolation.ts). */
let freshRun = false;

async function loadRawConfig(): Promise<RustyBunsConfig> {
  // RUSTYBUNS_CONFIG names another config file in this directory (a second stack built from the same app, e.g. apps/terraviz-demo's Shared Sphere)
  const path = `${process.cwd()}/${process.env.RUSTYBUNS_CONFIG ?? "rustybuns.config.ts"}`;
  if (!(await Bun.file(path).exists())) throw new ConfigLoadFailed({ message: "no rustybuns.config.ts here; run `rustybuns init` first" });
  let mod: { default?: unknown };
  try { mod = await import(path); } catch (e) {
    const at = (e as { position?: { line: number; column: number } }).position;
    const hint = /Cannot find (package|module) '@rustybuns\/cli/.test((e as Error).message) ? `\n  @rustybuns/cli isn't installed in this app: \`${installHint()}\`` : "";
    throw new ConfigLoadFailed({ message: `rustybuns.config.ts${at ? `:${at.line}:${at.column}` : ""} doesn't load: ${(e as Error).message}${hint}` });
  }
  if (mod.default === undefined) throw new ConfigLoadFailed({ message: "rustybuns.config.ts has no default export; it should end `export default defineConfig({ ... })`" });
  const decoded = await Effect.runPromise(decodeConfig(mod.default));
  return freshRun ? forceFresh(decoded) : decoded;
}

/** How this app adds Rusty Buns as a dev dependency. */
function installHint() {
  const pm = infer().pm;
  return `${pm === "npm" ? "npm i -D" : pm === "bun" ? "bun add -d" : `${pm} add -D`} @rustybuns/cli @rustybuns/shell-bun`;
}

async function writeIfChanged(path: string, content: string, opts: { adopt?: boolean } = {}) {
  const f = Bun.file(path);
  if (await f.exists()) {
    const cur = await f.text();
    if (cur === content) return "unchanged";
    if (!opts.adopt && !cur.startsWith("// GENERATED")) {
      await Bun.write(path.replace(/(\.[^.]+)$/, ".generated$1"), content);
      return "conflict";
    }
  }
  await Bun.write(path, content);
  return "written";
}

async function boundary(root = process.cwd()) {
  const cfg = (await Bun.file("rustybuns.config.ts").exists()) ? await loadConfig() : undefined;
  const src = sourceLayout(root, cfg);
  const { modules } = analyze({ root, srcDir: src.dir, aliases: src.aliases, ignore: src.ignore });
  const files = await generateBoundaryFiles(root, src.inf, modules, { actions: cfg?.targets.desktop?.actions });
  const { selectActions } = await import("./glue/desktop-scaffold.ts");
  const excluded = new Set(selectActions(modules.filter((m) => m.tier === "action"), cfg?.targets.desktop?.actions).off.map((m) => m.file));
  return { inf: src.inf, src, modules, files, excluded };
}

async function addDesktop(flags: string[]) {
  const root = process.cwd();
  const { inf, src, modules, excluded } = await boundary(root);
  const e = flags.indexOf("--entry");
  const out = await scaffoldDesktopPackage(root, inf, { entryComponent: e >= 0 ? flags[e + 1] : undefined, aliases: src.aliases });
  console.log(report(modules, excluded));
  for (const w of out.written) console.log("wrote   " + w.replace(root + "/", ""));
  for (const s of out.skipped) console.log("kept    " + s.replace(root + "/", ""));
  console.log(`\nnext: ${inf.execCmd("rustybuns build desktop --dev")}, then ${inf.execCmd("rustybuns run desktop")}`);
}

/** Install the pinned Alchemy + Effect set and force transitive @effect/* to match; an app with its own set keeps it. */
async function addDeploy(dryRun: boolean) {
  const inf = infer();
  // In a workspace the overrides must live in the root package.json; a member's are ignored.
  const root = workspaceRoot(process.cwd());
  const pkgPath = root ? `${root}/package.json` : "package.json";
  // package.json is edited in place, keys and all, so it is walked as plain JSON rather than read through a guard.
  const pkg: unknown = await Bun.file(pkgPath).json();
  if (!isRecord(pkg)) throw new Error(`${pkgPath} isn't a JSON object`);
  const own: unknown = root ? await Bun.file("package.json").json() : pkg;
  if (!isRecord(own)) throw new Error("package.json isn't a JSON object");
  const deps = depsOf(manifestOf(own));
  // An app with its own Alchemy + Effect pins (a Rat Stack app) keeps them: no overrides, only what it lacks.
  const brought = ownDeploySet(deps);
  const want = deployDeps(deps);
  const { changed } = brought ? { changed: false } : applyOverrides(pkg, inf.pm);
  const cmd = installCommand(inf.pm, await Bun.file("pnpm-workspace.yaml").exists(), want);
  console.log(brought
    ? `own deploy deps: alchemy@${brought.alchemy}, effect@${brought.effect} (kept; the pinned set is alchemy@${DEPLOY_DEPS.alchemy}, effect@${DEPLOY_DEPS.effect})`
    : `pinned deploy deps: ${Object.entries(DEPLOY_DEPS).map(([n, v]) => `${n}@${v}`).join(", ")}`);
  const where = root ? `the workspace root (${pkgPath})` : "package.json";
  if (dryRun) {
    if (changed) console.log(`would write ${inf.pm === "pnpm" ? "pnpm.overrides" : "overrides"} to ${where}`);
    console.log(cmd ? `would run:\n  ${cmd}` : "nothing to install");
    return;
  }
  if (changed) { await Bun.write(pkgPath, JSON.stringify(pkg, null, 2) + "\n"); console.log(`wrote overrides to ${where}`); }
  // `plan` beside `deploy`, so the deploy refusal's "plan again" works as `<pm> run plan` too (#3743).
  const scripts = isRecord(own.scripts) ? own.scripts : (own.scripts = {});
  const added = (["plan", "deploy"] as const).filter((s) => scripts[s] === undefined);
  for (const s of added) scripts[s] = `rustybuns ${s}`;
  if (added.length) { await Bun.write("package.json", JSON.stringify(own, null, 2) + "\n"); console.log(`added ${added.join(" and ")} to package.json scripts`); }
  if (!cmd) console.log("nothing to install: this app already has every deploy package");
  else {
    console.log(`$ ${cmd}`);
    // npm's strict peer check refuses trees whose own vitest/@effect peers disagree with the overrides (TerraViz);
    // the pinned set is known to work together, so a second try may skip that check.
    const strict = await $`sh -c ${cmd}`.nothrow();
    if (strict.exitCode !== 0) {
      if (inf.pm !== "npm") process.exit(strict.exitCode);
      console.log(`\nnpm refused on a peer conflict; retrying with --legacy-peer-deps\n$ ${cmd} --legacy-peer-deps`);
      await $`sh -c ${`${cmd} --legacy-peer-deps`}`;
    }
  }
  console.log(`\nnext: set a throwaway "name" in rustybuns.config.ts, then ${inf.execCmd("rustybuns plan")}`);
}

/** KEY=VALUE lines from .dev.vars (wrangler's local secrets file). Values never leave the machine. */
function readDevVars(): Record<string, string> {
  if (!existsSync(".dev.vars")) return {};
  const out: Record<string, string> = {};
  for (const line of readFileSync(".dev.vars", "utf8").split("\n")) {
    const m = line.match(/^\s*([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*)\s*$/);
    if (m) out[m[1]] = m[2].replace(/^(["'])(.*)\1$/, "$2");
  }
  return out;
}

async function init() {
  const force = rest.includes("--force");
  let inf = infer();
  const spa = rest.includes("--spa");
  // A wrangler.jsonc that plan wrote from an earlier config doesn't make this a Worker app:
  // `init --force` after `plan` would otherwise read its own output back as the app's wrangler.
  // The `cf` CLI's cloudflare.config.ts comes first: the wrangler.jsonc beside it is one it generated.
  const found = [CLOUDFLARE_CONFIG, "wrangler.jsonc", "wrangler.json", "wrangler.toml"].find((f) => existsSync(f)) ?? null;
  const ours = found === "wrangler.jsonc" && readFileSync(found, "utf8").startsWith("// GENERATED by rustybuns");
  const src = ours ? null : found;
  // Refuse before printing or writing anything.
  if (existsSync("rustybuns.config.ts") && !force) throw new Error("rustybuns.config.ts already exists; init would overwrite it. Edit it directly, or pass --force to regenerate from scratch.");
  // No JavaScript app, but a site: plain HTML or a generator's (a GitHub Pages repo, say).
  const site = !src && inf.stack === "unknown" && !inf.scripts.build && !inf.vite.configPath && !inf.isWorkspaceRoot ? staticSiteAt(".") : null;
  if (site) { await initStatic(inf, site); return; }
  // The app is a folder down (frontend/, web/, apps/*): name it rather than refuse blind.
  const below = !src && inf.framework === "unknown" && !inf.vite.configPath ? appsBelow(".") : [];
  const goTo = below.length ? ` Found ${below.length > 1 ? "apps" : "an app"} in ${below.map((d) => `${d}/`).join(", ")}: \`cd ${below[0]} && rustybuns init\`.` : "";
  if (!inf.hasPackageJson) throw new Error(`no package.json here, and no static site (index.html, Jekyll, Hugo or MkDocs) either.${goTo || " Run `rustybuns init` from your app's directory."}`);
  if (inf.isWorkspaceRoot && !src && !inf.vite.configPath && inf.framework === "unknown")
    throw new Error(`this looks like a monorepo root (workspaces, no app here). cd into the package you want to ship and run init there.${goTo}`);
  if (rest.includes("--port-vite")) { await portVite(inf.stack, force); inf = infer(); }
  const later = inf.framework === "unknown" ? unsupported(inf.stack) : null;
  if (later && !force && inf.stack === "react-router")
    throw new Error(`this React Router app doesn't build with @cloudflare/vite-plugin; Rusty Buns runs the Worker that plugin builds (Cloudflare's React Router template). cloudflareDevProxy, Remix v2 and the Node server are ${later.issue}. Pass --force to write a config anyway.`);
  if (inf.stack === "sveltekit" && inf.framework === "unknown" && !force)
    throw new Error(`this SvelteKit app has no @sveltejs/adapter-cloudflare; Rusty Buns runs the Worker it builds. Add it (\`${inf.pm === "npm" ? "npm i" : inf.pm + " add"} -D @sveltejs/adapter-cloudflare\`) and use it (in svelte.config.js, or the sveltekit() plugin in vite.config on SvelteKit 3), then re-run init (${unsupported("sveltekit")!.issue}). Pass --force to write a config anyway.`);
  if (inf.stack === "next" && inf.framework === "unknown" && !force)
    throw new Error(`this Next.js app has no @opennextjs/cloudflare; Rusty Buns runs the Worker it builds. Add it (\`${inf.pm === "npm" ? "npm i" : inf.pm + " add"} @opennextjs/cloudflare\`) with an open-next.config.ts, then re-run init (${unsupported("next")!.issue}). Pass --force to write a config anyway.`);
  if (later && !force && (inf.stack === "cra" || inf.stack === "vue-cli"))
    throw new Error(`${later.name} builds with webpack. \`rustybuns init --port-vite\` ports it to Vite (vite.config.ts, index.html, package.json) and goes on as a Vite app (${later.issue}).`);
  if (later && !force && inf.stack === "webpack")
    throw new Error(`a custom webpack build isn't supported yet; \`rustybuns init --port-vite\` lists what to port to Vite (${later.issue}). Pass --force to write a config anyway.`);
  if (later && !force)
    throw new Error(`${later.name} isn't supported yet (${later.issue}). Pass --force to write a config anyway.`);
  const astroAdapter = inf.framework === "astro" ? inf.astro?.adapter ?? null : null;
  if (astroAdapter && astroAdapter !== "@astrojs/cloudflare" && !force)
    throw new Error(`this Astro app uses ${astroAdapter}; Rusty Buns runs the Worker that @astrojs/cloudflare builds. Switch with \`${inf.execCmd("astro")} add cloudflare\`, or drop the adapter for a static site. Pass --force to write a static config anyway.`);
  if (inf.framework === "qwik" && !existsSync(QWIK_ADAPTER) && !force)
    throw new Error(`this Qwik City app has no Cloudflare adapter; Rusty Buns runs the Worker that ${QWIK_ADAPTER} builds. Add it (\`${inf.execCmd("qwik")} add cloudflare-pages\`), then re-run init. Pass --force to write a config anyway.`);
  if (inf.framework === "unknown" && !src && !force)
    throw new Error(`no vite or rwsdk dependency in package.json, so this does not look like a web app Rusty Buns can box.${goTo || " Pass --force to write a config anyway."}`);
  console.log(`rustybuns ${(await Bun.file(new URL("../package.json", import.meta.url)).json()).version}`);
  console.log(`detected: ${inf.framework === "unknown" && inf.fetchServer ? `${inf.fetchServer} Worker` : inf.framework} app "${inf.name}" (${inf.pm}${inf.hasReact ? ", react" : ""}${inf.hasThree ? ", three" : ""}${inf.hasPrisma ? ", prisma" : ""}${inf.hasBetterAuth ? ", better-auth" : ""}${inf.postgres ? ", postgres" : ""})`);
  console.log(`source:   ${inf.srcDir}/ (${inf.srcDirSource}${Object.keys(inf.aliases).length ? `, aliases ${Object.entries(inf.aliases).map(([a, d]) => `${a}->${d}`).join(" ")}` : ""})`);
  if (inf.srcDirSource === "guess") {
    console.log(inf.srcDir === "."
      ? `          no src/, app/, lib/, client/ or web/ found, so the whole project root is treated as source.\n          set source: { dir, aliases } in rustybuns.config.ts before running add desktop`
      : `          not sure about that; set source: { dir, aliases } in rustybuns.config.ts if it's wrong`);
  }
  // macOS disks ignore case, so `./FactBar` can open factBar.ts there and fail the build (#1198).
  for (const g of caseCollisions(".", inf.srcDir))
    console.log(`warning:  ${g.join(" and ")} differ only by case; on macOS an import of one can open the other. Rename one.`);
  // Astro with no Cloudflare adapter is a static site: its build is the whole UI.
  const astroWorker = astroAdapter === "@astrojs/cloudflare" && !spa;
  if (inf.framework === "astro" && !astroWorker) {
    if (src) console.log(`ignoring ${src}: ${spa ? "--spa" : "no @astrojs/cloudflare adapter"}, so this is a static site with a desktop-only config.`);
    await initSpa(inf, `${inf.execCmd("astro")} build --outDir dist/ui`); return;
  }
  // TanStack Start off Cloudflare (Vercel, Netlify, Node) renders on its server and has no
  // index.html, so a SPA build serves nothing. The desktop runs its production server instead.
  if (inf.framework === "tanstack-start" && !src && !spa) { await initStart(inf); return; }
  // SolidStart 2 builds through Nitro too: with no wrangler file its build is the same production server.
  if (inf.framework === "solidstart" && !src && !spa) { await initStart(inf); return; }
  const svelteWorker = inf.framework === "sveltekit" && !spa;
  // Nuxt, SolidStart, Qwik City, Next.js: the framework's Cloudflare build writes the Worker; the desktop runs it.
  const builtWorker = spa ? undefined : BUILT_WORKERS[inf.framework];
  if ((!src && !astroWorker && !svelteWorker && !builtWorker) || spa) {
    if (src && spa) console.log(`ignoring ${src} (--spa): desktop-only config. Remove the flag to carry its bindings over.`);
    await initSpa(inf); return;
  }
  const cf = src === CLOUDFLARE_CONFIG ? loadCloudflareConfig(CLOUDFLARE_CONFIG, inf.workerEntry) : null;
  if (cf?.unsupported.length) {
    const what = `${CLOUDFLARE_CONFIG} binds ${cf.unsupported.join(", ")}, which init can't carry over yet`;
    if (!force) throw new Error(`${what}. Pass --force to write the config without ${cf.unsupported.length > 1 ? "them" : "it"}, then add ${cf.unsupported.length > 1 ? "them" : "it"} to rustybuns.config.ts by hand.`);
    console.log(`left out: ${cf.unsupported.join(", ")}\n          (${what}; add ${cf.unsupported.length > 1 ? "them" : "it"} to rustybuns.config.ts by hand)`);
  }
  if (src === "wrangler.toml") console.log("note:     `cf migrate` turns wrangler.toml into cloudflare.config.ts, which init reads too.");
  const wsrc = src && !cf ? await Bun.file(src).text() : null;
  // Astro's adapter makes a wrangler config of its own when the app has none.
  const w = cf ? cf.wrangler : wsrc === null ? { name: inf.name.replace(/^@[^/]+\//, "") } : src!.endsWith(".toml") ? parseWranglerToml(wsrc) : parseWrangler(wsrc);
  const dropped = droppedWranglerKeys(w);
  if (dropped.length) console.log(`not carried over: ${dropped.join(", ")}\n          (rustybuns.config.ts has no place for these yet; keep them in ${src} and do NOT run \`rustybuns adopt\`)`);
  // Where the Worker's bundle comes from: RWSDK's or the Cloudflare Vite plugin's build, else
  // none (a plain Worker; Alchemy bundles its main). Astro's adapter is set up below.
  const built = inf.framework === "rwsdk" ? "rwsdk" : !astroWorker && inf.vite.plugins.includes("cloudflare") ? "vite" : null;
  const cfg = wranglerToConfig(w, inf.scripts, built);
  for (const s of cf?.secrets ?? []) cfg.bindings[s] ??= { type: "secret" };
  // Cloudflare Pages: no Worker main, a functions/ folder routed by file name. The Worker is the one
  // `rustybuns pages-functions` writes from that folder, its build writes it first, and it sees every
  // request before the static files, as Pages Functions do (_routes.json sends the rest straight there).
  const pagesWorker = !w.main && !astroWorker && !svelteWorker && !builtWorker && hasPagesFunctions();
  if (pagesWorker) {
    // vite's outDir is relative to its root (root: "src", outDir: "../dist" builds into dist/)
    const viteOut = inf.vite.outDir ? join(inf.vite.root ?? ".", inf.vite.outDir).split("\\").join("/") : null;
    const assets = (w.pages_build_output_dir ?? viteOut ?? "dist").replace(/^\.\//, "").replace(/\/$/, "");
    const n = writePagesWorker("functions", assets);
    cfg.worker!.main = PAGES_ENTRY;
    cfg.worker!.assets = assets;
    cfg.worker!.runWorkerFirst = ["/*"];
    cfg.worker!.build = [`${inf.execCmd("rustybuns")} pages-functions`, cfg.worker!.build].filter(Boolean).join(" && ");
    console.log(`pages:    functions/ -> ${PAGES_ENTRY} (${n.routes} routes, ${n.middleware} middleware), ahead of ${assets}/`);
    // A schema compiled as a module loads (Ajv) is eval: Workers refuse it at startup before this date unless the flag is on.
    const flags = cfg.worker!.compatibilityFlags ??= [];
    if (compilesAtStartup("functions") && (cfg.worker!.compatibilityDate ?? "") < EVAL_AT_STARTUP_DEFAULT_DATE && !flags.includes("allow_eval_during_startup")) {
      flags.push("allow_eval_during_startup");
      console.log("flag:     allow_eval_during_startup (functions/ compiles a schema as it loads; Workers allow that by default from " + EVAL_AT_STARTUP_DEFAULT_DATE + ")");
    }
  }
  // Astro: no worker source of its own unless the app set one. The adapter builds
  // dist/server/entry.mjs and the client into dist/client, and keeps sessions in KV.
  if (astroWorker) {
    cfg.worker!.main = w.main ?? "@astrojs/cloudflare/entrypoints/server";
    if (!cfg.worker!.build) cfg.worker!.build = "astro build";
  }
  // SvelteKit: adapter-cloudflare builds the Worker and its assets into .svelte-kit/cloudflare.
  if (svelteWorker && !w.main) cfg.worker!.main = SVELTE_WORKER;
  if (svelteWorker && !cfg.worker!.build) cfg.worker!.build = `${inf.execCmd("vite")} build`;
  if (builtWorker) {
    const main = builtWorker.fixed ? builtWorker.main : dotless(w.main ?? builtWorker.main);
    cfg.worker!.main = builtWorker.fixed && w.main ? cfg.worker!.main : main;
    cfg.worker!.builtMain = main;
    cfg.worker!.assets = builtWorker.fixed ? builtWorker.assets : dotless(w.assets?.directory ?? builtWorker.assets);
    cfg.worker!.build = builtWorker.build(inf, cfg.worker!.build);
  }
  // A package entry (@astrojs/cloudflare/entrypoints/server) resolves through node_modules, not a file here.
  const isFile = (m: string) => m.startsWith(".") || m.startsWith("/") || /\.[mc]?[jt]sx?$/.test(m);
  // A built Worker's main is in its build's output folder, which isn't there before the first build.
  const builtOut = builtWorker && dotless(cfg.worker!.main!).startsWith(builtWorker.main.split("/")[0] + "/");
  if (!(astroWorker && !w.main) && isFile(cfg.worker!.main!) && !/^(\.\/)?dist\//.test(cfg.worker!.main!) && !(svelteWorker && cfg.worker!.main!.includes(".svelte-kit/")) && !builtOut && !existsSync(cfg.worker!.main!)) console.log(`warning:  worker entry "${cfg.worker!.main}" ${w.main ? "(wrangler main)" : "(wrangler has no main; assumed)"} does not exist`);
  { const { inferWorkerBuild } = await import("./glue/build-script.ts"); const b = inferWorkerBuild(inf.scripts, null);
    console.log(!cfg.worker!.build ? `build:    none (a plain Worker: Alchemy bundles ${cfg.worker!.main})`
      : `build:    ${cfg.worker!.build}  (${b.from === "default" ? "no build script found; using the default" : b.build !== cfg.worker!.build ? `replaces the "${b.from}" script` : `from "${b.from}" script`})`); }
  // D1: wrangler's own default migrations dir is ./migrations when migrations_dir is unset.
  for (const b of Object.values(cfg.bindings)) {
    if (b.type === "d1" && !b.migrationsDir && existsSync("migrations")) b.migrationsDir = "migrations";
  }
  // Built worker entry: rwsdk 1.x emits dist/worker/index.js; 0.x and the 1.0.0 alphas emitted
  // dist/worker/worker.js. The build's own dist/worker/wrangler.json settles it at build time.
  {
    const rw = depsOf(readManifest(".") ?? {})["rwsdk"] ?? "";
    const major = Number(rw.replace(/^[^0-9]*/, "").split(".")[0]);
    if (major >= 1 && !/^[^0-9]*1\.0\.0-alpha/.test(rw)) cfg.worker!.builtMain = "dist/worker/index.js";
  }
  // React Router's Cloudflare template: @cloudflare/vite-plugin builds the Worker into the
  // react-router build directory, and the desktop runs that same Worker.
  const rrWorker = inf.framework === "react-router";
  if (rrWorker) {
    cfg.worker!.builtMain = `${inf.reactRouterBuild}/server/index.js`;
    cfg.worker!.assets = `${inf.reactRouterBuild}/client`;
  }
  // TanStack Start's Cloudflare setup: the plugin builds the SSR environment as the Worker, into
  // dist/server/ (builtEntry finds it by the wrangler.json beside it), and Start has no index.html.
  const startWorker = inf.framework === "tanstack-start";
  if (startWorker) {
    cfg.worker!.builtMain = "dist/server/index.js";
    cfg.worker!.assets = "dist/client";
  }
  // A plain Worker with no client build (Hono, Elysia, itty-router, a hand-written fetch handler): the desktop
  // runs the Worker itself; a Vite SPA split would have nothing to serve.
  const plainWorker = !!w.main && inf.framework === "unknown" && !inf.vite.configPath && !pagesWorker;
  const workerDesktop = astroWorker || rrWorker || svelteWorker || !!builtWorker || pagesWorker || startWorker || plainWorker;
  if (svelteWorker) {
    cfg.worker!.builtMain = SVELTE_WORKER;
    cfg.worker!.assets = SVELTE_ASSETS;
  }
  if (astroWorker) {
    // Older adapters (and their wrangler files) build dist/_worker.js and serve dist/; newer ones dist/server + dist/client.
    const prebuilt = w.main && /^(\.\/)?dist\//.test(w.main) ? w.main.replace(/^\.\//, "") : null;
    cfg.worker!.builtMain = prebuilt ?? "dist/server/entry.mjs";
    cfg.worker!.assets = prebuilt ? (w.assets?.directory ?? "dist").replace(/^\.\//, "") : "dist/client";
    const kv = inf.astro!.sessionKV;
    if (!cfg.bindings[kv]) { cfg.bindings[kv] = { type: "kv" }; console.log(`sessions: ${kv} (KV, the binding @astrojs/cloudflare keeps sessions in)`); }
    const img = inf.astro!.images;
    if (img && !Object.values(cfg.bindings).some((b) => b.type === "images")) { cfg.bindings[img] = { type: "images" }; console.log(`images:   ${img} (Cloudflare Images, for the adapter's /_image; a passthrough on the desktop)`); }
  }
  // Secrets: names only, from .dev.vars. Values are read from .dev.vars at deploy time.
  // Not the client build's (VITE_*, PUBLIC_*: Vite inlines those), nor a bare prefix.
  const secrets = Object.keys(readDevVars()).filter((k) => !cfg.bindings[k] && !/^(?:VITE_|PUBLIC_|NEXT_PUBLIC_)|_$/.test(k));
  for (const k of secrets) cfg.bindings[k] = { type: "secret" };
  if (secrets.length) console.log(`secrets:  ${secrets.join(" ")}  (names from .dev.vars)`);
  // and the ones its code reads that nothing declares: they live in Cloudflare, not in the clone
  const read = codeSecrets(pagesWorker ? [inf.srcDir ?? "src", "functions"] : inf.srcDir ?? "src", new Set([...Object.keys(cfg.bindings), ...wranglerNames(w)]), inf.framework);
  for (const [k, type] of Object.entries(read.inferred)) {
    if (cfg.bindings[k] || wranglerNames(w).includes(k)) continue;
    cfg.bindings[k] = type === "ai" ? { type: "ai" } : { type: "r2", bucketName: k.toLowerCase().replace(/_/g, "-") };
    console.log(`binding:  ${k} (${type}, used as env.${k}.${type === "ai" ? "run(" : "put("} in code but not declared; edit rustybuns.config.ts if the bucket differs)`);
  }
  for (const k of read.required) cfg.bindings[k] = { type: "secret" };
  for (const k of read.optional) cfg.bindings[k] = { type: "secret", optional: true };
  if (read.required.length) console.log(`secrets:  ${read.required.join(" ")}  (rwsdk's session store needs it; put it in .dev.vars)`);
  if (read.optional.length) console.log(`secrets:  ${read.optional.join(" ")}  (optional: read in src/, bound when .dev.vars or the shell has a value)`);
  // Postgres: Hyperdrive in front of it on the edge; the desktop and box connect to the URL itself.
  if (inf.postgres && !Object.values(cfg.bindings).some((b) => b.type === "hyperdrive")) {
    const name = cfg.bindings["HYPERDRIVE"] ? "PG" : "HYPERDRIVE";
    cfg.bindings["DATABASE_URL"] ??= { type: "secret" };
    cfg.bindings[name] = { type: "hyperdrive", urlSecret: "DATABASE_URL" };
    console.log(`postgres: ${name} (Hyperdrive, for ${inf.postgres}) in front of the DATABASE_URL secret; read env.${name}.connectionString`);
  }
  // Desktop client build: always the vite.desktop.config.ts that `add desktop` generates,
  // never the app's own vite config: it can point at files Rusty Buns doesn't own. What the
  // app's build runs before vite (prisma generate, codegen) runs first, as in initSpa (#403).
  const host = `${process.platform === "win32" ? "windows" : process.platform}-${process.arch}`;
  // Astro and React Router: the desktop runs the Worker build under Bun, same bundle as the edge.
  if (workerDesktop) cfg.targets.desktop = { mode: "worker", targets: [host as any] };
  else {
    const d = cfg.targets.desktop!;
    const { preViteSteps } = await import("./glue/build-script.ts");
    const pre = [...new Set([...inf.prebuild, ...preViteSteps(cfg.worker?.build ?? "")])];
    d.clientBuild = [...pre, `${inf.execCmd("vite")} build --config vite.desktop.config.ts`].join(" && ");
    d.targets = [host as any];
  }
  console.log(`desktop:  building for ${host} only; add other targets in rustybuns.config.ts`);
  cfg.source = { dir: inf.srcDir, aliases: inf.aliases };
  // Wrangler's env.<name> blocks: a stage each, deployed with `--stage <name>`.
  if (w.env && Object.keys(w.env).length) {
    const { stages, missing } = wranglerStages(w, cfg);
    if (Object.keys(stages).length) { cfg.stages = stages; console.log(`stages:   ${Object.keys(stages).join(" ")}  (from wrangler's env blocks; deploy one with --stage <name>)`); }
    if (missing.length) console.log(`warning:  wrangler doesn't bind these in their env, but the stage keeps the top level's: ${missing.join(", ")}`);
  }
  // A Vectorize index's dimensions, from the embedding model the code names, when it names one.
  if (Object.values(cfg.bindings).some((b) => b.type === "vectorize" && !b.dimensions)) {
    const texts: string[] = [];
    for (const dir of new Set([inf.srcDir ?? "src", "functions", "worker", "server"])) eachSource(dir, (t) => texts.push(t));
    const found = embeddingDims(texts);
    if (found) for (const [n, b] of Object.entries(cfg.bindings)) if (b.type === "vectorize" && !b.dimensions) {
      b.dimensions = found.dimensions;
      console.log(`vectors:  ${n}: ${found.dimensions} dimensions, from ${found.models.join(", ")} in the code (\`wrangler vectorize info ${b.indexName}\` to check)`);
    }
  }
  const body = `import { defineConfig } from "@rustybuns/cli/config";\n\nexport default defineConfig(${JSON.stringify(cfg, null, 2)});\n`;
  await Bun.write("rustybuns.config.ts", body);
  console.log(`wrote rustybuns.config.ts${src ? ` from ${src}` : ""}`);
  await ignoreOurs();
  // Wrangler doesn't record a Vectorize index's dimensions; the config won't load until they're set.
  const undimensioned = Object.entries(cfg.bindings).filter(([, b]) => b.type === "vectorize" && !b.dimensions);
  for (const [n, b] of undimensioned)
    console.log(`todo:     bindings.${n}.dimensions: ${(b as { indexName: string }).indexName}'s vector length (\`wrangler vectorize info ${(b as { indexName: string }).indexName}\`); wrangler doesn't record it`);
  if (undimensioned.length) { console.log(`\nnext: set those dimensions, then ${inf.execCmd("rustybuns plan")}`); return; }
  await generate({ adopt: false });
  // The boundary report is for `add desktop`'s spa split; a worker-mode desktop runs the whole Worker.
  if (!workerDesktop) { const { modules } = await boundary(); console.log(report(modules)); }
  console.log(workerDesktop
    ? `\nnext: ${inf.execCmd("rustybuns build desktop --dev")} && ${inf.execCmd("rustybuns run desktop")}, or ${inf.execCmd("rustybuns plan")}`
    : `\nnext: rustybuns add desktop [--entry ./src/app/App.tsx#App]`);
}

/** What plan and build write and nobody commits. */
async function ignoreOurs() {
  const gi = Bun.file(".gitignore");
  const cur = (await gi.exists()) ? await gi.text() : "";
  const want = [".rustybuns/", "wrangler.generated.jsonc", ".alchemy/"];
  const have = new Set(cur.split("\n").map((l) => l.trim()));
  const missing = want.filter((l) => !have.has(l));
  if (missing.length) {
    const sep = cur === "" || cur.endsWith("\n") ? "" : "\n";
    await Bun.write(".gitignore", `${cur}${sep}\n# rustybuns\n${missing.join("\n")}\n`);
    console.log(`added to .gitignore: ${missing.join(" ")}`);
  }
}

/** `init --port-vite`: CRA or Vue CLI onto Vite (port-vite.ts). Refuses before writing if a file it writes exists. */
async function portVite(stack: ReturnType<typeof infer>["stack"], force: boolean) {
  const port = planPort(process.cwd(), stack);
  if (typeof port === "string") throw new Error(port);
  const taken = ["vite.config.ts", "index.html"].filter((f) => existsSync(f));
  if (taken.length && !force) throw new Error(`--port-vite would overwrite ${taken.join(" and ")}. Move ${taken.length > 1 ? "them" : "it"} aside, or pass --force.`);
  for (const [f, c] of Object.entries(port.writes)) await Bun.write(f, c);
  for (const f of port.remove) await rm(f, { force: true });
  console.log(`ported to Vite: wrote vite.config.ts, index.html (from ${port.remove.join(", ")}), package.json (vite, scripts)`);
  for (const n of port.notes) console.log(`  todo: ${n}`);
  const after = infer();
  console.log(`  then: ${after.pm} install && ${after.execCmd("vite")} build\n`);
}

/**
 * No wrangler: a plain Vite SPA. The desktop target is the whole story:
 * your `vite build` output, served by the Bun host, plus an optional host
 * module for the backend routes the app needs (files, native, exports).
 */
async function initStart(inf: ReturnType<typeof infer>) {
  const hostTag = `${process.platform === "win32" ? "windows" : process.platform}-${process.arch}`;
  const { startLayout } = await import("./glue/start-layout.ts");
  const l = startLayout(inf.vite.configPath ? readFileSync(inf.vite.configPath, "utf8") : "");
  const build = [...inf.prebuild, `${l.env}${inf.execCmd("vite")} build${inf.vite.buildConfig ? ` --config ${inf.vite.buildConfig}` : ""}`].join(" && ");
  const cfg = {
    name: inf.name.replace(/^@[^/]+\//, ""),
    source: { dir: inf.srcDir, aliases: inf.aliases },
    worker: { main: l.builtMain, builtMain: l.builtMain, assets: l.assets, build, compatibilityDate: new Date().toISOString().slice(0, 10), compatibilityFlags: ["nodejs_compat"] },
    bindings: {},
    targets: { desktop: { mode: "worker", targets: [hostTag] } },
  };
  await Bun.write("rustybuns.config.ts", `import { defineConfig } from "@rustybuns/cli/config";\n\nexport default defineConfig(${JSON.stringify(cfg, null, 2)});\n`);
  console.log(`wrote rustybuns.config.ts (${inf.framework === "solidstart" ? "SolidStart" : "TanStack Start"}: the desktop runs its production server, ${l.builtMain})`);
  console.log(`build:    ${build}`);
  if (l.warn) console.log(`warning:  ${l.warn}`);
  console.log(`\nnext: ${inf.execCmd("rustybuns build desktop --dev")} && ${inf.execCmd("rustybuns run desktop")}`);
}

/** A static site: its build output is the UI, on the desktop and as an assets-only Worker on the web. */
async function initStatic(inf: ReturnType<typeof infer>, site: StaticSite) {
  const hostTag = `${process.platform === "win32" ? "windows" : process.platform}-${process.arch}`;
  const name = (inf.hasPackageJson ? inf.name : process.cwd().split(/[\\/]/).pop()!).replace(/^@[^/]+\//, "").toLowerCase().replace(/[^a-z0-9-]+/g, "-");
  console.log(`rustybuns ${VERSION}`);
  console.log(`detected: ${site.label}${site.kind === "html" ? ` in ${site.dir === "." ? "the project root" : site.dir + "/"}` : ""}, no JavaScript app`);
  const jekyllConfig = existsSync("_config.yml") ? "_config.yml" : "_config.yaml";
  if (site.kind === "jekyll") {
    // Jekyll copies every file it doesn't exclude into the site: our config, desktop/ and dist/ (binaries) too.
    // A second config file layered on the app's own keeps them out, and serves from / instead of a Pages baseurl.
    const cfgFile = jekyllConfig;
    const own = (Bun as any).YAML.parse(readFileSync(cfgFile, "utf8")) ?? {};
    // No Gemfile: GitHub Pages builds it, with a plugin plain Jekyll lacks that gives layout-less pages one.
    const layouts = existsSync("Gemfile") || !existsSync("_layouts") ? [] : readdirSync("_layouts", { withFileTypes: true }).filter((e) => e.isFile()).map((e) => e.name.replace(/\.[^.]+$/, ""));
    const defaults = jekyllDefaults(layouts, own.defaults);
    // Pages' other default plugins need their gems: turn on the ones the site leans on, and `rustybuns jekyll` installs them.
    const uses = existsSync("Gemfile") ? [] : jekyllPagesPlugins(jekyllSiteFiles(".", jekyllExcludes(own.exclude)), (f) => readFileSync(f, "utf8"));
    // Jekyll still reads the old `gems` key, and it replaces `plugins`, so a site on it gets both.
    const plugins = jekyllPlugins(uses, own.plugins ?? own.gems);
    await Bun.write("_config.rustybuns.yml", `# Written by rustybuns init: layered on ${cfgFile} for Rusty Buns builds only.\nbaseurl: ""\nexclude: ${JSON.stringify(jekyllExcludes(own.exclude))}\n`
      + (defaults.length ? `# GitHub Pages' default layouts (jekyll-default-layout), and the site's own defaults after them.\ndefaults: ${JSON.stringify(defaults)}\n` : "")
      + (plugins.length ? `# GitHub Pages' default plugins this site leans on, after its own; rustybuns jekyll installs their gems.\nplugins: ${JSON.stringify(plugins)}\n`
        + (own.gems !== undefined ? `gems: ${JSON.stringify(plugins)}\n` : "") : ""));
    console.log(`wrote _config.rustybuns.yml (baseurl "", ${defaults.length ? "GitHub Pages' default layouts, " : ""}${uses.length ? "its default plugins this site needs, " : ""}and Rusty Buns' files kept out of the site)`);
    for (const u of uses) console.log(`plugin:   ${u.plugin}, as on Pages: ${u.what} (${u.files.slice(0, 3).join(", ")}${u.files.length > 3 ? `, ${u.files.length - 3} more` : ""})`);
  }
  const build = (out: string) => staticBuild(site, out, { jekyllConfig, exec: inf.execCmd });
  const cfg = {
    name,
    source: { dir: inf.srcDir, aliases: inf.aliases },
    worker: { assets: "dist/web", compatibilityDate: new Date().toISOString().slice(0, 10), compatibilityFlags: [], build: build("dist/web"), notFoundHandling: "404-page" },
    bindings: {},
    targets: {
      edge: { provider: "cloudflare" },
      desktop: { mode: "spa", clientBuild: build("dist/ui"), clientDir: "dist/ui", world: false, host: "desktop/host.ts", targets: [hostTag] },
    },
  };
  await Bun.write("rustybuns.config.ts", `import { defineConfig } from "@rustybuns/cli/config";\n\nexport default defineConfig(${JSON.stringify(cfg, null, 2)});\n`);
  console.log(`wrote rustybuns.config.ts (the desktop, and the web as static files on Workers)`);
  console.log(`build:    ${cfg.targets.desktop.clientBuild}`);
  await writeHost();
  // Rusty Buns is a dev dependency, so a site with no package.json gets one to hold it.
  if (!inf.hasPackageJson) {
    await Bun.write("package.json", JSON.stringify({ name, private: true, devDependencies: { "@rustybuns/cli": `^${VERSION}`, "@rustybuns/shell-bun": `^${VERSION}` } }, null, 2) + "\n");
    console.log(`wrote package.json (Rusty Buns as a dev dependency)`);
  }
  // The generator lives outside npm: say so now, not halfway through a build.
  if (site.kind === "jekyll") {
    const args = ["build", "--config", `${jekyllConfig},_config.rustybuns.yml`];
    const plan = jekyllPlan(args, jekyllEnv(args));
    if (plan.how === "none") console.log(`warning:  ${plan.why}`);
    else if (plan.how === "docker") console.log(`jekyll:   no Ruby 3+ Jekyll${plan.plugins ? " with the site's plugins" : ""} here, so builds run in Docker (${plan.image}; the first one installs Jekyll${plan.plugins ? " and them" : ""})`);
  } else if (site.tool && !Bun.which(site.tool)) {
    const how = { hugo: "`brew install hugo` or gohugo.io", mkdocs: "`pip install mkdocs`" }[site.kind as "hugo" | "mkdocs"];
    console.log(`warning:  ${site.tool} is not on PATH; the build needs ${how}`);
  }
  console.log(`\nnext: ${inf.hasPackageJson ? "" : `${inf.pm} install && `}${inf.execCmd("rustybuns build desktop --dev")} && ${inf.execCmd("rustybuns run desktop")}, or ${inf.execCmd("rustybuns plan")}`);
}

function jekyllEnv(args: string[]): JekyllEnv {
  const ruby = Bun.which("ruby") ? Bun.spawnSync(["ruby", "-e", "print RUBY_VERSION"]).stdout?.toString() ?? "" : "";
  const gemfile = existsSync("Gemfile");
  return { ruby, has: (bin) => !!Bun.which(bin), gemfile, cwd: process.cwd(), plugins: gemfile ? [] : jekyllConfigPlugins(args),
    gem: (name) => Bun.spawnSync(["gem", "list", "-i", `^${name}$`]).exitCode === 0 };
}

/** The `plugins` Jekyll will run with these args: the last `--config` file (default _config.yml) to set them wins. */
function jekyllConfigPlugins(args: string[]): string[] {
  const i = args.findIndex((a) => a === "--config" || a.startsWith("--config="));
  const files = i < 0 ? ["_config.yml", "_config.yaml"].filter((f) => existsSync(f)).slice(0, 1)
    : (args[i]!.includes("=") ? args[i]!.slice(args[i]!.indexOf("=") + 1) : args[i + 1] ?? "").split(",").filter(Boolean);
  let plugins: unknown;
  for (const f of files) {
    let cfg: any;
    try { cfg = (Bun as any).YAML.parse(readFileSync(f, "utf8")); } catch { continue; }
    if (cfg?.plugins !== undefined || cfg?.gems !== undefined) plugins = cfg.plugins ?? cfg.gems;
  }
  return Array.isArray(plugins) ? plugins.map(String) : [];
}

/** `rustybuns jekyll <args>`: Jekyll on this machine's Ruby 3+, else in Docker. Exits with its code. */
function jekyll(args: string[]) {
  const plan = jekyllPlan(args, jekyllEnv(args));
  if (plan.how === "none") throw new Error(plan.why);
  if (plan.how === "docker") console.error(`rustybuns: no Ruby 3+ Jekyll${plan.plugins ? " with the site's plugins" : ""} here; running it in Docker (${plan.image})`);
  process.exit(Bun.spawnSync(plan.argv, { stdio: ["inherit", "inherit", "inherit"] }).exitCode ?? 1);
}

async function writeHost() {
  if (await Bun.file("desktop/host.ts").exists()) return;
  await Bun.write("desktop/host.ts", `// Your desktop backend. Runs in the Bun host next to your built SPA.
// Return a Response for routes you own, null for everything else.
import type { HostContext } from "@rustybuns/shell-bun";

export default {
  async fetch(req: Request, ctx: HostContext): Promise<Response | null> {
    const url = new URL(req.url);
    if (url.pathname === "/api/hello") return Response.json({ hello: ctx.identity["X-User-Name"], dataDir: ctx.dataDir });
    return null;
  },
};
`);
  console.log("wrote desktop/host.ts");
}

async function initSpa(inf: ReturnType<typeof infer>, clientBuild?: string) {
  const hostTag = `${process.platform === "win32" ? "windows" : process.platform}-${process.arch}`;
  const astro = inf.framework === "astro";
  // vite resolves --outDir against its `root`, so a root of public/ would build into public/dist/ui.
  const outDir = (d: string) => inf.vite.root ? relative(inf.vite.root, d).split("\\").join("/") : d;
  // The app's prebuild steps first, and the vite config its build names (#403).
  const vite = (d: string) => [...inf.prebuild, `${inf.execCmd("vite")} build${inf.vite.buildConfig ? ` --config ${inf.vite.buildConfig}` : ""} --outDir ${outDir(d)} --emptyOutDir`].join(" && ");
  // An app that is only `Bun.serve(...)` has no client to build: the host runs it as desktop.server, answering every path.
  const bunServer = astro || clientBuild ? null : bunServerEntry(".");
  clientBuild ??= bunServer ? `bun -e "require('node:fs').mkdirSync('dist/ui',{recursive:true})"` : vite("dist/ui");
  // The same build, put on the web as an assets-only Worker: Cloudflare serves the files, no
  // code of ours runs. Not for an app with a Node server: its frontend alone wouldn't work.
  // A vite config that names its own outDir keeps it: plugins write there too (a sitemap, a
  // service worker's precache list), and moving the build out from under them breaks it.
  const own = !astro && inf.vite.outDir && !inf.vite.outDir.startsWith("/")
    ? join(inf.vite.root ?? ".", inf.vite.outDir).split("\\").join("/") : null;
  // A dev proxy (server.proxy: /api -> :3000) means the frontend talks to a server of its own
  // that the build doesn't contain: on the web every one of those calls would get index.html.
  const proxied = astro ? [] : inf.vite.proxy;
  const web = bunServer || inf.serverDeps.length || proxied.length ? null : {
    assets: own ?? "dist/web",
    compatibilityDate: new Date().toISOString().slice(0, 10),
    compatibilityFlags: [],
    build: astro ? `${inf.execCmd("astro")} build --outDir dist/web`
      : own ? [...inf.prebuild, `${inf.execCmd("vite")} build${inf.vite.buildConfig ? ` --config ${inf.vite.buildConfig}` : ""}`].join(" && ") : vite("dist/web"),
    notFoundHandling: astro ? "404-page" : "single-page-application",
  };
  // A server build inside the outDir (Foldkit's ssr writes <outDir>/server) would ship as public
  // files that never run (#5767): the build ends by naming server/ in .assetsignore, which Cloudflare,
  // Alchemy and the desktop's staging all leave out. Written after vite, since vite empties the outDir.
  if (web && inf.vite.serverInOut) {
    web.build += ` && bun -e "require('node:fs').appendFileSync('${web.assets}/.assetsignore','\\nserver/\\n')"`;
    console.log(`assets:   ${web.assets}/server/ is the app's server build: .assetsignore leaves it out of the static Worker, so only the prerendered pages and client files ship`);
  }
  // The servers beside or inside the app the proxy points at, whose files init can name: the host runs each
  // and proxies its paths to it. Paths that go to a server it didn't find are left for host.ts.
  // A page that imports "use server" modules needs the boundary plugin in its own vite config, and every
  // build that config makes needs .rustybuns/vite.ts first (#4815): without it the action module, node:fs
  // and all, is bundled into the page and it throws on load. `build desktop` makes that file on its own.
  const modules = astro || bunServer || !inf.vite.configPath ? [] : analyze({ root: ".", srcDir: inf.srcDir, aliases: inf.aliases }).modules;
  const actions = modules.filter((m) => m.tier === "action");
  if (actions.length) {
    const boundaryCmd = `${inf.execCmd("rustybuns")} boundary`;
    const conf = inf.vite.configPath!;
    const from = relative(dirname(conf), ".rustybuns/vite.ts").split("\\").join("/");
    const wired = wireBoundaryPlugin(readFileSync(conf, "utf8"), /^\.\.?\//.test(from) ? from : `./${from}`);
    const name = relative(".", conf);
    if (wired === null) console.log(`warning:  ${name} has no defineConfig({ or plugins: [ to add the boundary plugin to. Add it first in plugins yourself:\n          import { rustybuns } from "./.rustybuns/vite.ts";  plugins: [rustybuns(), ...]`);
    else if (wired !== readFileSync(conf, "utf8")) writeFileSync(conf, wired);
    if (web) web.build = `${boundaryCmd} && ${web.build}`;
    // package.json is edited as text so its key order and spacing stay the app's.
    const build = inf.scripts.build;
    if (build && /\bvite\b/.test(build) && !/\brustybuns boundary\b/.test(build)) {
      const pkg = readFileSync("package.json", "utf8");
      const was = new RegExp(`("build"\\s*:\\s*)${JSON.stringify(build).replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}`);
      if (was.test(pkg)) writeFileSync("package.json", pkg.replace(was, (_m, k: string) => k + JSON.stringify(`rustybuns boundary && ${build}`)));
    }
    await generateBoundaryFiles(process.cwd(), inf, modules);
    console.log(`boundary: ${actions.map((m) => m.file).join(", ")} ${actions.length > 1 ? "are" : "is"} "use server": ${wired === null ? "" : `${name} loads the rustybuns() plugin, which swaps ${actions.length > 1 ? "them" : "it"} for calls to the host, and `}the build scripts run \`rustybuns boundary\` first`);
  }
  const servers = proxied.length ? siblingServers(".") : [];
  const { found, left } = proxyServers(Object.fromEntries(proxied.map((p) => [p, inf.vite.proxyTargets[p] ?? null])), servers);
  const specs = found.map((f) => ({ entry: f.server.entry!, paths: f.paths, ...(f.port ? { port: f.port } : {}) }));
  if (bunServer) specs.push({ entry: bunServer, paths: ["/"] });
  const server = specs.length > 1 ? specs : specs[0] ?? null;
  const cfg = {
    name: inf.name.replace(/^@[^/]+\//, ""),
    source: { dir: inf.srcDir, aliases: inf.aliases },
    ...(web ? { worker: web } : {}),
    bindings: {},
    targets: {
      ...(web ? { edge: { provider: "cloudflare" } } : {}),
      desktop: {
        mode: "spa",
        // dist/ holds the binaries; the UI gets its own folder inside it.
        clientBuild,
        clientDir: "dist/ui",
        world: false,
        host: "desktop/host.ts",
        ...(server ? { server } : {}),
        targets: [hostTag],
      },
    },
  };
  await Bun.write("rustybuns.config.ts", `import { defineConfig } from "@rustybuns/cli/config";\n\nexport default defineConfig(${JSON.stringify(cfg, null, 2)});\n`);
  if (bunServer) console.log(`backend:  ${bunServer} is a Bun server with no client: the desktop host runs it beside itself and sends every path to it`);
  const what = astro ? "a static Astro site" : "no wrangler found";
  console.log(bunServer ? `wrote rustybuns.config.ts (desktop-only: a Bun server, so it can't go on the web as it is)`
    : web ? `wrote rustybuns.config.ts (${what}: the desktop, and the web as static files on Workers, from ${web.assets})`
    : inf.serverDeps.length ? `wrote rustybuns.config.ts (desktop-only: it runs a Node server (${inf.serverDeps.join(", ")}), so its frontend alone can't go on the web)`
    : `wrote rustybuns.config.ts (desktop-only: ${relative(".", inf.vite.configPath!)} proxies ${proxied.join(", ")} to a separate server in dev, so its frontend alone can't go on the web)`);
  for (const f of found)
    console.log(`backend:  ${f.server.dir} (${f.server.runs}) runs beside the desktop host: desktop.server proxies ${f.paths.join(", ")} to it, with DATA_DIR in the app's data dir. The web can't run it, so the app stays off the edge`);
  if (left.length) {
    const rest = servers.filter((s) => !found.some((f) => f.server === s));
    console.log(rest.length
      ? `backend:  ${rest.map((s) => `${s.dir} (${s.runs})`).join(", ")} ${rest.length > 1 ? "may be" : "looks like"} the server for ${left.join(", ")}. Rusty Buns can't tell which file it runs or which paths are its: add it to desktop.server, answer them in desktop/host.ts, or port it to a Worker, before \`plan\``
      : `backend:  answer ${left.join(", ")} in desktop/host.ts, or port that server to a Worker, before \`plan\``);
  }
  await writeHost();
  await ignoreOurs();
  console.log(`\nnext: ${inf.execCmd("rustybuns build desktop --dev")} && ${inf.execCmd("rustybuns run desktop")}${web ? `, or ${inf.execCmd("rustybuns add deploy")} then ${inf.execCmd("rustybuns plan")}` : ""}`);
}

/** Keys in a hand-written wrangler file that the generated one cannot reproduce. */
function wranglerLosses(): string[] {
  const f = ["wrangler.jsonc", "wrangler.json"].find((x) => existsSync(x));
  if (!f) return [];
  try { return droppedWranglerKeys(parseWrangler(readFileSync(f, "utf8"))); } catch { return []; }
}

/** The stack for `stage` (the config as written when unset); wrangler.jsonc, local dev's, always from the config as written. */
async function generate(opts: { adopt: boolean; stage?: string; dev?: boolean }) {
  const raw = await loadRawConfig();
  const cfg = forStage(raw, opts.stage ?? "");
  let stack = cfg;
  if (opts.stage !== undefined && raw.stages?.[opts.stage]?.bootstrap) {
    const b = bootstrapped(cfg, (app) => deployedIn(process.cwd(), app, opts.stage!));
    stack = b.cfg;
    if (b.waiting.length) console.log(`stage ${opts.stage} (bootstrap): ${b.waiting.join(", ")} not deployed in it yet, so its bindings into them are left out. Deploy ${b.waiting.join(", ")} --stage ${opts.stage}, then this app again.`);
  }
  const optional = withoutAbsentOptional(stack, (app) => !opts.dev && opts.stage !== undefined && deployedIn(process.cwd(), app, opts.stage));
  stack = optional.cfg;
  if (optional.absent.length && opts.stage !== undefined && !opts.dev) console.log(`optional service binding left out: ${optional.absent.join(", ")} has no Worker in stage ${opts.stage}'s state, so this app reaches it over the public internet.`);
  // The checked-in wrangler.jsonc only feeds the Vite plugin and local dev; a stage build reads just `main`
  // back from vite's output (builtEntry), and Alchemy binds from alchemy.run.ts, so no stage writes into it (#3905).
  const local = forStage(raw, "");
  if (!cfg.worker && !cfg.targets.box) { console.log("desktop-only config: nothing to generate for the edge"); return; }
  // A bad cron fails here, not on Cloudflare's side halfway into a deploy.
  if (cfg.worker?.crons?.length) {
    const { parseCron } = await import("@rustybuns/shell-bun");
    for (const c of cfg.worker.crons) parseCron(c);
  }
  const cpu = cfg.worker?.cpuMs;
  if (cpu !== undefined && !(Number.isInteger(cpu) && cpu >= 10 && cpu <= 300_000)) throw new Error(`worker.cpuMs: ${cpu} isn't a whole number of ms from 10 to 300000`);
  await mkdir(".rustybuns", { recursive: true });
  const guests = (await loadGuests(stack, loadRawConfig)).map((g) => g.guest);
  // A real deploy tags its Worker version with the commit it ships, for `rings.ts rollback <ring> <app> worker`.
  const commit = opts.dev || !cfg.worker ? undefined : cleanCommit();
  if (!opts.dev && cfg.worker && !commit) console.log("uncommitted changes (or no git): this deploy's Worker version gets no commit tag, so rings.ts rollback can't pick it");
  await Bun.write(".rustybuns/alchemy.run.ts", generateAlchemy(stack, guests, opts.dev ? undefined : opts.stage, commit));   // a stage picks edge: "do" twins
  console.log("wrote .rustybuns/alchemy.run.ts");
  await writeEnvSchema(cfg);
  if (!cfg.worker) return;   // box-only: no wrangler.jsonc
  if (opts.adopt && !rest.includes("--force")) {
    const lost = wranglerLosses();
    if (lost.length) throw new Error(`adopt would delete from wrangler.jsonc: ${lost.join(", ")}. Move those into the config first, or pass --force.`);
  }
  // The app's own wrangler.json or .toml stays the one the Vite plugin and wrangler read.
  const other = !existsSync("wrangler.jsonc") && !opts.adopt ? ["wrangler.json", "wrangler.toml"].find((f) => existsSync(f)) : undefined;
  if (other) {
    await Bun.write("wrangler.generated.jsonc", generateWrangler(local, null));
    console.log(`${other} is hand-written; wrote wrangler.generated.jsonc beside it. Diff it, then delete ${other} and \`rustybuns adopt\` to make wrangler.jsonc the one config (wrangler reads ${other} first while it's there).`);
    return;
  }
  // Beside cloudflare.config.ts, wrangler.jsonc is the one `cf` generated from it, not a hand-written file,
  // so it's ours to rewrite unless it holds something the config can't (its DO history is kept either way).
  const cfGenerated = existsSync(CLOUDFLARE_CONFIG) && !wranglerLosses().length;
  const r = await writeIfChanged("wrangler.jsonc", generateWrangler(local, existsSync("wrangler.jsonc") ? readFileSync("wrangler.jsonc", "utf8") : null), { adopt: opts.adopt || cfGenerated });
  if (r === "conflict") console.log("wrangler.jsonc is hand-written and differs; wrote wrangler.generated.jsonc. Diff it" + (wranglerLosses().length ? " (it lacks " + wranglerLosses().join(", ") + ", so adopt will refuse)." : ", then `rustybuns adopt`."));
  else console.log(`wrangler.jsonc ${r}`);
}

/** The app's .env.schema: generated until someone removes the header, then theirs. */
async function writeEnvSchema(cfg: RustyBunsConfig) {
  const schema = generateEnvSchema(cfg);
  const cur = existsSync(ENV_SCHEMA) ? readFileSync(ENV_SCHEMA, "utf8") : null;
  if (cur !== null && !cur.startsWith("# GENERATED")) {
    if (cfg.experimental?.wheel) console.log(`${ENV_SCHEMA} is hand-written; using it as-is`);
    return;
  }
  if (!schema) { if (cur !== null) { await rm(ENV_SCHEMA); console.log(`removed ${ENV_SCHEMA} (no experimental.wheel secrets)`); } return; }
  if (cur !== schema) { await Bun.write(ENV_SCHEMA, schema); console.log(`wrote ${ENV_SCHEMA} (experimental.wheel: "${cfg.experimental!.wheel}"; commit it)`); }
  // Plenty of .gitignores carry `.env*`, which would keep the schema out of the repo.
  if (Bun.spawnSync(["git", "check-ignore", "-q", ENV_SCHEMA]).exitCode === 0)
    console.log(`  .gitignore hides ${ENV_SCHEMA}; add a line \`!${ENV_SCHEMA}\` so it travels with the repo`);
}

/** Hash of what would be deployed: the generated stack + the config. */
async function stackHash(): Promise<string> {
  const a = await Bun.file(".rustybuns/alchemy.run.ts").text();
  const c = await Bun.file("rustybuns.config.ts").text();
  return Bun.hash(a + "\n" + c).toString(16);
}

/**
 * The project's own alchemy CLI. Never a bare `bunx alchemy`: that fetches the
 * newest beta from npm, which is not the pinned set and cannot find its peers.
 */
/** What to run when Alchemy won't load: `add deploy` the first time, an install when package.json already pins it (a pull brought it in). */
function installAlchemyHint(): string {
  const inf = infer();
  let listed = false;
  try { listed = /"alchemy"\s*:/.test(readFileSync("package.json", "utf8")); } catch { /* none here */ }
  return listed
    ? `package.json lists them but they aren't installed. Run \`${inf.pm} install\`, then try again.`
    : `Run \`${inf.execCmd("rustybuns add deploy")}\` here first (it installs the pinned set), or cd into an app that has it.`;
}

/** The Alchemy version this app pins itself, with its own Effect (a Rat Stack app): it runs that one. */
function ownAlchemy(): string | undefined {
  const pkg = readManifest(".");
  return pkg ? ownDeploySet(depsOf(pkg))?.alchemy : undefined;
}

function alchemyCli(): string[] {
  if (existsSync("node_modules/.bin/alchemy")) return ["node_modules/.bin/alchemy"];
  // No Alchemy of the app's own: the shared tools folder's, installed the first time (deploy-tools.ts).
  ensureDeployTools();
  const pkg = alchemyPackage();
  const version = pkg ? JSON.parse(readFileSync(pkg, "utf8")).version : undefined;
  if (version && (version === DEPLOY_DEPS.alchemy || version === ownAlchemy())) return ["node", join(dirname(pkg!), "bin", "cli.js")];
  throw new Error(version
    ? `this project has alchemy ${version}, not the pinned ${DEPLOY_DEPS.alchemy} or one package.json pins exactly. Run \`rustybuns add deploy\` to pin it.`
    : `no Alchemy in this project. ${installAlchemyHint()}`);
}

/**
 * Alchemy runs under `node` and turns an old one away only after the build (#3743): check it first,
 * against the installed alchemy's `engines.node`. No alchemy package here (a stub) or no node: skip.
 */
function checkNode() {
  const pkg = alchemyPackage();
  if (!pkg) return;
  const r = Bun.which("node") ? Bun.spawnSync(["node", "--version"]) : null;
  const version = r?.success ? r.stdout.toString().trim() : "";
  if (!version) return;
  const floors = nodeFloors(readManifest(dirname(pkg))?.engines?.node);
  if (nodeSupported(version, floors)) return;
  let nvm: string[] = [];
  try { nvm = readdirSync(join(process.env.NVM_DIR ?? join(homedir(), ".nvm"), "versions", "node")); } catch { /* no nvm */ }
  const have = newestSupported(nvm, floors);
  throw new NodeTooOld({ message: `node ${version} is too old for Alchemy (needs ${floors.join(", ")} or newer on that line). `
    + (have ? `Run \`nvm use ${have.replace(/^v/, "")}\`, then try again.` : `Run \`nvm install ${floors.at(-1)!.split(".")[0]}\`, then \`nvm use\` with it, or put a newer node on PATH.`) });
}

/** Alchemy's provider names, for `rustybuns login <provider>`. */
const PROVIDERS: Record<string, string> = { cloudflare: "Cloudflare", hetzner: "Hetzner", railway: "Railway" };

/**
 * The varlock the CLI ships with: it's the process that receives the 1Password
 * values, so a project's node_modules/.bin or PATH doesn't get to swap it out.
 * RUSTYBUNS_VARLOCK names another one on purpose.
 */
function varlockCli(): string[] {
  if (process.env.RUSTYBUNS_VARLOCK) return [process.env.RUSTYBUNS_VARLOCK];
  // A dependency of the CLI, so every install has it; its bin isn't always linked.
  return [process.execPath, join(dirname(fileURLToPath(import.meta.resolve("varlock/package.json"))), "bin", "cli.js")];
}

/**
 * experimental.wheel: run `cmd` under varlock so the op secrets arrive as env.
 * "human" strips any 1Password token, so only the app on this machine can unlock.
 */
function underVarlock(cfg: RustyBunsConfig, cmd: string[], env: Record<string, string | undefined>): string[] {
  const needs = schemaNeeds(readFileSync(ENV_SCHEMA, "utf8"));
  if (cfg.experimental?.wheel === "human") {
    delete env.OP_TOKEN; delete env.OP_SERVICE_ACCOUNT_TOKEN;
    if (needs.opCli && !Bun.which("op")) throw new Error(`experimental.wheel "human" unlocks 1Password through its CLI, \`op\`, which isn't on PATH. Install it and turn on "Integrate with 1Password CLI" in the 1Password app.`);
  } else if (needs.opToken && !env.OP_TOKEN) {
    throw new Error(`experimental.wheel "agent" reads op secrets with a 1Password service account token. Set OP_TOKEN (scope the account to this stack's vault).`);
  }
  return [...varlockCli(), "run", "--path", ENV_SCHEMA, "--", ...cmd];
}

/** state: "postgres" imports @alchemy.run/sql, which loads its optional peer @effect/sql-pg: name the install, not a stack type error. */
function needPostgresStateDeps() {
  const entry: Record<string, string> = { "@alchemy.run/sql": "@alchemy.run/sql/PostgresState", "@effect/sql-pg": "@effect/sql-pg/PgClient" };
  const missing = Object.keys(POSTGRES_STATE_DEPS).filter((p) => { try { Bun.resolveSync(entry[p] ?? p, process.cwd()); return false; } catch { return true; } });
  if (!missing.length) return;
  const want = Object.fromEntries(missing.map((p) => [p, POSTGRES_STATE_DEPS[p] ?? "latest"]));
  throw new Error(`state: "postgres" needs ${missing.join(" and ")} in this app: \`${installCommand(infer().pm, existsSync("pnpm-workspace.yaml"), want)}\``);
}

/**
 * `rustybuns state export|import [file] [--stage s]` (#2237): move this app's Alchemy state through a file, between
 * the store the config names now and the one it names after. Runs .rustybuns/state-move.ts with the app's own
 * Alchemy (state-store.ts), under varlock when the app has a wheel, behind our lock for the shared local store.
 */
async function stateCommand(args: string[]) {
  const [op, ...flags] = args;
  if (op !== "export" && op !== "import") throw new UsageError({ message: "usage: rustybuns state export|import [file] [--stage <name>]" });
  const at = flags.findIndex((a) => a === "--stage" || a.startsWith("--stage="));
  const stage = at >= 0 ? alchemyStage(flags) : undefined;
  const positional = flags.filter((a, i) => !a.startsWith("--") && !(flags[at] === "--stage" && i === at + 1));
  if (positional.length > 1) throw new UsageError({ message: `state ${op} takes one file, got ${positional.join(" ")}` });
  const cfg = await loadConfig(stage);
  const store = StateStore(cfg.state);
  const file = resolve(positional[0] ?? join(".alchemy", `state-export-${cfg.name}${stage ? `-${stage}` : ""}.json`));
  if (op === "export" && existsSync(file)) throw new UsageError({ message: `${file} is there already: move it, or name another file` });
  if (op === "import") {
    if (!existsSync(file)) throw new UsageError({ message: `no ${file}: run \`rustybuns state export\` first, or name the file` });
    StateFile(JSON.parse(readFileSync(file, "utf8")));   // a wrong shape stops here, naming the field
  }
  if (store.kind === "postgres") needPostgresStateDeps();
  const base = ownLock(store) ? linkSharedState(process.cwd()) : null;
  const release = base ? lockState(base, `state ${op}`) : () => {};
  try {
    mkdirSync(".rustybuns", { recursive: true });
    mkdirSync(dirname(file), { recursive: true });
    await Bun.write(".rustybuns/state-move.ts", stateMoveScript({ op, store, stack: cfg.name, ...(stage ? { stage } : {}), file }));
    const env: Record<string, string | undefined> = { ...process.env, DO_NOT_TRACK: "1" };
    let cmd = [process.execPath, ".rustybuns/state-move.ts"];
    if (cfg.experimental?.wheel && existsSync(ENV_SCHEMA)) cmd = underVarlock(cfg, cmd, env);
    const code = await Bun.spawn(cmd, { stdio: ["inherit", "inherit", "inherit"], env }).exited;
    if (code !== 0) throw new Error(`state ${op} failed (exit ${code}); the store is as the lines above left it`);
  } finally { release(); }
}

/**
 * Run the project-local alchemy with the terminal attached, so its prompts work, for the life
 * of the current scope: interrupted (a signal), it is stopped and waited for. `onStart` gets its pid.
 */
const alchemyProcess = (args: string[], cfg?: RustyBunsConfig, extra: Record<string, string> = {}, onStart?: (pid: number) => void,
  cf?: Record<string, string>, stdin: "inherit" | "ignore" = "inherit") =>
  step(() => alchemyCommand(args, cfg, extra, cf)).pipe(Effect.flatMap(({ cmd, env }) => spawnScoped(cmd, { stdio: [stdin, "inherit", "inherit"], env }, onStart)));

/** runAlchemy outside plan/deploy/destroy (`login`). */
const runAlchemy = (args: string[], cfg?: RustyBunsConfig) => runScoped(alchemyProcess(args, cfg));

/** Alchemy's env before the Cloudflare login (its CLI telemetry off): secret values from .dev.vars, anything exported in the shell wins. */
const alchemyBaseEnv = (extra: Record<string, string> = {}, cfg?: RustyBunsConfig): Record<string, string | undefined> =>
  withAccount(cfg, { ...readDevVars(), ...process.env, ...extra, DO_NOT_TRACK: "1" });

/** An edge stack logs in to Cloudflare through wrangler, with only the scopes it needs; {} leaves it to the shell or Alchemy's profile. */
async function wranglerLogin(cfg: RustyBunsConfig, env: Record<string, string | undefined>): Promise<Record<string, string>> {
  if (!cfg.targets.edge) return {};
  const w = wranglerCli();
  if (w?.at(-1) === PINNED_WRANGLER) console.log(`Cloudflare: this app has no wrangler, so ${PINNED_WRANGLER} (fetched once by bun) reads this machine's wrangler login.`);
  return (await cloudflareEnv(cfg, env, w && realWrangler(w), console.log, Boolean(process.stdin.isTTY && process.stdout.isTTY))) ?? {};
}

/**
 * The Cloudflare login for plan, deploy and destroy, before the build: none, or a token Cloudflare
 * refuses, stops here in one line (#1170). Skipped when varlock brings the token from 1Password,
 * or with RUSTYBUNS_NO_LOGIN_CHECK=1 (tests with a stub alchemy).
 */
async function cloudflareLogin(cfg: RustyBunsConfig, args: string[]): Promise<Record<string, string>> {
  const env = alchemyBaseEnv({}, cfg);
  const cf = await wranglerLogin(cfg, env);
  const varlocked = !!cfg.experimental?.wheel && existsSync(ENV_SCHEMA) && /\bCLOUDFLARE_API_(TOKEN|KEY)\b/.test(readFileSync(ENV_SCHEMA, "utf8"));
  // `--profile <name>` picks Alchemy's profile over ALCHEMY_PROFILE.
  const profile = flag(args, "profile");
  const problem = varlocked || env.RUSTYBUNS_NO_LOGIN_CHECK ? null
    : await cloudflareProblem({ ...env, ...cf, ...(profile ? { ALCHEMY_PROFILE: profile } : {}) }, realTokenCheck, undefined,
      !!env.CLOUDFLARE_API_TOKEN && !cf.CLOUDFLARE_API_TOKEN && !!wranglerCli());
  if (problem) throw new Error(problem);
  return cf;
}

/**
 * Alchemy checks npm once a day and says to `pnpm add` a newer one, but `add deploy` pins it (DEPLOY_DEPS)
 * on purpose. A fresh check with no versions in its cache (.alchemy/version-check.json) keeps it quiet.
 */
function quietUpgradeNotice() {
  try {
    mkdirSync(".alchemy", { recursive: true });
    writeFileSync(join(".alchemy", "version-check.json"), JSON.stringify({ checkedAt: Date.now(), distTags: {} }));
  } catch { /* only a notice */ }
}

/** The alchemy command line and its env: Cloudflare login through wrangler (`cf` when already done), varlock for op secrets. */
async function alchemyCommand(args: string[], cfg?: RustyBunsConfig, extra: Record<string, string> = {}, cf?: Record<string, string>) {
  let cmd = [...alchemyCli(), ...args];
  const env = alchemyBaseEnv(extra, cfg);
  if (cfg?.targets.edge) {
    Object.assign(env, cf ?? await wranglerLogin(cfg, env));
  }
  if (cfg?.experimental?.wheel && existsSync(ENV_SCHEMA)) cmd = underVarlock(cfg, cmd, env);
  quietUpgradeNotice();
  return { cmd, env };
}

/**
 * Type check the generated stack before Alchemy sees it, so a bad config fails
 * here (in well under a second with bun check) instead of halfway into a plan.
 */
async function checkStack(prof: Profiler, want: CheckerName | "auto") {
  await Bun.write(STACK_TSCONFIG, stackTsconfig());
  const c = pickChecker(want, STACK_TSCONFIG);
  if (!c) { prof.steps.push({ name: "typecheck stack", ms: 0, note: `skipped: no checker (Bun >= ${BUN_CHECK_MIN}, tsc-rs or typescript)` }); return; }
  const r = await prof.step("typecheck stack", () => runCheck(c, STACK_TSCONFIG), c.name);
  if (!r.ok) {
    console.error(compactDiagnostics(r.output));
    await prof.finish();
    // Not the config's fault: Alchemy and Effect aren't installed yet.
    if (/Cannot find module '(alchemy|effect)[/']/.test(r.output)) throw new Error(`Alchemy and Effect aren't installed here. ${installAlchemyHint()}`);
    throw new Error(`the generated stack does not type check (${c.name}). Fix rustybuns.config.ts, or pass --no-check to skip.`);
  }
}

/**
 * GUARDRAIL (#363): worktrees share one Alchemy state, so a deploy from a stale
 * branch undoes whatever main added since. A live deploy (targets.edge.adopt)
 * from a HEAD behind origin/main is refused without --force; any deploy that
 * deletes a data-holding resource is refused without --allow-delete. `plan`
 * prints the same findings as warnings.
 */
function guardDeploy(sub: string, cfg: RustyBunsConfig, stage: string, waive: { force: boolean; allowDelete: boolean }) {
  const problems: string[] = [];
  const behind = cfg.targets.edge?.adopt && !waive.force ? commitsBehindMain(process.cwd()) : null;
  if (behind) problems.push(`HEAD is ${behind} commit${behind === 1 ? "" : "s"} behind origin/main, and this is a live site (targets.edge.adopt): ` +
    `deploying would roll back what main shipped since. Rebase on origin/main first, or pass --force.`);
  const stray = waive.force ? null : strayState(process.cwd(), cfg.name, stage, referencedApps(cfg.bindings ?? {}));
  if (stray) problems.push(`stage ${stage}'s Alchemy state is under the app name "${stray}", not "${cfg.name}": deploying would make every resource again. ` +
    `Move .alchemy/state/${stray} to .alchemy/state/${cfg.name} first, or pass --force.`);
  // Cloudflare refuses the whole upload for a binding to a class the other app's Worker doesn't export yet (#4013).
  const unexported = waive.force ? [] : unexportedClasses(process.cwd(), cfg, stage);
  if (unexported.length) {
    const apps = [...new Set(unexported.map((u) => u.app))];
    problems.push(`${unexported.map((u) => `${u.binding} binds class ${u.className}`).join(", ")}, which ${apps.join(" and ")}'s Worker in stage ${stage} ` +
      `doesn't export yet (its last deploy predates ${unexported.length === 1 ? "it" : "them"}), so Cloudflare would refuse this upload. ` +
      `Deploy ${apps.join(", ")} --stage ${stage} first, then this app; or pass --force if that state is out of date.`);
  }
  const deletes = waive.allowDelete ? [] : statefulDeletes(process.cwd(), cfg, stage, readFileSync(".rustybuns/alchemy.run.ts", "utf8"));
  // Not waived by --allow-delete: protect says no deploy deletes these, so protect comes off in a deploy of its own first.
  const kept = protectedClassDrops(process.cwd(), cfg, stage);
  if (kept.length) problems.push(`this deploy would delete ${kept.map((c) => `Durable Object class ${c}`).join(", ")} and ${kept.length === 1 ? "its" : "their"} storage, ` +
    `and the Worker is protected. Put the binding back, or deploy once with protect off (worker.protect and the class's own protect), then drop it.`);
  if (deletes.length) problems.push(`this deploy would delete ${deletes.join(", ")}, and the data in ${deletes.length === 1 ? "it" : "them"}. ` +
    `If ${deletes.length === 1 ? "it was" : "they were"} added on a branch this one lacks, rebase first; to delete on purpose, pass --allow-delete.`);
  if (!problems.length) return;
  if (sub === "plan") { console.log(problems.map((p) => "warning: " + p).join("\n") + "\n"); return; }
  throw new DeployRefused({ message: problems.join("\n") });
}

/** Edge is on when asked for, or when nothing else is (as in gen/alchemy.ts). */
const edgeOn = (c: RustyBunsConfig) => !!c.targets.edge || !c.targets.box;

/**
 * Run the Worker's build command in the app, with the env the stack's Build gets, minus the deploy's logins.
 * sandbox: HOME is .rustybuns/home, empty but for what the build leaves there, with the package caches kept (#1128).
 */
const buildWorker = (build: string, sandbox: boolean, stage?: string) => Effect.gen(function* () {
  // a monorepo app's unbuilt workspace packages first (glue/workspace-build.ts)
  const command = [...workspacePrebuild(process.cwd(), build), build].join(" && ");
  console.log(`building the worker${sandbox ? " (empty HOME)" : ""}: ${command}`);
  // RUSTYBUNS_STAGE: which stage this build is for, so an app can ship a stage-only part (codeSplitter's office on office-preview).
  let env = withLocalBins(buildEnv({ ...readDevVars(), ...process.env, ...(stage ? { RUSTYBUNS_STAGE: stage } : {}) }), process.cwd());
  if (sandbox) {
    const home = join(process.cwd(), ".rustybuns/home");
    mkdirSync(home, { recursive: true });
    env = emptyHome(env, home);
  }
  const code = yield* spawnScoped(["sh", "-c", command], { stdio: ["inherit", "inherit", "inherit"], env });
  if (code !== 0) return yield* Effect.fail(new Error(`the worker build failed (exit ${code}): ${command}`));
});

/** Time an Effect as one profile step, as Profiler.step does a Promise. */
const timed = <A, E, R>(prof: Profiler, name: string, e: Effect.Effect<A, E, R>) => Effect.suspend(() => {
  const t = performance.now();
  return e.pipe(Effect.ensuring(Effect.sync(() => prof.steps.push({ name, ms: performance.now() - t }))));
});

/**
 * plan, deploy, destroy, drift and dev, as one scope: the state lock and every child (the worker
 * build, alchemy) belong to it, so a signal or a failure stops the children and then frees
 * the lock, in that order (lifecycle.ts).
 */
const alchemy = (sub: string, rawArgs: string[]) => runScoped(Effect.gen(function* () {
  // A plan with nothing to plan is not an error (no-plan.ts). deploy and destroy still stop: they were asked to act.
  const nothing = sub === "plan" ? noPlanNote(process.cwd()) : null;
  if (nothing) return void console.log(nothing);
  const stage = alchemyStage(rawArgs);
  const iso = isolationFlags(rawArgs);
  freshRun = false;
  // destroy --fresh on a stage whose state holds adopted names is still an ADOPT destroy (isolation.ts)
  const held = sub === "destroy" && iso.fresh && stateHoldsAdopted(yield* step(() => loadConfig(stage)), process.cwd(), stage);
  freshRun = iso.fresh && !held;
  const cfg = yield* step(() => loadConfig(stage));
  const servers = desktopServers(cfg.targets.desktop);
  const entries = servers.map((s) => s.entry).join(", ");
  // A Worker can't run a node:http server with files on disk: that's a port by hand, not a config line.
  const serverNote = servers.length ? ` Its own server (desktop.server, ${entries}) runs beside the desktop and box hosts only: a Worker can't run a Node server without porting it. Add targets.box to host it on a server.` : "";
  // A hand-written wrangler.jsonc means the app has a Worker that rustybuns.config.ts doesn't describe yet.
  const wranglerNote = existsSync("wrangler.jsonc") || existsSync("wrangler.json") || existsSync("wrangler.toml")
    ? " This app has a wrangler config, but rustybuns.config.ts has no `worker` section: add `worker` (main, assets, build), its `bindings` and `targets.edge` (adopt: true takes over a Worker already deployed by that name) so plan and deploy cover it."
    : "";
  if (!cfg.worker && !cfg.targets.box) throw new Error(`desktop-only app: no edge or box stack to plan or deploy.${wranglerNote}${serverNote}`);
  const profiled = sub === "plan" || sub === "deploy";
  // drift reads the live account against the state, so it builds like a plan but is neither priced nor guarded like a deploy.
  const drifting = sub === "drift";
  // Deploy builds each container's image locally: say so now, before any Alchemy work.
  if (sub === "deploy" && cfg.worker && containerBindings(cfg).length) needDocker(bindingsWhy(containerBindings(cfg).length));
  if (servers.length && cfg.worker && profiled) console.warn(`[server] the edge doesn't run desktop.server (${entries}): on the web ${servers.flatMap((s) => s.paths).join(", ")} reach the Worker, not that server.\n`);
  // First thing printed: ephemeral or real, and what survives a destroy (environment.ts).
  if (iso.ephemeral && iso.real) throw new UsageError({ message: `--ephemeral and --real contradict each other: pick one` });
  const clash = iso.ephemeral ? ephemeralProblem(cfg, stage) : null;
  if (clash) throw new UsageError({ message: clash });
  if (profiled || drifting || sub === "destroy") console.log(environmentBanner(cfg, stage, sub) + "\n");
  if (profiled) { checkBox(cfg); checkSpend(cfg); console.log(costReport(cfg) + "\n"); }
  // plan --usage (#1224): a monthly bill from what a host's bindings did per request, cron tick and message.
  const metered = usageFlags(rawArgs);
  if (metered.requestsPerDay !== undefined && !metered.usage) throw new UsageError({ message: `--requests-per-day prices the requests in --usage: pass both` });
  if (metered.usage) {
    if (sub !== "plan") throw new UsageError({ message: `--usage is for plan only` });
    console.log(formatEstimate(estimate(yield* step(() => loadUsage(metered.usage!)), { requestsPerDay: metered.requestsPerDay })) + "\n");
  }
  // deploy --drain-url (drain.ts): warn the running app's busy rooms, wait out the grace, then go live.
  const drain = drainFlags(metered.rest);
  if (drain.url && sub !== "deploy") throw new UsageError({ message: `--drain-url is for deploy only` });
  const { on: check, checker, rest: flagged } = checkFlags(drain.rest, profiled);
  // Ours, not Alchemy's: they waive the guards below.
  const force = flagged.includes("--force"), allowDelete = flagged.includes("--allow-delete");
  // plan --offline (#1197): against empty state, so no login, no state and no Alchemy; the build gets an empty HOME.
  const offline = flagged.includes("--offline");
  if (offline && sub !== "plan") throw new UsageError({ message: `--offline is for plan only: ${sub} works on a real account` });
  // drift only looks unless --repair: that one is ours too, so it can ask first (below).
  const repair = flagged.includes("--repair");
  if (repair && !drifting) throw new UsageError({ message: `--repair is for drift only` });
  const sandboxed = wantsSandbox(flagged.filter((a) => a !== "--force" && a !== "--allow-delete" && a !== "--offline" && a !== "--repair" && !ISOLATION_ARGS.includes(a)));
  const sandbox = sandboxed.on || offline, args = sandboxed.args;
  const prof = new Profiler(sub);
  yield* step(() => prof.step("generate", () => generate({ adopt: false, stage, dev: sub === "dev" })));
  let lockBase: string | null = null;
  // --offline reads no state, so it neither links nor locks one. Postgres state takes its own advisory lock per (stack, stage).
  const store = StateStore(cfg.state);
  if (!offline && store.kind === "postgres") needPostgresStateDeps();
  if (!offline && store.kind === "project") unlinkSharedState(process.cwd());
  if (!offline && ownLock(store)) {
    const base = linkSharedState(process.cwd());
    if (base) { yield* Effect.acquireRelease(Effect.sync(() => lockState(base, sub)), (release) => Effect.sync(release)); lockBase = base; }
  }
  // A ref into another app's stack (service, Durable Object, d1 `app`) reads that app's state through a link in ours.
  const referenced = referencedApps(cfg.bindings ?? {});
  if (!offline && referenced.length) linkReferencedStates(process.cwd(), referenced);
  // Said first and last, so "is this touching real resources?" never has to be worked out from a plan.
  const mode = modeLine(cfg, { forced: iso.fresh, offline });
  if (profiled || drifting || sub === "destroy") console.log(mode + "\n");
  const refuse = sub === "plan" || drifting || offline ? null : adoptProblem(sub, cfg, process.cwd(), stage, iso);
  // ADOPT mode stops here: ask at the terminal; with no terminal (or a no), it is refused.
  if (refuse && !(yield* step(() => confirmAdopt(adoptQuestion(sub, cfg), workerName(cfg))))) {
    throw new DeployRefused({ message: refuse });
  }
  const realRefuse = offline ? null : realDestroyProblem(sub, cfg, stage, iso.adoptExisting);
  if (realRefuse && !(yield* step(() => confirmAdopt(realDestroyQuestion(cfg), workerName(cfg))))) {
    throw new DeployRefused({ message: realRefuse });
  }
  // drift only looks unless --repair, which converges the account back to the last deploy: asked before any build or login.
  if (drifting && repair && !(yield* step(() => confirmAdopt(driftRepairQuestion(cfg, stage), workerName(cfg))))) {
    throw new DeployRefused({ message: `drift --repair changes the live account, so it needs a yes at the terminal. Run \`rustybuns drift\` to look without changing anything.` });
  }
  const note = profiled && !offline ? adoptNote(process.cwd(), cfg, stage) : null;
  if (note) console.log(note + "\n");
  const moves = profiled && !offline ? transferNote(process.cwd(), cfg, stage) : null;
  if (moves) console.log(moves + "\n");
  if (profiled && !offline) guardDeploy(sub, cfg, stage, { force, allowDelete });
  // The stack's type check and Alchemy both need the deploy tools: the app's own, or the shared folder's.
  if (check || !offline) yield* step(async () => ensureDeployTools());
  if (sub !== "dev" && !offline) yield* step(async () => checkNode());
  if (check) yield* step(() => checkStack(prof, checker));
  const hash = yield* step(stackHash);
  // One stamp per stage, so a production plan doesn't wipe out the preview one.
  const stampFile = `.rustybuns/planned.${stage}`;
  // The hint repeats the --stage the user gave: a bare `rustybuns plan` plans production.
  // As this app's package manager runs it (`bunx rustybuns plan`): apps rarely have a `plan` script.
  const planCmd = infer().execCmd("rustybuns plan") +(rawArgs.some((a) => a === "--stage" || a.startsWith("--stage=")) ? ` --stage ${stage}` : "");
  if (sub === "deploy" && !args.includes("--yes")) {
    // GUARDRAIL: deploy creates real resources. Require a plan for THIS exact
    // config first, so nobody provisions a stack they have not looked at.
    const planned = (yield* step(() => Bun.file(stampFile).exists())) ? (yield* step(() => Bun.file(stampFile).text())).trim() : null;
    if (planned !== hash) throw new DeployRefused({ message: planned
      ? `config changed since the last plan. Run \`${planCmd}\` again, or pass --yes to skip.`
      : `no plan on record for this config. Run \`${planCmd}\` first (creates nothing), or pass --yes to skip.` });
  }
  // Cloudflare's login before any build, so a missing or refused one costs a second, not a build (#1170).
  const cf = sub !== "dev" && !offline && edgeOn(cfg) ? yield* step(() => cloudflareLogin(cfg, args)) : undefined;
  // and 1Password's unlock with it: one prompt now, not one per secret after the build (unlockOnce).
  if (sub !== "dev" && !offline && cfg.experimental?.wheel === "human" && existsSync(ENV_SCHEMA) && schemaNeeds(readFileSync(ENV_SCHEMA, "utf8")).opCli && Bun.which("op"))
    yield* step(() => unlockOnce((a) => Bun.spawn(["op", ...a], { stdio: ["inherit", "ignore", "inherit"] }).exited, console.log));
  // Hetzner.Service and Railway.Service hash the box directory at plan time, so it has to exist first.
  if ((profiled || drifting) && cfg.targets.box) {
    console.log(`built ${yield* step(() => prof.step("build box", () => buildBox(cfg)))}`);
    for (const b of yield* step(() => prof.step("build box apps", () => buildGuests(cfg, loadRawConfig)))) console.log(`built ${b}`);
  }
  // The Worker hashes (and uploads) its bundle from disk at plan time, before the
  // stack's Build runs, so build it first or it ships the previous build (#362).
  // dev builds first too: the stack's Build would run it inside alchemy, with the Cloudflare token (#1121).
  const built = (profiled || drifting || sub === "dev") && edgeOn(cfg) && !!cfg.worker?.build;
  if (built) yield* timed(prof, "build worker", buildWorker(cfg.worker!.build!, sandbox, stage));
  // Name each map's module and give it app-relative sources, as wrangler does (#799).
  if (built && cfg.worker!.sourceMaps && cfg.worker!.builtMain) {
    const maps = tidySourceMaps(process.cwd(), cfg.worker!.builtMain);
    if (maps.length) console.log(`source maps ready to upload: ${maps.join(", ")}`);
  }
  // The stack's Build then only records dist, not rebuild it while the assets upload (#424).
  const buildEnv: Record<string, string> = built ? { RUSTYBUNS_BUILT: "1" } : {};
  // The lock names alchemy's pid too, so a SIGKILLed rustybuns doesn't free the state while it runs.
  const run = (a: string[]) => alchemyProcess(a, cfg, buildEnv, (pid) => lockBase && noteChild(lockBase, pid), cf);
  if (offline) {
    console.log("\n" + formatOfflinePlan(cfg.name, stage, plannedResources(readFileSync(".rustybuns/alchemy.run.ts", "utf8"))) + "\n\n" + mode);
    yield* step(() => prof.finish());
    return;
  }
  // Alchemy's plain log (stdin closed), read back for what happens to each resource (plan-summary.ts).
  const planLog = (a: string[], show: boolean) => step(() => alchemyCommand(["plan", "--config", ".rustybuns/alchemy.run.ts", ...a], cfg, buildEnv, cf))
    .pipe(Effect.flatMap(({ cmd, env }) => spawnScopedTee(cmd, env, (pid) => lockBase && noteChild(lockBase, pid), show)));
  const summarise = (rows: PlanRow[], then?: string) => {
    const types = Object.fromEntries(plannedResources(readFileSync(".rustybuns/alchemy.run.ts", "utf8")).map((r) => [r.id, r.type.replace(/^Cloudflare\./, "")]));
    const kept = new Set(Object.entries(cfg.bindings ?? {}).filter(([, b]) => isProtected(b)).map(([n]) => n));
    return formatPlanSummary(rows, types, kept, !!process.stdout.isTTY && !process.env.NO_COLOR, then);
  };
  if (sub === "plan") {
    const { code, out } = yield* timed(prof, "alchemy plan", planLog(args, true));
    yield* step(() => prof.finish());
    if (code !== 0) throw new AlchemyFailed({ sub, exitCode: code });
    yield* step(() => Bun.write(stampFile, hash));
    const summary = summarise(readPlanRows(out));
    console.log("\n" + (summary || "couldn't read each resource's change from the plan above: read it before you deploy.") + "\n\n" + mode);
    return;
  }
  if (drifting) {
    // No stdin without --repair: Alchemy offers to repair a drift it finds when it has a terminal.
    const code = yield* timed(prof, "alchemy drift", alchemyProcess(["drift", "--config", ".rustybuns/alchemy.run.ts", ...args, ...(repair ? ["--repair"] : [])], cfg, buildEnv, (pid) => lockBase && noteChild(lockBase, pid), cf, repair ? "inherit" : "ignore"));
    yield* step(() => prof.finish());
    if (code !== 0) throw new AlchemyFailed({ sub, exitCode: code });
    console.log("\n" + mode);
    return;
  }
  // Alchemy's deploy prints its own plan, with no alarm, and with --yes goes straight on. So plan first, quietly, and
  // say what is replaced or deleted before it is. A stage with no state has nothing to lose.
  if (sub === "deploy" && !args.includes("--dry-run") && existsSync(join(".alchemy", "state", cfg.name, stage))) {
    // `alchemy plan` refuses deploy's own flags.
    const yes = args.includes("--yes") || args.includes("-y");
    const { code, out } = yield* timed(prof, "alchemy plan", planLog(args.filter((a) => !["--yes", "-y", "--detect-drift"].includes(a)), false));
    const rows = code === 0 ? readPlanRows(out) : [];
    if (!rows.length) console.warn("warning: couldn't check what this deploy replaces or deletes: read Alchemy's plan. `rustybuns plan` shows why.");
    else if (losses(rows).length) console.log("\n" + summarise(losses(rows), yes ? "--yes: Alchemy goes ahead without asking." : "Say no when Alchemy asks, unless you mean it.") + "\n");
  }
  // The old build's rooms hear about it before it goes: a deploy restarts every Durable Object, a busy one within
  // 5 minutes (REFERENCE.md, "What a deploy does to live sessions").
  const objects = Object.values(cfg.bindings ?? {}).some((b) => b.type === "durable_object");
  const drained = drain.url && objects ? drain.url : undefined;
  if (drain.url && !drained) console.log(`--drain-url: ${cfg.name} has no Durable Objects, so a deploy drops no rooms; skipping the warning`);
  if (drained) {
    const secret = process.env.RB_DRAIN_SECRET;
    if (!secret) throw new UsageError({ message: `--drain-url needs RB_DRAIN_SECRET (the app's DRAIN_SECRET) in the environment` });
    const told = yield* step(() => callDrain(drained, secret, { in: drain.seconds }));
    if (!told) console.warn(`warning: ${drained} didn't take the drain call (is DRAIN_SECRET set there?); deploying without the warning`);
    else {
      console.log(`told ${told.drained} of ${told.rooms} busy room${told.rooms === 1 ? "" : "s"} a deploy is coming; waiting ${drain.seconds}s`);
      yield* Effect.sleep(`${drain.seconds} seconds`);
    }
  }
  // worker.connect (#5506): Alchemy's local Worker takes HTTP only, so dev listens on the TCP port itself and
  // carries each connection to the app's connect() through a dev entry (connect-dev.ts).
  const tcp = sub === "dev" && cfg.worker?.connect ? cfg.worker.connect.port : undefined;
  const bridge = tcp === undefined ? undefined : yield* step(async () => {
    const http = await portFree(DEV_HTTP_PORT) ? DEV_HTTP_PORT : await freePort();
    Object.assign(buildEnv, { RB_CONNECT_DEV: writeConnectEntry(cfg.worker!), RB_CONNECT_DEV_PORT: String(http) });
    const server = await bridgeConnect(tcp, connectUrl(http));
    console.log(`connect(): tcp 127.0.0.1:${tcp} -> the Worker on http://127.0.0.1:${http}`);
    return server;
  });
  // --yes satisfies our plan check above AND is forwarded to alchemy's own prompt.
  const code = yield* timed(prof, `alchemy ${sub}`, run([sub, "--config", ".rustybuns/alchemy.run.ts", ...args]));
  bridge?.close();
  // Either way the drain is lifted. A failed deploy leaves the old build running. A good one can too, for a while:
  // Cloudflare lets a busy object keep its old code until it goes idle (up to 5 minutes), and its drain
  // lives in memory, so it would refuse new claims until then (#3433). Rooms already on the new build have no drain to lift.
  if (drained) {
    const lifted = yield* step(() => callDrain(drained, process.env.RB_DRAIN_SECRET!, { cancel: true }));
    if (!lifted) console.warn(`warning: ${drained} didn't take the call lifting the drain; rooms still on the old build refuse new claims until they restart`);
    else if (code === 0) console.log(`lifted the drain on rooms still on the old build`);
  }
  if (profiled) yield* step(() => prof.finish());
  if (code !== 0) throw new AlchemyFailed({ sub, exitCode: code });
  if (profiled || sub === "destroy") console.log("\n" + mode);
  // A check of the live app right after this (a smoke run, a health probe) can still meet the old code (#3433).
  if (sub === "deploy" && objects) console.log("\n" + oldCodeNote(cfg.worker?.codeUpdate));
  // A studio's Ship door on eqosys (report-deploy.ts): what went out, where and when. Off without RB_DEPLOY_REPORT_KEY.
  // It is also written down locally (logDeploy) for the bridge's Deploy line.
  if (sub === "deploy") console.log("\n" + (yield* step(async () => {
    const r = { app: cfg.name, stage, version: await versionHere(), at: Date.now() };
    logDeploy(r);
    return reportDeploy(r);
  })));
  if (sub === "deploy" && cfg.targets.box) console.log(cfg.targets.box.provider === "railway"
    ? "\nthe box bills by usage from now on (less while asleep); `rustybuns destroy` stops it."
    : "\nthe box bills hourly from now on; `rustybuns destroy` stops it.");
}));



/**
 * The deployed box `rustybuns <cmd>` talks to: its URL (--url, else the Alchemy state) and, when
 * `withSecret`, RB_PROF_SECRET. An op secret runs the command again under varlock, which fetches it.
 * `say` takes the notes, so --json keeps stdout to the JSON.
 */
async function boxTarget(cmd: string, args: string[], withSecret: boolean, say: (l: string) => void) {
  const cfg = await loadConfig();
  if (!cfg.targets.box) throw new Error(`rustybuns ${cmd} reads a box, and this config has no targets.box`);
  let secret: string | undefined;
  if (withSecret) {
    const env: Record<string, string | undefined> = { ...readDevVars(), ...process.env };
    const b = cfg.bindings?.[PROF_SECRET];
    if (!env[PROF_SECRET] && b?.type === "secret" && b.op && cfg.experimental?.wheel && existsSync(ENV_SCHEMA) && !env.RB_PROF_VARLOCK) {
      const p = Bun.spawn(underVarlock(cfg, [process.execPath, fileURLToPath(import.meta.url), cmd, ...args], env),
        { stdio: ["inherit", "inherit", "inherit"], env: { ...env, RB_PROF_VARLOCK: "1" } });
      process.exit(await p.exited);
    }
    secret = env[PROF_SECRET];
    const problem = secretProblem(cfg, secret);
    if (problem) throw new Error(problem);
  }
  const stage = alchemyStage(args);
  const url = flag(args, "url") ?? boxUrl(process.cwd(), cfg, stage);
  if (!url) throw new Error(`no box URL in the Alchemy state for stage ${stage}. Deploy first, or pass --url.`);
  if (withSecret && url.startsWith("http://")) say(`note: ${url} is plain HTTP, so the secret crosses the network unencrypted. Rotate it if that matters.`);
  return { cfg, url, secret: secret ?? "" };
}

/** `rustybuns prof`: sample the deployed box's CPU, save the .cpuprofile here and print its hottest frames. */
async function prof(args: string[]) {
  if (args.includes("--edge")) return edgeProf(args);
  const json = args.includes("--json"), say = json ? console.error : console.log;
  const seconds = intFlag(args, "seconds", 1, 60, 10), top = intFlag(args, "top", 1, 1000, 10);
  const { cfg, url, secret } = await boxTarget("prof", args, true, say);
  say(`sampling ${url} for ${seconds}s...`);
  const file = await fetchProfile({ url, secret, seconds, outDir: join(".rustybuns", "prof"), name: cfg.name });
  const summary = summarizeProfile(JSON.parse(readFileSync(file, "utf8")), top);
  if (json) return console.log(JSON.stringify({ url, file, seconds, summary }, null, 2));
  console.log(`saved ${file}\n\n${formatProfileSummary(summary)}\n\nfor the flame graph, open it in Chrome DevTools > Performance (Load profile), or drop it on https://www.speedscope.app`);
}

/** `rustybuns prof --edge`: a CPU or heap profile of the live Worker (or one Durable Object) through Cloudflare's profiler and `cf`. */
async function edgeProf(args: string[]) {
  const json = args.includes("--json"), say = json ? console.error : console.log;
  const cfg = await loadConfig();
  if (!edgeOn(cfg) || !cfg.worker) throw new Error("rustybuns prof --edge profiles the Worker, and this config has no edge Worker. Without --edge it profiles the box.");
  const stage = alchemyStage(args);
  const worker = flag(args, "worker") ?? workerFromState(process.cwd(), cfg, stage);
  if (!worker) throw new Error(`no Worker in the Alchemy state for stage ${stage}. Deploy first, or pass --worker <script name>.`);
  const namespace = flag(args, "namespace-id"), actor = flag(args, "actor-id");
  if (!namespace !== !actor) throw new UsageError({ message: "a Durable Object needs both --namespace-id and --actor-id" });
  const p = {
    worker, ms: intFlag(args, "seconds", 1, 50, 10) * 1000, type: args.includes("--heap") ? "heap" as const : "cpu" as const,
    version: flag(args, "version") ?? "latest-deployed", ...(namespace && actor ? { object: { namespace, actor } } : {}),
  };
  say(`profiling ${worker}${p.object ? ` (Durable Object ${actor!.slice(0, 8)}...)` : ""} ${p.type} for ${p.ms / 1000}s: send it traffic meanwhile...`);
  const file = await captureEdgeProfile({ ...p, outDir: join(".rustybuns", "prof") });
  if (json) return console.log(JSON.stringify({ file, ...p }, null, 2));
  console.log(`saved ${file}\n\nfor the flame graph, drop it on https://www.speedscope.app, or \`go tool pprof -http=: ${file}\`.` +
    (cfg.worker.builtMain && !cfg.worker.sourceMaps ? "\nnames point at the built bundle: set worker.sourceMaps: true and deploy to see your source." : "") +
    (p.type === "heap" ? "\nheap is what was allocated during the capture (a sample every 512 kB), not what's still held." : ""));
}

/** `rustybuns mem`: the deployed box's memory, and how fast it's growing. */
async function memCommand(args: string[]) {
  const json = args.includes("--json");
  const { url } = await boxTarget("mem", args, false, console.error);
  const m = await fetchMem({ url });
  console.log(json ? JSON.stringify({ url, ...m }, null, 2) : `${url}: ${formatMemStats(m)}${m.boots ? `, ${m.boots} boot${m.boots === 1 ? "" : "s"}` : ""}`);
}

/** `rustybuns history`: the box's runs (one per boot) with their memory slope, profiles and ceiling restarts. */
async function historyCommand(args: string[]) {
  const json = args.includes("--json");
  const { url, secret } = await boxTarget("history", args, true, json ? console.error : console.log);
  const runs = await fetchHistory({ url, secret });
  const max = intFlag(args, "runs", 1, 1000, 5);
  console.log(json ? JSON.stringify({ url, runs: runs.slice(0, max) }, null, 2) : formatHistory(runs, max));
}

/** `rustybuns triage`: your coding agent, started on what went wrong with the facts of this project (triage.ts). */
async function triageCommand(args: string[]) {
  let cfg: RustyBunsConfig | null | { error: string } = null;
  if (await Bun.file("rustybuns.config.ts").exists()) {
    try { cfg = await loadConfig(); } catch (err) { cfg = { error: (err as Error).message }; }
  }
  const env: Record<string, string | undefined> = { ...readDevVars(), ...process.env };
  const context = await rustybunsContext({ cwd: process.cwd(), version: VERSION, cfg, stage: alchemyStage(args), env });
  const playbook = readFileSync(new URL("./triage/PLAYBOOK.md", import.meta.url), "utf8");
  process.exitCode = await triage({
    product: "RustyBuns", command: "rustybuns triage", dir: join(process.cwd(), ".rustybuns", "triage"), context, playbook,
    argv: args.filter((a, i) => !(a === "--stage" || a.startsWith("--stage=") || args[i - 1] === "--stage")),
  });
}

/** `rustybuns containers [list|build|run|smoke]`: the config's container bindings as a workflow (containers.ts). */
async function containersCommand(args: string[]) {
  const [sub = "list", ...more] = args;
  const cfg = await loadConfig(), all = containerBindings(cfg);
  const { env, file, rest: r1 } = envFlags(more);
  const { prodLike, rest } = prodLikeFlag(r1);
  const verbose = rest.includes("--verbose"), shell = rest.includes("--shell");
  const names = rest.filter((a) => !a.startsWith("--"));
  const why = all.length ? bindingsWhy(all.length) : "";
  if (sub === "list") {
    const led = readLedger();
    console.log(listText(all, led, (b) => contextHash(b.context)));
    return;
  }
  if (!["build", "run", "smoke"].includes(sub)) throw new UsageError({ message: CONTAINERS_USAGE });
  const bs = pick(all, names);
  if (!bs.length) throw new UsageError({ message: "no container bindings in rustybuns.config.ts" });
  needDocker(why || "This command builds images.");
  if (sub === "build") {
    const rows = [];
    for (const b of bs) rows.push({ name: b.name, ...(await buildOne(cfg.name, b, { verbose })) });
    console.log(sizeTable(rows));
  } else if (sub === "run") {
    if (bs.length !== 1 || names.length !== 1) throw new UsageError({ message: "containers run takes exactly one BINDING" });
    // under runScoped: a Ctrl-C or SIGTERM removes the container instead of leaving it running
    await runScoped(runOne(cfg.name, bs[0]!, { env, file, shell, verbose, prodLike }));
  } else {
    const bad = await runScoped(Effect.gen(function* () {
      let n = 0;
      for (const b of bs) {
        const r = yield* smokeOne(cfg.name, b, { env, file, verbose, prodLike });
        console.log(`${r.ok ? "✅" : "❌"} ${b.name}  ${r.note}`);
        if (!r.ok) n++;
      }
      return n;
    }));
    if (bad) process.exitCode = 1;
  }
}

/** `rustybuns test`: journey tests on the local emulators, or a throwaway stage made and destroyed around them (test-run.ts). */
async function testCommand(args: string[]) {
  const flags = testFlags(args);
  const self = [process.execPath, fileURLToPath(import.meta.url)];
  // Ctrl-C reaches the children too; this process stays up so the stage (or dev) is torn down first.
  const onInt = () => console.error("\nstopping: tearing down what this run made first");
  process.on("SIGINT", onInt);
  try {
    process.exitCode = await runTests(flags, {
      log: (l) => console.log(l),
      cli: (a) => Bun.spawn([...self, ...a], { stdio: ["inherit", "inherit", "inherit"] }).exited,
      start: (a) => {
        const p = Bun.spawn([...self, ...a], { stdio: ["ignore", "pipe", "pipe"] });
        let out = "";
        const read = async (s: ReadableStream<Uint8Array>) => { const dec = new TextDecoder(); for await (const c of s) out += dec.decode(c, { stream: true }); };
        void read(p.stdout); void read(p.stderr);
        return {
          exited: p.exited,
          output: () => out,
          stop: async () => {
            if (p.exitCode !== null) return;
            p.kill("SIGTERM");
            if (await Promise.race([p.exited.then(() => true), Bun.sleep(15_000).then(() => false)])) return;
            p.kill("SIGKILL");
            await p.exited;
          },
        };
      },
      bunTest: (filters, env) => Bun.spawn([process.execPath, "test", ...filters], { stdio: ["inherit", "inherit", "inherit"], env: { ...process.env, ...env } }).exited,
      stageUrl: (stage) => {
        const cfg = loadedFor;
        if (!cfg) return null;
        return (edgeOn(cfg) && cfg.worker ? stateUrl(process.cwd(), cfg, stage, "Worker") : null) ?? boxUrl(process.cwd(), cfg, stage);
      },
      priced: async (stage, yes) => {
        const cfg = loadedFor = await loadConfig(stage);
        if (!cfg.worker && !cfg.targets.box) return "desktop-only app: no edge or box stack to put on a stage";
        const real = realReasons(cfg, stage);
        if (real.length) return `stage ${stage} is REAL (${real.join("; ")}), and a test stage is destroyed afterwards. Pick another --stage=NAME.`;
        checkSpend(cfg);
        console.log(`a throwaway stage creates real resources for the length of the run:\n${costReport(cfg)}\n`);
        if (yes) return null;
        if (!process.stdin.isTTY || !process.stdout.isTTY) return "no terminal to ask: pass --yes to deploy the throwaway stage";
        const { createInterface } = await import("node:readline/promises");
        const rl = createInterface({ input: process.stdin, output: process.stdout });
        try {
          const a = await rl.question(`deploy stage ${stage}, test it, then destroy it? [y/N] `);
          return /^y(es)?$/i.test(a.trim()) ? null : "not deployed (answered no)";
        } finally { rl.close(); }
      },
    });
  } finally { process.off("SIGINT", onInt); }
}
let loadedFor: RustyBunsConfig | null = null;

const COMMANDS = ["test", "init", "copy-site", "pages-functions", "jekyll", "generate", "adopt", "deploy", "destroy", "plan", "drift", "login", "dev", "prof", "mem", "history", "triage", "skill", "add", "run", "boundary", "infra", "build", "containers", "smoke", "eject", "version", "report-deploy"];
const isVersion = cmd === "--version" || cmd === "-v" || cmd === "version";
if (!isVersion && !checkDisabled()) {
  const advice = await checkVersion(VERSION);
  if (advice) console.error(`${advice}\n`);
}

try {
  switch (cmd) {
    case "init": await init(); break;   // --spa forces the desktop-only path
    case "copy-site": {
      const [from, to] = rest;
      if (!from || !to) throw new UsageError({ message: "usage: rustybuns copy-site <from> <to>" });
      copySite(from, to); break;
    }
    case "pages-functions": {
      // [functions dir], then the static output that may hold _routes.json (the config's worker.assets)
      const cfg = existsSync("rustybuns.config.ts") ? await loadConfig().catch(() => null) : null;
      const n = writePagesWorker(rest[0] ?? "functions", cfg?.worker?.assets);
      console.log(`pages-functions: ${n.routes} routes, ${n.middleware} middleware -> ${PAGES_ENTRY}`); break;
    }
    case "jekyll": jekyll(rest); break;
    case "generate": await generate({ adopt: false }); break;
    case "adopt": await generate({ adopt: true }); break;
    case "deploy": await alchemy("deploy", rest); break;
    case "report-deploy": {
      // After a plain `wrangler deploy`: `rustybuns report-deploy --app <eqosys app id> [--stage production] [--version v]`.
      const flag = (n: string) => { const i = rest.indexOf(`--${n}`); return i >= 0 ? rest[i + 1] : undefined; };
      const app = flag("app");
      if (!app) throw new UsageError({ message: "report-deploy needs --app <the app's id in eqosys's APPS>" });
      const r = { app, stage: flag("stage") ?? "production", version: flag("version") ?? await versionHere(), at: Date.now() };
      logDeploy(r);
      console.log(await reportDeploy(r));
      break;
    }
    case "destroy": await alchemy("destroy", rest); break;
    case "plan": await alchemy("plan", rest); break;
    case "drift": await alchemy("drift", rest); break;
    case "state": await stateCommand(rest); break;
    case "tools": toolsCommand(rest); break;
    case "login": {
      // Connect a provider account to an Alchemy profile (~/.alchemy, shared by every app).
      const [name, ...flags] = rest;
      const provider = PROVIDERS[(name ?? "").toLowerCase()];
      if (!provider) throw new Error(`usage: rustybuns login ${Object.keys(PROVIDERS).join("|")} [--profile <name>]`);
      const code = await runAlchemy(["profile", "edit", "--add", provider, ...flags]);
      if (code !== 0) process.exit(code);
      break;
    }
    case "dev": await alchemy("dev", rest); break;
    case "prof": await prof(rest); break;
    case "mem": await memCommand(rest); break;
    case "history": await historyCommand(rest); break;
    case "triage": await triageCommand(rest); break;
    case "skill": {
      if (rest[0] === "mcp") {
        let m;
        try { m = await mcpSkillCommand(rest.slice(1)); } catch (e) { throw new UsageError({ message: e instanceof Error ? e.message : String(e) }); }
        if (!m.path) { console.log(m.text); break; }
        console.log(`${m.changed ? "wrote" : "up to date:"} ${m.path}: ${m.tools} tools, ~${m.descriptionTokens} tokens in every context, ~${m.bodyTokens} when opened`);
        break;
      }
      let r;
      try { r = skillCommand(rest); } catch (e) { throw new UsageError({ message: e instanceof Error ? e.message : String(e) }); }
      console.log(r.path ? `${r.changed ? "wrote" : "up to date:"} ${r.path}` : r.text);
      break;
    }
    case "add": {
      if (rest[0] === "deploy") { await addDeploy(rest.includes("--dry-run")); break; }
      if (rest[0] !== "desktop") throw new Error("usage: rustybuns add desktop [--entry <file>#<Component>] | add deploy [--dry-run]");
      await addDesktop(rest.slice(1)); break;
    }
    case "run": {
      if (rest[0] !== "desktop") throw new Error("usage: rustybuns run desktop [--watch] [--agent] [--sandbox]");
      // --agent: no window; the host prints its open URL once, and under --watch the same token and port
      // outlive every rebuild, so an agent's browser signs in once and its page reloads itself.
      if (rest.includes("--agent")) process.env["RB_NO_BROWSER"] = "1";
      const { on: sandbox, args: hostArgs } = wantsSandbox(rest.slice(1).filter((a) => a !== "--watch" && a !== "--agent"));
      if (rest.includes("--watch")) {
        const cfg = await loadConfig();
        await watchDesktop(cfg, () => buildDesktop(cfg, { noCompile: true }), hostArgs, sandbox);
      }
      if (!(await Bun.file(".rustybuns/dev/desktop.js").exists())) await buildDesktop(await loadConfig(), { noCompile: true });
      const p = Bun.spawn(hostCommand(".rustybuns/dev/desktop.js", hostArgs, { sandbox }), { stdio: ["inherit", "inherit", "inherit"], env: hostEnv(process.env) });
      process.exit(await p.exited);
    }
    case "infra": {
      // The stack as a graph, from the config alone: no login, no build. codeSplitter draws it.
      const stage = alchemyStage(rest.filter((a) => a !== "--json")), g = infraGraph(await loadConfig(stage), stage);
      console.log(rest.includes("--json") ? "INFRA " + JSON.stringify(g) : infraText(g)); break;
    }
    case "boundary": { const { modules, excluded } = await boundary(); console.log(report(modules, excluded)); break; }
    case "build": {
      const [what, ...flags] = rest;
      const t = flags.indexOf("--target");
      if (what === "steam") {
        const v = (k: string) => { const i = flags.indexOf(k); return i >= 0 ? flags[i + 1] : undefined; };
        const r = await buildSteam(await loadConfig(), {
          targets: v("--target")?.split(",") as SteamOs[] | undefined, live: v("--live"), version: v("--version"), vdfOnly: flags.includes("--vdf-only"),
        });
        for (const os of r.depots) console.log(`depot ${r.ids[os]} ${os}: ${r.out}/depots/${os}${r.launches[os] ? ` (launch ${r.launches[os]})` : ""}`);
        console.log(`built ${r.out}/app_build.vdf`);
        break;
      }
      if (what === "box") { console.log(`built ${await buildBox(await loadConfig(), { target: t >= 0 ? flags[t + 1] : undefined })}`); break; }
      if (what !== "desktop") throw new Error("usage: rustybuns build desktop [--dev] [--check] [--checker bun|tsc-rs|tsc] [--target darwin-arm64] [--outfile dist/app-darwin-arm64] [--sign] [--notarize <profile>] | build box [--target linux-x64] | build steam [--target windows-x64,darwin-arm64,linux-x64] [--live beta] [--version 1.2.0] [--vdf-only]");
      const { on: check, checker } = checkFlags(flags, false);
      const o = flags.indexOf("--outfile");
      const out = await buildDesktop(await loadConfig(), { target: t >= 0 ? flags[t + 1] : undefined, outfile: o >= 0 ? flags[o + 1] : undefined, noCompile: flags.includes("--dev"), check: check ? checker : undefined, profile: true });
      console.log(`built ${out}`);
      const n = flags.indexOf("--notarize");
      if (flags.includes("--sign") || n >= 0) {
        const cfg = await loadConfig();
        const zips = await signDarwin(out.split("\n"), { identifier: process.env.RB_SIGN_ID ?? `dev.rustybuns.${cfg.name}`, notarize: n >= 0 ? flags[n + 1] : undefined });
        if (zips.length) console.log(`notarized ${zips.join(", ")}`);
      }
      break;
    }
    case "containers": await containersCommand(rest); break;
    case "test": await testCommand(rest); break;
    case "smoke": {
      // Does this app run on Rusty Buns? A throwaway copy, installed, initialised, built and booted on the local twins.
      const dir = rest.find((a) => !a.startsWith("--")) ?? ".";
      const r = await smoke(dir, { keep: rest.includes("--keep"), edgeLike: rest.includes("--edge-like"), version: VERSION, cli: fileURLToPath(import.meta.url), log: (l) => console.log(`  ${l}`) });
      console.log(r.stage === "works" ? `works: GET / answered ${r.status} in ${r.mode} mode (${(r.ms / 1000).toFixed(1)}s)` : `stopped at ${r.stage}${r.mode ? ` (${r.mode} mode)` : ""}:\n${r.error}`);
      if (r.kept) console.log(`kept: ${r.kept}`);
      if (r.stage !== "works") process.exitCode = 1;
      break;
    }
    case "eject": {
      await generate({ adopt: false });
      await $`cp .rustybuns/alchemy.run.ts ./alchemy.run.ts`;
      console.log("copied alchemy.run.ts to project root. Delete rustybuns.config.ts when ready; you own the stack now.");
      break;
    }
    case "--version": case "-v": case "version": {
      console.log(VERSION);
      // Always checks, even in CI: asking for the version is asking whether it is a good one.
      const advice = await checkVersion(VERSION, { force: true });
      if (advice) console.log(advice);
      break;
    }
    default:
      if (cmd && cmd !== "help" && cmd !== "--help" && cmd !== "-h") {
        const near = closest(cmd, COMMANDS);
        throw new UsageError({ message: `unknown command ${JSON.stringify(cmd)}${near ? `; did you mean \`rustybuns ${near}\`?` : ""} (\`rustybuns help\` lists them)` });
      }
      console.log(`rustybuns ${VERSION}
Box and ship the web app you already have. A dev dependency, never in prod.

  init [--spa] [--force]     read package.json / vite.config / tsconfig / wrangler.*,
                             write rustybuns.config.ts + .rustybuns/alchemy.run.ts + wrangler.jsonc
                             (no wrangler, or --spa: desktop-only config + desktop/host.ts)
                             refuses to overwrite an existing config unless --force
                             a static site (index.html, Jekyll, Hugo, MkDocs) with no app:
                             its build output, on the desktop and as static files on Workers
  copy-site <from> <to>      a hand-written site's files into <to>, leaving out dotfiles and
                             Rusty Buns' own (the build init writes for plain HTML)
  pages-functions [dir]      a Pages functions/ folder (or [dir]) as a Worker: writes .rustybuns/pages/,
                             a route per file and the _middleware chain (the build init writes for Pages)
  jekyll <args>              jekyll <args> on Ruby 3+ (bundle exec with a Gemfile), else in a
                             ruby:3.3 Docker container (the build init writes for Jekyll)
  init --port-vite           Create React App / Vue CLI: port to Vite first, then init;
                             custom webpack: list what to port
  add desktop [--entry F#C]  scaffold packages/desktop (index.html, main.tsx, world.ts) and
                             vite.desktop.config.ts; keeps files that already exist
  add deploy [--dry-run]     install the pinned alchemy + effect set (and pnpm/npm overrides)
  boundary                   classify src/: client / action / server / leak, regenerate stubs + proxies
  generate                   regenerate .rustybuns/ from the config (safe to re-run)
  adopt [--force]            accept the generated wrangler.jsonc over a hand-written one
                             (refuses if that would drop bindings/triggers/routes it cannot represent)

  build desktop [--dev]      --dev: vite build + bundle the host, no compile  ->  run desktop
             [--target T]    T = darwin-arm64 | darwin-x64 | linux-x64 | linux-arm64 | windows-x64 | windows-arm64
                             (default: targets in the config; "all" cross-compiles TS-only builds)
             [--check]       type check the app (its tsconfig) before the vite build
             [--sign]        macOS: sign the darwin binaries with your keychain's Developer ID
                             (RB_SIGN_IDENTITY picks one), so Gatekeeper doesn't block them
             [--notarize P]  sign, then notarize a .zip of each with Apple, using the profile
                             from \`xcrun notarytool store-credentials P\`
  run desktop                start the dev host (bun .rustybuns/dev/desktop.js)
            [--watch]        rebuild (--dev) on save and restart the host; a failed build
                             keeps the old one up, and the window reloads itself
            [--agent]        open no window (RB_NO_BROWSER): print the open URL once, for an agent's browser
            [--sandbox]      jail it (macOS Seatbelt, Linux bwrap), kept out of ~/.ssh, ~/.aws, gh,
                             wrangler, keychains and the project's .env (or RB_SANDBOX=1).
                             Always: no .env load, no auto-install, no credential env vars
  build box [--target T]     the same host for the box: Hetzner gets a linux binary + node
                             launcher in .rustybuns/box/, Railway a Bun bundle + Dockerfile
                             in .rustybuns/railway/ (plan and deploy run this for you)
  build steam [--target T,..] targets.steam: the desktop host in an Electron window with
            [--live beta]    steamworks.js, one SteamPipe depot per OS in dist/steam/depots/
            [--vdf-only]     and dist/steam/app_build.vdf (--live sets that branch live;
                             --vdf-only rewrites the vdf over depots already there)

  containers [list]          the config's container bindings, and whether each image is built or stale
  containers build [B…]      build for linux/amd64 with a progress line per image, then a size table
  containers run B           build if stale, start on a free port, stream logs until Ctrl-C (--prod-like: behind the egress gate, no other way out)
                             (--shell for sh in the image; --env NAME=VALUE, --env-file path)
  containers smoke [B…]      boot each image headless, check it answers; exit 1 if one doesn't

  state export [file]        this app's Alchemy state (every stage, or --stage s) as one file, from
                             the store the config names, secrets in plain text (0600). Default
                             file: .alchemy/state-export-<app>[-<stage>].json
  state import [file]        that file into the store the config names, refusing a stage that
                             store already holds anything in. Export with state: "shared",
                             switch the config to state: "postgres", import: state moves across

  infra [--stage s] [--json] the stack as a graph, from the config alone: the Worker and each
                             binding, [KEPT] where protect: true leaves it through destroy
  login <provider>           connect cloudflare, hetzner or railway to your Alchemy profile
                             (~/.alchemy: browser login or a pasted token; every app shares it)
  plan                       alchemy plan: shows what would be created, creates nothing
                             (targets.edge -> Cloudflare, targets.box -> Hetzner or Railway, or both)
                             Cloudflare: wrangler's login, asked for only the scopes the bindings
                             need, when wrangler is installed; the Alchemy profile otherwise
                             type checks the generated stack first (--no-check skips)
       [--offline]           no login, no state, no Alchemy: builds (empty HOME) and type checks,
                             then lists every resource as a create, as on an empty account. For
                             trying someone else's repo; it doesn't count as a plan for deploy
       [--usage <file|url>]  also a monthly estimate from a host's counted usage: a desktop's
                             <data>/usage.json or a box's URL (its /__rb/usage), per cron tick,
                             request and queue message, flagging crons that keep a DO awake 24/7
       [--requests-per-day <n>]  the traffic to price requests at (default: the rate it saw)
  deploy [--yes]             alchemy deploy; refuses unless plan ran for this exact config
         [--force]           a live site (targets.edge.adopt) also refuses a HEAD behind
                             origin/main, or state left under the app's old name, unless --force
         [--allow-delete]    and any deploy refuses to delete (or rename, which replaces) a D1,
                             R2, KV, queue, container, volume or Durable Object class unless
                             --allow-delete
         [--fresh]           plan, deploy and destroy start and end with "mode: FRESH" (every
                             resource new, named by Alchemy, none already on the account touched)
                             or "mode: ADOPT" (targets.edge.adopt: lists the real names it takes
                             over). --fresh forces FRESH whatever the config says
         [--ephemeral]       same as --fresh, and refuses a REAL stage (prod/production/live/main,
                             ADOPT, or protect: true): the codeSplitter Ship panel's Ephemeral
         [--real]            same as --adopt-existing: yes, this REAL environment may be taken over
                             or destroyed with its data (the Ship panel's Real). Every plan, deploy
                             and destroy opens with "environment: EPHEMERAL" or "REAL", then
                             what protect: true keeps and what a destroy removes
         [--adopt-existing]  ADOPT mode asks "are you sure?" (y/N) before a first deploy to a stage
                             and before any destroy; this answers yes, for scripts (with no
                             terminal and no flag it is refused): it may take over or delete real resources
                             plan and deploy list the stack's billable resources first, and
                             refuse a large Hetzner server without box.allowLargeServer (COSTS.md)
  destroy                    alchemy destroy: removes everything the stack created
                             (--stage <name> passes through to all three)
  test [FILTER…]             journey tests (paths with "journey", or FILTER) against \`dev\` on the
                             local emulators: free, nothing on any account. Tests read RUSTYBUNS_TEST_URL
       [--stage[=NAME]]      against a throwaway stage (test_$USER) instead: priced and asked first
                             (--yes in a script), destroyed afterwards even when a test fails (--keep not)
       [--url URL]           against an app that already runs
  dev                        alchemy dev: workerd + local simulators for the edge column
                             plan, deploy and dev build the Worker without the deploy's logins;
         [--sandbox]         with an empty HOME too, package caches kept (or RB_SANDBOX=1)
  prof [--seconds N]         sample the deployed box's CPU for N seconds (default 10, at most 60),
       [--url U] [--json]    save a .cpuprofile in .rustybuns/prof/ (a flame graph in DevTools or
                             speedscope) and print its hottest functions (--json: as JSON);
                             needs a RB_PROF_SECRET secret binding (boxOnly: true)
  prof --edge [--heap]      the live Worker's CPU (or allocations) for N seconds (at most 50), through
       [--worker W] [--version V]  Cloudflare's profiler and the cf CLI: a .pprof in .rustybuns/prof/;
       [--namespace-id N --actor-id A]  one Durable Object. Send the Worker traffic while it runs
  mem [--url U] [--json]     the deployed box's memory: RSS, heap, peak and the MB/h slope
  history [--runs N] [--json]
                             the box's runs, one per boot or deploy, newest first: memory slope,
                             profiles and ceiling restarts side by side (needs RB_PROF_SECRET)
  triage [--agent claude|codex] [--model M] [--print]
                             something wrong? start your coding agent on it, with this project's
                             facts (versions, config, the box and its memory) in .rustybuns/triage/
                             and a playbook: it asks what went wrong, digs in, and drafts the issue
  skill [add] [--dir D]      the agent skill for building with Rusty Buns: print it, or add it to
                             D/rustybuns/SKILL.md (default .claude/skills; .agents/skills for Codex)
  skill mcp <url | -- cmd>   an MCP server as a skill: its instructions and tools in D/mcp-<name>/SKILL.md,
                             ~20-40 tokens in context until opened (--header "K: V", --name, --dir, --print)
  --checker bun|tsc-rs|tsc   pick the type checker (default: bun check on Bun >= 1.4.3 or its canary, else
                             tsc-rs, else tsc; tsc-rs first when tsconfig has the Effect plugin)
                             build desktop, plan and deploy print a per-step timing table and
                             save it to .rustybuns/profile/, with deltas against the last run
  eject                      copy alchemy.run.ts to the root; you own the stack from then on
  version                    print the version, and whether it is a known-bad release or out of date
                             (every command checks once a day and warns on a known-bad release)
  report-deploy --app <id>   tell eqosys's Ship door a deploy went out (deploy does it itself);
                             [--stage s] (production) [--version v] (package.json + commit)

  Env:  RB_NO_BROWSER=1      do not open a browser; print the token URL instead
        RB_BUN=<path>        a Bun with \`bun check\` to type check with (e.g. a canary)
        RUSTYBUNS_NO_UPDATE_CHECK=1  skip the daily version check (CI skips it too)
        RUSTYBUNS_STOP_GRACE_MS=<ms>  how long a stopped plan/deploy waits for Alchemy to exit (default 10000)
        RB_DEPLOY_REPORT_KEY=<key>   eqosys's DEPLOY_REPORT_KEY: deploy reports what went out (RB_EQOSYS_URL elsewhere)
  Docs: README.md · GETTING_STARTED.md`);
  }
} catch (e) {
  const { text, code } = renderError(e);
  console.error(text);
  if (code !== 2 && (process.stderr.isTTY || process.env.RB_TRIAGE_PROMPT)) console.error(triagePrompt(text, { argv: process.argv.slice(2), version: VERSION }));
  process.exit(code);
}
