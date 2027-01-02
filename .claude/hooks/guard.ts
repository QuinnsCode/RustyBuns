// PreToolUse hook (wired in .claude/settings.json): stops an agent reading secrets, printing the
// environment, pushing to main or tags, deleting shared branches and worktrees, or changing the repo's
// rulesets, secrets and release workflows through gh. The deny-list there matches command prefixes; this catches
// the same things inside `a && b`, `$(...)`, `FOO=1 env`, `git -C dir push`, and Read/Grep paths.
// A speed bump, not a sandbox: a script the agent writes can still read a file. Exit 2 blocks the
// call and shows stderr to the agent.
import { closeSync, openSync, readFileSync, readSync, realpathSync } from "node:fs";
import { homedir } from "node:os";
import { basename, dirname, relative, resolve } from "node:path";
import { valveFile, valveOf } from "../../scripts/remote-ci.ts";
import { blockers } from "../../scripts/after-line.ts";
import { smallCopy } from "./small-image.ts";
import { firstTry, hireTask, thin } from "./thin-hire.ts";
import { type Of, arr, maybe, obj, opt, or, raw, rec, str } from "../../packages/util/src/guard.ts";

/** What Claude Code sends a PreToolUse hook on stdin: the tool, its arguments, and where it runs. */
export const HookInput = obj({ tool_name: str(200), tool_input: or(rec(raw), {}), cwd: opt(str(4096)) });
export type HookInput = Of<typeof HookInput>;
type BranchOf = (cwd: string) => string | null;

const MAIN = new Set(["main", "master"]);
const SAFE_ENV = new Set([".env.schema", ".env.example"]);
// Commands that print, copy, link, pack or upload a file they're given, and interpreters that would read one.
const READERS = new Set(["cat", "head", "tail", "less", "more", "bat", "grep", "rg", "egrep", "fgrep", "sed", "awk",
  "source", ".", "cp", "base64", "xxd", "od", "strings", "nl", "sort", "uniq", "cut", "jq", "diff", "tac", "open",
  "ln", "mv", "tar", "zip", "gzip", "rsync", "scp", "install", "curl", "wget", "tee", "xargs", "split",
  "paste", "column", "rev", "hexdump", "comm",
  "bun", "node", "deno", "python", "python3", "ruby", "perl", "php", "sh", "bash", "zsh"]);
// Credential files outside the repo that every agent, running as you, could otherwise read: the gh login,
// npm and wrangler tokens, the agent CLIs' own logins, ssh and cloud keys.
const HOME_SECRETS = [/\/\.config\/gh\/hosts\.yml$/, /\/\.npmrc$/, /\/\.wrangler\/config\//, /\/\.codex\/auth\.json$/,
  /\/\.claude\/\.credentials\.json$/, /\/\.local\/share\/opencode\/auth\.json$/, /\/\.pi\/[^/]*auth[^/]*$/,
  /\/\.ssh\/(?!config$|known_hosts$)[^/]+$/, /\/\.aws\/credentials$/, /\/\.netrc$/, /\/\.config\/op\//, /\/\.docker\/config\.json$/,
  /\.(pem|p12|pfx)$/, /\/id_(rsa|ed25519|ecdsa|dsa)$/];
// Script text that dumps the whole environment: `process.env` or `os.environ` not followed by a name.
const ENV_DUMP = /\b(?:process\.env|Bun\.env|os\.environ|Deno\.env\.toObject\(\)|ENV\.to_h)\b(?!\s*[.[])/;
const ONE_LINERS = new Set(["bun", "node", "deno", "python", "python3", "ruby", "perl"]);

/**
 * The office's own data: config and session secret, hook tokens, people's sign-ins (homes/), every terminal's
 * scrollback and the chat log. Everything under a `.agent-office/` except `worktrees/`, where the agents work.
 */
export const officeData = (abs: string) => /\/\.agent-office\/(?!worktrees(\/|$))/.test(abs) || abs.endsWith("/.agent-office");

const atHome = (p: string) => p.replace(/^(~|\$HOME)(?=\/|$)/, homedir());

export function secretPath(p: string, cwd = process.cwd()): boolean {
  // a glob that would reach one (`.env*`, `.en[v]`, `.e''nv`) is read as the plainest name it covers
  const abs = resolve(cwd, atHome(p).replace(/['"\\]/g, "").replace(/\[(.)[^\]]*\]/g, "$1").replace(/[*?]/g, ""));
  const name = basename(abs).toLowerCase(); // the Mac's disk takes `.ENV` for `.env`
  if (name === ".env" || (name.startsWith(".env.") && !SAFE_ENV.has(name))) return true;
  if (name.startsWith(".dev.vars")) return true;
  if (/^\/proc\/[^/]+\/environ$/.test(abs)) return true;
  if (/\/\.alchemy\/state(\/|$)/.test(abs)) return true;
  if (HOME_SECRETS.some((re) => re.test(abs))) return true;
  return officeData(abs);
}

// `\cat`, `c''at` and `"cat"` are `cat`.
const unquote = (t: string) => t.replace(/\\(?=[a-z])|['"]/gi, "");

// Rough shell split: one token list per simple command. Good enough for a guard.
export function segments(cmd: string): string[][] {
  return cmd
    .replace(/\$\(|`|\(|\)|\{|\}/g, ";")
    .split(/&&|\|\||[;|\n&]/)
    .map((s) => s.trim().split(/\s+/).filter(Boolean).map(unquote))
    .filter((s) => s.length);
}

// The index past the `)` that closes the `(` at `open`, or the end.
function closing(s: string, open: number): number {
  for (let i = open, depth = 0; i < s.length; i++) {
    if (s[i] === "(") depth++;
    else if (s[i] === ")" && --depth === 0) return i;
  }
  return s.length;
}

// The second reading, of whole words: a quoted value, `{owner}`, `${VAR}` or `$(...)` stays inside its word (what a
// `$(...)` runs is a command of its own), a backslash at a line's end joins the lines, and a heredoc's body is left
// to the rough split above. Both are checked, so neither's mistakes let a command through.
export function words(cmd: string): string[][] {
  const out: string[][] = [], heredocs: string[] = [];
  const s = cmd.replace(/\\\r?\n/g, "");
  let seg: string[] = [], word = "", open = false, quote = "";
  const end = () => { if (open) seg.push(word); word = ""; open = false; };
  const cut = () => { end(); if (seg.length) out.push(seg); seg = []; };
  const add = (x: string) => { word += x; open = true; };
  for (let i = 0; i < s.length; i++) {
    const c = s[i]!, next = s[i + 1];
    if (quote === "'") { if (c === "'") quote = ""; else add(c); continue; }
    if (c === "\\") { add(s[++i] ?? ""); continue; }
    if ((c === "$" && next === "(") || (c === "`" && s.indexOf("`", i + 1) > 0)) {
      const from = c === "`" ? i + 1 : i + 2, to = c === "`" ? s.indexOf("`", i + 1) : closing(s, i + 1);
      out.push(...words(s.slice(from, to)));
      add("$_"); i = to; continue;
    }
    if (c === "$" && next === "{" && s.indexOf("}", i) > 0) { const k = s.indexOf("}", i); add("$" + s.slice(i + 2, k)); i = k; continue; }
    if (quote) { if (c === quote) quote = ""; else add(c); continue; }
    if (c === "'" || c === '"') { quote = c; open = true; continue; }
    if (c === "<" && next === "<") {
      const doc = /^<<-?[ \t]*(['"]?)([\w.-]+)\1/.exec(s.slice(i));
      if (doc) { heredocs.push(doc[2]!); i += doc[0].length - 1; continue; }
      add("<<<"); i += 2; continue;
    }
    if (c === "#" && !open) { const k = s.indexOf("\n", i); i = (k < 0 ? s.length : k) - 1; continue; }
    if (c === "\n") {
      cut();
      for (const d of heredocs.splice(0)) {
        const m = new RegExp(`^\\t*${d.replaceAll(".", "\\.")}$`, "m").exec(s.slice(i + 1));
        i = m ? i + m.index + m[0].length : s.length;
      }
      continue;
    }
    if (";|&()".includes(c) || ("{}".includes(c) && !open && /^[\s;]?$/.test(next ?? ""))) { cut(); continue; }
    if (/\s/.test(c)) end();
    else add(c);
  }
  cut();
  return out;
}

// Words that stand in front of a command without being it.
const KEYWORDS = new Set(["then", "do", "else", "elif", "if", "while", "until", "!"]);
const PREFIXES = new Set(["sudo", "command", "exec", "time", "nohup", "bunx", "npx", ...KEYWORDS]);

// Drop `FOO=1`, `sudo`, `then`, `timeout 60`, `env [opts] FOO=1` etc. in front of the real command.
function strip(t: string[]): { rest: string[]; bareEnv: boolean } {
  let i = 0;
  for (;;) {
    const w = t[i];
    if (w === undefined) break;
    if (/^\w+=/.test(w) || PREFIXES.has(w)) { i++; continue; }
    if (w === "nice") { i += t[i + 1] === "-n" ? 3 : 1; continue; }
    if (w === "timeout" || w === "gtimeout") {
      i++;
      while (t[i]?.startsWith("-")) i += /^-[sk]$/.test(t[i]!) ? 2 : 1;
      i++; // the duration
      continue;
    }
    if (w === "env") {
      i++;
      while (t[i] !== undefined && (t[i]!.startsWith("-") || /^\w+=/.test(t[i]!))) i += t[i] === "-u" ? 2 : 1;
      if (t[i] === undefined) return { rest: [], bareEnv: true };
      continue;
    }
    break;
  }
  return { rest: t.slice(i), bareEnv: false };
}

// The repo's tags (.github/rulesets/tags.json), which `git push origin v1.2.3` names without saying `tag`.
const TAG_NAME = /^v\d+\.\d+|-v\d+\.\d+|^contest-submission$/;

function gitPush(t: string[], cwd: string, branchOf: BranchOf): string | null {
  let i = 1, dir = cwd;
  while (t[i]?.startsWith("-")) {
    if (t[i] === "-C") dir = resolve(dir, t[i + 1] ?? ".");
    i += t[i] === "-C" || t[i] === "-c" ? 2 : 1;
  }
  if (t[i] !== "push") return null;
  const pos: string[] = [];
  for (let j = i + 1; j < t.length; j++) {
    const a = t[j]!;
    if (a === "--force" || /^-[a-z]*f[a-z]*$/.test(a)) return "force push (use --force-with-lease on your own branch)";
    if (["--tags", "--follow-tags", "--mirror", "--all"].includes(a)) return `push ${a}`;
    if (a === "-o" || a === "--push-option" || a === "--repo" || a === "--receive-pack") { j++; continue; }
    if (!a.startsWith("-")) pos.push(a);
  }
  const refs = pos.slice(1);
  const current = () => branchOf(dir);
  if (!refs.length) return MAIN.has(current() ?? "") ? "push from main" : null;
  if (t.slice(i + 1).some((a) => a === "--delete" || a === "-d")) return "delete a remote branch";
  for (const r of refs) {
    if (r === "tag" || r.includes("refs/tags/")) return "push a tag";
    if (r.startsWith(":")) return "delete a remote branch";
    if (r.startsWith("+")) return "force push (+refspec)";
    const dst = (r.includes(":") ? r.slice(r.indexOf(":") + 1) : r).replace(/^(refs\/)?heads\//, "");
    if (MAIN.has(dst) || (dst === "HEAD" && MAIN.has(current() ?? ""))) return "push to main";
    if (TAG_NAME.test(dst)) return "push a tag";
  }
  return null;
}

// Every worktree shares one .git, so these reach other agents' work, or the hooks that run for them.
function gitShared(t: string[]): string | null {
  let i = 1;
  while (t[i]?.startsWith("-")) i += t[i] === "-C" || t[i] === "-c" ? 2 : 1;
  const [sub, a] = [t[i], t[i + 1]];
  if (sub === "worktree" && (a === "remove" || a === "prune")) return `git worktree ${a} (the office sends workers home)`;
  if (sub === "branch") {
    const flags = t.slice(i + 1).filter((x) => x.startsWith("-"));
    const short = (f: string) => flags.some((x) => /^-[a-zA-Z]+$/.test(x) && x.includes(f));
    if (short("D") || ((flags.includes("--delete") || short("d")) && (flags.includes("--force") || short("f"))))
      return "force-delete a branch (git branch -d deletes a merged one)";
  }
  if (sub === "remote" && ["set-url", "remove", "rm", "rename"].includes(a ?? "")) return `git remote ${a} (every worktree pushes to the shared remotes)`;
  if (t.some((x) => /^core\.hookspath/i.test(x))) return "change the shared git hooks";
  // config keys that run a command in every worktree (fsmonitor, pager, external diff, filters, ssh, credential helpers), or pull in a file
  if (sub === "config" && !t.slice(i + 1).some((x) => /^(--get|--get-all|--get-regexp|-l|--list|--show-origin|--unset)/.test(x)) &&
    t.slice(i + 1).some((x) => /^(core\.(fsmonitor|pager|editor|sshcommand|askpass|gitproxy)|diff\.external|difftool\.|mergetool\.|filter\.|credential\.|include(if)?\.|alias\.|sequence\.editor|gpg\.program|ssh\.)/i.test(x)))
    return "set a git config key that runs a command in every worktree (the office shares one .git)";
  // keys that repoint a remote or run a program on merge or fetch: reading one is fine, so only with a value
  if (sub === "config") {
    const k = t.findIndex((x, j) => j > i && /^(merge\..+\.driver|remote\..+\.(url|pushurl|receivepack|uploadpack)|url\..+\.(insteadof|pushinsteadof)|core\.attributesfile|protocol\.)/i.test(x));
    const value = k < 0 ? undefined : t[k + 1];
    if (value !== undefined && !/^(-|\d?>)/.test(value) && !t.some((x) => /^--(get|unset)/.test(x))) return `set ${t[k]} in the shared .git/config`;
  }
  return null;
}

// Other ways to the GitHub login: gh's own print flag, git's credential store, the keychain gh writes it to.
function tokenGrab(c: string, t: string[]): string | null {
  if (c === "gh" && t[1] === "auth" && t[2] === "status" && t.some((x) => x === "-t" || x === "--show-token")) return "print the GitHub token (gh auth status -t)";
  if (c === "git" && t.includes("credential") && t.some((x) => x === "fill" || x === "get")) return "read git's stored credentials";
  if (c === "git" && t.some((x) => /^credential-(osxkeychain|store|cache|manager)/.test(x)) && t.some((x) => x === "get")) return "read git's stored credentials";
  if (c === "security" && t.some((x) => /^(find|dump)-/.test(x))) return "read the keychain";
  if (c === "gh" && t[1] === "config" && t[2] === "get" && t.includes("oauth_token")) return "print the GitHub token (gh config get oauth_token)";
  return null;
}

// gh calls that change who can merge, what gates a merge, or where secrets go. The owner makes these.
const GH_ADMIN = /\/(rulesets|protection|environments|secrets|variables|collaborators|hooks|keys|releases|merges|contents|git\/tags|pending_deployments|deployment_protection_rule|permissions|transfer)(\/|$)|^repos\/([^/]+\/[^/]+|\$[^/]*)$/;
// Writes that move main or make a tag through the API, around the git guard above, and dispatching a release workflow.
const GH_REFS = /\/git\/refs\/(heads\/(main|master)|tags)(\/|$)|\/(desktop-drop|npm-publish)[^/]*\/dispatches$/;
function ghAdmin(t: string[]): string | null {
  // `gh -R owner/repo release create` is `gh release create`
  const [, a1, a2] = t.filter((x, k) => !["-R", "--repo"].includes(x) && !["-R", "--repo"].includes(t[k - 1] ?? "") && !x.startsWith("--repo="));
  if (a1 === "pr" && a2 === "merge" && t.includes("--admin")) return "gh pr merge --admin";
  if (a1 === "pr" && (a2 === "merge" || a2 === "close") && t.some((x) => x.startsWith("--delete-branch") || /^-[smr]*d[smr]*$/.test(x)))
    return "delete a PR's remote branch (--delete-branch)";
  // A PR on another PR's branch closes unmerged when that one merges and its branch is deleted: every PR goes on main.
  if (a1 === "pr" && (a2 === "create" || a2 === "edit")) {
    const k = t.findIndex((x) => x === "--base" || x === "-B");
    const base = k >= 0 ? t[k + 1] : t.find((x) => x.startsWith("--base="))?.slice(7);
    if (base !== undefined && base !== "main") return `a PR based on ${base} (stacked): base every PR on main`;
  }
  if ((a1 === "secret" || a1 === "variable" || a1 === "ruleset") && a2 !== "list" && a2 !== "view" && a2 !== "check")
    return `gh ${a1} ${a2 ?? ""}`.trim();
  if (a1 === "repo" && (a2 === "edit" || a2 === "delete" || a2 === "rename" || a2 === "archive")) return `gh repo ${a2}`;
  if (a1 === "release" && a2 !== "list" && a2 !== "view" && a2 !== "download") return `gh release ${a2 ?? ""}`.trim();
  if (a1 === "workflow" && (a2 === "disable" || (a2 === "run" && t.some((x) => /desktop-drop|npm-publish/.test(x)))))
    return `gh workflow ${a2} of a release workflow`;
  if (a1 === "api") {
    // the endpoint by its shape: a header like `Accept: application/vnd.github+json` has a slash too
    const args = t.slice(2).map((x) => x.replace(/^https:\/\/api\.github\.com/, "").replace(/^\//, "").replace(/\?.*/, ""));
    const path = args.find((x) => /^(repos|orgs|user)(\/|$)/.test(x)) ?? args.find((x) => !x.startsWith("-") && x.includes("/")) ?? "";
    const m = t.findIndex((x) => x === "-X" || x === "--method");
    const method = (m >= 0 ? t[m + 1] : t.find((x) => /^(-X|--method=)\w+/.test(x))?.replace(/^(-X|--method=)/, "")) ?? "";
    const writes = (method && method.toUpperCase() !== "GET") || t.some((x) => /^(-f|-F|--field|--raw-field|--input)/.test(x));
    if (writes && (GH_ADMIN.test(path) || GH_REFS.test(path))) return `gh api write to ${path}`;
    if (writes && path.endsWith("/git/refs") && t.some((x) => /^ref=refs\/(tags\/|heads\/(main|master)$)/.test(x))) return `gh api write to ${path}`;
    if (method.toUpperCase() === "DELETE" && /\/git\/refs\//.test(path)) return `gh api delete of ${path}`;
    // GraphQL has no path to check: a mutation can do all of the above
    if (t.includes("graphql") && t.some((x) => /\bmutation\b/.test(x))) return "gh api graphql mutation";
  }
  return null;
}

function checkBash(cmd: string, cwd: string, branchOf: BranchOf, depth = 0): string | null {
  const segs = segments(cmd);
  // An interpreter one-liner that dumps the whole environment (grepping the source for `process.env` is fine).
  // The split above cuts the one-liner at its parentheses, so the command runs it and the whole text is searched.
  const oneLiner = segs.some((seg) => { const t = strip(seg).rest; return ONE_LINERS.has(basename(t[0] ?? "")) && t.some((x) => /^-(e|p|c|-eval|-print)$/.test(x)); });
  if (oneLiner && ENV_DUMP.test(cmd)) return "print the environment (a one-liner dumping process.env / os.environ)";
  for (const view of [segs, words(cmd)]) {
    // a `cd` moves where the names after it are read from
    let dir = cwd;
    for (const seg of view) {
      const { rest: t, bareEnv } = strip(seg);
      if (bareEnv) return "print the environment (env)";
      if (!t[0]) continue;
      if (t[0] === "cd" && t[1]) { dir = resolve(dir, atHome(t[1])); continue; }
      // `sh -c '...'` runs its text
      const script = /^(ba|z|da)?sh$/.test(basename(t[0])) ? t[t.findIndex((x) => /^-[a-z]*c$/.test(x)) + 1] : undefined;
      const inner = script !== undefined && script !== t[0] && depth < 3 ? checkBash(script, dir, branchOf, depth + 1) : null;
      const why = inner ?? checkCommand(t, dir, branchOf);
      if (why) return why;
    }
  }
  return null;
}

function checkCommand(t: string[], cwd: string, branchOf: BranchOf): string | null {
    // `/usr/bin/env` is `env`.
    const c = t[0]!.includes("/") && t[0] !== "." ? basename(t[0]!) : t[0]!, [, a1, a2] = t;
    if (c === "env" && t.slice(1).every((x) => x.startsWith("-") || /^\w+=/.test(x))) return "print the environment (env)";
    if (c === "printenv") return "print the environment (printenv)";
    if (c === "export" && (!a1 || a1 === "-p")) return "print the environment (export)";
    // The shell's own dumps: `set` alone, `declare -x`, `typeset -p`.
    if (c === "set" && !a1) return "print the environment (set)";
    if ((c === "declare" || c === "typeset") && t.slice(1).every((x) => x.startsWith("-"))) return `print the environment (${c})`;
    // BSD-style `ps e` and macOS `ps -E` print each process's env, other workers' AGENT_OFFICE_HOOK_TOKEN among it (#642)
    if (c === "ps" && ((a1 && /^[a-z]*e[a-z]*$/i.test(a1)) || t.some((x) => /^-[a-zA-Z]*E/.test(x))))
      return "print other processes' environment (ps e / ps -E)";
    if (c === "op") return "1Password CLI: deploy secrets resolve through varlock, not agents";
    if (c === "gh" && a1 === "auth" && a2 === "token") return "print the GitHub token";
    if (c === "wrangler" && a1 === "secret") return "wrangler secret";
    if (c === "git") { const why = gitPush(t, cwd, branchOf) ?? gitShared(t); if (why) return why; }
    if (c === "gh") { const why = ghAdmin(t); if (why) return why; }
    { const why = tokenGrab(c, t); if (why) return why; }
    if (t.slice(1).some((x) => /\.git\/hooks(\/|$)/.test(x))) return "change the shared git hooks";
    // Writes into the office's own data (its prompts, queue, worker list and the hook scripts other workers run): `> file`, tee, cp's target.
    const outs = t.slice(1).flatMap((x, k) => (x.startsWith(">") || t[k] === ">" || t[k] === ">>" || c === "tee" || (["cp", "mv", "ln", "install", "rsync"].includes(c) && k === t.length - 2) ? [x.replace(/^>+/, "")] : []));
    const o = outs.find((x) => x && !x.startsWith("-") && officeData(resolve(cwd, atHome(x))));
    if (o) return `write into the office's data (${o})`;
    const sharedConfig = (x: string) => x.endsWith(".git/config");
    if (outs.some(sharedConfig) || (c === "sed" && t.some((x) => /^-[a-zA-Z]*i/.test(x)) && t.some(sharedConfig))) return "change the shared git config";
    // A reader's file arguments, and any `< file` redirect. The file may sit inside its word: curl's `-d@file` and
    // `-F x=@file`, grep's `--include=.env*`. A word with spaces is a script or a message; the rough split reads those.
    const named = (x: string) => x.replace(/^(--(include|glob|data[\w-]*)=|-[dFT](?=@)|[\w.-]+=(?=@))/, "").replace(/^[<@]+/, "");
    const inputs = t.slice(1).flatMap((x, k) => (READERS.has(c) || x.startsWith("<") || t[k] === "<" ? [named(x)] : []));
    const f = inputs.find((x) => x && !x.startsWith("-") && !/\s/.test(x) && secretPath(x, cwd));
    if (f) return `read ${f}`;
    return null;
}

// Tests and builds, run here: `bun test`, `bun run test|build`, `vite build`, `cargo build|test`. `bun run builder ...`
// is the way round, and `build:native` sends itself to the builder.
function heavyRun(t: string[]): boolean {
  const c = basename(t[0] ?? ""), [, a1, a2] = t;
  if (c === "bun" && (a1 === "test" || (a1 === "run" && (a2 === "test" || a2 === "build")))) return true;
  if (c === "cargo" && (a1 === "build" || a1 === "test")) return true;
  const vite = ["bunx", "npx", "pnpx"].includes(c) || (c === "bun" && a1 === "x") ? t.slice(c === "bun" ? 2 : 1).filter((x) => !x.startsWith("-")) : t;
  return basename(vite[0] ?? "") === "vite" && vite[1] === "build";
}

// The builder valve (scripts/remote-ci.ts): shut, this Mac runs no tests or builds, so a call that would gets the
// `bun run builder run` line to use instead; and opening the valve is the owner's. `root` is the repo's top folder.
export function heavy(cmd: string, cwd: string, root: string, shut: boolean): string | null {
  if (!shut) return null;
  let dir = cwd;
  for (const seg of segments(cmd)) {
    const t = strip(seg).rest;
    if (t[0] === "cd" && t[1]) { dir = resolve(dir, t[1].replace(/^~(?=\/|$)/, homedir())); continue; }
    if (t[0] === "bun" && t[1] === "run" && t[2] === "builder" && t[3] === "on") return "the valve is the owner's: only they open it (`bun run builder on`)";
    if (heavyRun(t)) {
      // The command as typed (bunx kept), less any FOO=1 in front, which the builder would run as a command.
      const typed = seg.slice(seg.findIndex((x) => !/^\w+=/.test(x) && !KEYWORDS.has(x)));
      return `the builder valve is shut, so tests and builds don't run on this Mac. Send it to the builder: \`bun run builder run ${relative(root, dir) || "."} ${typed.join(" ")}\` (it waits while the builder is off)`;
    }
  }
  return null;
}

// Blender here: the owner banned it on the office Mac (2026-11-23, it crashes the Mac). A direct launch (`blender`,
// the app's own binary, `open -a Blender`) gets the Blender queue's line instead (scripts/blender-queue.ts, #6007).
export function blenderLaunch(cmd: string): string | null {
  // quoted text is a pattern or a message (`grep -E 'a|blender'`), not a command: segments() splits inside quotes
  for (const seg of segments(cmd.replace(/'[^']*'|"[^"]*"/g, "''"))) {
    const t = strip(seg).rest, c = basename(t[0] ?? "");
    const opened = c === "open" && t.some((x, k) => (t[k - 1] === "-a" || t[k - 1] === "-b") && /blender/i.test(x));
    // a launch has a flag, a script or a scene: "Blender queue: one job..." in a heredoc's text is not one
    const launch = /^blender$/i.test(c) && t.slice(1).some((x) => x.startsWith("-") || /\.(py|blend)$/.test(x));
    if (!launch && !opened) continue;
    const p = t.findIndex((x) => x === "-P" || x === "--python"), i = t.indexOf("--");
    const args = p > 0 && t[p + 1] ? [t[p + 1], ...(i > p ? t.slice(i + 1) : [])].join(" ") : "<script.py> [args]";
    return `Blender never runs on this Mac (the owner banned it: it crashes the office Mac). Queue it for the builder, one job at a time: \`bun run blender add ${args} --out <dir>\`, then \`bun run blender wait <id>\``;
  }
  return null;
}

// The read valve: a whole code file by `cat`, or a `sed -n A,Bp` wider than WIDE lines, costs the most tokens in the
// office (every later turn re-reads the result). Turn it away with the outline commands to use; small files, narrow
// ranges, non-code files, files outside the repo and reads piped into grep/head/tail/wc go through.
const CODE = /\.(tsx?|jsx?|mjs|cjs|css|html|rs|swift|py|sql)$/;
const BIG_FILE = 200, WIDE = 150;
const countLines = (abs: string): number => { try { return readFileSync(abs, "utf8").split("\n").length; } catch { return 0; } };
export function wideRead(cmd: string, cwd: string, root: string, linesOf: (abs: string) => number = countLines): string | null {
  // a heredoc's body is text, not commands
  if (cmd.includes("<<")) return null;
  let dir = cwd;
  for (const chunk of cmd.split(/&&|\|\||;|\n/)) {
    const t = strip(chunk.trim().split(/\s+/).filter(Boolean).map(unquote)).rest;
    if (t[0] === "cd" && t[1]) { dir = resolve(dir, t[1].replace(/^~(?=\/|$)/, homedir())); continue; }
    // piped into a filter, or written somewhere: not a read to the screen
    if (/\||>/.test(chunk)) continue;
    const c = t[0];
    if (c !== "cat" && c !== "sed") continue;
    let from = 1, to = Infinity;
    if (c === "sed") {
      const k = t.findIndex((x, i) => i > 0 && /^-[a-z]*n[a-z]*$/.test(x));
      const m = k > 0 ? /^(\d+),(\d+|\$)p$/.exec(t[k + 1] ?? "") : null;
      if (!m) continue;
      from = Number(m[1]); to = m[2] === "$" ? Infinity : Number(m[2]);
      if (to - from + 1 <= WIDE) continue;
    }
    const files = t.slice(c === "sed" ? 3 : 1).filter((x) => !x.startsWith("-") && CODE.test(x));
    for (const file of files) {
      const abs = resolve(dir, file.replace(/^~(?=\/|$)/, homedir()));
      if (!abs.startsWith(root + "/")) continue;
      const n = linesOf(abs);
      if (n <= BIG_FILE || (c === "sed" && Math.min(to, n) - from + 1 <= WIDE)) continue;
      const rel = relative(root, abs);
      return `the read valve: ${rel} is ${n} lines, and a whole-file ${c} costs every later turn too. See its symbols with line ranges: \`bun run outline ${rel}\`, then \`bun run outline ${rel} <name>\` for one symbol's source, or a narrow \`sed -n 'A,Bp' ${rel}\` (150 lines or fewer)`;
    }
  }
  return null;
}

// The image valve (#8087): an agent reading a PNG or JPEG pays for every pixel up to the model's own limit, and 72% of
// the images read in Blender and 3D sessions had a long edge over 1,024 px. The Read of a big one is pointed at a smaller
// copy (small-image.ts), or turned away with the command that makes one where no copy can go; the file itself, and
// anything people see in a PR, stays full size.
export const IMAGE_CAP = 1024;
/** Width and height from a PNG's IHDR or a JPEG's start-of-frame, or null for anything else. */
export function imageSize(head: Uint8Array): { w: number; h: number } | null {
  const v = new DataView(head.buffer, head.byteOffset, head.byteLength);
  if (head.length >= 24 && v.getUint32(0) === 0x89504e47 && v.getUint32(12) === 0x49484452) return { w: v.getUint32(16), h: v.getUint32(20) };
  if (head.length < 4 || v.getUint16(0) !== 0xffd8) return null;
  for (let i = 2; i + 9 <= head.length; ) {
    if (head[i] !== 0xff) return null;
    const m = head[i + 1]!;
    if (m === 0xff) { i++; continue; }
    // SOF0-15, except DHT (c4), JPG (c8) and DAC (cc)
    if (m >= 0xc0 && m <= 0xcf && m !== 0xc4 && m !== 0xc8 && m !== 0xcc) return { w: v.getUint16(i + 7), h: v.getUint16(i + 5) };
    i += 2 + v.getUint16(i + 2);
  }
  return null;
}
const IMAGE = /\.(png|jpe?g)$/i;
const headOf = (abs: string): Uint8Array => {
  try {
    const fd = openSync(abs, "r");
    try { const b = new Uint8Array(256 * 1024); return b.subarray(0, readSync(fd, b, 0, b.length, 0)); } finally { closeSync(fd); }
  } catch { return new Uint8Array(); }
};
export function bigImage(file: string, cwd: string, cap = IMAGE_CAP): string | null {
  if (!IMAGE.test(file)) return null;
  const size = imageSize(headOf(resolve(cwd, file.replace(/^~(?=\/|$)/, homedir()))));
  if (!size || Math.max(size.w, size.h) <= cap) return null;
  const copy = `<scratch folder>/${basename(file).replace(IMAGE, "")}-${cap}.${basename(file).split(".").pop()}`;
  return `the image valve: ${file} is ${size.w}x${size.h}, and the pixels past ${cap} px cost image tokens on this turn and every later one. Read a smaller copy: \`sips -Z ${cap} ${file} --out ${copy}\` (macOS; elsewhere \`magick ${file} -resize ${cap}x${cap}\\> ${copy}\`), then Read that; for fine detail, crop instead (\`sips -c <h> <w>\`). Leave the original and any shot in a PR at full size`;
}

// The scan valve (#5194): `du`, `find`, `bfs` or `fd` over the whole office (the main checkout, its
// `.agent-office/worktrees`, `~/agent-office`, home or `/`) walks 60+ worktrees' node_modules for minutes, hangs the
// agent on its own call and thrashes the disk for every other one. One worktree, or a `find -maxdepth 2`, goes through.
// `top` is the main checkout (the shared .git's folder).
const SCANNERS = new Set(["du", "find", "bfs", "fd", "gfind", "gdu", "dust", "ncdu"]);
export function wideScan(cmd: string, cwd: string, top: string): string | null {
  let dir = cwd;
  const home = homedir();
  const whole = (abs: string) => {
    const under = (d: string) => !!d && (d === abs || d.startsWith(abs === "/" ? "/" : abs + "/"));
    return under(top) || under(home) || abs === `${top}/.agent-office` || abs === `${top}/.agent-office/worktrees`;
  };
  for (const seg of segments(cmd)) {
    const t = strip(seg).rest;
    if (t[0] === "cd" && t[1]) { dir = resolve(dir, t[1].replace(/^~(?=\/|$)/, home)); continue; }
    const c = basename(t[0] ?? "");
    if (!SCANNERS.has(c)) continue;
    let roots: string[];
    if (c === "find" || c === "bfs" || c === "gfind") {
      const k = t.findIndex((x) => x === "-maxdepth");
      if (k > 0 && Number(t[k + 1]) <= 2) continue;
      // leading flags (-H, -L, -x ...), then the paths up to the first expression
      let i = 1;
      while (/^-[A-Za-z]$/.test(t[i] ?? "")) i++;
      roots = [];
      for (; i < t.length && !/^[-(!]/.test(t[i]!); i++) roots.push(t[i]!);
    } else if (c === "fd") {
      roots = t.slice(1).filter((x) => !x.startsWith("-")).slice(1);
    } else {
      roots = t.slice(1).filter((x, k) => !x.startsWith("-") && !/^-[dt]$|^--max-depth$/.test(t[k] ?? "") && !/^\d+$/.test(x));
    }
    if (!roots.length) roots = ["."];
    const wide = roots.find((r) => whole(resolve(dir, r.replace(/^~(?=\/|$)/, home))));
    if (wide) return `the scan valve: \`${c} ${wide}\` walks every worktree's node_modules (60+ of them) for minutes and stalls the whole office. Scan your own worktree, one app (\`du -sh apps/<app>\`), or a sample (\`find ${wide} -maxdepth 2\`); the office's swap and leftovers are in the office's mem_stats tool`;
  }
  return null;
}

// #4956: `gh pr create` waits for `bun scripts/preflight.ts` to have run on the commit it opens. Preflight writes the
// HEAD it read into the worktree's own git folder (`git rev-parse --git-path rustybuns-preflight`); `stamped` reads
// that back for a folder: the HEAD there, the HEAD preflight saw (null when it never ran), and the open PRs it named.
// #5344: when it named some, the body must carry its `Merge after #N` line, or scripts/after.ts never merges main in.
type Stamped = (dir: string) => { head: string; ran: string | null; after?: number[] };
const readOr = (path: string) => { try { return readFileSync(path, "utf8"); } catch { return ""; } };
export function prCreate(cmd: string, cwd: string, stamped: Stamped, read = readOr): string | null {
  let dir = cwd;
  for (const seg of segments(cmd)) {
    const t = strip(seg).rest;
    if (t[0] === "cd" && t[1]) { dir = resolve(dir, t[1].replace(/^~(?=\/|$)/, homedir())); continue; }
    if (basename(t[0] ?? "") !== "gh" || t[1] !== "pr" || t[2] !== "create") continue;
    // `gh pr create -R other/repo` or a draft isn't this branch merging next
    if (t.some((x) => x === "-R" || x.startsWith("--repo") || x === "-d" || x === "--draft")) continue;
    const { head, ran, after = [] } = stamped(dir);
    if (!head) continue;
    if (ran !== head) return `run \`bun scripts/preflight.ts\` on this commit first (${ran ? "it last ran on an older one" : "it hasn't run here"}): it names the open PRs changing your files and how yours merges after them; put its "merge after #N" in the PR body`;
    if (!after.length) continue;
    // the body is a file (`--body-file f`, `-F f`), or inline in the command (`--body "..."`, a heredoc)
    const k = t.findIndex((x) => x === "--body-file" || x === "-F" || x.startsWith("--body-file="));
    const file = k < 0 ? null : t[k]!.startsWith("--body-file=") ? t[k]!.slice(12) : t[k + 1];
    if (file === "-") continue;
    const said = blockers((file ? read(resolve(dir, file)) : cmd).replace(/["'$(]/g, "\n"));
    const missing = after.filter((n) => !said.includes(n));
    if (missing.length) return `put preflight's line in the PR body, on its own line: \`Merge after ${after.map((n) => `#${n}`).join(", ")}\` (missing ${missing.map((n) => `#${n}`).join(", ")}): scripts/after.ts merges main into your branch once those land, and only reads that line`;
  }
  return null;
}

const preflightStamp: Stamped = (dir) => {
  const git = (...a: string[]) => { const r = Bun.spawnSync(["git", "-C", dir, ...a], { stderr: "ignore" }); return r.exitCode === 0 ? r.stdout.toString().trim() : ""; };
  const head = git("rev-parse", "HEAD"), file = git("rev-parse", "--path-format=absolute", "--git-path", "rustybuns-preflight");
  const [ran = null, , named = ""] = file ? readOr(file).trim().split(/\s+/).filter(Boolean) : [];
  return { head, ran, after: named.split(",").filter((n) => /^\d+$/.test(n)).map(Number) };
};

const gitBranch: BranchOf = (cwd) => {
  const r = Bun.spawnSync(["git", "-C", cwd, "rev-parse", "--abbrev-ref", "HEAD"], { stderr: "ignore" });
  return r.exitCode === 0 ? r.stdout.toString().trim() : null;
};

// Tools that read a local file and send it off the machine: a browser upload (`paths`) and an artifact's files or
// assets (`files[].path`), under whichever server prefix the harness gives them. settings.json's matcher names them.
const Paths = arr(str(4096), 256, { drop: true });
const FilePaths = arr(obj({ path: maybe(str(4096)) }), 256, { drop: true });
const SentInput = obj({ paths: or(Paths, []), files: or(FilePaths, []) });
export function sentPaths(tool: string, toolInput: unknown): string[] {
  const upload = /^mcp__.+__file_upload$/.test(tool), files = /^mcp__.+__(publish_files|upload_asset)$/.test(tool);
  if (!upload && !files) return [];
  const ti = SentInput(toolInput);
  return upload ? ti.paths : ti.files.flatMap((f) => (f.path ? [f.path] : []));
}

// The tools that run a shell command: Monitor takes one like Bash does.
const SHELLS = new Set(["Bash", "Monitor"]);

export function check(input: HookInput, branchOf: BranchOf = gitBranch): string | null {
  const cwd = input.cwd ?? process.cwd();
  const ti = input.tool_input ?? {};
  if (SHELLS.has(input.tool_name)) return checkBash(String(ti.command ?? ""), cwd, branchOf);
  const p = ti.file_path ?? ti.path;
  if ((input.tool_name === "Read" || input.tool_name === "Grep") && typeof p === "string" && secretPath(p, cwd)) return `read ${p}`;
  const sent = sentPaths(input.tool_name, ti).find((f) => secretPath(f, cwd));
  if (sent) return `send ${sent} out`;
  // Grep's glob can name the file its path doesn't: `--glob .env` over the repo
  if (input.tool_name === "Grep" && typeof ti.glob === "string" && ti.glob.split(/[,\s]+/).some((g) => g && secretPath(g, cwd))) return `read ${ti.glob}`;
  if ((input.tool_name === "Write" || input.tool_name === "Edit") && typeof p === "string" && /\/\.git\/(hooks\/|config$)/.test(resolve(cwd, p)))
    return "change the shared git hooks or config";
  if ((input.tool_name === "Write" || input.tool_name === "Edit") && typeof p === "string" && officeData(resolve(cwd, p.replace(/^~(?=\/|$)/, homedir()))))
    return "write into the office's data";
  return null;
}

if (import.meta.main) {
  const input = HookInput(JSON.parse(await Bun.stdin.text()));
  const hire = hireTask(input.tool_name, input.tool_input ?? {});
  const short = hire && thin(hire.task, hire.issue);
  if (short && hire && firstTry(hire.task)) { console.error(`Turned away once by .claude/hooks/thin-hire.ts: ${short}.`); process.exit(2); }
  if (SHELLS.has(input.tool_name)) {
    const cwd = input.cwd ?? process.cwd();
    const shut = valveOf((() => { try { return readFileSync(valveFile(), "utf8"); } catch { return ""; } })()) === "off";
    const root = shut ? Bun.spawnSync(["git", "-C", cwd, "rev-parse", "--show-toplevel"], { stderr: "ignore" }).stdout.toString().trim() : "";
    const busy = heavy(String(input.tool_input?.command ?? ""), cwd, root || cwd, shut);
    if (busy) { console.error(`Blocked by .claude/hooks/guard.ts: ${busy}.`); process.exit(2); }
    const blender = blenderLaunch(String(input.tool_input?.command ?? ""));
    if (blender) { console.error(`Blocked by .claude/hooks/guard.ts: ${blender}.`); process.exit(2); }
  }
  if (SHELLS.has(input.tool_name)) {
    const cwd = input.cwd ?? process.cwd(), cmd = String(input.tool_input?.command ?? "");
    const top = /\b(cat|sed)\b/.test(cmd) ? Bun.spawnSync(["git", "-C", cwd, "rev-parse", "--show-toplevel"], { stderr: "ignore" }).stdout.toString().trim() : "";
    const wide = top ? wideRead(cmd, cwd, top) : null;
    if (wide) { console.error(`Blocked by .claude/hooks/guard.ts: ${wide}.`); process.exit(2); }
    // the main checkout is the shared .git's folder, whichever worktree this runs in
    const common = /\b(du|find|bfs|fd|gfind|gdu|dust|ncdu)\b/.test(cmd)
      ? Bun.spawnSync(["git", "-C", cwd, "rev-parse", "--path-format=absolute", "--git-common-dir"], { stderr: "ignore" }).stdout.toString().trim() : null;
    const scan = common === null ? null : wideScan(cmd, cwd, common ? dirname(common) : "");
    if (scan) { console.error(`Blocked by .claude/hooks/guard.ts: ${scan}.`); process.exit(2); }
    const pr = /\bgh\b[^|;&]*\bpr\s+create\b/.test(cmd) ? prCreate(cmd, cwd, preflightStamp) : null;
    if (pr) { console.error(`Blocked by .claude/hooks/guard.ts: ${pr}.`); process.exit(2); }
  }
  const why = check(input);
  if (why) {
    console.error(`Blocked by .claude/hooks/guard.ts: ${why}. Secrets stay in 1Password and resolve through varlock at deploy; read .env.schema for names. main, tags, rulesets and release workflows are the owner's. See AGENTS.md "Secrets and pushes".`);
    process.exit(2);
  }
  // a judge (apps/mythic-masters/scripts/judge-loop.ts) reads full size, because a shrunk sheet changes its verdict
  // (#8091: 1,600 px said worse 4 of 4, 1,024 px better 4 of 4)
  const readPath = input.tool_name === "Read" && Bun.env.RUSTYBUNS_FULL_IMAGES !== "1" ? input.tool_input?.file_path : undefined;
  const cwd = input.cwd ?? process.cwd();
  const img = typeof readPath === "string" ? bigImage(readPath, cwd) : null;
  if (img && typeof readPath === "string") {
    // where the file really is: a link's own folder says nothing about what it leads to
    const abs = realpathSync(resolve(cwd, atHome(readPath)));
    const copy = secretPath(abs) ? null : await smallCopy(abs, IMAGE_CAP);
    if (!copy) { console.error(`Blocked by .claude/hooks/guard.ts: ${img}.`); process.exit(2); }
    const was = imageSize(headOf(abs)), now = imageSize(headOf(copy));
    const note = `The image valve: ${readPath} is ${was?.w}x${was?.h}, so this Read shows a ${now?.w}x${now?.h} copy (${copy}). The original is unchanged. For fine detail, crop the original (\`sips -c <h> <w>\`) and Read the crop.`;
    console.log(JSON.stringify({ hookSpecificOutput: { hookEventName: "PreToolUse", updatedInput: { ...input.tool_input, file_path: copy }, additionalContext: note } }));
  }
  // steer's call on a hire, as a line beside it (#6201): advice only, it never holds the hire, and any failure leaves it out
  if (hire) {
    try {
      const line = (await import("../../scripts/steer.ts")).advise(hire.task);
      if (line) console.log(JSON.stringify({ systemMessage: line, hookSpecificOutput: { hookEventName: "PreToolUse", additionalContext: line } }));
    } catch { /* advice only */ }
  }
}
