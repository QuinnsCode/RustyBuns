// #6882: a conductor is a worker the owner elected to orchestrate: it mostly hires and oversees, and nothing automatic or
// blanket sends it home (`home --merged`, go home once merged, the queue taking its desk, the PR agent's sweep), even
// once a PR of its own merged. Only the owner sets or clears it, from the worker's card in the office (an admin's
// socket, never the hook port an agent calls), and only a person in the office sends it home. Built to
// server/rb-conductor.js; scripts/conductor.ts patches the office to call it.
import { check, num, obj, raw, str, type Of } from "@rustybuns/util/guard";

/** Who elected it, and when: on the worker's info, so every update and workers.json carry it. */
export const Conductor = obj({ by: str(64), at: num(0, 1e15) });
export type Conductor = Of<typeof Conductor>;

/** A saved worker's flag, read back from workers.json; anything else is no flag. */
export const conductorOf = (v: unknown): Conductor | undefined => check(Conductor, v) ?? undefined;

/** Why `notLeaving` keeps it, in the same few words as its other reasons. */
export const CONDUCTING = "conducting";

/** What every blanket says when it passes a conductor by. */
export const kept = (name: string, why = "") => `kept ${name}: ${CONDUCTING}${why ? ` (${why})` : ""}`;

/** An agent's `office-workers home <conductor>`, turned away. */
export const notYours = (name: string) =>
  `${name} is a conductor, and sending it home is the owner's: they do it from the office, on its card`;

interface Seat { id: string; name: string; createdBy?: string; conductor?: Conductor }
interface Pr { number: number; state: string }

/** The workers a conductor hired that are still here, with their PRs: where the owner picks up from. */
export function oversees<W extends Seat>(c: Seat, workers: W[], prOf: (w: W) => Pr | undefined) {
  return workers.values().filter((w) => w.id !== c.id && w.createdBy === c.name).map((w) => {
    const pr = prOf(w);
    return { name: w.name, ...(pr ? { pr: { number: pr.number, state: pr.state } } : {}) };
  }).toArray();
}

/**
 * The line the hire limit adds: who could free a desk (their PR merged, at rest) and who is a conductor, so the reader
 * knows which desks can go. `landed` is the floor's, `staying` is `notLeaving`.
 */
export function deskLine<W extends Seat>(workers: W[], landed: (w: W) => { pr: number } | undefined, staying: (w: W) => string | undefined) {
  const free: string[] = [];
  for (const w of workers) {
    const l = !w.conductor && landed(w);
    if (l && !staying(w)) free.push(`${w.name} (PR #${l.pr} merged)`);
  }
  const conducting = workers.flatMap((w) => (w.conductor ? [w.name] : []));
  return [
    free.length ? `Free to go home: ${free.join(", ")}.` : "Nobody is free to go home yet (no merged PR at rest).",
    conducting.length ? `Conducting, the owner's to send home: ${conducting.join(", ")}.` : "",
  ].filter(Boolean).join(" ");
}

/** A filter for a blanket's candidates: false for a conductor (said once, through `say`), true for anyone else. */
export function passOver(said: Set<string>, w: Seat, key: string, say: (line: string) => void) {
  if (!w.conductor) return true;
  if (sayOnce(said, w.id, key)) say(kept(w.name));
  return false;
}

/** Says a blanket passed a conductor by once per worker and PR, not on every look. */
export function sayOnce(said: Set<string>, id: string, pr: number | string) {
  const key = `${id}:${pr}`;
  if (said.has(key)) return false;
  said.add(key);
  return true;
}

/** Headers a tunnel or proxy adds (Tailscale Serve, cloudflared, a reverse proxy): such a connection only looks local. */
export const ProxyHeaders = obj({
  "x-forwarded-for": raw, forwarded: raw, "x-real-ip": raw, "cf-connecting-ip": raw, "tailscale-user-login": raw,
});

/** #6906: whether a socket comes from the office's own computer itself: loopback, and not through a tunnel or proxy. Headers that aren't an object never count as here. */
export function fromHere(address: string | undefined, headers: unknown): boolean {
  const a = (address ?? "").replace(/^::ffff:/, "");
  const h = check(ProxyHeaders, headers);
  return (a === "::1" || a.startsWith("127.")) && h !== null && Object.keys(h).length === 0;
}

/**
 * #6906: why this connection can't elect or stand down a conductor; undefined when it can. With an account, only an admin
 * may. On the shared password upstream counts every guest as an admin, so there only the office's own computer counts.
 */
export function whyNot(account: boolean, admin: boolean, here: boolean): string | undefined {
  if (account) return admin ? undefined : "Only the owner elects a conductor";
  return here ? undefined : "On the shared password, only the office's own computer elects a conductor (or an admin account)";
}

/** What the office says when a click is refused: the reason, and for a guest, how to get an admin account. */
export const refused = (why: string, account: boolean) =>
  account ? why : `${why}: make one with agent-office accounts invite <name> --admin`;
