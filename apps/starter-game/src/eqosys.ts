// Signing in through eqosys, and the Qollab party, page side: the shared client (@rustybuns/util/eqosys) with this game's id.
// Made from eqosys's Studio (New game), the game's first real deploy in codeSplitter lists its site and fills in SIGN_IN_FROM.
// Otherwise, before anyone can sign in from your site, add the game on the eqosys Studio page (Add a game: this id, your site)
// and put that site in SIGN_IN_FROM. A page on localhost stays a guest unless the `starter-game.eqosys` setting names a local eqosys.
import { eqosys } from "@rustybuns/util/eqosys";
import { check, int, obj, type Of } from "@rustybuns/util/guard";

/** This game's id in eqosys. */
export const APP = "starter-game";
export const EQOSYS = "https://eqosys.qntbr.com";
/** The origins eqosys sends players back to: your deployed site, once eqosys lists it. */
export const SIGN_IN_FROM: string[] = [];

export type { Login, PartyMember } from "@rustybuns/util/eqosys";
const account = eqosys({ app: APP, url: EQOSYS, from: SIGN_IN_FROM, prefix: APP });
export const { finishSignIn, login, canSignIn, accountChip } = account;

let partyClient: ReturnType<typeof account.party> | undefined;
/** The page's one party client: eqosys seats a player once per party, so the page keeps one socket. */
export const party = () => (partyClient ??= account.party());

/** What the game keeps on the player's eqosys account: their best score and rounds played. Grow it with the game. */
export const Progress = obj({ best: int(0, 1e9), rounds: int(0, 1e9) });
export type Progress = Of<typeof Progress>;
/** The save's slot in eqosys's cloud saves (PUT/GET /q/save/<slot>, apps/eqosys README): one per game is plenty here. */
const SLOT = "progress";
const token = () => { const l = account.login(); return l && account.fresh(l, 5_000) ? l.token : null; };

/** Keep `p` on the signed-in player's account, so it follows them to another device. False signed out or when eqosys says no. */
export async function saveProgress(p: Progress): Promise<boolean> {
  const t = token();
  if (!t) return false;
  const res = await fetch(`${account.eqosysUrl()}/q/save/${SLOT}`, { method: "PUT", headers: { authorization: `Bearer ${t}` }, body: JSON.stringify(p) }).catch(() => null);
  return !!res?.ok;
}

/** The player's progress from their account: null signed out, with no save yet, or a save of another shape. */
export async function loadProgress(): Promise<Progress | null> {
  const t = token();
  if (!t) return null;
  const res = await fetch(`${account.eqosysUrl()}/q/save/${SLOT}`, { headers: { authorization: `Bearer ${t}` } }).catch(() => null);
  if (!res?.ok) return null;
  try { return check(Progress, JSON.parse(await res.text())); } catch { return null; }
}
