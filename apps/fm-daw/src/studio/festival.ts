// A festival: many events on one grounds (plan: https://claude.ai/artifact/9fD1tWTp6wtNQrPJQ4aKxj, log #7563).
// Four tiers each make only their own decisions and inherit the rest:
//   host   the grounds (a studio with stages, builder.ts), the days and hours, the noise limit, who may add a stage
//   crew   one stage is one event: its name and its set times, inside the host's hours
//   act    takes a slot and says where it plays from (the stage, or its own room)
//   crowd  stars sets; `clashes` says which of them overlap
// Every change is an edit that hands back the new festival, or the same one and why not (like the builder's edits),
// so a festival is never half valid. Pure: no DOM, no three.js. Not on any public page until launch (#6622 ruling).
import { arr, Bad, bool, check, int, nul, num, obj, oneOf, str, type Guard } from "@rustybuns/util/guard";
import { MAX_STAGES } from "./builder.ts";

/** Days a festival runs, and a day's longest opening (minutes). */
export const MAX_DAYS = 4;
export const LONGEST_DAY = 20 * 60;
/** Set times snap to this many minutes, and a set is at least one step long. */
export const STEP = 15;
/** Sets a stage can hold in the whole festival. */
export const MAX_SLOTS = 48;
/** The noise limit at the fence the host can pick, dB(A). */
export const NOISE = { lo: 85, hi: 110, dflt: 100 } as const;

export const ADDS = ["approve", "invite", "open"] as const;
export type Adds = (typeof ADDS)[number];
export const FROM = ["stage", "room"] as const;

const ID = str(64, { re: /^[A-Za-z0-9_-]+$/ });
const NAME = str(60, { min: 1 });
/** Minutes after midnight of the festival's first day; a day may run past midnight. */
const MIN = int(0, MAX_DAYS * 1440 + LONGEST_DAY);

const Day = obj({ open: MIN, close: MIN });
const Slot = obj({ start: MIN, end: MIN, act: nul(NAME), from: oneOf(FROM) });
const StageG = obj({ index: int(0, MAX_STAGES - 1), name: NAME, crew: ID, on: bool(), slots: arr(Slot, MAX_SLOTS) });

export type Day = ReturnType<typeof Day>;
export type Slot = ReturnType<typeof Slot>;
export type Stage = ReturnType<typeof StageG>;
export interface Festival {
  id: string;
  name: string;
  host: string;
  /** The studio (with its stages) the festival is laid out on. */
  grounds: string;
  days: Day[];
  noiseDb: number;
  adds: Adds;
  /** Crews the host invited (only read when `adds` is "invite"). */
  invited: string[];
  stages: Stage[];
}

/** A festival as it comes in from storage or the wire; `check(FestivalG, v)` is null when it isn't one. */
export const FestivalG: Guard<Festival> = (v) => {
  const f = obj({
    id: ID, name: NAME, host: ID, grounds: ID,
    days: arr(Day, MAX_DAYS, { min: 1 }), noiseDb: num(NOISE.lo, NOISE.hi), adds: oneOf(ADDS),
    invited: arr(ID, 64), stages: arr(StageG, MAX_STAGES),
  })(v);
  const why = invalid(f);
  if (why) throw new Bad(why);
  return f;
};

export type Result = { ok: true; festival: Festival } | { ok: false; why: string };
const no = (why: string): Result => ({ ok: false, why });
const yes = (festival: Festival): Result => ({ ok: true, festival });

/** A new festival with the leans from the plan: one day 14:00 to 02:00, 100 dB at the fence, crews ask and the host approves. */
export function festival(id: string, name: string, host: string, grounds: string): Festival {
  return { id, name, host, grounds, days: [{ open: 14 * 60, close: 26 * 60 }], noiseDb: NOISE.dflt, adds: "approve", invited: [], stages: [] };
}

const snapped = (m: number) => m % STEP === 0;
const overlaps = (a: { start: number; end: number }, b: { start: number; end: number }) => a.start < b.end && b.start < a.end;
const dayOf = (f: Festival, s: { start: number; end: number }) => f.days.find((d) => s.start >= d.open && s.end <= d.close);

/** Why a festival breaks its own rules, or null. The guard and every edit hold to it. */
export function invalid(f: Festival): string | null {
  const days = [...f.days].sort((a, b) => a.open - b.open);
  for (const [i, d] of days.entries()) {
    if (d.close <= d.open) return "a day closes after it opens";
    if (d.close - d.open > LONGEST_DAY) return "a day is 20 hours at most";
    const next = days[i + 1];
    if (next && next.open < d.close) return "two days overlap";
  }
  const seen = new Set<number>();
  for (const s of f.stages) {
    if (seen.has(s.index)) return "two stages share a place";
    seen.add(s.index);
    const slots = [...s.slots].sort((a, b) => a.start - b.start);
    for (const [i, t] of slots.entries()) {
      if (t.end - t.start < STEP || !snapped(t.start) || !snapped(t.end)) return `sets are whole ${STEP} minutes`;
      if (!dayOf(f, t)) return "a set is outside the host's hours";
      const next = slots[i + 1];
      if (next && overlaps(t, next)) return "two sets on one stage overlap";
    }
  }
  return null;
}

/** Tier 1, the host: the grounds, days, the noise limit, and who may add a stage. Anyone else is told no. The grounds
 * stay put once a crew has a stage on them (a stage's place is a place on those grounds). */
export function hostSets(f: Festival, who: string, patch: Partial<Pick<Festival, "name" | "grounds" | "days" | "noiseDb" | "adds" | "invited">>): Result {
  if (who !== f.host) return no("only the host sets the festival");
  if (patch.grounds !== undefined && patch.grounds !== f.grounds && f.stages.length) return no("the grounds are set once a crew has a stage on them");
  const next = { ...f, ...patch };
  if (check(FestivalG, next) === null) return no(invalid(next) ?? "that isn't a festival");
  return yes(next);
}

/** Tier 2, a crew asks for a stage: it goes on at once when adds are open, waits for the host when they approve. */
export function askStage(f: Festival, crew: string, name: string): Result {
  if (f.stages.some((s) => s.crew === crew)) return no("a crew runs one stage");
  if (f.adds === "invite" && !f.invited.includes(crew) && crew !== f.host) return no("this festival is invite only");
  const index = [...Array(MAX_STAGES).keys()].find((i) => !f.stages.some((s) => s.index === i));
  if (index === undefined) return no(`the grounds holds ${MAX_STAGES} stages`);
  if (check(NAME, name) === null) return no("give the stage a name");
  const on = f.adds !== "approve" || crew === f.host;
  return yes({ ...f, stages: [...f.stages, { index, name, crew, on, slots: [] }] });
}

/** The host approves (or turns away) a stage that asked. */
export function approve(f: Festival, who: string, index: number, ok = true): Result {
  if (who !== f.host) return no("only the host approves a stage");
  const s = f.stages.find((x) => x.index === index);
  if (!s) return no("no stage there");
  return yes({ ...f, stages: ok ? f.stages.map((x) => (x === s ? { ...x, on: true } : x)) : f.stages.filter((x) => x !== s) });
}

/** Tier 2, a crew sets its stage's sets (all of them at once, as its timeline holds them). */
export function setSlots(f: Festival, crew: string, index: number, slots: Slot[]): Result {
  const s = f.stages.find((x) => x.index === index);
  if (!s) return no("no stage there");
  if (s.crew !== crew) return no("only the stage's crew sets its times");
  if (!s.on) return no("the host hasn't approved this stage yet");
  if (check(arr(Slot, MAX_SLOTS), slots) === null) return no("those aren't sets");
  const next = { ...f, stages: f.stages.map((x) => (x === s ? { ...x, slots } : x)) };
  const why = invalid(next);
  return why ? no(why) : yes(next);
}

/** Tier 3, an act says where its set plays from: on the stage, or from its own studio room. */
export function playFrom(f: Festival, act: string, index: number, start: number, from: (typeof FROM)[number]): Result {
  const s = f.stages.find((x) => x.index === index);
  const t = s?.slots.find((x) => x.start === start);
  if (!s || !t) return no("no set there");
  if (t.act !== act) return no("only the act playing it says where from");
  return yes({ ...f, stages: f.stages.map((x) => (x === s ? { ...x, slots: x.slots.map((y) => (y === t ? { ...y, from } : y)) } : x)) });
}

/** A set as the crowd stars it: which stage, and when it starts. */
export interface Star { index: number; start: number }
/** Tier 4: every pair of starred sets that overlap (on different stages; one stage's sets never do). */
export function clashes(f: Festival, stars: Star[]): [Star, Star][] {
  const sets = stars.flatMap((st) => {
    const t = f.stages.find((s) => s.index === st.index)?.slots.find((x) => x.start === st.start);
    return t ? [{ st, t }] : [];
  });
  const out: [Star, Star][] = [];
  for (let i = 0; i < sets.length; i++) for (let j = i + 1; j < sets.length; j++) {
    if (overlaps(sets[i]!.t, sets[j]!.t)) out.push([sets[i]!.st, sets[j]!.st]);
  }
  return out;
}

/** The stages the crowd sees: approved ones only, in their places' order. */
export const liveStages = (f: Festival) => f.stages.filter((s) => s.on).sort((a, b) => a.index - b.index);

/** An invite link's code (#7611): the host makes one per crew, and it sits on `invited` until a crew opens it. A crew's
 * own key is hex, so a code never reads as one. */
export const INVITE = str(48, { re: /^inv-[A-Za-z0-9_-]{8,40}$/ });
/** The longest `invited` list (codes and crews together). */
export const MAX_INVITED = 64;
/** The links the host made that no crew has opened yet (in this browser). */
export const openInvites = (f: Festival) => f.invited.filter((x) => check(INVITE, x) !== null);

/** The host makes an invite link's code: it goes on `invited`, so the host sees the links it sent. */
export function invite(f: Festival, who: string, code: string): Result {
  if (who !== f.host) return no("only the host invites a crew");
  if (check(INVITE, code) === null) return no("that isn't an invite code");
  if (f.invited.includes(code)) return yes(f);
  if (f.invited.length >= MAX_INVITED) return no(`the invite list holds ${MAX_INVITED}`);
  return yes({ ...f, invited: [...f.invited, code] });
}

/** A crew opens an invite link: its key goes on `invited`, in place of the code when this festival made it. With no
 * server yet (#7610) a device can't ask the host's festival whether it made the code, so any well-formed code is
 * taken: a link can be forged. `code` comes from the link, so it is read here. */
export function takeInvite(f: Festival, crew: string, code: unknown): Result {
  const c = check(INVITE, code);
  if (c === null) return no("that invite link is broken");
  if (check(ID, crew) === null) return no("that isn't a crew");
  if (f.invited.includes(crew) || crew === f.host) return yes(f);
  const rest = f.invited.filter((x) => x !== c);
  if (rest.length >= MAX_INVITED) return no(`the invite list holds ${MAX_INVITED}`);
  return yes({ ...f, invited: [...rest, crew] });
}
