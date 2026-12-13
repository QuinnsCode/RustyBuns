// A festival's four tiers (src/studio/festival.ts): each makes only its own calls, set times keep to the host's hours,
// and the crowd's clash finder catches two starred sets that overlap.
import { expect, test } from "bun:test";
import { check } from "@rustybuns/util/guard";
import { approve, askStage, clashes, festival, FestivalG, hostSets, invite, liveStages, playFrom, setSlots, takeInvite, type Festival, type Result } from "../src/studio/festival.ts";

const ok = (r: Result): Festival => { if (!r.ok) throw new Error(r.why); return r.festival; };
const h = (n: number) => n * 60;

test("a crew asks, the host approves, then only that crew sets its stage's times", () => {
  let f = festival("dust-fest", "Dust Fest", "host", "desert-gathering");
  f = ok(askStage(f, "forest-crew", "Forest"));
  expect(liveStages(f)).toEqual([]);
  expect(setSlots(f, "forest-crew", 0, [])).toEqual({ ok: false, why: "the host hasn't approved this stage yet" });
  expect(approve(f, "forest-crew", 0).ok).toBe(false);
  f = ok(approve(f, "host", 0));
  const set = { start: h(22), end: h(23) + 30, act: "dj-ana", from: "stage" as const };
  expect(setSlots(f, "someone", 0, [set]).ok).toBe(false);
  f = ok(setSlots(f, "forest-crew", 0, [set]));
  f = ok(playFrom(f, "dj-ana", 0, h(22), "room"));
  expect(f.stages[0]!.slots[0]!.from).toBe("room");
  expect(hostSets(f, "forest-crew", { noiseDb: 110 }).ok).toBe(false);
});

test("sets must sit inside the host's hours, on 15-minute steps, without overlapping on one stage", () => {
  let f = festival("f", "F", "host", "g");
  f = ok(askStage(f, "host", "Main"));
  const at = (start: number, end: number) => ({ start, end, act: null, from: "stage" as const });
  expect(setSlots(f, "host", 0, [at(h(12), h(13))])).toEqual({ ok: false, why: "a set is outside the host's hours" });
  expect(setSlots(f, "host", 0, [at(h(20) + 5, h(21))]).ok).toBe(false);
  expect(setSlots(f, "host", 0, [at(h(20), h(21)), at(h(20) + 30, h(22))])).toEqual({ ok: false, why: "two sets on one stage overlap" });
  // past midnight counts: the leaned day runs 14:00 to 02:00
  expect(setSlots(f, "host", 0, [at(h(25), h(26))]).ok).toBe(true);
  // the host can't shrink the day under a set that's already booked
  f = ok(setSlots(f, "host", 0, [at(h(25), h(26))]));
  expect(hostSets(f, "host", { days: [{ open: h(14), close: h(24) }] }).ok).toBe(false);
});

test("invite-only festivals turn away crews the host didn't invite, and the grounds fills at its stage cap", () => {
  let f = ok(hostSets(festival("f", "F", "host", "g"), "host", { adds: "invite", invited: ["a"] }));
  expect(askStage(f, "b", "B")).toEqual({ ok: false, why: "this festival is invite only" });
  f = ok(askStage(f, "a", "A"));
  expect(f.stages[0]!.on).toBe(true);
  f = ok(hostSets(f, "host", { adds: "open" }));
  for (const c of ["c", "d", "e"]) f = ok(askStage(f, c, c.toUpperCase()));
  expect(askStage(f, "z", "Z").ok).toBe(false);
});

test("the crowd's clash finder pairs starred sets that overlap across stages", () => {
  let f = ok(hostSets(festival("f", "F", "host", "g"), "host", { adds: "open" }));
  f = ok(askStage(f, "a", "Forest"));
  f = ok(askStage(f, "b", "Dome"));
  f = ok(setSlots(f, "a", 0, [{ start: h(22), end: h(23), act: null, from: "stage" }]));
  f = ok(setSlots(f, "b", 1, [{ start: h(22) + 30, end: h(24), act: null, from: "stage" }, { start: h(24), end: h(25), act: null, from: "stage" }]));
  expect(clashes(f, [{ index: 0, start: h(22) }, { index: 1, start: h(22) + 30 }, { index: 1, start: h(24) }])).toEqual([
    [{ index: 0, start: h(22) }, { index: 1, start: h(22) + 30 }],
  ]);
});

test("the host picks the grounds until a crew has a stage on them", () => {
  let f = ok(hostSets(festival("f", "F", "host", "g"), "host", { grounds: "dust-field" }));
  expect(f.grounds).toBe("dust-field");
  f = ok(askStage(f, "a", "Forest"));
  expect(hostSets(f, "host", { grounds: "g" })).toEqual({ ok: false, why: "the grounds are set once a crew has a stage on them" });
  expect(hostSets(f, "host", { grounds: "dust-field", noiseDb: 90 }).ok).toBe(true);
});

test("a stored festival of the wrong shape, or one breaking its rules, reads as null", () => {
  const f = festival("f", "F", "host", "g");
  expect(check(FestivalG, JSON.parse(JSON.stringify(f)))).toEqual(f);
  expect(check(FestivalG, { ...f, noiseDb: 140 })).toBeNull();
  expect(check(FestivalG, { ...f, days: [{ open: h(20), close: h(10) }] })).toBeNull();
  expect(check(FestivalG, { ...f, stages: "lots" })).toBeNull();
});

test("an invite link's code of the wrong shape is refused, and only the host makes codes", () => {
  const f = ok(hostSets(festival("f", "F", "host", "g"), "host", { adds: "invite" }));
  expect(invite(f, "crew1", "inv-abcdefgh").ok).toBe(false);
  for (const bad of [null, 7, "", "abcdefgh", "inv-<script>", "inv-short", { code: "inv-abcdefgh" }]) {
    expect(takeInvite(f, "crew1", bad)).toEqual({ ok: false, why: "that invite link is broken" });
  }
  const sent = ok(invite(f, "host", "inv-abcdefgh"));
  expect(ok(takeInvite(sent, "crew1", "inv-abcdefgh")).invited).toEqual(["crew1"]);
});
