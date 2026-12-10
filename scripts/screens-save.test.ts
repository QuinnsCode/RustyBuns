import { expect, test } from "bun:test";
import { execFileSync } from "node:child_process";
import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { screens, type Screen } from "../packages/cms/src/screens.ts";
import { prStore } from "./screens-save.ts";

const git = (cwd: string, ...args: string[]) => execFileSync("git", args, { cwd, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] }).trim();

test("the owner saves new words twice; both land on one PR branch and their checkout stays clean", async () => {
  const dir = mkdtempSync(join(tmpdir(), "screens-save-"));
  const remote = join(dir, "remote.git"), work = join(dir, "work");
  git(dir, "init", "-q", "--bare", "-b", "main", remote);
  git(dir, "init", "-q", "-b", "main", work);
  for (const [k, v] of [["user.name", "Owner"], ["user.email", "owner@example.invalid"], ["commit.gpgsign", "false"]]) git(work, "config", k!, v!);
  mkdirSync(join(work, "apps/eqosys/content"), { recursive: true });
  const file = join(work, "apps/eqosys/content/first-screen.json");
  const before = `${JSON.stringify({ home: { heading: "One account", play: "Play" }, login: { signIn: "Sign in" } }, null, 2)}\n`;
  writeFileSync(file, before);
  git(work, "add", ".");
  git(work, "commit", "-qm", "words");
  git(work, "remote", "add", "origin", remote);
  git(work, "push", "-q", "origin", "main");

  const list: Screen[] = [
    { id: "home", app: "eqosys", name: "The front door", why: "A stranger arrives.", file, keys: ["home"] },
    { id: "login", app: "eqosys", name: "Sign in", why: "Sent from a game.", file, keys: ["login"] },
  ];
  const opened: string[] = [];
  const store = prStore({ root: work, branch: "screens/words-test", openPr: async (branch) => { opened.push(branch); return "https://github.com/o/r/pull/7"; } });
  const app = screens({ title: "First screens", screens: list, shots: dir, store });
  const post = (id: string, key: string[], value: string) =>
    app(new Request(`http://x/${id}`, { method: "POST", body: new URLSearchParams({ [JSON.stringify(key)]: value }) }));

  expect((await post("home", ["home", "play"], "Play now")).headers.get("location")).toBe(`/home?saved=${encodeURIComponent("https://github.com/o/r/pull/7")}`);
  await post("login", ["login", "signIn"], "Come in");

  expect(JSON.parse(git(remote, "show", "screens/words-test:apps/eqosys/content/first-screen.json")))
    .toEqual({ home: { heading: "One account", play: "Play now" }, login: { signIn: "Come in" } });
  expect(git(remote, "rev-list", "--count", "main..screens/words-test")).toBe("2");
  expect(opened).toEqual(["screens/words-test"]);
  expect(git(remote, "show", "main:apps/eqosys/content/first-screen.json")).toBe(before.trim());
  expect([git(work, "status", "--porcelain"), readFileSync(file, "utf8")]).toEqual(["", before]);

  const page = await (await app(new Request("http://x/home?saved=https%3A%2F%2Fgithub.com%2Fo%2Fr%2Fpull%2F7"))).text();
  expect(page).toContain("Play now</textarea>");
  expect(page).toContain(`href="https://github.com/o/r/pull/7"`);
});
