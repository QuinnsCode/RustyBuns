// Layout: the coding-agent CLIs and the prompt each one gets
// The coding agents that can plug in. Each one is a CLI run non-interactively in
// a scratch directory that holds just the file being edited; whatever it leaves
// there is read back and turned into ops (see sync.ts). The CLI brings its own
// model and login, so nothing about the model lives here. All four have been run
// live on a small file with these exact command lines; setup is in the README.

import type { Conflict } from "./agent-run.ts";

export type Harness = "claude" | "codex" | "pi" | "opencode";

export const HARNESSES: Harness[] = ["claude", "codex", "pi", "opencode"];

/**
 * `say`: the task, written to stdin as the CLI's first stream-json message instead of on the command line.
 * The CLI keeps reading stdin while it works, so a note can be written in after it (execCommand).
 */
export interface Command { bin: string; args: string[]; env?: Record<string, string>; say?: string }

/** A picture claude can see in a message (the Messages API's image block): its base64 bytes and type. */
export interface Picture { media_type: string; data: string }
/** The image types a message may carry, by a file's extension. */
const PICTURE_TYPES: Record<string, string> = { png: "image/png", jpg: "image/jpeg", jpeg: "image/jpeg", gif: "image/gif", webp: "image/webp" };
/** The type of picture `path` is, or undefined for any other file. */
export const pictureType = (path: string) => PICTURE_TYPES[/\.(\w+)$/.exec(path)?.[1]?.toLowerCase() ?? ""];
/**
 * The pictures dropped into a thread (#3734) that a note names (`.thread/3-shot.png`), from `given` (path to base64,
 * as they were written into the agent's folder): sent in its message, claude sees them without a Read first.
 */
export const picturesIn = (note: string, given: ReadonlyMap<string, string>): Picture[] =>
  [...note.matchAll(/\.thread\/[\w.-]+/g)].flatMap(([p]) => { const t = pictureType(p), data = given.get(p); return t && data ? [{ media_type: t, data }] : []; });

/** One user message on claude's stream-json stdin (`--input-format stream-json`), newline included; `pictures` go in beside its text. */
export const streamMessage = (text: string, pictures: Picture[] = []) => JSON.stringify({ type: "user", message: { role: "user",
  content: pictures.length ? [{ type: "text", text }, ...pictures.map((source) => ({ type: "image", source: { type: "base64", ...source } }))] : text } }) + "\n";

/** claude's tools: reading and editing files, nothing that runs a command. */
export const CLAUDE_TOOLS = "Read,Edit,Write,Glob,Grep";

/**
 * The harnesses that can fix a broken update (deps.ts). The fixer works in a
 * clone with node_modules installed, as the user that holds the agent's login,
 * so it may only use a harness that can't run a command: codex's shell is how it
 * works, and its sandbox still lets what it runs read the login (#683).
 */
export const FIX_HARNESSES: Harness[] = ["claude", "pi", "opencode"];

/** The harnesses with a shell, the only ones a GH_TOKEN is any use to (#1428). The rest could only leak it. */
export const RUNS_COMMANDS: Harness[] = ["codex"];

/**
 * The harnesses a hosted run may use: all of them. codex (a shell) and pi (a `read`
 * that isn't held to its directory) could read their own key, so the container only
 * holds a stand-in for it and the egress gate adds the real one (#1428, #1655).
 */
export const HOSTED_HARNESSES: Harness[] = HARNESSES;

/**
 * claude's permissions, passed with --settings: dontAsk refuses whatever isn't
 * allowed, and the allow rules are relative paths, which claude reads from the
 * working directory. So a read outside it is denied by this line, not by the
 * CLI's default prompt, with ANTHROPIC_API_KEY in the run's environment (#1656).
 */
export const CLAUDE_SETTINGS = {
  permissions: {
    defaultMode: "dontAsk",
    allow: ["Read(./**)", "Edit(./**)", "Write(./**)", "Glob(./**)", "Grep(./**)"],
  },
} as const;

// opencode reads permissions from config. OPENCODE_CONFIG_CONTENT outranks any
// global or project config, so a stray opencode.json can't loosen it. Everything
// is denied except reading and editing inside the working directory.
export const OPENCODE_PERMISSION = {
  "*": "deny",
  read: "allow", edit: "allow", glob: "allow", grep: "allow", list: "allow",
  external_directory: "deny",
} as const;

/**
 * The user's own Blender MCP, handed to a local claude run (#3055). Off unless the user turns it on for the repo:
 * Blender Lab's server runs LLM-written Python in the open Blender with no guards, so it is never a repo's say
 * (a clone could ask for it) and never a hosted run's. `config` is the user's MCP config file, `servers` the
 * server names in it; the agent gets those servers' tools and nothing else from MCP.
 */
export interface BlenderMcp { config: string; servers: string[] }

const withMcp = (m: BlenderMcp) => ({ permissions: { ...CLAUDE_SETTINGS.permissions, allow: [...CLAUDE_SETTINGS.permissions.allow, ...m.servers.map((s) => `mcp__${s}`)] } });

/**
 * The Blender MCP a run on `owner/repo` gets, from the machine's environment: CODESPLITTER_BLENDER_MCP is the path of
 * the user's MCP config, CODESPLITTER_BLENDER_MCP_REPOS the repos (`owner/repo,owner/other`) they turned it on for.
 * Only claude takes it, and only on this machine. `read` returns the config file's text, null if unreadable.
 */
export async function blenderMcpFor(env: Record<string, string | undefined>, owner: string, repo: string, read: (path: string) => Promise<string | null>): Promise<BlenderMcp | undefined> {
  const config = env.CODESPLITTER_BLENDER_MCP;
  if (!config || !(env.CODESPLITTER_BLENDER_MCP_REPOS ?? "").split(",").map((r) => r.trim()).includes(`${owner}/${repo}`)) return undefined;
  let servers: string[] = [];
  try {
    const text = await read(config), doc: unknown = text === null ? null : JSON.parse(text);
    const list = typeof doc === "object" && doc !== null && "mcpServers" in doc ? doc.mcpServers : null;
    if (typeof list === "object" && list !== null) servers = Object.keys(list).filter((k) => /^[\w-]+$/.test(k));
  } catch { /* unreadable config: no MCP */ }
  return servers.length ? { config, servers } : undefined;
}

/**
 * The command line that runs `harness` on `prompt` with `dir` as its working directory.
 * `usage`: answer in JSON that says what it read, which budget.ts usageOf reads back (#1088, #1118).
 * `listen` (claude only): the prompt goes in on stdin as stream-json and the CLI keeps reading it, so a note
 * written in while it works lands at its next step instead of on the next run. Its answer streams too (usage).
 * `resume` (claude only): pick up that session, kept from the thread's last run, instead of starting cold (#3711).
 */
export function harnessCommand(harness: Harness, prompt: string, opts: { model?: string; usage?: boolean; mcp?: BlenderMcp; listen?: boolean; resume?: string } = {}): Command {
  const model = opts.model ? (args: string[]) => [...args, "--model", opts.model!] : (args: string[]) => args;
  switch (harness) {
    // Print mode, file tools allowed inside the working directory and nothing else
    // (CLAUDE_SETTINGS), and only the file tools: no Bash,
    // so it can't run the code it's working on (#683). Only the user's settings
    // load, as a repo's .claude/settings.json can add hooks (shell commands run at
    // startup) and permissions, and no MCP servers, as a repo's .mcp.json starts them.
    case "claude": {
      const rest = [...opts.resume ? ["--resume", opts.resume] : [], "--permission-mode", "dontAsk", "--settings", JSON.stringify(opts.mcp ? withMcp(opts.mcp) : CLAUDE_SETTINGS), "--tools", CLAUDE_TOOLS, "--setting-sources", "user", "--strict-mcp-config", ...opts.mcp ? ["--mcp-config", opts.mcp.config] : []];
      if (opts.listen) return { bin: "claude", args: model(["-p", "--input-format", "stream-json", "--output-format", "stream-json", "--verbose", ...rest]), say: prompt };
      return { bin: "claude", args: model(["-p", prompt, ...rest, ...opts.usage ? ["--output-format", "json"] : []]) };
    }
    // Workspace-write sandbox: it can edit the scratch dir, not the rest of the machine
    // (a write to $HOME is refused). Needs `codex login` or a provider in ~/.codex/config.toml.
    case "codex":
      return { bin: "codex", args: model(["exec", "--skip-git-repo-check", "-s", "workspace-write", ...opts.usage ? ["--json"] : [], prompt]) };
    // Print mode, no session saved. Only the file tools, no bash, and no
    // extensions, MCP or project-local config that could add tools back.
    // pi defaults to Google, so pass --model as provider/id (e.g. anthropic/claude-sonnet-4-5).
    case "pi":
      return { bin: "pi", args: model(["-p", "--no-session", "--tools", "read,edit,write", "--no-extensions", "--no-mcp", "--no-approve", ...opts.usage ? ["--mode", "json"] : [], prompt]) };
    // Permissions as above: no shell, no web, nothing outside the working directory.
    // --pure skips third-party plugins, which run code when they load. It takes its
    // project dir from $PWD, which execCommand sets. Its free models refuse this
    // locked-down config, so it needs `opencode auth login` and a provider's model.
    case "opencode":
      return { bin: "opencode", args: model(["run", "--pure", ...opts.usage ? ["--format", "json"] : [], prompt]), env: { OPENCODE_CONFIG_CONTENT: JSON.stringify({ permission: OPENCODE_PERMISSION }) } };
  }
}

/**
 * The instruction every harness gets: one file, edit it in place, nothing else.
 * On a re-run, `conflicts` lists the lines someone else changed while the agent
 * worked; their version is already in the file and the agent must keep it.
 * `notes` are what the crew told it since it started, each `@who: text` (a note sends it round again).
 * `also` are other files beside it the agent may edit too (a fix task's, heal.ts).
 */
/** What a run that hears notes as it works (claude's stream-json stdin) is told up front, since the crew share it (#3711). */
export const LISTEN_ASK = "People on this repo may message you while you work, each message starting with who said it (@name:). They also talk to each other there: act only on what changes your task.";

/** What a run whose words go to its thread is told: naming someone there reaches their inbox (#3720). */
export const ASK_BY_NAME = "What you say goes to the task's thread, where the crew reads it. If you need a decision from someone, ask them by name there (@name): they're told.";

/** A line someone else holds while the agent works: its number (from 1), text, and who has it. */
export interface HeldLine { n: number; text: string; why: string }
/** Held lines named in a prompt at most; past that it says how many more. */
const HELD_LISTED = 40;

export function taskPrompt(path: string, task: string, conflicts: Conflict[] = [], notes: string[] = [], held: HeldLine[] = [], also: string[] = []): string {
  // With other files in front of it, each line says which file it's in.
  const moved = conflicts.flatMap((c) => {
    if (c.held) return [];
    const { op, now, path: p } = c;
    const at = also.length ? ` in ${p ?? path}` : "";
    return [now === null ? `- a line you ${op.kind === "insert" ? "anchored an insert to" : "changed"}${at} was deleted by someone else`
      : `- ${JSON.stringify(now.text)}${at} (changed by ${now.by}; you had ${op.kind === "set" ? JSON.stringify(op.text) : op.kind === "delete" ? "deleted it" : `inserted ${JSON.stringify(op.text)} after it`})`];
  });
  return [
    also.length ? `You are editing ${path}, and may edit ${also.join(", ")} too, in the current directory.` : `You are editing one file, ${path}, in the current directory.`,
    `Task: ${task}`,
    ...(moved.length ? [
      `You already worked on this task once. While you worked, someone else changed these lines, so your edits to them did not land:`,
      ...moved,
      `The ${also.length ? "files now have" : "file now has"} their version and your other edits. Keep their changes, and finish the task on the file as it is now.`,
    ] : []),
    // Notes the crew sent while it worked, each starting with who (#3711): on a re-run they come in here, heard or not, so it has them all.
    ...(notes.length ? [
      ...(moved.length ? [] : [`You already worked on this task once, and the file has your edits.`]),
      `While you worked, the people on this repo said:`,
      ...notes.map((n) => `- ${n}`),
      `They share this run and may also be talking to each other: act only on what changes your task, and finish it on the file as it is now.`,
    ] : []),
    // Lines someone holds won't take its edits: it works elsewhere, and the claim may have lapsed by its next run.
    ...(held.length ? [
      `Someone else is working on these lines right now, so edits to them will not land. Leave them exactly as they are and do the task on the rest of the file:`,
      ...held.slice(0, HELD_LISTED).map((h) => `- line ${h.n}: ${JSON.stringify(h.text)} (${h.why})`),
      ...(held.length > HELD_LISTED ? [`- and ${held.length - HELD_LISTED} more held lines`] : []),
    ] : []),
    also.length ? `Edit those files in place. Change only what the task needs, keep every other line as it is, and do not add or remove files.`
    : `Edit ${path} in place. Change only what the task needs, keep every other line as it is, and do not add files.`,
    `Do not run git commands.`,
  ].join("\n");
}
