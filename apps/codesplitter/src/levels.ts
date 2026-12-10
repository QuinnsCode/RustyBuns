// Layout: the levels: import, browse, fork
// Levels: famous open-source repos, imported into Artifacts as shallow,
// read-only digs. Browse any of them; fork one into your own excavation to
// edit it. Ordered roughly by how deep the dig goes: small, well-loved
// libraries, then Cloudflare's own open source, then the stack this app is
// built on (rwsdk, Effect, React, Alchemy, Bun), ending in the biggest digs.

import { listDir, readText } from "./archive.ts";
import { seeGit } from "./mirror.ts";
import { chunkRepo, importChunks } from "./chunks.ts";
import { code, fail, json, NAME, type ArtifactsRepo, type DigMessage, type Env, readBody, unread } from "./env.ts";
import { githubHead, githubTarball, githubToken, importRepo, submodules } from "./github.ts";
import { tooBigToImport, whenFree } from "./tarball.ts";
import { digPart, Later, planSwarm, progress } from "./swarm.ts";
import { repoRow } from "./repos.ts";

export interface Level { n: number; slug: string; title: string; repo: string; branch: string; blurb: string }

export const LEVELS: Level[] = [
  { n: 1, slug: "mitt", title: "mitt", repo: "developit/mitt", branch: "main", blurb: "A whole event emitter in about 200 bytes. A warm-up." },
  { n: 2, slug: "clsx", title: "clsx", repo: "lukeed/clsx", branch: "master", blurb: "Class names, joined. Tiny and everywhere." },
  { n: 3, slug: "ky", title: "Ky", repo: "sindresorhus/ky", branch: "main", blurb: "fetch, with the sharp edges filed off." },
  { n: 4, slug: "zustand", title: "Zustand", repo: "pmndrs/zustand", branch: "main", blurb: "React state in a hook, and not much else." },
  { n: 5, slug: "hono", title: "Hono", repo: "honojs/hono", branch: "main", blurb: "A web framework that runs on every edge." },
  { n: 6, slug: "express", title: "Express", repo: "expressjs/express", branch: "master", blurb: "The Node web framework, the original." },
  { n: 7, slug: "preact", title: "Preact", repo: "preactjs/preact", branch: "main", blurb: "React's API in 3 KB." },
  { n: 8, slug: "actors", title: "Actors", repo: "cloudflare/actors", branch: "main", blurb: "Durable Objects, with less ceremony." },
  { n: 9, slug: "containers", title: "Containers", repo: "cloudflare/containers", branch: "main", blurb: "A container behind a Durable Object." },
  { n: 10, slug: "workers-oauth-provider", title: "Workers OAuth Provider", repo: "cloudflare/workers-oauth-provider", branch: "main", blurb: "A whole OAuth 2.1 server in one Worker." },
  { n: 11, slug: "partykit", title: "PartyKit", repo: "cloudflare/partykit", branch: "main", blurb: "Realtime rooms on Durable Objects." },
  { n: 12, slug: "capnweb", title: "Cap'n Web", repo: "cloudflare/capnweb", branch: "main", blurb: "Object-capability RPC over HTTP and WebSockets." },
  { n: 13, slug: "workers-rs", title: "workers-rs", repo: "cloudflare/workers-rs", branch: "main", blurb: "Workers in Rust, by way of Wasm." },
  { n: 14, slug: "chanfana", title: "chanfana", repo: "cloudflare/chanfana", branch: "main", blurb: "OpenAPI schemas from your Hono routes." },
  { n: 15, slug: "sandbox-sdk", title: "Sandbox SDK", repo: "cloudflare/sandbox-sdk", branch: "main", blurb: "Run untrusted code in a container. Our Cut runs on it." },
  { n: 16, slug: "pingora", title: "Pingora", repo: "cloudflare/pingora", branch: "main", blurb: "The Rust proxy that replaced nginx at Cloudflare." },
  { n: 17, slug: "agents", title: "Agents", repo: "cloudflare/agents", branch: "main", blurb: "AI agents that live in Durable Objects." },
  { n: 18, slug: "workerd", title: "workerd", repo: "cloudflare/workerd", branch: "main", blurb: "The runtime under every Worker, this one included." },
  { n: 19, slug: "rwsdk", title: "RedwoodSDK", repo: "redwoodjs/sdk", branch: "main", blurb: "Server-first React, born on Workers." },
  { n: 20, slug: "effect", title: "Effect", repo: "Effect-TS/effect-smol", branch: "main", blurb: "Effect v4, the one this app runs on." },
  { n: 21, slug: "react", title: "React", repo: "react/react", branch: "main", blurb: "The library for web and native UIs." },
  { n: 22, slug: "alchemy", title: "Alchemy", repo: "alchemy-run/alchemy", branch: "main", blurb: "Infrastructure as Effects. It deploys this site." },
  { n: 23, slug: "bun", title: "Bun", repo: "oven-sh/bun", branch: "main", blurb: "The runtime, bundler and test runner. The boss level." },
];

const artifactName = (slug: string) => `level-${slug}`;

/** Each level with where its import stands. Importing ones are re-checked. */
async function states(env: Env) {
  const { results } = await env.DB.prepare("SELECT * FROM levels").all();
  const rows = new Map<string, any>(results.map((r: any) => [r.slug, r]));
  return Promise.all(LEVELS.map(async (l) => {
    const row = rows.get(l.slug);
    if (row?.status === "importing" && !row.store && env.ARTIFACTS) {
      try {
        const handle = await env.ARTIFACTS.get(artifactName(l.slug));
        const [tip] = await handle.log({ ref: l.branch, limit: 1 });
        await env.DB.prepare("UPDATE levels SET status = 'ready', commit_hash = ?, error = NULL WHERE slug = ?").bind(tip?.hash ?? null, l.slug).run();
        Object.assign(row, { status: "ready", commit_hash: tip?.hash ?? null, error: null });
      } catch (e) {
        if (code(e) !== "IMPORT_IN_PROGRESS") {
          await env.DB.prepare("UPDATE levels SET status = 'failed', error = ? WHERE slug = ?").bind(String((e as Error).message ?? e), l.slug).run();
          Object.assign(row, { status: "failed", error: String((e as Error).message ?? e) });
        }
      }
    }
    const digging = row?.status === "importing" || row?.status === "assembling";
    return { ...l, status: digging ? "importing" : row?.status ?? "buried", error: row?.error ?? null, commit: row?.commit_hash ?? null, store: row?.store === "r2" ? "r2" : "artifacts",
      ...(digging && row.store === "r2" && row.parts ? { progress: await progress(env, l.slug, row.commit_hash, row.parts) } : {}) };
  }));
}

/** Was this import refused for size, by Artifacts' import, its repo limit, or our own tarball push? */
const tooBig = (e: unknown) => tooBigToImport(e) || /size limit|too big to push/i.test(String((e as Error)?.message ?? e));

/**
 * A ready level's repo: its Artifact, or, for one too big for Artifacts, its
 * chunks in R2 (`r2`). Null until it's dug up.
 */
export async function levelSource(env: Env, slug: string): Promise<{ handle: ArtifactsRepo; ref: string; commit: string | null; r2: boolean } | null> {
  const level = LEVELS.find((l) => l.slug === slug);
  if (!level) return null;
  const row = await env.DB.prepare("SELECT status, store, commit_hash, commit_message FROM levels WHERE slug = ?").bind(slug).first<{ status: string; store: string; commit_hash: string | null; commit_message: string | null }>();
  if (row?.status !== "ready") return null;
  if (row.store === "r2") {
    if (!env.LEVEL_CHUNKS || !row.commit_hash) return null;
    return { handle: chunkRepo(env, env.LEVEL_CHUNKS, slug, { sha: row.commit_hash, message: row.commit_message ?? "" }), ref: level.branch, commit: row.commit_hash, r2: true };
  }
  if (!env.ARTIFACTS) return null;
  return { handle: await env.ARTIFACTS.get(artifactName(slug)), ref: level.branch, commit: row.commit_hash ?? null, r2: false };
}

/** Keep the reason a dig failed, so the level says why (too big for Artifacts, say) instead of looking buried. */
async function failed(env: Env, slug: string, e: unknown) {
  const error = String((e as Error).message ?? e);
  await env.DB.prepare("INSERT INTO levels (slug, status, error, imported_at) VALUES (?, 'failed', ?, ?) ON CONFLICT(slug) DO UPDATE SET status = 'failed', error = excluded.error")
    .bind(slug, error, Date.now()).run();
  return error;
}

/**
 * Dig up `level`: into Artifacts (its import, or GitHub's tarball past the
 * import cap), else, too big for Artifacts at all, into R2: by the swarm when
 * there's a queue for it, else from the tarball in this one Worker. A retry
 * (`attempt` > 1) whose first try never finished, a big level that ran out of
 * time or memory pushing to git, goes straight to R2. `again` digs a level
 * already in Artifacts afresh: its old repo goes first (#368).
 */
async function dig(env: Env, level: Level, user: string | null, attempt: number, again = false) {
  const slug = level.slug, token = (await githubToken(env, user))?.token;
  if (attempt <= 1 || !env.LEVEL_CHUNKS) {
    try {
      const go = () => importRepo(env, { repo: level.repo, branch: level.branch, token },
        { name: artifactName(slug), opts: { readOnly: true, description: `${level.title} (${level.repo}), a codeSplitter level` } });
      // A deleted repo frees its name a few seconds later, so wait for it.
      if (again && attempt <= 1) { await env.ARTIFACTS!.delete?.(artifactName(slug)).catch(() => false); await whenFree(go); }
      else await go();
    } catch (e) {
      if (!(tooBig(e) && env.LEVEL_CHUNKS) && code(e) !== "ALREADY_EXISTS") throw e;
      if (code(e) === "ALREADY_EXISTS") return importing(env, slug);
      return chunked(env, level, user, token);
    }
    return importing(env, slug);
  }
  return chunked(env, level, user, token);
}

/** In Artifacts, or on its way: states() opens it once its log answers. */
async function importing(env: Env, slug: string) {
  await env.DB.prepare("INSERT INTO levels (slug, status, imported_at) VALUES (?, 'importing', ?) ON CONFLICT(slug) DO UPDATE SET status = 'importing', store = NULL, error = NULL, parts = NULL")
    .bind(slug, Date.now()).run();
  return { slug, status: "importing" };
}

/** Too big for Artifacts: into R2 as chunks, read-only. */
async function chunked(env: Env, level: Level, user: string | null, token?: string) {
  const slug = level.slug, bucket = env.LEVEL_CHUNKS!, head = await githubHead(level.repo, level.branch, token);
  if (env.LEVEL_DIGS) {
    const parts = await planSwarm(env as Env & { LEVEL_DIGS: NonNullable<Env["LEVEL_DIGS"]> }, bucket, { slug, repo: level.repo, sha: head.sha, message: head.message, user, token });
    if (parts !== null) return { slug, status: "importing", store: "r2", parts };
  }
  const kept = await importChunks(env, bucket, { slug, sha: head.sha, repo: level.repo, tarball: () => githubTarball(level.repo, head.sha, token), submodules: () => submodules(level.repo, head.sha, token) });
  await env.DB.prepare("INSERT INTO levels (slug, status, store, commit_hash, commit_message, imported_at) VALUES (?, 'ready', 'r2', ?, ?, ?) ON CONFLICT(slug) DO UPDATE SET status = 'ready', store = 'r2', error = NULL, parts = NULL, commit_hash = excluded.commit_hash, commit_message = excluded.commit_message, imported_at = excluded.imported_at")
    .bind(slug, head.sha, head.message, Date.now()).run();
  return { slug, status: "ready", store: "r2", ...kept };
}

/** Tries a dig message gets (the consumer's maxRetries, plus the first). A Worker that dies mid-dig (out of time or memory) is redelivered by the queue itself. */
const TRIES = 4;

/** LEVEL_DIGS' consumer: a level's first step, or one part of a big level's swarm. */
export async function runDigs(batch: { messages: readonly { body: DigMessage; attempts: number; ack(): void; retry(o?: { delaySeconds?: number }): void }[] }, env: Env) {
  for (const m of batch.messages) {
    const level = LEVELS.find((l) => l.slug === m.body.dig);
    if (!level) { m.ack(); continue; }
    try {
      if (m.body.part) {
        if (env.LEVEL_CHUNKS) await digPart(env, env.LEVEL_CHUNKS, level.slug, level.repo, m.body.part);
      } else await dig(env, level, m.body.user, m.attempts, m.body.again);
      m.ack();
    } catch (e) {
      // Only GitHub turning us away for now is worth waiting out; anything else is the answer.
      if (e instanceof Later && m.attempts < TRIES) { m.retry({ delaySeconds: 60 }); continue; }
      await failed(env, level.slug, e);
      m.ack();
    }
  }
}

/** /api/levels... ; `user` is the caller's handle, `admin` whether they may import. */
export async function levelRoutes(req: Request, env: Env, p: string[], url: URL, user: string | null, admin: boolean): Promise<Response | null> {
  if (p[1] !== "levels") return null;
  if (!p[2]) return req.method === "GET" ? json(await states(env)) : null;
  const slug = p[2];
  const level = LEVELS.find((l) => l.slug === slug);
  if (!level) return fail("NoSuchLevel", "no such level");

  // POST /api/levels/:slug/import  (admins): a shallow, read-only copy of the default branch.
  // Again on a level already in Artifacts, it replaces that repo: a fresh dig, with a fresh HEAD.
  if (p[3] === "import" && req.method === "POST") {
    if (!admin) return fail("AdminsOnly", "only the site's admins import a level");
    if (!env.ARTIFACTS) return fail("NoArtifacts", "this server has no Artifacts to dig a level into");
    const was = await env.DB.prepare("SELECT status, store FROM levels WHERE slug = ?").bind(slug).first<{ status: string; store: string | null }>();
    const again = was?.status === "ready" && was.store !== "r2";
    // With a queue, the dig runs off it, so it carries on when the page that asked goes away.
    if (env.LEVEL_DIGS) {
      await env.DB.prepare("INSERT INTO levels (slug, status, store, imported_at) VALUES (?, 'importing', 'queued', ?) ON CONFLICT(slug) DO UPDATE SET status = 'importing', store = 'queued', error = NULL, parts = NULL")
        .bind(slug, Date.now()).run();
      await env.LEVEL_DIGS.send({ dig: slug, user, ...(again ? { again } : {}) });
      return json({ slug, status: "importing" }, 202);
    }
    try { return json(await dig(env, level, user, 1, again)); }
    catch (e) { return json({ error: await failed(env, slug, e) }, 502); }
  }

  const r = await levelSource(env, slug);
  if (!r) return fail("LevelNotDug", "this level hasn't been dug up yet");

  // GET /api/levels/:slug/tree?path=dir
  if (p[3] === "tree") {
    const listing = await listDir(env, r.handle, level.branch, url.searchParams.get("path") ?? "");
    if (!listing.entries) return fail("NoSuchFolder", "the level has no folder by that path");
    return json({ ...listing, commit: listing.commit && { hash: listing.commit.hash, message: listing.commit.message.split("\n")[0] } });
  }
  // GET /api/levels/:slug/file?path=  read-only; fork the level to edit it
  if (p[3] === "file") {
    const got = await readText(r.handle, level.branch, url.searchParams.get("path") ?? "");
    return "error" in got ? unread(got) : json(got);
  }
  // POST /api/levels/:slug/fork {name}  dig it up: your own fork, writable, with the level's history
  if (p[3] === "fork" && req.method === "POST") {
    if (!user) return fail("SignInFirst", "sign in to fork a level");
    if (r.r2) return fail("LevelTooBig", `${level.title} is too big for Artifacts, so there's nothing to fork here: browse it, play it, or clone ${level.repo} from GitHub`);
    const { name = slug } = await readBody<"name">(req);
    if (typeof name !== "string" || !NAME.test(name)) return fail("BadInput", "name: lowercase letters, digits and single dashes, up to 39");
    if (await repoRow(env, user, name, "1")) return fail("RepoExists", "you already have a repo with that name");
    const art = await r.handle.fork(`${user}--${name}`, { description: `${user}'s dig of ${level.title}`, defaultBranchOnly: true });
    const [tip] = await r.handle.log({ ref: level.branch, limit: 1 });
    await env.DB.prepare("INSERT INTO repos (owner, name, visibility, created_at, artifact, artifact_remote, branch, level, upstream, upstream_commit) VALUES (?, ?, 'public', ?, ?, ?, ?, ?, ?, ?)")
      .bind(user, name, Date.now(), art.name, art.remote, art.defaultBranch ?? level.branch, slug, `github:${level.repo}`, tip?.hash ?? null).run();
    // On the desktop its git takes pushes from the start: land them from here on (#788).
    await seeGit(env, user, name);
    return json({ owner: user, name }, 201);
  }
  return fail("NoSuchRoute", "no levels route there");
}

