// `@rustybuns/util/eqosys` for a game played from its repo (play.ts): the same client, with the sign-in, the party and the saves
// asked of the page around the game (eqosys's /play/<id>, apps/eqosys/src/app/play.client.ts) in @rustybuns/util/play's messages.
// The game holds no token, so nothing in it can act as the player anywhere else. Opened on its own, with no eqosys page around
// it, the game plays as a guest: `canSignIn` is false and the party buttons stay away.
// It answers what a starter game uses. A part only a deployed game has (voice, spaces, posts) says so when it is called.
import { check } from "@rustybuns/util/guard";
import type { eqosys as Real, Login, PartyMember, PartyMsg } from "@rustybuns/util/eqosys";
import { PlayTell, type PlayAsk } from "@rustybuns/util/play";

export type * from "@rustybuns/util/eqosys";
type Client = ReturnType<typeof Real>;

declare global { interface Window { __playHost?: string | null } }
/** The eqosys page around the game, or null when there is none. */
const host = typeof window !== "undefined" && window.parent !== window && window.__playHost ? window.__playHost : null;
const LOCAL = /^http:\/\/(127\.0\.0\.1|localhost):\d+$/;
/** An address no request reaches: the game's own fetches of its saves are answered by the page around it (`fetch` below). */
const SAVES = "https://eqosys.play";
/** How long the page around the game has to answer before the game goes on as a guest's. */
const WAIT_MS = 4000;

let me: { id: string; name: string } | null = null, n = 0;
const waiting = new Map<number, (v: string | null) => void>(), hears = new Set<(m: PlayTell) => void>();
const tell = (m: PlayAsk): undefined => { if (host) window.parent.postMessage(m, host); };
const ask = (m: Omit<PlayAsk, "n">) => new Promise<string | null>((done) => {
  if (!host) return done(null);
  const id = ++n, late = setTimeout(() => { waiting.delete(id); done(null); }, WAIT_MS * 2);
  waiting.set(id, (v) => { clearTimeout(late); done(v); });
  tell({ ...m, n: id });
});

let greeted!: () => void;
const ready = new Promise<void>((r) => { greeted = r; });
if (host) {
  addEventListener("message", (e) => {
    if (e.source !== window.parent || (e.origin !== host && !(LOCAL.test(host) && LOCAL.test(e.origin)))) return;
    const m = check(PlayTell, e.data);
    if (!m) return;
    if (m.t === "hello") { me = m.login; greeted(); }
    else if (m.t === "answer") { waiting.get(m.n)?.(m.value); waiting.delete(m.n); }
    for (const f of hears) f(m);
  });
  tell({ t: "hello" });
  setTimeout(greeted, WAIT_MS);
  // The starter keeps its saves with a plain fetch to /q/save/<slot>, as a deployed game does: here the page around it does the asking.
  const real = globalThis.fetch.bind(globalThis);
  globalThis.fetch = Object.assign(async (input: RequestInfo | URL, init?: RequestInit) => {
    const slot = new RegExp(`^${SAVES}/q/save/([\\w.-]{1,64})$`).exec(input instanceof Request ? input.url : String(input))?.[1];
    if (!slot) return real(input, init);
    if (init?.method === "PUT") return new Response("{}", { status: await ask({ t: "save", slot, value: String(init.body ?? "") }) === null ? 503 : 200 });
    const got = await ask({ t: "load", slot });
    return got === null ? new Response("null", { status: 404 }) : new Response(got, { headers: { "content-type": "application/json" } });
  }, { preconnect: () => {} }) as typeof fetch;
} else greeted();

const loginOf = (): Login | null => me && { name: me.name, email: "", token: "play" };
/** Listeners for one kind of news. */
const ears = <T>() => { const fs: ((v: T) => void)[] = []; return { add: (f: (v: T) => void) => { fs.push(f); }, hear: (v: T) => { for (const f of fs) f(v); } }; };

type Say = Extract<PartyMsg, { t: "say" }>;
function party() {
  const members = ears<PartyMember[]>(), start = ears<{ room: string; seat: number; ticket?: string }>(), refused = ears<string>(), gone = ears<string>();
  const rules = ears<Extract<PartyMsg, { t: "rules" }>>(), say = ears<Say>(), game = ears<Extract<PartyMsg, { t: "game" }>>();
  hears.add((m) => {
    if (m.t === "gone") return gone.hear(m.why);
    if (m.t !== "party") return;
    const p = m.msg;
    if (p.t === "members") members.hear(p.members);
    else if (p.t === "start") start.hear(p);
    else if (p.t === "refused") refused.hear(p.why);
    else if (p.t === "rules") rules.hear(p);
    else if (p.t === "say") say.hear(p);
    else if (p.t === "game") game.hear(p);
  });
  return {
    make: () => ask({ t: "make" }),
    join: (code: string, invite?: string) => tell({ t: "join", code, ...(invite && { invite }) }),
    me: () => me?.id,
    ready: (r: boolean) => tell({ t: "ready", ready: r }),
    start: () => tell({ t: "start" }),
    say: (text: string) => tell({ t: "say", text }),
    game: (text: string) => tell({ t: "game", text }),
    leave: () => tell({ t: "leave" }),
    onMembers: members.add, onStart: start.add, onRefused: refused.add, onGone: gone.add, onRules: rules.add, onSay: say.add, onGame: game.add,
  } satisfies Partial<ReturnType<Client["party"]>>;
}

/** The chip a deployed game shows, plainly: who is playing, or the way to sign in on the page around the game. */
function accountChip(slot: HTMLElement) {
  const draw = () => {
    if (!host) return slot.replaceChildren();
    if (me) return slot.replaceChildren(Object.assign(document.createElement("span"), { className: "eq-who", textContent: `Playing as ${me.name}` }));
    slot.replaceChildren(Object.assign(document.createElement("button"), { type: "button", textContent: "Sign in", onclick: () => tell({ t: "signin" }) }));
  };
  draw();
  void ready.then(draw);
  return slot;
}

const later = (what: string) => () => { throw new Error(`${what} works once the game is deployed, not from its Play link`); };

/** The sign-in client for a game played from its repo. The arguments are the deployed game's; here the page around it decides. */
export function eqosys() {
  return {
    ready,
    signIn: async () => tell({ t: "signin" }),
    signInHere: async () => { tell({ t: "signin" }); return { login: loginOf(), then: "" }; },
    /** Waits for the page around the game to say who is playing. */
    finishSignIn: async () => { await ready; return null; },
    login: loginOf,
    fresh: () => true,
    signOut: () => {},
    eqosysUrl: () => SAVES,
    canSignIn: () => !!host,
    who: (guest: string) => ({ uid: guest }),
    accountChip,
    party,
    achieve: async () => null,
    achievements: async () => null,
    report: async () => ({ ok: false as const, error: "Reports work once the game is deployed." }),
    reportButton: () => () => {},
    space: later("A space"), hub: later("The friends list"), board: later("The board"),
  };
}
/** A guest's id for this visit: a page with no origin has nowhere to keep one. */
export const guestId = () => crypto.randomUUID();
export const celebrate = () => {};
