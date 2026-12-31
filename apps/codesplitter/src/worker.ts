// Layout: routes, visibility, profiles, playlists, search
// codeSplitter: a code host where each file is a Durable Object and your profile
// is a playlist of code you like. Plain fetch handler: it runs as a Worker on
// Cloudflare and in-process under Bun on the desktop.

import { pipelineRoutes } from "./pipeline-routes.ts";
import { reviewOf, runQueuedReviews } from "./pipeline-hooks.ts";
import { parseJson } from "./util.ts";
import { artifactMoveRoutes } from "./artifact-move.ts";
import { featureRankRoutes } from "./feature-ranks.ts";
import { findRoutes } from "./finds.ts";
import { programRoutes } from "./programs.ts";
import { sshKeyRoutes } from "./ssh-keys.ts";
import { sshRemoteRoutes } from "./ssh-remote.ts";
import { chartRoutes, serveChart, sweepCharts } from "./charts.ts";
import { serveUnkernel } from "./unkernel.ts";
import { rankOf } from "./policy.ts";
import { FileCommitted, FileTexts, fromText, text } from "./lines.ts";
import { mainClosed, policyClosed, protectRoute } from "./protect.ts";
import {
  artifactsFor,
  ensureCrewRemote,
  docIn,
  fileLines,
  fileStub,
  handleFor,
  access as artifactAccess,
  listDir,
  materialize,
  pushCatalogue,
  learnGit,
  revokeSockets,
  CommitReply,
  toFile,
} from "./archive.ts";
import { repoRow, live, branchOf } from "./repos.ts";
import { handOut, recall } from "./share-tokens.ts";
import {
  code,
  fail,
  unread,
  copying,
  stillCopying,
  json,
  NAME,
  named,
  need,
  readBody,
  type DigMessage,
  type Env,
} from "./env.ts";
import { arr, bool, check, maybe, obj, oneOf, opt, raw, str, type Of } from "@rustybuns/util/guard";
import { readJson } from "@rustybuns/util/http";
import {
  accountsOn,
  actingAs,
  onBehalfOf,
  changesSession,
  forgetSession,
  identityRoutes,
  identify,
  isAdmin,
  isAgentHandle,
} from "./identity.ts";
import {
  privacyRoutes,
  scrubRoutes,
  sweepSessions,
} from "./privacy.ts";
import {
  feedRoutes,
  runQueuedDigests,
  type DigestMessage,
} from "./feed.ts";
import { sweepLineEvents } from "./line-events.ts";
import {
  levelRoutes,
  runDigs,
} from "./levels.ts";
import {
  evict,
  githubRoutes,
  githubToken,
  WRECK_OWNER,
} from "./github.ts";
import { gameRoutes } from "./game.ts";
import {
  createShare,
  listShares,
  shareRoutes,
} from "./shares.ts";
import {
  followers,
  followRoutes,
  listFollows,
} from "./follows.ts";
import { cityRoutes } from "./city.ts";
import {
  recentStamps,
  stampRoutes,
} from "./stamps.ts";
import { agentProfile } from "./actors.ts";
import {
  createCut,
  cutRoutes,
} from "./cuts.ts";
import {
  ancestors,
  branchRoutes,
  createOn,
  materializeOn,
  openBranch,
  runBranchLocked,
  pathPolicy,
} from "./branches.ts";
import {
  agentRoutes,
  runQueuedAgents,
  type AgentMessage,
} from "./agent-routes.ts";
import { editRoutes } from "./edit.ts";
import {
  depRoutes,
  scheduledDoctor,
} from "./deps.ts";
import {
  hearDue,
  listenRoute,
} from "./listen.ts";
import {
  scheduledWatch,
  watchRoutes,
} from "./watch.ts";
import {
  advanceAll,
  freshRoutes,
  startIfFull,
} from "./fresh.ts";
import {
  counted,
  drainJobs,
  jobRoutes,
  limit,
  limitRoutes,
  ruleFor,
  RULES,
  runJobs,
  sweepLimits,
  type JobMessage,
} from "./limits.ts";
import { tierById } from "./tiers.ts";
import { previewRoutes } from "./preview.ts";
import { tryRoutes } from "./try-out.ts";
import {
  deployOnCommit,
  deployRoutes,
} from "./deploy.ts";
import { clearOwn } from "./deploy-review.ts";
import { resealRoutes } from "./deploy-keys.ts";
import { repoFit } from "./fit.ts";
import { gitState } from "./git-state.ts";
import { commitGraph, GRAPH_MAX, sharedGraph } from "./graph.ts";

/** A share link's read token: a day unless asked, a week at most. */
const SHARE_DEFAULT_S = 86400, SHARE_MAX_S = 7 * 86400, SHARE_CREW_PRIVATE_S = 3600;
import { watchdogRoutes } from "./watchdog.ts";
import { drainRoutes } from "./drain.ts";
import { busiestFiles, fileHistory } from "./gitpath-data.ts";
import { joinHistory, upstreamBusiest, upstreamFileHistory, upstreamIsPublic, type UpstreamRepo } from "./gitpath-upstream.ts";
import { tagRoutes } from "./tags.ts";
import { pickRoute } from "./pick.ts";
import { commitNote, noteOn } from "./why.ts";
import { artifactsEvent, logPushes, pushedEvent } from "./push-events.ts";
import {
  deliverHooks,
  emit,
  hookRoutes,
  type HookMessage,
} from "./hooks.ts";
import {
  bearer,
  byToken,
  tokenRoutes,
} from "./tokens.ts";
import {
  audit,
  auditRoutes,
  viaToken,
  via,
} from "./audit.ts";
import {
  invitePage,
  inviteRoutes,
  pendingInvites,
  repoInviteRoutes,
} from "./invites.ts";
import { csProps, edge, type CSProps } from "./codemode.ts";
import { openapi } from "./openapi.ts";
import {
  bridgeCall,
  catalogue,
  mcp,
} from "./mcp.ts";
import {
  oauthRoutes,
  sweepOAuth,
  wellKnown,
} from "./oauth.ts";
import { REFERENCE } from "./api.ts";
import {
  checkRoutes,
  expireQueued,
  pollGithub,
  requeueStale,
  startChecks,
} from "./checks.ts";
import {
  desktopRuns,
  kickQueued,
} from "./ci-runner.ts";
import {
  ciTokenRoutes,
  ghCompatRoutes,
} from "./gh-compat.ts";
import {
  callers,
  insightRoutes,
  record,
  sweepTraffic,
  tallied,
  viaMcp,
} from "./insights.ts";
import { actionsRoutes } from "./actions-bill.ts";
import { scaleRoutes } from "./scale.ts";
import {
  embedDue,
  indexFile,
  restaleSearch,
  searchAll,
  searchRepo,
  searchRoutes,
} from "./search.ts";
import { pulseRoutes } from "./pulse.ts";
import { askUsage, forget, sweepConflicts } from "./usage.ts";
import { hasPage, pageRoutes, pagesHost } from "./page.ts";
import { playRead, playRoutes } from "./play.ts";
import { seenRoutes } from "./seen.ts";
import { settingsRoutes } from "./settings.ts";
import { officeHook, officeRoutes } from "./office.ts";
import { agentPromptResponse } from "./agent-prompt.ts";
import { installScript } from "./install.ts";
import {
  crossSite,
  edgeLimit,
  secured,
  turnstile,
  wantsTurnstile,
} from "./security.ts";
import { worktreeRoute } from "./worktrees.ts";
import { timed, withTiming } from "./timing.ts";
import { cleanAvatar, PARTS } from "@rustybuns/util/avatar";
import { beamRoutes, withdrawOpenBeams } from "./beam.ts";
import {
  kickMirror,
  landPushes,
  mirrorBranchRoute,
  mirrorRepoRoute,
  mirrorTagRoute,
  mirrorRoutes,
  mirrorsOn,
  hearPushes,
  pushClashes,
  pushHolds,
  refuseForcedPushes,
  seeGit,
  settlePush,
  syncDue,
  TRUTHS,
  turnRoute,
  upstreamRemote,
} from "./mirror.ts";
import { LLMS_TXT, ROBOTS_TXT } from "./discover.ts";
export { FileDurableObject } from "./file-do.ts";
// The CS binding of a code-mode program (codemode.ts): on the edge a stub of this class, under Bun nothing.
// oxlint-disable-next-line anti-slop/no-chained-type-assertions -- cloudflare:workers has no types in this app; only the class it uses is named
const cf = await import("cloudflare:workers").then((m) => m as unknown as { WorkerEntrypoint: new (ctx: unknown, env: unknown) => { env: unknown; ctx: { props: unknown } }; exports: Record<string, ((o: { props: unknown }) => object) | undefined> }, () => null);
export const CSBridge = cf && class extends cf.WorkerEntrypoint {
  call(name: string, json: string) { const p = csProps(this.ctx.props); return bridgeCall(p, name, json, bridgeDispatch(p, this.env as Env)); }
};
/** A program's tool calls, sent into the app as the MCP call they serve would send them: counted against that call's address (viaMcp), not uncounted. */
export function bridgeDispatch(p: CSProps, env: Env) {
  const outer = new Request(p.origin, { headers: p.ip ? { "cf-connecting-ip": p.ip } : {} });
  return (r: Request) => { viaMcp.set(r, outer); return app.fetch(r, env); };
}
if (cf) edge.stub = (props) => cf.exports.CSBridge?.({ props });
import { ClaimsReply, UPDATE_RETRY_S, UPDATING } from "./file-do.ts";
export { GameRoom } from "./game-do.ts";
export { RepoSearch } from "./search.ts";
export { UserSettings } from "./settings.ts";
export { AgentThread } from "./thread-do.ts";
export { OfficeFloor } from "./office.ts";
import { mentionRoutes } from "./mentions.ts";
export { AgentSandbox } from "./sandbox.ts";
export { DeployRunner } from "./deploy-runner.ts";
export { CiRunner } from "./ci-runner.ts";
export { EgressGate } from "./egress.ts";
// git over ssh:// (ssh-gate.ts): the gate's DO and the key lookup its sshd asks through ctx.exports.
export { KeyLookup, SshGate } from "./ssh-gate.ts";
import { sshConnect, type Socket } from "./ssh-gate.ts";

async function access(env: Env, owner: string, repo: string, user: string | null) {
  // A visitor's dig that has expired is gone, swept or not.
  const r = await repoRow(env, owner, repo, "visibility", { liveAt: Date.now() });
  if (!r) return { read: false, write: false, exists: false };
  const collab = user ? await env.DB.prepare("SELECT 1 FROM collaborators WHERE owner = ? AND repo = ? AND name = ?").bind(owner, repo, user).first() : null;
  // The wrecking room's copies are shared and read-only: nobody writes to or hides one, whatever their handle.
  const write = owner !== WRECK_OWNER && (user === owner || !!collab);
  return { read: r.visibility === "public" || write, write, exists: true };
}

// What a page or agent may ask a file's DO directly; forks and merges go through the branch routes.
/** The profile boxes their owner may take off (users.hidden); everything is shown until they do. */
const PROFILE_SECTIONS = ["repos", "pulse", "stamps", "collections", "city", "top8"] as const;
const TOP_FRIENDS = 7;
/** A profile's notes, and the HTML theme a page wears: text a person wrote, with a size. */
const BIO_MAX = 1000, THEME_MAX = 64 * 1024;
/** What GET /api/me answers of a person's own row. */
const ME_COLUMNS = "name, bio, theme_html, updated_at, github_account, agent_github, pulse, git_truth, city_public, tier, avatar, hidden, share_usage, top8, created_at";
/** protect.ts's refusals, named. */
const closedMain = async (env: Env, owner: string, repo: string, user: string | null | undefined) => { const c = await mainClosed(env, owner, repo, user); return c && named(c, "MainProtected"); };
const closedPolicy = (owner: string, path: string, user: string | null | undefined) => { const c = policyClosed(owner, path, user); return c && named(c, "PolicyFile"); };

const DO_ROUTES = new Set(["file", "ops", "log", "at", "commit", "commits", "ws", "private", "claims", "release"]);

// FTS5 treats punctuation as syntax; quote every word so a search is just words.

const HOURLY = "0 * * * *", MIRRORS = "*/5 * * * *";

async function route(req: Request, env: Env): Promise<Response> {
  const url = new URL(req.url);
  const p = url.pathname.split("/").filter(Boolean).map(decodeURIComponent);
  // PAGES_ORIGIN: its host answers only page reads, with no sign-in; the app's host sends them there (page.ts)
  const pages = pagesHost(req, env, p);
  if (pages === "pages") return (await playRead(req, env, p, true)) ?? (await pageRoutes(req, env, p, null, true)) ?? fail("NoSuchFile", "no such file");
  if (pages) return pages;
  // GET /api/repos/:o/:r/play/[path], /play-version  a public repo as the running game, the same to anyone (play.ts)
  const playing = await playRead(req, env, p);
  if (playing) return playing;
  // GET /.well-known/oauth-*  where apps and MCP clients find OAuth sign-in (oauth.ts)
  const known = wellKnown(req, p, url.origin);
  if (known) return known;
  // GET /invite/:token  an invite link: the page for a browser, the steps as text for an agent (invites.ts)
  if (p[0] === "invite" && p[1] && !p[2] && req.method === "GET") return invitePage(req, env, p[1]);
  // GET /charts/:day/:file?exp=&sig=  a saved chart, while its signed link is good (charts.ts)
  if (p[0] === "charts") return (await serveChart(req, env, url)) ?? new Response("not found", { status: 404 });
  // GET /unkernel/:version/:file  the Terminal tab's pinned kernel, Alpine image and licenses, ranges too (unkernel.ts)
  if (p[0] === "unkernel") return serveUnkernel(req, env, p);
  // GET /install.sh  the CLI in one line, fetched from /cli.js on this site (install.ts)
  if (p[0] === "install.sh" && !p[1] && req.method === "GET") return installScript(url.origin);
  // GET /agent.md  a prompt to hand your own agent so it can steer the site for you (agent-prompt.ts)
  if (p[0] === "agent.md" && !p[1] && req.method === "GET") return agentPromptResponse(url.origin);
  // GET /demo, /why  the rush-hour subway swarm demo (swarm.html, which /swarm already serves) under two more names
  if ((p[0] === "demo" || p[0] === "why") && !p[1] && req.method === "GET" && env.ASSETS) return env.ASSETS.fetch(new Request(new URL("/swarm", url.origin), req));
  // GET /llms.txt, /robots.txt  where an agent starting at the root is pointed at the API (discover.ts)
  if ((p[0] === "llms.txt" || p[0] === "robots.txt") && !p[1] && req.method === "GET") return new Response(p[0] === "llms.txt" ? LLMS_TXT : ROBOTS_TXT, { headers: { "content-type": "text/plain; charset=utf-8" } });
  if (p[0] !== "api") return new Response("not found", { status: 404 });
  // GET /api/health, POST /api/watchdog/rolled-back  the watchdog Worker's check and its rollback report (watchdog.ts)
  const dog = await watchdogRoutes(req, env, p);
  if (dog) return dog;
  // POST /api/admin/drain  the deploy's warning to every busy room (drain.ts)
  const draining = await drainRoutes(req, env, p);
  if (draining) return draining;
  // GET /api/ssh/remote  the ssh gate's lookup: a repo's remote and a short token for the user its key named (ssh-remote.ts)
  const sshRemote = await sshRemoteRoutes(req, env, p, url, (o, r, u) => access(env, o, r, u));
  if (sshRemote) return sshRemote;
  // A cookie-signed write from another site goes no further (security.ts).
  const foreign = crossSite(req, env);
  if (foreign) return foreign;
  // GET /api  the API reference (src/api.ts), for anyone building their own UI or agent
  if (!p[1] && req.method === "GET") return json(REFERENCE);

  // Rules counted by IP (signing in, signing up, claiming a handle) go before
  // anyone is known; the rest count against the handle.
  const rule = ruleFor(req.method, p), byIp = RULES.find((r) => r.name === rule)?.per === "ip";
  // The edge's in-memory count goes first, so a flood never reaches D1's (security.ts).
  const early = byIp ? (await edgeLimit(req, env, rule!)) ?? (await limit(req, env, rule, null, false)) : null;
  if (early) return early;
  // Sign-up and reset links want Turnstile's answer, when the site has it.
  const bot = wantsTurnstile(req.method, p) ? await turnstile(req, env) : null;
  if (bot) return bot;
  // GET /api/openapi.json  this API, for agents and their gateways (openapi.ts)
  if (p[1] === "openapi.json" && !p[2] && req.method === "GET") return json(openapi(url.origin));
  // POST /api/mcp  the same operations as an MCP server's tools, for a personal API token (mcp.ts)
  // GET /api/mcp/tools  every MCP tool, in words, for the /mcp page
  if (p[1] === "mcp" && p[2] === "tools" && !p[3] && req.method === "GET") return json(catalogue());
  if (p[1] === "mcp" && !p[2]) return mcp(req, url.origin, (r) => { viaMcp.set(r, req); return app.fetch(r, env); }, env.LOADER);
  // /api/gh/v3/*  GitHub's REST reads (user, repos, branches, commits, contents, pulls) with a personal token, asked of this API
  // as the caller; and its status and check-run API for external CI, with a repo's CI token, not a personal one (gh-compat.ts)
  const gh = await ghCompatRoutes(req, env, p, url, (r) => { viaMcp.set(r, req); return app.fetch(r, env); });
  if (gh) return gh;
  // /api/oauth/*  an app signs in as you, and gets tokens like the ones below (oauth.ts)
  const oauth = await oauthRoutes(req, env, p, url);
  if (oauth) return oauth;
  // POST /api/office/:floor/hook  an office worker's report, its hook token as the bearer, so before the API-token check (office.ts)
  const hook = officeHook(req, env, p, url);
  if (hook) return hook;
  // A personal API token (tokens.ts) stands in for the cookie, and is never an admin.
  const token = await bearer(req, env, p);
  if (token instanceof Response) return token;
  const ident = token ? null : await identityRoutes(req, env, p);
  if (ident) return ident;
  const user = token ? token.user : await timed(req, "identify", () => identify(req, env));
  const admin = !token && isAdmin(env, user);
  callers.set(req, user);
  // A self-request made inside another (edit.ts) was signed in the way that one was; any other is a job.
  const outer = onBehalfOf.get(req);
  via.set(req, actingAs.has(req) ? (outer && via.get(outer)) || "job" : token ? (token.oauth ? "oauth" : "token") : "cookie");
  const tokenId = actingAs.has(req) ? outer && viaToken.get(outer) : token?.id;
  if (tokenId) viaToken.set(req, tokenId);
  if (token && p[1] === "session") return json({ mode: "token", user, token: { id: token.id, label: token.label, scope: token.scope, expires_at: token.expires_at } });
  const slow = byIp ? null : await timed(req, "limit", () => limit(req, env, rule, user, admin, token?.id));
  if (slow) return slow;
  const tokens = await tokenRoutes(req, env, p, user);
  if (tokens) return tokens;
  // GET /api/tokens/audit, /api/repos/:o/:r/audit  the security audit log, yours or a repo's; a deleted repo's too (audit.ts)
  const trail = await auditRoutes(req, env, p, user);
  if (trail) return trail;
  // /api/invites[/:token|/claim]  an invite, and coming in through it as a person or an agent (invites.ts)
  const invites = await inviteRoutes(req, env, p, user);
  if (invites) return invites;
  const limits = await limitRoutes(req, env, p, admin);
  if (limits) return limits;
  const reseal = await resealRoutes(req, env, p, admin);
  if (reseal) return reseal;
  // Admin routes that move the Artifacts namespace: copy, then rewrite (artifact-move.ts, #823)
  const artifactMove = await artifactMoveRoutes(req, env, p, admin);
  if (artifactMove) return artifactMove;
  // GET /api/admin/insights  people vs agents, the site's health, how far each person got (insights.ts)
  const insights = await insightRoutes(req, env, p, url, admin);
  if (insights) return insights;
  // GET /api/admin/actions  this month's GitHub Actions bill: free while it says $0 (actions-bill.ts)
  const actions = await actionsRoutes(req, env, p, user, admin);
  if (actions) return actions;
  // POST /api/admin/scrub {handle}  put @ghost where a deleted account's handle still shows (privacy.ts)
  // POST /api/admin/scrub/backfill {after?}  wake a page of file DOs to note their authors (#770)
  const scrub = await scrubRoutes(req, env, p, admin);
  if (scrub) return scrub;
  // GET /api/admin/scale  the scale sideboard: each wall, how close we are, the next step (scale.ts)
  const scale = await scaleRoutes(req, env, p, admin);
  if (scale) return scale;
  // POST /api/admin/scale/search-embed  one round of the cron's embedding (search.ts)
  const searchAdmin = await searchRoutes(req, env, p, admin);
  if (searchAdmin) return searchAdmin;
  const job = await jobRoutes(req, env, p, user, admin, (r) => app.fetch(r, env));
  if (job) return job;
  const body = <K extends string = never>() => readBody<K>(req);

  const levels = await levelRoutes(req, env, p, url, user, admin);
  if (levels) return levels;
  const mirrors = await mirrorRoutes(req, env, p, user);
  if (mirrors) return mirrors;
  const github = await githubRoutes(req, env, p, user);
  if (github) return github;
  const game = await gameRoutes(req, env, p, url, user, async (o, r) => (await access(env, o, r, user)).read);
  if (game) return game;
  const share = await shareRoutes(req, env, p, user, async (o, r, who) => (await access(env, o, r, who)).read);
  if (share) return share;
  // /api/repos/:o/:r/beams, /api/beams/:id[/patch], /api/me/beams: a branch's stack, cleaned and handed over (beam.ts)
  const beam = await beamRoutes(req, env, p, user, (o, r) => access(env, o, r, user));
  if (beam) return beam;
  const cut = await cutRoutes(req, env, p, url, user, async (o, r) => (await access(env, o, r, user)).write);
  if (cut) return cut;
  // GET /api/me/mentions, POST /api/me/mentions/seen: where an agent thread named you (mentions.ts)
  const mentions = await mentionRoutes(req, env, p, user);
  if (mentions) return mentions;
  const agents = await agentRoutes(req, env, p, url, user, (o, r) => access(env, o, r, user), (r) => app.fetch(r, env));
  if (agents) return agents;
  const road = await pipelineRoutes(req, env, p, url, user, (o, r) => access(env, o, r, user));
  if (road) return road;
  const edit = await editRoutes(req, p, url, user, (r) => app.fetch(r, env));
  if (edit) return edit;
  const deps = await depRoutes(req, env, p, url, user, (r) => app.fetch(r, env));
  if (deps) return deps;
  const watch = await watchRoutes(req, env, p, user);
  if (watch) return watch;
  const preview = await previewRoutes(req, env, p, user);
  if (preview) return preview;
  const tried = await tryRoutes(req, env, p, user, (r) => app.fetch(r, env));
  if (tried) return tried;
  const deploy = await deployRoutes(req, env, p, user);
  if (deploy) return deploy;
  const hooks = await hookRoutes(req, env, p, user);
  if (hooks) return hooks;
  // POST /api/follows, DELETE /api/follows/:id, GET /api/me/following (follows.ts)
  const follows = await followRoutes(req, env, p, user, (o, r) => access(env, o, r, user));
  if (follows) return follows;
  // PUT /api/me/finds, GET /api/users/:name/finds: the hidden games found, and the badge (finds.ts)
  const finds = await findRoutes(req, env, p, user);
  if (finds) return finds;
  // GET/PUT/DELETE /api/me/programs[/:name]: saved code-mode programs (programs.ts)
  const programs = await programRoutes(req, env, p, user);
  if (programs) return programs;
  // GET/POST/DELETE /api/me/ssh-keys[/:id], GET /api/ssh/key?fingerprint=: keys for git over ssh:// and the gate's lookup (ssh-keys.ts)
  const sshKeys = await sshKeyRoutes(req, env, p, url, user);
  if (sshKeys) return sshKeys;
  // POST /api/charts: a chart a program drew, kept for a week behind a signed link (charts.ts)
  const chart = await chartRoutes(req, env, p, user);
  if (chart) return chart;

  // GET /api/feature-ranks, PUT /api/me/feature-ranks, POST /api/feature-comments (feature-ranks.ts)
  const ranks = await featureRankRoutes(req, env, p, user);
  if (ranks) return ranks;

  // GET|PUT /api/me/seen, the rev of each file you last saw (seen.ts)
  const seen = await seenRoutes(req, env, p, url, user);
  if (seen) return seen;

  // /api/office/:floor  the Agent Office floor: queue, desks, roster, its socket; the owner only for now (office.ts, #3423)
  const office = await officeRoutes(req, env, p, user, admin, (r) => app.fetch(r, env), url);
  if (office) return office;

  // GET|PUT /api/me/settings, your light/dark choice and the like, in a Durable Object of your own (settings.ts)
  const settings = await settingsRoutes(req, env, p, user);
  if (settings) return settings;

  // GET /api/me/feed and its digest (feed.ts)
  const feed = await feedRoutes(req, env, p, url, user);
  if (feed) return feed;

  // GET /api/users/:name/city(.png), its walkers' socket, and PUT /api/me/city (city.ts)
  const city = await cityRoutes(req, env, p, user);
  if (city) return city;

  // GET /api/me/export and DELETE /api/me: take your data, or bury it (privacy.ts)
  const privacy = await privacyRoutes(req, env, p, url, user, !token && !actingAs.has(req));
  if (privacy) return privacy;

  // POST /api/me/page/revert {to}  put the page back an hour, or to the starter (page.ts)
  // GET /api/users/:name/page[/path]  the profile's page, served as a sandboxed site (page.ts)
  const page = await pageRoutes(req, env, p, user);
  if (page) return page;

  // GET|PUT /api/me (only those: /api/me/<anything else> and other methods are no route)
  if (p[1] === "me" && !p[2] && (req.method === "GET" || req.method === "PUT")) {
    if (!user) return fail("SignInFirst", "sign in first");
    let warning: string | undefined;
    if (req.method === "PUT") {
      // Only what's sent changes, so turning the pulse off leaves the bio be.
      const raw = await body<"avatar">();
      const b = need(raw, obj({ bio: opt(str(BIO_MAX, { min: 0 })), theme_html: opt(str(THEME_MAX, { min: 0 })), pulse: opt(bool()), git_truth: opt(oneOf(TRUTHS)),
        share_usage: opt(bool()), hidden: opt(arr(oneOf(PROFILE_SECTIONS), 100)), top8: opt(arr(str(), TOP_FRIENDS)) }));
      if (b instanceof Response) return b;
      for (const h of b.top8 ?? []) if (h === user || !(await env.DB.prepare("SELECT 1 FROM users WHERE name = ?").bind(h).first()))
        return fail("BadInput", `top8: up to ${TOP_FRIENDS} other people who have a profile`);
      // avatar: the parts (packages/util/src/avatar.ts), or null to take it off.
      const avatar = raw.avatar === undefined ? null : raw.avatar === null ? "" : cleanAvatar(raw.avatar);
      if (avatar === null && raw.avatar !== undefined) return fail("BadInput", `avatar: every part (${Object.keys(PARTS).join(", ")}), each one of its options, colors as #rrggbb`);
      await env.DB.prepare("UPDATE users SET bio = COALESCE(?, bio), theme_html = COALESCE(?, theme_html), pulse = COALESCE(?, pulse), git_truth = COALESCE(?, git_truth), avatar = COALESCE(?, avatar), share_usage = COALESCE(?, share_usage), hidden = COALESCE(?, hidden), top8 = COALESCE(?, top8) WHERE name = ?")
        .bind(b.bio ?? null, b.theme_html ?? null, b.pulse === undefined ? null : b.pulse ? 1 : 0, b.git_truth ?? null, avatar === null ? null : avatar === "" ? "" : JSON.stringify(avatar), b.share_usage === undefined ? null : b.share_usage ? 1 : 0, b.hidden === undefined ? null : JSON.stringify([...new Set(b.hidden)]), b.top8 === undefined ? null : JSON.stringify([...new Set(b.top8)]), user).run();
      // Saying no (or changing your mind) takes back what was shared (usage.ts).
      if (b.share_usage === false) await forget(env, user).run();
      // A public page repo wins over the saved theme_html, so saving it would otherwise change nothing you can see.
      if (b.theme_html && await hasPage(env, user)) warning = "theme_html saved, but your public page repo is shown instead; edit the repo's index.html, or make the repo private";
    }
    // ask_usage: a private-repo owner who hasn't answered yet gets the "help improve" modal (usage.ts).
    // Named columns, not *: a column added for the server's own use (auth_id, the sign-in it links to) stays the server's.
    // hidden and top8 are kept as JSON text: answered as the lists they are, as get_user does (openapi.ts User).
    const me = await env.DB.prepare(`SELECT ${ME_COLUMNS} FROM users WHERE name = ?`).bind(user).first<{ hidden: string | null; top8: string | null }>();
    return json({ ...me, hidden: parseJson<string[]>(me?.hidden || "[]", []), top8: parseJson<string[]>(me?.top8 || "[]", []), ask_usage: await askUsage(env, user), ...(warning && { warning }) });
  }

  // GET /api/users/:name/(pulse|pulse.png|share) and /api/pulse: heartbeats (pulse.ts)
  const pulse = await pulseRoutes(req, env, p, url, user);
  if (pulse) return pulse;

  // GET /api/users/:name  profile, the repos you may see, playlists, how many it follows and are following it, the stamps it gave and got;
  // an agent's (agent-…) also says who runs it, where, and its runs (actors.ts)
  if (p[1] === "users" && p[2]) {
    const row = await env.DB.prepare("SELECT name, bio, theme_html, pulse, city_public, tier, avatar, hidden, top8 FROM users WHERE name = ?").bind(p[2]).first<{ name: string; bio: string | null; theme_html: string | null; pulse: unknown; city_public: number; tier: string | null; avatar: string | null; hidden: string | null; top8: string | null }>();
    if (!row) return fail("NoSuchUser", "no such user");
    // Top 8: Mervin holds slot 1 (the client draws him); the owner's picks fill the rest, else the people they follow, newest first.
    const top8 = (row.top8 ? parseJson<string[]>(row.top8, []) : (await listFollows(env.DB, p[2], null)).flatMap((f) => f.kind === "user" ? [f.name] : [])).slice(0, TOP_FRIENDS);
    const u = { ...row, tier: tierById(row.tier), hidden: parseJson<string[]>(row.hidden, []), top8 };
    const { results: repos } = await env.DB.prepare(
      `SELECT owner, name, visibility, level, created_at, expires_at FROM repos WHERE owner = ? AND (visibility = 'public' OR owner = ?) AND ${live()} ORDER BY created_at DESC`).bind(p[2], user, Date.now()).all();
    const { results: playlists } = await env.DB.prepare("SELECT * FROM playlists WHERE owner = ? ORDER BY id DESC").bind(p[2]).all();
    const [given, got, agent] = await Promise.all([recentStamps(env, user, p[2], "by"), recentStamps(env, user, p[2], "author"),
      isAgentHandle(p[2]) ? agentProfile(env, p[2], user) : null]);
    // What it follows in a private repo counts only for that repo's crew.
    return json({ user: u, page: await hasPage(env, p[2], row.theme_html), repos, playlists, following: (await listFollows(env.DB, p[2], user)).length, followers: await followers(env.DB, p[2]), stamps: { given, got }, ...(agent && { agent }) });
  }

  // POST /api/repos {name, visibility}
  if (p[1] === "repos" && !p[2] && req.method === "POST") {
    if (!user) return fail("SignInFirst", "sign in first");
    const { name, visibility = "public", region } = await body<"name" | "visibility" | "region">();
    if (typeof name !== "string" || !NAME.test(name)) return fail("BadInput", "bad repo name");
    if (visibility !== "public" && visibility !== "private") return fail("BadInput", "visibility: public or private");
    if (region !== undefined && region !== "eu") return fail("BadInput", "region: eu, or leave it out");
    if (region === "eu" && !env.ARTIFACTS_EU) return fail("NoEuStorage", "this codeSplitter has no EU storage");
    const namespace = region ?? null;
    if (await repoRow(env, user, name, "1")) return fail("RepoExists", "you already have a repo with that name");
    await env.DB.prepare("INSERT INTO repos (owner, name, visibility, created_at, branch, namespace) VALUES (?, ?, ?, ?, 'main', ?)").bind(user, name, visibility, Date.now(), namespace).run();
    const arts = artifactsFor(env, namespace);
    if (arts) {
      // One artifact repo per excavation; "--" can't appear in either name, so it can't collide.
      const art = await arts.create(`${user}--${name}`, { description: `codeSplitter ${user}/${name}`, setDefaultBranch: "main" });
      await env.DB.prepare("UPDATE repos SET artifact = ?, artifact_remote = ? WHERE owner = ? AND name = ?").bind(art.name, art.remote, user, name).run();
      // On the desktop its git takes pushes from the start: land them from here on (#788).
      await seeGit(env, user, name);
    }
    return json({ owner: user, name, visibility }, 201);
  }

  if (p[1] === "repos" && p[2] && p[3]) {
    const [owner, repo] = [p[2], p[3]];
    const a = await access(env, owner, repo, user);
    // A private repo you can't see looks the same as one that doesn't exist.
    if (!a.read) return fail("NoSuchRepo", "not found");

    // GET|POST|DELETE /api/repos/:o/:r/backups  backup copies of the repo's git on this machine or another (backups.ts)
    if (p[4] === "backups" && !p[5]) return (await import("./backups.ts")).backupRoute(req, env, owner, repo, user);
    // GET /api/repos/:o/:r
    if (!p[4] && req.method === "GET") {
      const r = await repoRow(env, owner, repo, "owner, name, visibility, level, branch, upstream, upstream_commit, upstream_tip, upstream_behind, upstream_heard_at, created_at, expires_at, mirror_url IS NOT NULL AS mirror, mirror_pull_only IS 1 AS pullOnly");
      const { results: collaborators } = await env.DB.prepare("SELECT name FROM collaborators WHERE owner = ? AND repo = ?").bind(owner, repo).all();
      // Anyone who can read the repo can clone its artifact, with an hour-long read token;
      // the crew also gets their own remote's, with private lines' real text, once there is one.
      const h = await handleFor(env, owner, repo).catch(() => null);
      const art = h && await handOut(env, owner, repo, user, h, 3600).catch(() => null);
      const clone = art && `git clone ${art.remote.replace("://", `://x:${art.token.split("?")[0]}@`)} ${repo}`;
      const ch = a.write ? await handleFor(env, owner, repo, true).catch(() => null) : null;
      const crewArt = ch?.crew ? await artifactAccess(ch.handle, ch.remote, "read", 3600).catch(() => null) : null;
      const crewClone = crewArt && `git clone ${crewArt.remote.replace("://", `://x:${crewArt.token.split("?")[0]}@`)} ${repo}`;
      // Where the fork's git lives: a bare repo on this machine, or Cloudflare Artifacts.
      const home = h ? (/^http:\/\/(127\.0\.0\.1|localhost)[:/]/.test(art?.remote ?? h.remote) ? "local" : "cloud") : null;
      // On the desktop the owner can push back too (#464): the bare repo is a remote for their own tools, with a
      // day-long write token (gone when the app restarts). Not with private lines, which that git holds blank.
      const wa = home === "local" && user === owner && !ch?.crew && !token ? await artifactAccess(h!.handle, h!.remote, "write", 86400).catch(() => null) : null;
      if (wa) await refuseForcedPushes(env, owner, repo).catch(() => {});
      const push = wa && `git remote add codesplitter ${wa.remote.replace("://", `://x:${wa.token.split("?")[0]}@`)}`;
      // The owner sees who's invited but not in yet, beside the crew.
      const invites = user === owner ? { invites: await pendingInvites(env, owner, repo) } : {};
      // Files a push to that git clashed with, whose commit here waits on the owner's pick (#788).
      const pushClash = home === "local" && a.write ? Object.keys((await pushClashes(env, owner, repo)).clashes) : [];
      // A fork the owner dug up here could be a two-way mirror (#875): the About panel offers it.
      const mirrorable = user === owner && !r?.mirror && mirrorsOn(env) && !!r?.upstream_commit && !!upstreamRemote(r?.upstream as string | null);
      // A mirror's backups sit in its Upstream card; any other repo of yours on the desktop gets them on their own (#6654).
      const backups = user === owner && !r?.mirror && mirrorsOn(env);
      return json({ ...r, mirror: !!r?.mirror, pullOnly: !!r?.pullOnly, ...(mirrorable && { mirrorable }), ...(backups && { backups }), collaborators: collaborators.map((c: any) => c.name), canWrite: a.write, clone, crewClone, home, ...(push && { push }), ...(pushClash.length && { pushClash }), ...invites });
    }
    // PUT /api/repos/:o/:r {visibility}  (owner only)
    if (!p[4] && req.method === "PUT") {
      if (user !== owner) return fail("OwnerOnly", "owner only");
      const { visibility } = await body<"visibility">();
      if (visibility !== "public" && visibility !== "private") return fail("BadInput", "visibility: public or private");
      await env.DB.prepare("UPDATE repos SET visibility = ? WHERE owner = ? AND name = ?").bind(visibility, owner, repo).run();
      // The vector index's tags follow on the next hourly embed; search checks D1 till then.
      await restaleSearch(env, owner, repo).catch(() => null);
      if (visibility === "private") {
        await withdrawOpenBeams(env, owner, repo);
        const { results: crew } = await env.DB.prepare("SELECT name FROM collaborators WHERE owner = ? AND repo = ?").bind(owner, repo).all<{ name: string }>();
        await revokeSockets(env, owner, repo, { keep: [owner, ...crew.map((c) => c.name)] });
        // A stranger's clone line or share link from while it was public stops working now, not in an hour.
        await recall(env, owner, repo, [owner, ...crew.map((c) => c.name)]);
      }
      await audit(env, req, { actor: user, action: "repo.visibility", owner, repo, detail: visibility });
      return json({ visibility });
    }
    // DELETE /api/repos/:o/:r?confirm=:r  (owner only) the repo and everything of it here: rows, file DOs, git.
    // GitHub never hears, and a stack it deployed stays up.
    if (!p[4] && req.method === "DELETE") {
      if (user !== owner) return fail("OwnerOnly", "owner only");
      if (url.searchParams.get("confirm") !== repo) return fail("BadInput", `to delete it, confirm with its name: ?confirm=${repo}`);
      await evict(env, owner, repo);
      await audit(env, req, { actor: user, action: "repo.delete", owner, repo });
      return json({ deleted: `${owner}/${repo}` });
    }
    // GET /api/repos/:o/:r/shares  every share of the repo, and whether each still serves (owner only, shares.ts)
    if (p[4] === "shares" && !p[5] && req.method === "GET") return listShares(env, owner, repo, user, async (o, r, who) => (await access(env, o, r, who)).read);
    // POST /api/repos/:o/:r/shares {path, from, to, note}  a live link to some lines
    if (p[4] === "shares" && req.method === "POST") {
      const v = await repoRow(env, owner, repo, "visibility");
      return createShare(env, owner, repo, user, a, v?.visibility === "private", await body());
    }
    // GET|POST|DELETE /api/repos/:o/:r/stamps  react to lines, by id (stamps.ts)
    const stamps = await stampRoutes(req, env, p, url, owner, repo, user, a);
    if (stamps) return stamps;
    // POST /api/repos/:o/:r/cuts {pieces: [{path, from, to}], note}  some lines and their imports, as a branch to run and merge back
    if (p[4] === "cuts" && req.method === "POST") return createCut(env, owner, repo, user, a.write, await body());
    // GET /api/repos/:o/:r/git-state  mirror, push, pull, uncommitted files and clashes, in one answer (git-state.ts)
    if (p[4] === "git-state" && req.method === "GET") return json(await gitState(env, owner, repo));
    // GET /api/repos/:o/:r/fit[?dir=apps/web]  how easily Rusty Buns could box it, or one app in it
    if (p[4] === "fit" && req.method === "GET") return repoFit(env, (r) => app.fetch(r, env), url.origin, owner, repo, user, url.searchParams.get("dir") ?? "", a.write);
    // GET /api/repos/:o/:r/share[?branch=&ttl=]  a git clone line with a read token that lasts ttl seconds (a day by default, a week at most, an hour for crew on a private repo: removing them can't recall it), to hand to someone
    if (p[4] === "share" && !p[5] && req.method === "GET") {
      const branch = url.searchParams.get("branch");
      if (branch && !/^[\w][\w./-]*$/.test(branch)) return fail("BadBranchName", "that isn't a branch name");
      // Going private recalls a stranger's token (share-tokens.ts), but removing a collaborator doesn't (#1819): a non-owner's lives an hour at most.
      const cap = user !== owner ? SHARE_CREW_PRIVATE_S : SHARE_MAX_S;
      const ttl = Math.max(60, Math.min(cap, Math.floor(Number(url.searchParams.get("ttl"))) || Math.min(cap, SHARE_DEFAULT_S)));
      const h = await handleFor(env, owner, repo).catch(() => null);
      if (!h) return fail("NoGit", "this repo has no git to share");
      const art = await handOut(env, owner, repo, user, h, ttl);
      return json({ command: `git clone${branch ? ` -b ${branch}` : ""} ${art.remote.replace("://", `://x:${art.token.split("?")[0]}@`)} ${repo}`, ttl, expiresAt: Date.now() + ttl * 1000, ...(branch && { branch }) });
    }
    // GET /api/repos/:o/:r/graph[?limit=60]  main's commits, newest first, with the branches merged into them, each upstream's or this copy's
    if (p[4] === "graph" && !p[5] && req.method === "GET") {
      const r = await repoRow(env, owner, repo, "upstream_commit");
      const limit = Math.max(1, Math.min(GRAPH_MAX, Number(url.searchParams.get("limit")) || 60));
      try {
        const h = await handleFor(env, owner, repo);
        if (!h) return json({ branch: "main", commits: [], more: false, upstream: null });
        return json(await sharedGraph(`${owner}/${repo}/${h.branch}/${(r?.upstream_commit as string) ?? ""}`, (n) => commitGraph(h.handle, h.branch, (r?.upstream_commit as string) ?? null, n), limit));
      } catch (e) {
        if (copying(e)) return json({ forking: true, commits: [] }, 202);
        if (code(e) === "NOT_FOUND") return json({ lost: true, commits: [] });
        throw e;
      }
    }
    // GET /api/repos/:o/:r/gitpath[?path=&limit=]  gitpath's data: a file's commits with parents and line counts, or the busiest files (gitpath-data.ts)
    if (p[4] === "gitpath" && !p[5] && req.method === "GET") {
      const path = (url.searchParams.get("path") ?? "").replace(/^\/+|\/+$/g, "");
      const limit = Math.max(1, Math.min(200, Number(url.searchParams.get("limit")) || (path ? 100 : 60)));
      try {
        const h = await handleFor(env, owner, repo);
        if (!h) return json({ repo: `${owner}/${repo}`, ...(path ? { path, commits: [] } : { files: [] }) });
        // A repo dug from GitHub has only its import in its own git; what came before is read from GitHub (gitpath-upstream.ts).
        const r = await repoRow<UpstreamRepo>(env, owner, repo, "upstream, upstream_commit, branch");
        // An anonymous caller never spends a sign-in's token. The site's own GITHUB_TOKEN reads only a GitHub repo that is public
        // (asked without a token), so a shared link shows a visitor the same history it shows the sharer.
        const token = user ? (await githubToken(env, user).catch(() => null))?.token : env.GITHUB_TOKEN && await upstreamIsPublic(r) ? env.GITHUB_TOKEN : undefined;
        if (path) {
          const own = await fileHistory(h.handle, h.branch, path, limit);
          const before = own.more ? null : await upstreamFileHistory(r, path, limit - own.commits.length, token);
          return json({ repo: `${owner}/${repo}`, ...own, commits: before ? joinHistory(own.commits, before.commits) : own.commits, more: own.more || !!before?.more });
        }
        const own = await busiestFiles(h.handle, h.branch, limit, 100);
        const before = own.more ? null : await upstreamBusiest(r, token);
        const counts = new Map(own.files.map((f) => [f.path, f.commits]));
        for (const [f, n] of before ?? []) counts.set(f, (counts.get(f) ?? 0) + n);
        const files = [...counts].map(([path, commits]) => ({ path, commits })).sort((x, y) => y.commits - x.commits || (x.path < y.path ? -1 : 1)).slice(0, 12);
        return json({ repo: `${owner}/${repo}`, branch: own.branch, files, more: own.more });
      } catch (e) {
        if (copying(e)) return json({ forking: true, commits: [], files: [] }, 202);
        if (code(e) === "NOT_FOUND") return json({ lost: true, commits: [], files: [] });
        throw e;
      }
    }
    // GET|POST /api/repos/:o/:r/tags, DELETE .../tags/:name  the repo's tags, made and deleted (tags.ts)
    if (p[4] === "tags") { const r = await tagRoutes(req, env, p, owner, repo, user); if (r) return r; }
    // GET /api/repos/:o/:r/commits/:sha/note  the commit's codeSplitter git note, the why an agent's run left (why.ts)
    if (p[4] === "commits" && p[5] && p[6] === "note" && !p[7] && req.method === "GET") {
      // Notes are named by full hash: anything else has none, and git isn't asked.
      const h = /^[0-9a-f]{40}$/.test(p[5]) ? await handleFor(env, owner, repo).catch(() => null) : null;
      return json({ note: h ? await noteOn(h.handle, h.remote, p[5]).catch(() => null) : null });
    }
    // POST /api/repos/:o/:r/commits/:sha/revert {branch?}  a commit undone, as line edits (pick.ts)
    // POST /api/repos/:o/:r/commits/:sha/pick {branch?}  a commit taken again, onto main or an open branch
    if (p[4] === "commits" && p[5] && (p[6] === "revert" || p[6] === "pick") && !p[7] && req.method === "POST") {
      if (!a.write) return fail("NoWriteAccess", "no write access");
      const b = await readBody<"branch">(req);
      if (!b.branch || b.branch === "main") { const closed = await closedMain(env, owner, repo, user); if (closed) return closed; }
      return pickRoute(env, owner, repo, user!, p[6], p[5], b);
    }
    // GET /api/repos/:o/:r/tree?path=dir[&branch=b]  the repo's git tree, plus files written here but not catalogued yet
    if (p[4] === "tree") {
      const dir = (url.searchParams.get("path") ?? "").replace(/^\/|\/$/g, "");
      let entries: { name: string; path: string; type: string }[] = [], commit = null, h: Awaited<ReturnType<typeof handleFor>> = null;
      try {
        h = await handleFor(env, owner, repo);
        if (h) {
          const listing = await listDir(env, h.handle, h.branch, dir);
          if (listing.entries) entries = listing.entries;
          commit = listing.commit && { hash: listing.commit.hash, message: listing.commit.message.split("\n")[0] };
        }
      } catch (e) {
        if (copying(e)) return json({ forking: true, entries: [] }, 202);
        if (code(e) === "NOT_FOUND") return json({ lost: true, entries: [] });   // a clone that never landed
        throw e;
      }
      const under = (dir ? dir.replace(/[%_\\]/g, "\\$&") + "/" : "") + "%";
      const { results } = await env.DB.prepare("SELECT path FROM files WHERE owner = ? AND repo = ? AND path LIKE ? ESCAPE '\\'").bind(owner, repo, under).all<{ path: string }>();
      // ?branch=: the branch's own files show too, and the ones it deleted don't (#734); so do the files of the
      // branches it's stacked on, nearest first, so its own rows win, then its parent's, and so on (#1039).
      const branch = url.searchParams.get("branch");
      const own: { path: string; deleted: number }[] = [];
      if (branch && await openBranch(env, owner, repo, branch)) {
        const had = new Set<string>();
        for (const b of [branch, ...await ancestors(env, owner, repo, branch)])
          for (const f of (await env.DB.prepare("SELECT path, deleted FROM branch_files WHERE owner = ? AND repo = ? AND branch = ? AND merged = 0 AND path LIKE ? ESCAPE '\\'").bind(owner, repo, b, under).all<{ path: string; deleted: number }>()).results)
            if (!had.has(f.path)) { had.add(f.path); own.push(f); }
      }
      const gone = new Set(own.flatMap((f) => (f.deleted ? [f.path] : [])));
      entries = entries.filter((e) => !gone.has(e.path));
      // A folder in git the branch deleted every file of goes too (files written here put it back below).
      const emptied = async (d: string): Promise<boolean> => {
        if (![...gone].some((g) => g.startsWith(d + "/"))) return false;
        for (const e of (await listDir(env, h!.handle, h!.branch, d)).entries ?? [])
          if (e.type === "dir" ? !(await emptied(e.path)) : !gone.has(e.path)) return false;
        return true;
      };
      if (gone.size && h) for (const e of [...entries]) if (e.type === "dir" && await emptied(e.path).catch(() => false)) entries.splice(entries.indexOf(e), 1);
      const seen = new Set(entries.map((e) => e.name));
      for (const { path } of [...results, ...own.filter((f) => !f.deleted)]) {
        if (gone.has(path)) continue;
        const rest = dir ? path.slice(dir.length + 1) : path, name = rest.split("/")[0]!;
        if (seen.has(name)) continue;
        seen.add(name);
        entries.push({ name, path: dir ? `${dir}/${name}` : name, type: rest.includes("/") ? "dir" : "file" });
      }
      return json({ commit, entries });
    }
    // POST /api/repos/:o/:r/pushes {path, take: "mine" | "pushed"}  settle a push that clashed with edits here (#788)
    if (p[4] === "pushes" && !p[5] && req.method === "POST") {
      if (user !== owner) return fail("OwnerOnly", "owner only");
      const { path, take } = await body<"path" | "take">();
      if (typeof path !== "string" || !path || (take !== "mine" && take !== "pushed")) return fail("BadInput", "{path, take: \"mine\" | \"pushed\"}, please");
      if (!(await settlePush(env, owner, repo, path, take))) return fail("NoPushClash", `no push clashes with ${path}`);
      return json({ ok: true });
    }
    // GET|POST /api/repos/:o/:r/mirror  where a mirror stands with upstream; sync it now (mirror.ts)
    if (p[4] === "mirror" && !p[5]) return mirrorRepoRoute(req, env, owner, repo, user);
    // GET|POST /api/repos/:o/:r/mirror/turn  (owner) a dug fork, turned into a two-way mirror (#875)
    if (p[4] === "mirror" && p[5] === "turn" && !p[6]) return turnRoute(req, env, owner, repo, user);
    // GET|POST /api/repos/:o/:r/mirror/branches[/:b/pull|push]  upstream's branches, opened here; ours, pushed there
    if (p[4] === "mirror") { const r = await mirrorBranchRoute(req, env, p, owner, repo, user); if (r) return r; }
    // GET|POST /api/repos/:o/:r/mirror/tags[/:name/push]  upstream's tags, fetched here; ours, pushed there
    if (p[4] === "mirror") { const r = await mirrorTagRoute(req, env, p, owner, repo, user); if (r) return r; }
    // GET /api/repos/:o/:r/upstream, POST .../upstream/hear|take  a dug fork listens to its upstream (listen.ts)
    if (p[4] === "upstream") { const r = await listenRoute(req, env, p, owner, repo, user); if (r) return r; }
    // GET|POST /api/repos/:o/:r/worktrees, DELETE .../worktrees/:name  real checkouts off the desktop's bare git (worktrees.ts)
    if (p[4] === "worktrees") { const r = await worktreeRoute(req, env, p, owner, repo, user); if (r) return r; }
    // GET|PUT /api/repos/:o/:r/dexter, POST .../dexter/trims[/:id]  Dexter, opt in: token use per tool, trims to approve (dexter.ts)
    if (p[4] === "dexter") {
      const { caller } = await import("./deps.ts");
      const r = await (await import("./dexter.ts")).dexterRoutes(req, env, caller((q) => app.fetch(q, env), url.origin), p, owner, repo, user, a.write);
      if (r) return r;
    }
    const fresh = await freshRoutes(req, env, p, url, owner, repo, user);
    if (fresh) return fresh;
    const branches = await branchRoutes(req, env, p, owner, repo, user, a);
    if (branches) return branches;
    // /api/repos/:o/:r/checks/tokens[/:id]  the repo's CI tokens, for external CI (gh-compat.ts)
    const ciTokens = await ciTokenRoutes(req, env, p, owner, repo, user);
    if (ciTokens) return ciTokens;
    // /api/repos/:o/:r/checks[/run|github|settings|:id[/cancel]]  check runs, ours and GitHub's (checks.ts)
    const checks = await checkRoutes(req, env, p, url, owner, repo, user, a);
    if (checks) return checks;
    // POST /api/repos/:o/:r/collaborators {name}  (owner only; this is how agents get in)
    if (p[4] === "collaborators" && req.method === "POST") {
      if (user !== owner) return fail("OwnerOnly", "owner only");
      const { name } = await body<"name">();
      if (typeof name !== "string" || !NAME.test(name)) return fail("BadInput", "bad name");
      // A person has to have signed up first, so adding one never takes a handle nobody chose.
      // agent- handles are ours to give (no person can pick one): a hosted agent comes in this way.
      if (isAgentHandle(name)) await env.DB.prepare("INSERT OR IGNORE INTO users (name, created_at) VALUES (?, ?)").bind(name, Date.now()).run();
      else if (!(await env.DB.prepare("SELECT 1 FROM users WHERE name = ?").bind(name).first())) return fail("NoSuchUser", `no one's @${name} here yet: send them an invite link`);
      const r = await env.DB.prepare("INSERT OR IGNORE INTO collaborators (owner, repo, name) VALUES (?, ?, ?)").bind(owner, repo, name).run();
      if (r.meta?.changes) await audit(env, req, { actor: user, action: "crew.add", owner, repo, target: name });
      return json({ ok: true });
    }
    // DELETE /api/repos/:o/:r/collaborators/:name  (owner only) out of the crew; what they wrote stays theirs
    if (p[4] === "collaborators" && p[5] && !p[6] && req.method === "DELETE") {
      if (user !== owner) return fail("OwnerOnly", "owner only");
      const r = await env.DB.prepare("DELETE FROM collaborators WHERE owner = ? AND repo = ? AND name = ?").bind(owner, repo, p[5]).run();
      if (!r.meta?.changes) return fail("NotInCrew", `@${p[5]} isn't in the crew`);
      // An agent's token for this repo goes with it.
      await env.DB.prepare("DELETE FROM api_tokens WHERE name = ? AND repo = ?").bind(p[5], `${owner}/${repo}`).run();
      await revokeSockets(env, owner, repo, { user: p[5] });
      await audit(env, req, { actor: user, action: "crew.remove", owner, repo, target: p[5] });
      return json({ ok: true });
    }
    // GET|PUT /api/repos/:o/:r/protect  keep crew and agents off main (protect.ts)
    if (p[4] === "protect" && !p[5]) return protectRoute(req, env, owner, repo, user);
    // /api/repos/:o/:r/invites[/:token]  invite by handle, email or a bare link; the pending ones; revoke (invites.ts)
    const invites = await repoInviteRoutes(req, env, p, owner, repo, user);
    if (invites) return invites;
    // The game played from its repo: its guide, saving a file whole, and the prompt for an AI (play.ts)
    const play = await playRoutes(req, env, p, user, a, (r) => app.fetch(r, env));
    if (play) return play;
    // POST /api/repos/:o/:r/files {path, content, branch?}
    if (p[4] === "files" && req.method === "POST") {
      if (!a.write) return fail("NoWriteAccess", "no write access");
      const { path, content = "", branch } = await body<"path" | "content" | "branch">();
      if (typeof path !== "string" || !path || path.length > 200 || path.includes("..") || path.startsWith("/")) return fail("BadInput", "bad path");
      if (typeof content !== "string" || (branch !== undefined && typeof branch !== "string")) return fail("BadInput", "content and branch: text");
      if (branch) {
        if (!(await openBranch(env, owner, repo, branch))) return fail("NoSuchBranch", "no open branch " + branch);
        return createOn(env, owner, repo, branch, path, content, user!);
      }
      const closed = await (closedPolicy(owner, path, user) ?? closedMain(env, owner, repo, user));
      if (closed) return closed;
      const r = await env.DB.prepare("INSERT OR IGNORE INTO files (owner, repo, path) VALUES (?, ?, ?)").bind(owner, repo, path).run();
      if (!r.meta?.changes) return fail("FileExists", "file exists");
      await toFile(env, owner, repo, path, user!, "ops", { method: "POST", body: JSON.stringify({ ops: fromText(content) }) });
      return json({ path }, 201);
    }
    // /api/repos/:o/:r/do/(file|ops|log|at|commit|commits|ws|private|claims|release)?path=...&branch=...  -> the file's DO, or its copy on a branch
    if (p[4] === "do" && DO_ROUTES.has(p[5] ?? "")) {
      const path = url.searchParams.get("path") ?? "", branch = url.searchParams.get("branch") || undefined;
      if (!path) return fail("BadInput", "?path= names the file");
      if (branch && !(await openBranch(env, owner, repo, branch))) return fail("NoSuchBranch", "no open branch " + branch);
      // A branch catalogues when it merges into main, not before.
      if (branch && p[5] === "commit") return fail("BadInput", "merge the branch, then commit main");
      if (branch && p[5] === "private") return fail("BadInput", "mark lines private on main");
      let m: Awaited<ReturnType<typeof materialize>>;
      try { m = branch ? await materializeOn(env, owner, repo, branch, path) : await materialize(env, owner, repo, path); }
      catch (e) {
        if (copying(e)) return stillCopying();
        // No git behind the repo's row: its import failed. Asked of the repo itself, so a NOT_FOUND from anything else stays an error.
        if (code(e) === "NOT_FOUND" && await handleFor(env, owner, repo).then(() => false, (x) => code(x) === "NOT_FOUND"))
          return fail("CopyFailed", "this repo's copy never landed: dig it up again under another name");
        throw e;
      }
      if ("error" in m) return unread(m);
      const writes = p[5] === "ops" || p[5] === "commit" || ((p[5] === "private" || p[5] === "claims" || p[5] === "release") && req.method === "POST");
      if (writes && !a.write) return fail("NoWriteAccess", "no write access");
      const runLocked = (writes || p[5] === "ws") && a.write ? await runBranchLocked(env, owner, repo, branch, user) : null;
      if (writes && runLocked) return runLocked;
      if (writes && !branch) { const closed = await closedMain(env, owner, repo, user); if (closed) return closed; }
      if ((writes || p[5] === "ws") && !branch && a.write) { const closed = closedPolicy(owner, path, user); if (closed) return closed; }
      // On the desktop, a push to the repo's git from outside reaches main's files when they're opened or
      // committed, so a commit here never writes their old lines back over it (#773).
      if (!branch && (p[5] === "commit" || (p[5] === "file" && req.method === "GET")) && mirrorsOn(env)) await landPushes(env, owner, repo).catch(() => {});
      // One whose edits here clashed with a push waits for the owner to pick a side, so it can't undo the push (#788).
      if (!branch && p[5] === "commit" && mirrorsOn(env) && await pushHolds(env, owner, repo, path))
        return fail("PushClash", `a push to this repo's git changed the same lines as edits here: keep yours or take the pushed ones, then commit`, { pushClash: path });
      // Hiding lines is the crew's; showing them again (to git and search on the next commit) the owner's.
      const sent = writes ? await req.text() : undefined;
      // The few fields read here; the file's Durable Object checks the whole body.
      const said = check(obj({ private: maybe(bool()), wait: maybe(raw), soft: maybe(raw) }), parseJson<unknown>(sent, null)) ?? {};
      if (p[5] === "private" && req.method === "POST") {
        const on = said.private;
        if (typeof on !== "boolean") return fail("BadInput", "{lines, private: true|false}, please");
        if (!on && user !== owner) return fail("OwnerOnly", "only the owner makes private lines public");
      }
      // No waiting in line here while holding lines in another file: that's how two waiters end up
      // waiting on each other for ever. The file itself refuses it for lines held in it (file-do.ts).
      if (p[5] === "claims" && req.method === "POST" && user) {
        const holding = said.wait && !said.soft ? await heldElsewhere(env, user, [owner, repo, path]) : [];
        if (holding.length) return fail("HoldingLines", `you hold lines in ${holding.map((h) => h.path).join(", ")}: let go of them before you wait in line here, or work elsewhere`, { holding });
      }
      // How the path takes live edits (#1011), read as the merge reads it: main's .gitattributes over the defaults.
      const pol = (p[5] === "ops" || p[5] === "ws" || (p[5] === "claims" && req.method === "POST")) && a.write ? await pathPolicy(env, owner, repo, path, user!) : undefined;
      const live = pol?.live;
      // A repo that ranks its agents (codesplitter-order=rank) lets a higher rank step ahead of lower ones in line.
      const rank = pol?.order === "rank" && p[5] === "claims" ? String(rankOf(pol.rank, user ?? "anon")) : undefined;
      if (p[5] === "ws") {
        // The DO learns who this socket is, and whether it may write, from us.
        const h = new Headers(req.headers);
        h.set("x-codesplitter-user", user ?? "anon");
        // On a protected main (#1426) the crew's socket reads: edits go on a branch, as the HTTP routes say.
        const frozen = a.write && !branch && await mainClosed(env, owner, repo, user);
        h.set("x-codesplitter-write", a.write && !frozen && !runLocked ? "1" : "0");
        h.set("x-codesplitter-crew", a.write ? "1" : "0");
        live ? h.set("x-codesplitter-live", live) : h.delete("x-codesplitter-live");
        branch ? h.delete("x-codesplitter-file") : h.set("x-codesplitter-file", encodeURIComponent(JSON.stringify([owner, repo, path])));
        // A branch's copy learns which branch it is, to stamp when the branch last changed (checks.ts).
        branch ? h.set("x-codesplitter-branch", encodeURIComponent(JSON.stringify([owner, repo, branch]))) : h.delete("x-codesplitter-branch");
        // Its edits count against the edit limit, as the HTTP ones do (the DO counts them).
        const as = a.write ? counted(req, "edit", user, admin) : null;
        as ? h.set("x-codesplitter-limit-as", as) : h.delete("x-codesplitter-limit-as");
        // A socket from the internet notes its first edit as the person's "wrote code" step (insights.ts).
        a.write && user && req.headers.has("cf-connecting-ip") ? h.set("x-codesplitter-step-as", user) : h.delete("x-codesplitter-step-as");
        return fileStub(env, owner, repo, path, branch).fetch(new Request(req.url, { headers: h }));
      }
      // Only the crew reads private lines; everyone else gets placeholders.
      // A deploy restarts every Durable Object: a call cut by it (the stub throws) is told to come back, not given a 500.
      const res = await toFile(env, owner, repo, path, user ?? "anon", p[5]!, { method: req.method, body: sent, headers: { "x-codesplitter-crew": a.write ? "1" : "0", ...(live && { "x-codesplitter-live": live }), ...(rank !== undefined && { "x-codesplitter-rank": rank }) } },
        url.searchParams.has("rev") ? `?${new URLSearchParams({ rev: url.searchParams.get("rev")! })}` : url.searchParams.has("since") ? `?${new URLSearchParams({ since: url.searchParams.get("since")! })}` : p[5] === "file" && (url.searchParams.has("from") || url.searchParams.has("limit")) ? `?${new URLSearchParams([...url.searchParams].filter(([k]) => k === "from" || k === "limit"))}` : "", branch).catch((e: unknown) => { console.error("codeSplitter: file call failed", String((e as Error)?.message ?? e)); return null; });
      if (!res) return json({ error: UPDATING, updating: true, retryAfter: UPDATE_RETRY_S }, 503, { "retry-after": String(UPDATE_RETRY_S) });
      if (p[5] === "private" && req.method === "POST" && res.ok) {
        // From the first private line on, the crew has a remote of its own to clone and deploy from.
        if (said.private === true) {
          await ensureCrewRemote(env, owner, repo).catch(() => null);
          // Search holds the text of the last commit: put the file back in with these lines blank now, not at its next commit.
          const open = await toFile(env, owner, repo, path, "anon", "file", { headers: { "x-codesplitter-crew": "0" } }).catch(() => null);
          const doc = open?.ok ? await docIn(open) : null;
          if (doc) await indexFile(env, owner, repo, path, text(doc)).catch(() => null);
          // Git's HEAD holds the last commit's text until the file's next commit: push that commit again with these lines blank.
          if (!branch) {
            const hid = await toFile(env, owner, repo, path, user!, "hidden", { method: "POST", body: sent });
            const files = await readJson(hid, FileTexts);
            if (files) await pushCatalogue(env, owner, repo, path, files, user!, "hide private lines").catch(() => null);
          }
        }
        // Open branches' copies of the file hide the same lines.
        const { results } = await env.DB.prepare(`SELECT b.name FROM branch_files f ${branchOf("f")} WHERE f.owner = ? AND f.repo = ? AND f.path = ? AND b.status = 'open'`).bind(owner, repo, path).all<{ name: string }>();
        for (const { name } of results) await toFile(env, owner, repo, path, user!, "private", { method: "POST", body: sent }, "", name);
        return res;
      }
      if (p[5] === "commit" && res.ok) {
        // Index what was committed, not every keystroke; git and search get private lines blank,
        // the crew's remote the real text.
        const got = await readJson(res, FileCommitted);
        if (!got) return json({ error: `${path}: its commit did not read` }, 502);
        const { commit, content, published } = got;
        await indexFile(env, owner, repo, path, published);
        await env.DB.prepare("DELETE FROM uncommitted WHERE owner = ? AND repo = ? AND path = ?").bind(owner, repo, path).run().catch(() => {});
        // The catalogue entry stands even if the push fails; the next push that lands carries it,
        // and if git is full, it starts fresh (fresh.ts) and the file lands there.
        // An agent's lines carry its run's why as a git note (why.ts); private lines keep its words out.
        const note = await commitNote(env, owner, repo, path, commit.writers ?? [], content === published).catch(() => null);
        const git = await pushCatalogue(env, owner, repo, path, { content, published }, user!, commit.message, note).catch((e: Error) => ({ error: e.message }));
        // The Commits panel shows git's sha, the one Backups and git show (#7044); one still waiting learns it when it lands.
        if (git && !("error" in git)) await learnGit(env, owner, repo, path, git.commit, commit.sha);
        await startIfFull(env, owner, repo).catch(() => null);
        // The owner's own commit ships, when they turned that on (deploy.ts). A commit of nothing new made no git commit: nothing to tell.
        if (git && !("error" in git) && (git.commits.length || git.deployCommit)) {
          await emit(env, owner, repo, "commit", user!, {
            ref: "refs/heads/main", before: git.parent ?? "0".repeat(40), after: git.commit, created: !git.parent, pusher: { name: user! },
            head_commit: { id: git.commit, message: commit.message, timestamp: new Date().toISOString(), author: { name: user!, username: user! }, added: git.parent ? [] : [path], modified: git.parent ? [path] : [], removed: [] },
          });
          // The owner's commit of a file only they edited since its last commit: a hosted deploy may run it (deploy-review.ts).
          // "upstream" is the file's lines as git already held them (archive.ts materialize), a commit the review walks on its own.
          // A token (a prompt-injected agent may hold one) is not the owner reading it, so its commits wait for an approval.
          if (user === owner && !byToken(req) && !user.startsWith("agent-") && git.deployCommit && commit.writers?.every((w) => w === owner || w === "upstream")) await clearOwn(env, owner, repo, git.deployCommit);
          await deployOnCommit(env, owner, repo, user);
          await startChecks(env, owner, repo, "main", git.commit, user!, [path]);
          // A mirror hands the commit upstream now, if upstream's there to take it.
          await kickMirror(env, owner, repo);
        }
        return json({ ...commit, git } satisfies Of<typeof CommitReply>);
      }
      return res;
    }
  }

  // GET /api/search?q=[&repo=owner/name]  committed code you are allowed to see, in one repo or across them (search.ts)
  if (p[1] === "search" && !p[2] && req.method === "GET") {
    const q = url.searchParams.get("q") ?? "", only = url.searchParams.get("repo");
    if (!only) return json(await searchAll(env, user, q));
    const [o, r] = only.split("/");
    if (!o || !r || !(await access(env, o, r, user)).read) return fail("NoSuchRepo", "not found");
    return json(await searchRepo(env, o, r, q));
  }

  // POST /api/playlists {title}
  if (p[1] === "playlists" && !p[2] && req.method === "POST") {
    if (!user) return fail("SignInFirst", "sign in first");
    const { title } = await body<"title">();
    if (typeof title !== "string" || !title.trim()) return fail("BadInput", "title required");
    const r = await env.DB.prepare("INSERT INTO playlists (owner, title) VALUES (?, ?) RETURNING id").bind(user, title.trim().slice(0, 80)).first<{ id: number }>();
    return json({ id: r!.id, owner: user, title }, 201);
  }
  // POST /api/playlists/:id/tracks {owner, repo, path, from, to, note}
  if (p[1] === "playlists" && p[2] && p[3] === "tracks" && req.method === "POST") {
    const pl = await env.DB.prepare("SELECT * FROM playlists WHERE id = ?").bind(Number(p[2])).first<{ id: number; owner: string; title: string }>();
    if (!pl || pl.owner !== user) return fail("NotYourCollection", "not your playlist");
    const t = await body<"owner" | "repo" | "path" | "from" | "to" | "note">();
    if (typeof t.owner !== "string" || typeof t.repo !== "string" || typeof t.path !== "string" || typeof t.from !== "number" || typeof t.to !== "number"
      || (t.note !== undefined && typeof t.note !== "string")) return fail("BadInput", "owner, repo, path, from and to required");
    if (!(await access(env, t.owner, t.repo, user)).read) return fail("NoSuchRepo", "not found");
    const m = await materialize(env, t.owner, t.repo, t.path);
    if ("error" in m) return unread(m);
    const from = Math.max(1, Math.floor(t.from)), to = Math.max(from, Math.floor(t.to));
    const lines = await fileLines(env, t.owner, t.repo, t.path, user!, true);
    const first = lines[from - 1], last = lines[Math.min(to, lines.length) - 1];
    if (!first || !last) return fail("BadInput", "no such lines");
    await env.DB.prepare("INSERT INTO tracks (playlist, owner, repo, path, from_line, to_line, from_id, to_id, note) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)")
      .bind(pl.id, t.owner, t.repo, t.path, from, to, first.id, last.id, (t.note ?? "").slice(0, 280)).run();
    return json({ ok: true }, 201);
  }
  // GET /api/playlists/:id  each track with its lines as they are now
  if (p[1] === "playlists" && p[2] && req.method === "GET") {
    const pl = await env.DB.prepare("SELECT * FROM playlists WHERE id = ?").bind(Number(p[2])).first<{ id: number; owner: string; title: string }>();
    if (!pl) return fail("NoSuchCollection", "not found");
    const { results } = await env.DB.prepare("SELECT * FROM tracks WHERE playlist = ? ORDER BY id").bind(pl.id).all();
    const tracks = await Promise.all(results.map(async (t: any) => {
      // A track pointing into a repo that went private just disappears for you; private lines are placeholders unless you're crew.
      const can = await access(env, t.owner, t.repo, user);
      if (!can.read || (token?.repo && token.repo !== `${t.owner}/${t.repo}`)) return null;
      const lines = await fileLines(env, t.owner, t.repo, t.path, user ?? "anon", can.write);
      // Follow the lines by id; if either end was deleted, fall back to the numbers.
      const i = lines.findIndex((l) => l.id === t.from_id), j = lines.findIndex((l) => l.id === t.to_id);
      const [a, b] = i >= 0 && j >= i ? [i, j + 1] : [t.from_line - 1, t.to_line];
      return { ...t, from_line: a + 1, to_line: b, lines: lines.slice(a, b) };
    }));
    return json({ ...pl, tracks: tracks.filter(Boolean) });
  }

  return fail("NoSuchRoute", "not found");
}

const app = {
  // Inbound TCP (worker.connect in rustybuns.config.ts): git over ssh://, through the SshGate's sshd container.
  connect(socket: Socket, env: Env): Promise<void> { return sshConnect(socket, env); },
  // Each answer to the internet is tallied for the admins' insights page (insights.ts), after it's sent.
  async fetch(req: Request, env: Env, ctx?: { waitUntil(p: Promise<unknown>): void }): Promise<Response> {
    hearPushes(env);
    const start = performance.now(), p = new URL(req.url).pathname.split("/").filter(Boolean);
    // Signing in or out, claiming a handle or deleting the account forgets the cookie's cached handle, before and after (identity.ts).
    const churn = p[0] === "api" && changesSession(req.method, p);
    if (churn) forgetSession(req, env);
    let res: Response;
    try { res = secured(await route(req, env)); }
    catch (e) { if (churn) forgetSession(req, env); if (tallied(req)) { const t = record(env, req, 500, !!ctx); if (ctx) ctx.waitUntil(t); else await t; } throw e; }
    if (churn) forgetSession(req, env);
    if (tallied(req)) { const t = record(env, req, res.status, !!ctx); if (ctx) ctx.waitUntil(t); else await t; }
    if (p[0] !== "api") return res;
    // A 401 that names no challenge leads an agent nowhere: point it at the OAuth metadata (RFC 9728).
    if (res.status === 401 && !res.headers.has("www-authenticate")) {
      const out = new Response(res.body, res);
      out.headers.set("www-authenticate", `Bearer realm="codeSplitter", resource_metadata="${new URL(req.url).origin}/.well-known/oauth-protected-resource"`);
      res = out;
    }
    return withTiming(req, res, start);
  },

  // The Cron Triggers (rustybuns.config.ts crons). Hourly: each repo's dependency doctor runs
  // when it's due, the supply-chain watch looks around, each fresh start under way takes its steps, rate-limit windows that have ended are cleared out, and any queued request
  // whose message went missing runs if its line has room.
  async scheduled(c: { cron?: string }, env: Env, ctx: { waitUntil(p: Promise<unknown>): void }) {
    // Every five minutes on the desktop, mirrors whose turn has come sync with upstream (mirror.ts).
    // Shas sent up to GitHub get their Actions results polled in (checks.ts).
    // The desktop runs any checks still queued here (ci-runner.ts).
    // Pushes are heard from the first tick, should no request have come in since the app started (#788).
    hearPushes(env);
    if (c.cron === MIRRORS) { if (mirrorsOn(env)) ctx.waitUntil(syncDue(env).then(() => pollGithub(env))); if (desktopRuns(env)) ctx.waitUntil(kickQueued(env)); return; }
    if (c.cron !== HOURLY) return;
    ctx.waitUntil(scheduledDoctor(env, (r) => app.fetch(r, env)));
    // The supply-chain watch: agent platforms' status pages, and new malicious-package advisories against every repo (watch.ts).
    ctx.waitUntil(scheduledWatch(env, (r) => app.fetch(r, env)));
    // Each dug fork asks GitHub whether its upstream moved on (listen.ts).
    ctx.waitUntil(hearDue(env));
    ctx.waitUntil(sweepLimits(env));
    ctx.waitUntil(sweepTraffic(env));
    ctx.waitUntil(sweepLineEvents(env));
    ctx.waitUntil(sweepConflicts(env));
    ctx.waitUntil(sweepCharts(env));
    // Dexter: today's and yesterday's rollup, then what is past its keep and each repo past its newest 5,000 runs (dexter.ts).
    ctx.waitUntil(import("./dexter.ts").then((d) => d.sweepDexter(env)));
    ctx.waitUntil(sweepOAuth(env));
    if (accountsOn(env)) ctx.waitUntil(sweepSessions(env));
    ctx.waitUntil(drainJobs(env, (r) => app.fetch(r, env)));
    ctx.waitUntil(advanceAll(env, Date.now() + 10 * 60_000));
    // Check runs a runner claimed and then went quiet on go back in the queue (a claim does this too).
    // and ones no runner has picked up in hours are cancelled, so the merge gate isn't left waiting on them.
    // Then the built-in runner of each repo with runs still queued is woken, in case a kick went missing.
    ctx.waitUntil(requeueStale(env).then(() => expireQueued(env)).then(() => kickQueued(env)));
    // Files the vector index doesn't have as committed yet (search.ts); nothing without it.
    ctx.waitUntil(embedDue(env).catch(() => null));
  },

  // The queues (rustybuns.config.ts): JOBS runs queued requests whose turn has come, and hosted agent runs;
  // FIXES is fix tasks (heal.ts), agent messages too, so they take the JOBS branch below;
  // HOOKS is one webhook try per message. A batch is all one queue's, told apart by its
  // messages, since a stage's queues may be named otherwise.
  async queue(batch: { messages: readonly { body: unknown; ack(): void }[] }, env: Env) {
    // ARTIFACT_EVENTS: what Artifacts says about its repos; only pushes are heard for now (push-events.ts).
    if (batch.messages.some((m) => artifactsEvent(m.body))) await logPushes(env, batch.messages.flatMap((m) => pushedEvent(m.body) ?? []));
    else if (batch.messages.some((m) => typeof (m.body as DigMessage)?.dig === "string")) await runDigs(batch as Parameters<typeof runDigs>[0], env);
    else if (batch.messages.some((m) => typeof (m.body as JobMessage)?.job === "number" || typeof (m.body as AgentMessage)?.agent === "number" || typeof (m.body as DigestMessage)?.digest === "string" || reviewOf(m.body))) {
      // JOBS: hosted agent runs (agent-routes.ts), the pipeline's AI reviews (pipeline-hooks.ts) and feed digests (feed.ts) beside queued requests.
      const agents = batch.messages.filter((m) => typeof (m.body as AgentMessage)?.agent === "number") as { body: AgentMessage; ack(): void }[];
      const jobs = batch.messages.filter((m) => typeof (m.body as JobMessage)?.job === "number") as { body: JobMessage; ack(): void }[];
      const digests = batch.messages.filter((m) => typeof (m.body as DigestMessage)?.digest === "string") as { body: DigestMessage; ack(): void }[];
      const reviews = batch.messages.filter((m) => reviewOf(m.body));
      await Promise.all([runQueuedAgents(agents, env, (r) => app.fetch(r, env)), runQueuedReviews(reviews, env), runJobs({ messages: jobs }, env, (r) => app.fetch(r, env)), runQueuedDigests(digests, env)]);
    }
    else await deliverHooks(batch as { messages: readonly { body: HookMessage; ack(): void }[] }, env);
  },
};

export default app;

/**
 * The claims `who` holds in files other than `here` (on main, across repos), from D1's `held`
 * rows, each checked with its file: the file is the truth, and a row whose claim has gone is dropped.
 */
async function heldElsewhere(env: Env, who: string, here: [string, string, string]) {
  const { results } = await env.DB.prepare("SELECT owner, repo, path, id FROM held WHERE who = ? AND NOT (owner = ? AND repo = ? AND path = ?) LIMIT 20")
    .bind(who, ...here).all() as { results: { owner: string; repo: string; path: string; id: string }[] };
  const out: typeof results = [], now = Date.now();
  for (const h of results) {
    const claims = await toFile(env, h.owner, h.repo, h.path, who, "claims").then((r) => readJson(r, ClaimsReply)).catch(() => null);
    if (claims?.some((c) => c.id === h.id && c.who === who && !c.soft && (c.until === null || c.until > now))) out.push(h);
    else if (claims) await env.DB.prepare("DELETE FROM held WHERE owner = ? AND repo = ? AND path = ? AND id = ?").bind(h.owner, h.repo, h.path, h.id).run();
  }
  return out;
}
