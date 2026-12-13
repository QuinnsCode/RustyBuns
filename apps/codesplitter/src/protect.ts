// Layout: protect main (#1426): an owner setting that keeps crew and agents off main.
// With it on, crew (people and agents) edit on branches only, an agent's batch waits for a
// person instead of a timer, and a branch is merged by someone other than its author.
// The owner's own work on main is untouched.
//
//   GET|PUT /api/repos/:o/:r/protect   {on: boolean}  (PUT: owner only)
import { revokeSockets } from "./archive.ts";
import { fail, json, readBody, type Env } from "./env.ts";
import { PIPELINE_FILE } from "./pipeline.ts";

export async function protectOn(env: Env, owner: string, repo: string): Promise<boolean> {
  const r = await env.DB.prepare("SELECT on_ FROM protect_main WHERE owner = ? AND repo = ?").bind(owner, repo).first<{ on_: number }>();
  return !!r?.on_;
}

/** An error response when `user` may not write main directly here, else null. */
export async function mainClosed(env: Env, owner: string, repo: string, user: string | null | undefined): Promise<Response | null> {
  if (user === owner || !(await protectOn(env, owner, repo))) return null;
  return fail("MainProtected", "main is protected: edit on a branch, and the owner merges it", { protected: true });
}

/** The files that set the path policy, the checks' commands and the merge hooks: only the owner rewrites them live on main (#1567). */
export const POLICY_FILES = new Set([".gitattributes", "codesplitter.ci", PIPELINE_FILE]);

/** An error response when `user` may not edit this path live on main (protect-main or not), else null. */
export function policyClosed(owner: string, path: string, user: string | null | undefined): Response | null {
  if (user === owner || !POLICY_FILES.has(path.replace(/^(\.\/)+/, ""))) return null;
  return fail("PolicyFile", `only the owner edits ${path} on main: change it on a branch, and the owner merges it`, { policy: true });
}

export async function protectRoute(req: Request, env: Env, owner: string, repo: string, user: string | null): Promise<Response> {
  if (req.method === "GET") return json({ on: await protectOn(env, owner, repo) });
  if (req.method !== "PUT") return fail("WrongMethod", "GET or PUT");
  if (user !== owner) return fail("OwnerOnly", "only the owner protects main");
  const b = await readBody<"on">(req);
  if (typeof b.on !== "boolean") return fail("BadInput", "{on: true|false}, please");
  await env.DB.prepare("INSERT INTO protect_main (owner, repo, on_) VALUES (?, ?, ?) ON CONFLICT (owner, repo) DO UPDATE SET on_ = excluded.on_").bind(owner, repo, b.on ? 1 : 0).run();
  // A crew socket checked its write flag at the upgrade: close the ones open on main so they come back read-only.
  if (b.on) await revokeSockets(env, owner, repo, { keep: [owner] }, true);
  return json({ on: b.on });
}
