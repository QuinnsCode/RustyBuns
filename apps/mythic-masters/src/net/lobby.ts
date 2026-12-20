// The party lobby, page side (#3663): a signed-in player's "Walk together" mints an eqosys party and opens `?party=CODE`,
// friends open the same link, see who is in and who is ready, and when the host starts, everyone walks the world in
// `?room=ROOM` (the room Qollab gave the party, net/online.ts). Qollab's side: apps/eqosys/src/qollab/party.ts.
// Someone signed out who opens the link (#4418) gets one step first: "Sign in to join Ada's party", eqosys in a small
// window beside the game, then the lobby. The step, the link's `from` and the waiting invite key are @rustybuns/util/lobby's.
import { lobbyPanel, signInToJoin as joinStep } from "@rustybuns/util/lobby";
import { canSignIn, hub, login, party, signInHere } from "../account.ts";
import { keepTicket } from "./online.ts";

export const partyCode = (search: string) => (new URLSearchParams(search).get("party") ?? "").toUpperCase().match(/^[A-Z0-9]{4,12}$/)?.[0] ?? null;
export { invitedBy } from "@rustybuns/util/lobby";

/** Mint a party and move this page to its lobby, in the world. Signed out or refused, it returns false. */
export async function openParty(): Promise<boolean> {
  const code = await party().make();
  if (!code) return false;
  location.search = `?world=1&party=${code}`;
  return true;
}

/** Join the page's party and keep `box` showing it: members, a Ready button, Start for the host, Copy link, Copy friend link. */
export const joinParty = (code: string, box: HTMLElement) =>
  lobbyPanel({ code, box, party: party(), hub: hub(), name: () => login()?.name, link: () => location.href, onStart: (s) => { keepTicket(s.room, s.ticket); location.search = `?world=1&room=${s.room}`; } });

/** Who `freshTicket` is waiting on: the room, and what to do with the party's answer. The party's ears can't be taken
 *  off, so they are put on once and pass the answer here. */
let waiting: { room: string; done: (ticket: string | null) => void } | null = null;
let listening = false;
/** A fresh start ticket for `room` (the party's own code), from knocking on the party again: its door decides, so a member
 *  the host blocked gets none (#8108). Null when refused, not started, or no answer within `wait` ms. */
export function freshTicket(room: string, wait = 10_000): Promise<string | null> {
  const p = party();
  if (!listening) {
    listening = true;
    p.onStart((s) => { if (waiting && s.room.toUpperCase() === waiting.room) waiting.done(s.ticket ?? null); });
    p.onGone(() => waiting?.done(null));
  }
  waiting?.done(null);
  return new Promise((resolve) => {
    const timer = setTimeout(() => me.done(null), wait);
    const me = { room: room.toUpperCase(), done: (t: string | null) => { if (waiting !== me) return; waiting = null; clearTimeout(timer); p.leave(); resolve(t); } };
    waiting = me;
    p.join(me.room);
  });
}

/** Signed out at a party link: "Sign in to join <host>'s party", eqosys beside the game, and `joined` once the login is back. */
export const signInToJoin = (box: HTMLElement, code: string, host: string | null, joined: () => void) =>
  joinStep({ box, code, host, game: "Mythic Masters", account: { canSignIn, signInHere }, joined });
