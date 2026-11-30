// "Want us to host your game? Talk with us." (#6701): a demand test before hosting is a product. Someone in a studio asks for one
// of its games from the Studio tab; there is one ask a person a game, sent again to change it. Only the super admin reads them
// all. Nothing is charged, deployed or emailed.
import { arr, check, obj, oneOf, opt, str, type Of } from "@rustybuns/util/guard";
import { isAdmin, type Me } from "./auth.ts";
import type { Env } from "./env.ts";
import { roleIn } from "./studios.ts";

export const PLAYERS = [["under-100", "under 100"], ["100-1000", "100 to 1,000"], ["over-1000", "over 1,000"]] as const;
export const PLACES = ["web", "desktop", "phone"] as const;
export const NOTE_MAX = 500;

const Places = arr(oneOf(PLACES), PLACES.length);
export const HostAsk = obj({ game: str(40), players: oneOf(PLAYERS.map(([id]) => id)), places: Places, note: opt(str(NOTE_MAX)) });
export type HostAsk = Of<typeof HostAsk>;

/** Keeps `who`'s ask for a game of a studio they're in: 400 for a body of the wrong shape, 403 for a game that isn't theirs. */
export async function askToHost(conf: Env, who: string, raw: unknown, now = Date.now()): Promise<200 | 400 | 403> {
  const a = check(HostAsk, raw);
  if (!a) return 400;
  const studio = await conf.DB.prepare("SELECT studio_id FROM studio_apps WHERE app = ?").bind(a.game).first<string>("studio_id");
  if (!studio || !await roleIn(conf, studio, who)) return 403;
  await conf.DB.prepare(`INSERT INTO host_asks (user_id, app, studio_id, players, places, note, at) VALUES (?, ?, ?, ?, ?, ?, ?)
    ON CONFLICT (user_id, app) DO UPDATE SET studio_id = excluded.studio_id, players = excluded.players, places = excluded.places, note = excluded.note, at = excluded.at`)
    .bind(who, a.game, studio, a.players, JSON.stringify(a.places), a.note ?? "", now).run();
  return 200;
}

/** An ask as it is kept. */
export interface Asked { game: string; players: string; places: string[]; note: string; at: number }
type Row = Omit<Asked, "places"> & { places: string };
const asked = <T extends Row>(r: T) => ({ ...r, places: check(Places, JSON.parse(r.places)) ?? [] });

/** This person's own asks, what their forms start from. */
export async function myHostAsks(conf: Env, who: string): Promise<Asked[]> {
  const { results } = await conf.DB.prepare("SELECT app AS game, players, places, note, at FROM host_asks WHERE user_id = ? ORDER BY at DESC").bind(who).all<Row>();
  return results.map(asked);
}

/** An ask as the super admin's list shows it: who to write back to, and for which studio's game. */
export interface Ask extends Asked { name: string; email: string; studio: string; title: string }

/** Every ask, newest first, for the super admin; null for anyone else. */
export async function hostAsks(conf: Env, me: Me): Promise<Ask[] | null> {
  if (!isAdmin(me, conf)) return null;
  const { results } = await conf.DB.prepare(
    `SELECT h.app AS game, h.players, h.places, h.note, h.at, u.name, u.email, COALESCE(s.name, h.studio_id) AS studio, COALESCE(l.name, h.app) AS title
     FROM host_asks h JOIN "user" u ON u.id = h.user_id LEFT JOIN studios s ON s.id = h.studio_id LEFT JOIN listings l ON l.id = h.app ORDER BY h.at DESC LIMIT 200`,
  ).all<Row & Omit<Ask, keyof Asked>>();
  return results.map(asked);
}
