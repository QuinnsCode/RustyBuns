import { afterAll, expect, setDefaultTimeout, test } from "bun:test";
import { startStage } from "../demo/stage.ts";

setDefaultTimeout(30_000);

// The demo stage on a real port: its fake GitHub answers Ester's one GraphQL query, its workers' prompts land in the log.
const stage = await startStage({ scenario: "checks-done" });
afterAll(() => stage.stop());
const post = (p: string) => fetch(stage.url + p, { method: "POST" }).then((r) => r.json() as Promise<any>);
const log = async (): Promise<string[]> => (await (await fetch(stage.url + "/__stage/state")).json() as any).log;

test("a PR goes green: its worker hears it once; a red head names the job and the test", async () => {
  expect(await post("/__stage/look")).toEqual({ sent: 0 }); // checks still going: nobody is told
  await post("/__stage/checks?pr=201&to=green");
  expect(await post("/__stage/look")).toEqual({ sent: 1 });
  expect(await post("/__stage/look")).toEqual({ sent: 0 }); // the same head again: quiet
  expect(await log()).toEqual(["Gizmo heard: From Ester, not your person: #201 green. No need to poll; this is the one word on this head."]);

  // a new head on Byte's PR goes red
  await post("/__stage/checks?pr=202&to=red&head=d4e5f6");
  expect(await post("/__stage/look")).toEqual({ sent: 1 });
  expect((await log())[1]).toBe("Byte heard: From Ester, not your person: #202 red: apps › room setup > opens the door. No need to poll; this is the one word on this head.");
});
