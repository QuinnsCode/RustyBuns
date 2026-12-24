// The way back to a game's page (#7046): a stranger who presses Play on /app/<id> signs in or makes an account, then lands on
// that page again, not on the character maker. The place rides in a half-hour cookie like an event's (event-pages.ts), so it
// survives "Continue with…" and a company's sign-in too. It is only ever a path on eqosys itself: checked when it is written
// and again when it is read, so a hand-made cookie can't send anyone off the site.
import { appOf, isListing, letIn, listing, mayPlay, mayUse, type Listing } from "./listings.ts";
import { partyHost } from "./qollab/routes.ts";
import { roleIn } from "./studios.ts";
import { meOf, type Me } from "./auth.ts";
import type { QApp } from "./apps.ts";
import type { Env } from "./env.ts";

const BACK = "eqosys.back";

/** A path on eqosys itself, or null. One leading slash, then plain path characters: never `//host`, `/\host`, a scheme or a space. */
export function ownPath(raw: unknown): string | null {
  if (typeof raw !== "string" || raw.length > 200) return null;
  return /^\/(?![/\\])[\w\-./?=&%~]*$/.test(raw) && !raw.includes("..") ? raw : null;
}

/** The cookie that keeps `path` for half an hour; `path` null clears it. Refuses (returns null) a path that isn't eqosys's own. */
export function backCookie(req: Request, path: string | null): string | null {
  const to = path === null ? "" : ownPath(path);
  if (to === null) return null;
  return `${BACK}=${to}; Path=/; Max-Age=${to ? 1800 : 0}; HttpOnly; SameSite=Lax${new URL(req.url).protocol === "https:" ? "; Secure" : ""}`;
}

/** Where someone who just signed in goes back to, when they came from a game's page: only ever one of eqosys's own paths. */
export function backOf(req: Request): string | null {
  const m = (req.headers.get("cookie") ?? "").match(/(?:^|;\s*)eqosys\.back=([^;]*)/);
  return m ? ownPath(m[1]) : null;
}

/** Whether a game's page reads signed out: ours and a listed studio game do; a draft, one in review or a pulled one never. */
export const isPublic = (app: QApp) => !isListing(app) || app.state === "listed";

/** What /app/<id> shows: the game and who is looking (nobody, signed out, for a public one), "login" for a stranger at anything
 * else (the same answer for a draft, one in review and no such game, so it says nothing about them), or null for a 404. */
export async function appView(req: Request, conf: Env, id: string): Promise<{ app: QApp; me: Me | null } | "login" | null> {
  const me = await meOf(req, conf), app = await appOf(conf, id);
  if (!me) return app && isPublic(app) ? { app, me: null } : "login";
  return app && await mayUse(conf, app, me.id) ? { app, me } : null;
}

/** What /play/<id> shows: the game that plays from its repo and whether this is one of its studio, "login" for anyone signed out, or
 * null. A friend who opens a studio member's party link is let in here, and stays in until the studio removes them (listings.ts letIn). */
export async function playView(req: Request, conf: Env, id: string): Promise<{ app: Listing; team: boolean } | "login" | null> {
  const me = await meOf(req, conf);
  if (!me) return "login";
  const app = await listing(conf, id);
  if (!app?.play || app.state === "refused" || app.state === "pulled") return null;
  if (!(await mayPlay(conf, app, me.id))) {
    const link = await partyHost(req, conf, app.id, me.id);
    if (!link || !(await letIn(conf, app, link, me.id))) return null;
  }
  return { app, team: !!(await roleIn(conf, app.studio.id, me.id)) };
}

/** The game a signed-out visitor came to sign up for: the one whose page kept the way back, or the one their friend's link names
 * (`invited`). Only a public one (isPublic), so the sign-in page never names a draft or a game in review to a stranger. */
export async function cameFor(req: Request, conf: Env, invited?: string | null): Promise<QApp | null> {
  const id = /^\/app\/([a-z0-9][a-z0-9-]{0,63})$/.exec(backOf(req) ?? "")?.[1] ?? invited;
  const app = id ? await appOf(conf, id) : undefined;
  return app && isPublic(app) ? app : null;
}
