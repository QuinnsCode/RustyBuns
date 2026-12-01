// The infra page's journey (#6803): two deploys, the page shows the stage's resources, bindings and health,
// Roll back ships the one before through the same runner, and the page then shows it live.
import { afterAll, expect, setDefaultTimeout, test } from "bun:test";
import { review } from "../src/deploy-review.ts";
import { local as boot } from "../src/local.ts";
import type { Runner } from "../src/preview.ts";

setDefaultTimeout(20_000);
const opened: { close(): void }[] = [];
afterAll(() => { for (const o of opened) o.close(); });

const GRAPH = { app: "lab", stage: "prod", nodes: [{ id: "worker", kind: "worker", label: "lab" }, { id: "DB", kind: "d1", label: "DB" }, { id: "AUTH", kind: "service", label: "AUTH", app: "eqosys" }], edges: [] };

test("the infra page shows a stage's resources and health, and Roll back puts the previous deploy live", async () => {
  const call = await boot({ GH_CLI: "off" });
  opened.push(call);
  let checkedOut: string | null = null;
  const ran: string[] = [];
  const runner: Runner = {
    exec: async (cmd, _cwd, out) => {
      const line = cmd.join(" ");
      ran.push(line);
      if (line.startsWith("git clone")) checkedOut = null;
      if (line.includes(" checkout ")) checkedOut = cmd.at(-1)!;
      if (line.includes("rev-parse")) out(`${checkedOut ?? (await review(call.env, "ryan", "lab")).tip}\n`);
      if (line.includes("bun -e")) out(`RB ${JSON.stringify({ adopt: false, edge: true, box: false })}\n`);
      if (line.includes("rustybuns infra")) out(`INFRA ${JSON.stringify(GRAPH)}\n`);
      if (line.includes("rustybuns deploy")) out('url: "https://lab.ryan.workers.dev"\n');
      return 0;
    },
    fetch: async () => ({ status: 200 }),
  };
  call.env.PREVIEW_RUNNER = runner;
  const send = (url: string, body: unknown, method = "POST") => call("ryan", url, { method, body: JSON.stringify(body) });
  const infra = async () => (await (await call("ryan", "/api/repos/ryan/lab/deploy/infra")).json()) as any;
  const settle = async () => {
    for (const end = performance.now() + 15_000; performance.now() < end; await Bun.sleep(10)) {
      const d = await (await call("ryan", "/api/repos/ryan/lab/deploy")).json() as any;
      if (d.history.length && d.history.every((h: any) => h.status !== "running")) return;
    }
  };
  await send("/api/login", { name: "ryan" });
  await send("/api/repos", { name: "lab", visibility: "public" });
  await send("/api/repos/ryan/lab/files", { path: "package.json", content: "{}" });
  const ship = async (text: string) => {
    const doc = await (await call("ryan", "/api/repos/ryan/lab/do/file?path=package.json")).json() as any;
    await send("/api/repos/ryan/lab/do/ops?path=package.json", { ops: [{ kind: "set", line: doc.lines[0].id, text, base: doc.lines[0].rev }] });
    await send("/api/repos/ryan/lab/do/commit?path=package.json", { message: text });
    const tip = (await review(call.env, "ryan", "lab")).tip!;
    expect((await send("/api/repos/ryan/lab/deploy", {})).status).toBe(202);
    await settle();
    return tip;
  };
  const v1 = await ship('{"v":1}'), v2 = await ship('{"v":2}');
  expect(v1).not.toBe(v2);

  const before = await infra();
  expect(before.apps).toHaveLength(1);
  expect(before.apps[0]).toMatchObject({ stage: "prod", app: "lab", url: "https://lab.ryan.workers.dev", current: true, live: { commit: v2, by: "ryan" }, previous: { commit: v1 },
    bindings: [{ binding: "AUTH", app: "eqosys" }], health: { status: "up", errors: 0 } });
  expect(before.apps[0].nodes.map((n: any) => n.kind)).toEqual(["worker", "d1", "service"]);

  // A commit no deploy shipped can't be named.
  expect((await send("/api/repos/ryan/lab/deploy", { commit: "f".repeat(40) })).status).toBe(400);

  expect((await send("/api/repos/ryan/lab/deploy", { commit: v1 })).status).toBe(202);
  await settle();
  expect(ran).toContain(`git -C repo checkout --quiet ${v1}`);
  const after = await infra();
  expect(after.apps[0]).toMatchObject({ live: { commit: v1 }, previous: { commit: v2 }, health: { status: "up" } });
});
