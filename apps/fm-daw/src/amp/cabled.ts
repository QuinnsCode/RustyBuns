// What the cables make Q Amp play: the chains `compile` finds (src/circuit/patch.ts) turned into the pedalboard the
// audio thread runs (`AmpSettings.chain`), and the board's tile order read back off them. Plain TS, no DOM.
import { GEAR, seriesCables, type Cable, type End } from "../circuit/patch.ts";
import type { BoardPedal, ChainSlot } from "./messages.ts";

/** The amp's tile (pedalboard.ts `AMP_SLOT`) and its gear in the patch. */
const AMP = "amp", HEAD = "head";
/** The Feedback loop box (patch.ts `FEEDBACK_GEAR`): a chain passes it twice, going out its Send and back from its Return. */
export const FEEDBACK = "fbloop";

/**
 * The slots the audio thread plays for these audible chains (`audibleChains`), and the item each is for. `slotOf`
 * is a pedal or machine as it plays now (null when it is switched off or isn't one). The amp is its first pass;
 * what comes back from its return is in its loop. Chains that part at an A/B split and meet again play their
 * sides side by side, blended evenly; sides with a machine or the amp on them can't, so the first chain plays.
 * The pedals between a Feedback loop box's Send and Return play as one loop slot fed back by `feedback` (0 to 1);
 * anything else in there (the amp, a machine, a split) can't go round sample by sample, and `why` says so.
 */
export function cabledChain(all: readonly string[][], slotOf: (id: string) => ChainSlot | null, feedback = 0): { chain: ChainSlot[]; ids: string[]; why?: string } {
  const chain: ChainSlot[] = [], ids: string[] = [];
  let open = -1, why: string | undefined;
  const chains = [...new Map(all.map((c) => [c.join(" "), c])).values()];
  let amp = false;
  const put = (id: string) => {
    if (id === FEEDBACK) {
      if (open < 0) { open = chain.length; return; }
      const inside = chain.slice(open), pedals = inside.filter((s): s is BoardPedal => "pedal" in s);
      if (inside.length && pedals.length === inside.length) {
        chain.splice(open, inside.length, { loop: pedals, gain: feedback });
        ids.splice(open, ids.length - open, FEEDBACK);
      } else if (inside.length) {
        const odd = ids[open + inside.findIndex((s) => !("pedal" in s))];
        why = odd === AMP
          ? "The amp can't go round the feedback loop: its power tubes and cab end the chain. The loop plays without feeding back"
          : `${GEAR[odd]?.name ?? "That"} works a block at a time, and a feedback loop goes round every sample, so the loop only takes pedals. It plays without feeding back`;
      }
      open = -1;
      return;
    }
    if (id === HEAD) { if (!amp) { amp = true; chain.push({ amp: true }); ids.push(AMP); } return; }
    const slot = slotOf(id);
    if (slot) { chain.push(slot); ids.push(id); }
  };
  if (!chains.length) return { chain, ids };
  const [first] = chains, short = Math.min(...chains.map((c) => c.length));
  let pre = 0, post = 0;
  while (pre < short && chains.every((c) => c[pre] === first[pre])) pre++;
  while (post < short - pre && chains.every((c) => c[c.length - 1 - post] === first[first.length - 1 - post])) post++;
  const sides = chains.map((c) => c.slice(pre, c.length - post));
  const pedals = sides.map((side) => side.map((id) => (id === HEAD ? undefined : slotOf(id))));
  // A switched-off pedal is a gap on its side; the amp or a machine that is on can't sit on one.
  const parallel = chains.length > 1 && pedals.every((side) => side.every((s) => s === null || (s && "pedal" in s)));
  if (!parallel) { first.forEach(put); return { chain, ids, why }; }
  first.slice(0, pre).forEach(put);
  const split = pedals.map((side) => side.filter((s): s is BoardPedal => !!s && "pedal" in s));
  if (split.some((side) => side.length)) { chain.push({ split, mix: split.map(() => 1 / split.length) }); ids.push("split"); }
  first.slice(first.length - post).forEach(put);
  return { chain, ids, why };
}

/**
 * The cables once a tile is dragged to a new place on the board: every tile cabled one after the next in `order`,
 * those before the amp's tile into its input, those after it through its send and return. A split, and anything
 * else run through the board, is laid back out in that row; the speaker cable stays as it was.
 */
export function relay(order: readonly string[], cables: readonly Cable[]): Cable[] {
  const amp = order.indexOf(AMP), tiles = new Set(order);
  const onBoard = ([item, jack]: End) => tiles.has(item) || item === "split" || item === "blend" || item === FEEDBACK || item === "guitar" || (item === HEAD && jack !== "speaker");
  const kept = cables.filter((c) => !onBoard(c.from) && !onBoard(c.to));
  const laid = seriesCables(order.slice(0, Math.max(0, amp)), amp < 0 ? [] : order.slice(amp + 1)).filter((c) => c.from[1] !== "speaker");
  return [...laid, ...kept];
}

/** The tiles in the order the cables run them (the amp's tile for the head), each once. */
export const cabledOrder = (chains: readonly string[][], tiles: ReadonlySet<string>): string[] =>
  [...new Set(chains.flat().map((id) => (id === HEAD ? AMP : id)))].filter((id) => tiles.has(id));

/**
 * The cables with tile `id` spliced in at its place in `order` (#7613), every other cable kept as it is, hand-made
 * ones too. The cable into the next tile the speakers hear on its side of the amp (else the amp's input, or its
 * return in the loop) is cut, and the tile cabled between that cable's two ends; an empty amp loop gets Send > tile >
 * Return. Null when there's no one place to put it: the amp unheard, the tile's own jacks already cabled, or more
 * than one cable (or none) into the next tile. The caller lays the board out in a row then.
 */
export function spliceIn(id: string, order: readonly string[], chains: readonly string[][], cables: readonly Cable[]): Cable[] | null {
  const heard = new Set(chains.flat().map((x) => (x === HEAD ? AMP : x)));
  const amp = order.indexOf(AMP), at = order.indexOf(id);
  if (amp < 0 || at < 0 || !heard.has(AMP) || heard.has(id)) return null;
  const same = (a: End, b: End) => a[0] === b[0] && a[1] === b[1];
  const touches = (c: Cable, e: End | string) => [c.from, c.to].some((x) => (typeof e === "string" ? x[0] === e : same(x, e)));
  if (cables.some((c) => touches(c, id))) return null;
  const front = at < amp, next = order.slice(at + 1, front ? amp : undefined).find((t) => heard.has(t));
  const into: End = next ? [next, "in"] : front ? [HEAD, "in"] : [HEAD, "return"];
  const fed = cables.filter((c) => touches(c, into));
  if (fed.length === 1) {
    const [cut] = fed, from = same(cut.to, into) ? cut.from : cut.to, kind = cut.kind ?? "instrument";
    return cables.flatMap((c): Cable[] => (c === cut ? [{ from, to: [id, "in"], kind }, { from: [id, "out"], to: into, kind }] : [c]));
  }
  const send: End = [HEAD, "send"];
  if (!fed.length && !front && !cables.some((c) => touches(c, send))) return [...cables, { from: send, to: [id, "in"], kind: "instrument" }, { from: [id, "out"], to: into, kind: "instrument" }];
  return null;
}
