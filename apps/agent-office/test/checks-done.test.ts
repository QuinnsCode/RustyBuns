import { afterAll, beforeEach, expect, setDefaultTimeout, test } from "bun:test";
import { STAGE_NUDGE_SECRET, startStage } from "../demo/stage.ts";
import { checksWatch, headsOf, type ChecksFloor, type Seat } from "../live/checks-done.ts";

setDefaultTimeout(30_000);

// The demo stage on a real port: its fake GitHub answers the checks watch's one GraphQL query on the stage's clock, its
// desks' prompts, toasts and queued tasks land in its state. Each test starts from a fresh office (the scenario again):
// Gizmo linked to #201, Byte on office/byte-7936-one-you-menu with no link (#7937's case), and the PR agent's seat.
const stage = await startStage({ scenario: "checks-done" });
afterAll(() => stage.stop());
const post = (p: string) => fetch(stage.url + p, { method: "POST" }).then((r) => r.json() as Promise<any>);
// GitHub's webhook as the relay sends it, with the shared secret (#8106)
const nudge = (authorization = `Bearer ${STAGE_NUDGE_SECRET}`) => fetch(stage.url + "/__rb/checks/nudge", { method: "POST", headers: { authorization } });
const nudged = () => nudge().then((r) => r.json() as Promise<any>);
const state = async () => (await fetch(stage.url + "/__stage/state")).json() as Promise<{ log: string[]; tasks: string[] }>;
const heard = async (who: string) => (await state()).log.filter((l) => l.startsWith(`${who} heard: `)).map((l) => l.slice(who.length + 8));
const alarms = async () => ((await (await fetch(stage.url + "/__rb/checks")).json()) as { alarms: { key: string; text: string }[] }).alarms;
const look = () => post("/__stage/look");
const min = (n: number) => post(`/__stage/clock?add=${n * 60_000}`);
const BYTE = "office/byte-7936-one-you-menu";
const RED = "red: test fm-daw 1/10 › room setup > opens the door";
const said = (pr: number, words: string) => `From Ester, not your person: RustyBuns #${pr}${words}`;

beforeEach(() => post("/__stage/go?scenario=checks-done"));

test("#7937 replayed: a run finishes, GitHub's event comes in, and Byte and the PR agent each hear the red once, naming the test", async () => {
  await post(`/__stage/checks?pr=7937&to=pending&branch=${BYTE}`);
  expect(await nudged()).toEqual({ sent: 0 }); // still going: nobody is told
  await post("/__stage/checks?pr=7937&to=red");
  const t = Date.now();
  expect(await nudged()).toEqual({ sent: 2 });
  expect(Date.now() - t).toBeLessThan(5_000);
  expect(await heard("Byte")).toEqual([`From Ester, not your person: RustyBuns #7937 ${RED}. No need to poll; this is the one word on this head.`]);
  expect(await heard("PR agent")).toEqual([said(7937, ` ${RED} (Byte).`)]);
  // the backstop poll sees the same head: quiet
  expect(await look()).toEqual({ sent: 0 });
  expect((await state()).tasks).toEqual([]); // Byte sits on it: no fixer
});

test("#8106: a nudge without the relay's secret is refused and runs no look; the relay's own still runs one", async () => {
  await post(`/__stage/checks?pr=7937&to=red&branch=${BYTE}`);
  for (const r of [await fetch(stage.url + "/__rb/checks/nudge", { method: "POST" }), await nudge("Bearer guess"), await nudge(STAGE_NUDGE_SECRET)]) expect(r.status).toBe(401);
  expect(await heard("Byte")).toEqual([]);
  const r = await nudge();
  expect(r.status).toBe(202);
  expect(await r.json()).toEqual({ sent: 2 });
  expect((await heard("Byte")).length).toBe(1);
});

test("green: the worker hears green and the PR agent hears merge; a draft or a held title isn't sent to merge", async () => {
  await post("/__stage/checks?pr=201&to=green");
  await post("/__stage/checks?pr=7937&to=green&branch=office/byte-7936-one-you-menu&title=DON'T MERGE yet: one You menu");
  expect(await look()).toEqual({ sent: 3 });
  expect(await heard("Gizmo")).toEqual([said(201, " green. No need to poll; this is the one word on this head.")]);
  expect(await heard("Byte")).toEqual([said(7937, " green. No need to poll; this is the one word on this head.")]);
  expect(await heard("PR agent")).toEqual([said(201, " green, merge (Gizmo). The office doesn't merge it.")]);
});

test("no checks 3 minutes after a push: the worker and the PR agent hear it with the kick", async () => {
  await post(`/__stage/checks?pr=7937&to=none&branch=${BYTE}&head=b0b0b0b`);
  await min(2);
  expect(await look()).toEqual({ sent: 0 });
  await min(1.1);
  expect(await look()).toEqual({ sent: 2 });
  const words = "From Ester, not your person: RustyBuns #7937: no typecheck or apps run on b0b0b0b 3 minutes after the push (a bot's push, or a run waiting on approval). Fix: `bun run kick 7937`.";
  expect(await heard("Byte")).toEqual([words]);
  expect(await heard("PR agent")).toEqual([words]);
});

test("red 15 minutes with no new push: an alarm on the board, a toast, a word to the PR agent; a new head clears it", async () => {
  await post(`/__stage/checks?pr=7937&to=red&branch=${BYTE}`);
  await look();
  await min(14);
  await look();
  expect(await alarms()).toEqual([]);
  await min(1);
  await look();
  expect((await alarms()).map((a) => a.text)).toEqual(["RustyBuns #7937 has been red 15 minutes with no new push (Byte)"]);
  expect((await state()).log).toContain("Toast: RustyBuns #7937 has been red 15 minutes with no new push (Byte)");
  expect((await heard("PR agent")).at(-1)).toBe("From Ester, not your person: RustyBuns #7937 has been red 15 minutes with no new push (Byte). It's on the board as an alarm.");
  await post("/__stage/checks?pr=7937&to=pending&head=c0ffee1");
  await look();
  expect(await alarms()).toEqual([]);
});

test("the watch is watched: a failed GitHub look and 5 quiet minutes are alarms, never silence", async () => {
  await look();
  expect(await alarms()).toEqual([]);
  await post("/__stage/github?down=1");
  await look();
  expect((await alarms()).map((a) => a.key)).toEqual(["watch-error:RustyBuns"]);
  expect((await state()).log.some((l) => l.startsWith("Toast: The checks watch couldn't read RustyBuns on GitHub"))).toBe(true);
  await post("/__stage/github?down=0");
  await look();
  expect(await alarms()).toEqual([]);
  await min(5);
  expect((await alarms()).map((a) => a.text)).toEqual(["The checks watch hasn't looked at RustyBuns on GitHub for 5 minutes"]);
});

test("handoffs: a fixer on someone else's branch, and a second worker on the same branch, hear it; the gone author doesn't", async () => {
  await post("/__stage/seat?who=Sprocket&branch=office/bolt-a0ed");
  await post("/__stage/checks?pr=7914&to=red&branch=office/bolt-a0ed");
  await post(`/__stage/seat?who=Nibble&branch=${BYTE}`);
  await post(`/__stage/checks?pr=7937&to=red&branch=${BYTE}`);
  await look();
  expect(await heard("Sprocket")).toEqual([expect.stringContaining(`#7914 ${RED}`)]);
  expect(await heard("Byte")).toEqual([expect.stringContaining(`#7937 ${RED}`)]);
  expect(await heard("Nibble")).toEqual([expect.stringContaining(`#7937 ${RED}`)]);
  expect((await state()).tasks).toEqual([]);
});

test("handoffs: the worker goes home on a red office PR: a fixer is queued once; a fixer seated later hears the red at once", async () => {
  await post(`/__stage/checks?pr=7937&to=red&branch=${BYTE}`);
  await look();
  await post("/__stage/seat?who=Byte&home=1");
  await look();
  await look();
  expect((await state()).tasks).toEqual(["Fix red PR: RustyBuns #7937"]);
  expect((await heard("PR agent")).slice(1)).toEqual([said(7937, ` is ${RED} and no worker sits on it: the office queued a fixer (task "Fix red PR: RustyBuns #7937").`)]);
  // the queued fixer sits down and checks the branch out: the latest state, not the next change
  await post(`/__stage/seat?who=Cosmo&branch=${BYTE}`);
  expect(await look()).toEqual({ sent: 1 });
  expect(await heard("Cosmo")).toEqual([expect.stringContaining(`#7937 ${RED}`)]);
});

test("handoffs: a PR from outside the office goes to the PR agent only, with no fixer", async () => {
  await post("/__stage/checks?pr=7960&to=red&branch=someone/feature");
  await look();
  expect(await heard("PR agent")).toEqual([said(7960, ` ${RED} (not an office PR).`)]);
  expect((await state()).tasks).toEqual([]);
  expect(await heard("Byte")).toEqual([]);
});

test("handoffs: after an office restart, or a new PR agent seat, what stands is said once more, however old", async () => {
  await post(`/__stage/checks?pr=7937&to=red&branch=${BYTE}`);
  await look();
  await min(20);
  await post("/__stage/restart");
  await look();
  await look();
  expect((await heard("Byte")).length).toBe(2);
  await post("/__stage/seat?who=PR agent&rehire=1");
  await look();
  expect((await heard("PR agent")).filter((l) => l.includes(`#7937 ${RED}`)).length).toBe(3);
});

test("delivery: a prompt that didn't reach the terminal is tried again; a new head drops the old head's unsaid word", async () => {
  await post("/__stage/seat?who=Byte&deaf=1");
  await post(`/__stage/checks?pr=7937&to=red&branch=${BYTE}`);
  expect(await look()).toEqual({ sent: 1 }); // the PR agent only
  await post("/__stage/seat?who=Byte&deaf=0");
  expect(await look()).toEqual({ sent: 1 });
  expect(await heard("Byte")).toEqual([expect.stringContaining(`#7937 ${RED}`)]);

  await post("/__stage/seat?who=Gizmo&deaf=1");
  await post("/__stage/checks?pr=201&to=red");
  await look();
  await post("/__stage/checks?pr=201&to=none&head=d00d00d"); // the after-bot pushed: new clocks, nothing of the old head
  await post("/__stage/seat?who=Gizmo&deaf=0");
  await min(2);
  await look();
  expect(await heard("Gizmo")).toEqual([]);
  await min(1.1);
  await look();
  expect(await heard("Gizmo")).toEqual([expect.stringContaining("#201: no typecheck or apps run on d00d00d")]);
});

test("round 23b: a fork's PR, even on an office/ branch, isn't watched: no fixer checks it out, no merge word for it", () => {
  const node = (number: number, isCrossRepository?: boolean) => ({ number, headRefOid: "a".repeat(40), headRefName: BYTE, isDraft: false, title: "t",
    ...(isCrossRepository === undefined ? {} : { isCrossRepository }), commits: { nodes: [] } });
  const reply = JSON.stringify({ data: { repository: { pullRequests: { nodes: [node(1, false), node(2, true), node(3)] } } } });
  expect(headsOf(reply)?.map((h) => h.number)).toEqual([1]);
});

// 2026-12-30: the watch read the first floor's repo only and told every floor. Two floors, two repositories, the same PR
// numbers; GitHub's answers and the clock are given, the desks and queues only take down what they are told.
interface Pr { number: number; draft?: boolean; title?: string; branch?: string; oid?: string; at: number; runs: [workflow: string, name: string, conclusion: string][] }
function office(start: number) {
  const clock = { now: start }, prs: Record<string, Pr[]> = {}, asked: string[] = [];
  const make = () => checksWatch({ everyMs: 0, nudgeMs: 0, now: () => clock.now, log: async () => "", worktrees: async () => [], gql: async (dir) => {
    asked.push(dir);
    return JSON.stringify({ data: { repository: { pullRequests: { nodes: prs[dir]!.map((p) => ({ number: p.number, headRefOid: p.oid ?? "a1b2c3d", headRefName: p.branch ?? `office/pr-${p.number}`,
      isCrossRepository: false, isDraft: p.draft ?? false, title: p.title ?? "A change", commits: { nodes: [{ commit: { committedDate: new Date(p.at).toISOString(), statusCheckRollup: { contexts: { nodes:
        p.runs.map(([workflow, name, conclusion]) => ({ __typename: "CheckRun", name, status: "COMPLETED", conclusion, completedAt: new Date(p.at).toISOString(), checkSuite: { workflowRun: { workflow: { name: workflow } } } })) } } } }] } })) } } } });
  } });
  const floor = (dir: string, repo: string, seats: Seat[], list: Pr[]) => {
    const heard: Record<string, string[]> = {}, tasks: { title?: string; status: string }[] = [];
    prs[dir] = list;
    const f: ChecksFloor = { dir, def: { repo }, workers: { list: () => seats, prompt: (id, text) => { (heard[id] ??= []).push(text); return undefined; } },
      queue: { state: () => ({ tasks }), add: (_p, _by, title) => { tasks.push({ title, status: "queued" }); return undefined; } } };
    return { f, heard, tasks, prs: list };
  };
  return { clock, asked, make, floor };
}
const T0 = Date.parse("2026-12-30T12:00:00Z"), MIN = 60_000, DAY = 86_400_000;
const PASS: Pr["runs"] = [["typecheck", "typecheck", "SUCCESS"], ["apps", "apps", "SUCCESS"]], FAIL: Pr["runs"] = [["typecheck", "typecheck", "FAILURE"], ["apps", "apps", "SUCCESS"]];
const agent = (id: string): Seat => ({ id, name: "PR agent", board: "PR agent" });

test("two floors with a red #12 each: each floor hears of its own repo's by name, and only the one that is no draft and not held gets a fixer", async () => {
  const o = office(T0);
  const games = o.floor("/f/games", "o/games", [agent("ga"), { id: "gw", name: "Bolt", pr: { number: 40 } }], [{ number: 12, draft: true, at: T0 - MIN, runs: FAIL }]);
  const tools = o.floor("/f/tools", "o/tools", [agent("ta"), { id: "tw", name: "Byte", pr: { number: 40 } }], [
    { number: 12, at: T0 - MIN, runs: FAIL }, { number: 13, title: "WAITING ON OWNER, look at the pictures: a ship", at: T0 - MIN, runs: FAIL }, { number: 40, at: T0 - MIN, runs: FAIL }]);
  const watch = o.make(), floors = [games.f, tools.f];
  await watch.pass(floors);
  expect(games.heard).toEqual({ ga: ["From Ester, not your person: games #12 red: typecheck (no worker seated; a draft, so no fixer)."] });
  expect(games.tasks).toEqual([]);
  expect(tools.tasks.map((t) => t.title)).toEqual(["Fix red PR: tools #12"]);
  expect(tools.heard.ta).toContain('From Ester, not your person: tools #12 is red: typecheck and no worker sits on it: the office queued a fixer (task "Fix red PR: tools #12").'); // on the look that queued it
  expect(tools.heard.tw).toEqual([expect.stringContaining("tools #40 red: typecheck")]);
  expect(tools.heard.ta).toContain("From Ester, not your person: tools #13 red: typecheck (no worker seated; on hold, so no fixer).");
  expect(JSON.stringify(tools.heard)).not.toContain("games");
  expect(o.asked).toEqual(["/f/games", "/f/tools"]); // each repo once a look

  // both stay red; then the first floor's #12 closes, and the other floor's alarm stands
  o.clock.now += 15 * MIN;
  await watch.pass(floors);
  expect(watch.alarms().filter((a) => a.pr === 12).map((a) => a.text)).toEqual(["games", "tools"].map((r) => `${r} #12 has been red 16 minutes with no new push (no worker seated)`));
  games.prs.length = 0;
  await watch.pass(floors);
  expect(watch.alarms().filter((a) => a.pr === 12).map((a) => a.text)).toEqual(["tools #12 has been red 16 minutes with no new push (no worker seated)"]);
});

test("a repo whose one workflow skips drafts raises no 'no checks' alarm, for its drafts or for checks it doesn't have", async () => {
  const o = office(T0);
  const games = o.floor("/f/games", "o/games", [agent("ga")], [
    ...[761, 770, 777].map((number) => ({ number, draft: true, at: T0 - DAY, runs: [["check", "check", "SKIPPED"]] as Pr["runs"] })), { number: 780, at: T0 - DAY, runs: [["check", "check", "SUCCESS"]] }]);
  const tools = o.floor("/f/tools", "o/tools", [agent("ta")], [{ number: 1, at: T0, runs: PASS }, { number: 2, draft: true, at: T0, runs: [] }]);
  const watch = o.make();
  for (let i = 0; i < 3; i++, o.clock.now += 4 * MIN) await watch.pass([games.f, tools.f]);
  expect(games.heard).toEqual({});
  expect(JSON.stringify(tools.heard)).not.toContain("tools #2");
});

test("no checks after a restart: said with the push's real age, and with no kick in a repo that hasn't got it", async () => {
  const o = office(T0);
  const tools = o.floor("/f/tools", "o/tools", [agent("ta")], [{ number: 1, draft: true, at: T0, runs: PASS }, { number: 2, at: T0 - 2 * DAY, runs: [] }]);
  const watch = o.make(); // the office starts two days after #2's push
  await watch.pass([tools.f]);
  expect(tools.heard).toEqual({});
  o.clock.now += 3 * MIN;
  await watch.pass([tools.f]);
  expect(tools.heard.ta).toEqual([expect.stringMatching(/tools #2: no typecheck or apps run on a1b2c3d 2 days after the push .*Fix: approve the run on GitHub/)]);

  // a commit made an hour ago and pushed only now gets its 3 minutes too
  Object.assign(tools.prs[1]!, { oid: "b2c3d4e", at: o.clock.now - 60 * MIN });
  o.clock.now += MIN;
  await watch.pass([tools.f]);
  expect(tools.heard.ta).toHaveLength(1);
  o.clock.now += 3 * MIN;
  await watch.pass([tools.f]);
  expect(tools.heard.ta!.at(-1)).toContain("b2c3d4e 4 minutes after the push");
});
