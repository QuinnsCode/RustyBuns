// A game shown before it is deployed (codeSplitter's Play link) inside eqosys's page for it (/play/<id>). The game runs in a
// sandboxed frame with no origin, cookies or network, so it can't sign anyone in. It asks the page around it instead, in these
// messages, and the page does the asking of eqosys: no token is ever in one. Both ends read them through these guards:
// apps/codesplitter/src/play-eqosys.ts (the game's side) and apps/eqosys/src/app/play.client.ts (the page's).
import { bool, int, nul, obj, oneOf, opt, str, type Guard, type Of } from "./guard.ts";
import { PartyMsg } from "./eqosys.ts";

/** The most text one save holds (eqosys's own cap on a save). */
export const SAVE_MAX = 256 * 1024;
const slot = str(64, { re: /^[\w.-]+$/ });

/** What the game asks. `n` numbers a question, for its `answer`. */
export const PlayAsk = obj({
  t: oneOf(["hello", "signin", "save", "load", "make", "join", "ready", "start", "say", "game", "leave"]),
  n: opt(int(0, 1e9)), slot: opt(slot), value: opt(str(SAVE_MAX, { min: 0 })),
  code: opt(str(12)), invite: opt(str(64)), ready: opt(bool()), text: opt(str(280)),
});
export type PlayAsk = Of<typeof PlayAsk>;

const Hello = obj({ login: nul(obj({ id: str(200), name: str(200) })) }), Answer = obj({ n: int(0, 1e9), value: nul(str(SAVE_MAX, { min: 0 })) }), Gone = obj({ why: str(500) });
const Kind = obj({ t: oneOf(["hello", "answer", "party", "gone"]) });
/** What the page tells the game: who is signed in, a question's answer, and what the party says. */
export type PlayTell = { t: "hello" } & Of<typeof Hello> | { t: "answer" } & Of<typeof Answer> | { t: "party"; msg: PartyMsg } | { t: "gone" } & Of<typeof Gone>;
export const PlayTell: Guard<PlayTell> = (v) => {
  const { t } = Kind(v);
  if (t === "hello") return { t, ...Hello(v) };
  if (t === "answer") return { t, ...Answer(v) };
  if (t === "gone") return { t, ...Gone(v) };
  return { t, msg: obj({ msg: PartyMsg })(v).msg };
};
