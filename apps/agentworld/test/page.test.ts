import { HtmlLocator, HtmlScene } from "@effect/ui/html/testing";
import { Locator, Story } from "@effect/ui/testing";
import { describe, expect, test } from "bun:test";
import { Component } from "@effect/ui";
import { Effect } from "effect";
import { BUILD_TOOLS, decode, decodeReadFile, inputSchema, type Request, TOOLS } from "../src/tools.ts";
import { apply, FILE_MAX, listing, type Page, starter, WORLD_MAX } from "../src/page.ts";
import { worldDoc, WORLD_CSP } from "../src/world.ts";
import { CLAUDE_LINE_LANDS, cloneLines, WE_INSTALL_NOTHING } from "../src/folderWords.ts";
import { CheckConnect, CoolCopy, CopyText, CreateWorld, FetchFolder, FocusNext, MarkMade, PageMessage, ProfilePageNoDeps, ReportPage } from "../src/ProfilePage.ts";
import { ASKS } from "../src/asks.ts";
import { BACK_ASK, claudeStart, CLAUDE_INSTALL, linksFor, prompt } from "../src/doors.ts";
import { clampSpot } from "../src/drag.ts";
import { DragConsole } from "../src/dragMount.ts";
import { step } from "../src/run.ts";
import { READY } from "../src/worlds.ts";

const tool = (name: string) => TOOLS.find((t) => t.name === name)!;
const props = { room: "testroom0001", origin: "http://localhost", initial: starter, full: false, landing: false, who: null, made: false, back: false, mine: false };
const run = <A>(e: Effect.Effect<A, never, import("effect").Scope.Scope>) => Effect.runPromise(Effect.scoped(e));
const write = (path: string, text: string) => ({ call: { call: 1, tool: "page_write_file", request: { _tag: "WriteFile" as const, path, text } } });

describe("an agent's write", () => {
  test("is checked at the door: a file name like world.js, text only, a file's worth", () => {
    expect(decode(tool("page_write_file"), { path: "lib/noise.js", text: "export {}" })).toEqual({ _tag: "WriteFile", path: "lib/noise.js", text: "export {}" });
    for (const args of [
      { path: "../secrets.js", text: "" },
      { path: "a/b/c.js", text: "" },
      { path: "virus.exe", text: "" },
      { path: "world.js", text: "x".repeat(FILE_MAX + 1) },
      { path: "world.js" },
    ]) expect(() => decode(tool("page_write_file"), args)).toThrow();
    expect(() => decode(tool("page_set_backdrop"), { codesplitter: "../me/../admin" })).toThrow();
    expect(inputSchema(tool("page_write_file").schema).required).toEqual(["path", "text"]);
  });

  test("bounces with the field's name and a good value, not the pattern", () => {
    for (const [name, args, why] of [
      ["page_write_file", { path: "../secrets", text: "" }, "path: a file name like world.js"],
      ["page_write_file", { path: "world.js", text: "x".repeat(FILE_MAX + 1) }, "text: a file is text, 1,000,000 characters at most"],
      ["page_edit_file", { path: "world.js", replace: "" }, 'find: the exact text to replace, like sky("day")'],
      ["page_set_backdrop", { codesplitter: "../me" }, 'codesplitter: a codeSplitter handle like ada, or "" for none'],
      ["page_status", { text: "" }, "text: a few words, 80 characters at most"],
    ] as const) expect(() => decode(tool(name), args)).toThrow(why);
    const door = (name: string) => BUILD_TOOLS.find((t) => t.name === name)!;
    expect(() => decode(door("world_build"), {})).toThrow("code: world.js's whole code");
    expect(() => decode(door("world_edit"), { find: "", replace: "" })).toThrow('find: the exact text to replace');
    expect(() => decodeReadFile({})).toThrow("path: a file name like world.js");
  });

  test("adds, replaces and takes away files, and says when the world is full", () => {
    const ok = (p: Page, path: string, text: string) => { const r = apply(p, { _tag: "WriteFile", path, text }); if ("error" in r) throw new Error(r.error); return r.page; };
    let p = ok(starter, "style.css", "body{}");
    p = ok(p, "world.js", "// mine");
    expect(listing(p).map((f) => f.path)).toEqual(["index.html", "style.css", "world.js"]);
    expect(p.files["world.js"]).toBe("// mine");
    p = ok(p, "style.css", "");
    expect("style.css" in p.files).toBe(false);
    const big = "x".repeat(FILE_MAX);
    let full = p;
    for (let i = 0; i * FILE_MAX < WORLD_MAX - FILE_MAX; i++) full = ok(full, `big${i}.txt`, big);
    expect(apply(full, { _tag: "WriteFile", path: "one-more.txt", text: big })).toMatchObject({ error: expect.stringContaining("characters at most") });
  });

  test("lands in the world and answers; undo takes it back", () =>
    run(Effect.gen(function* () {
      const s = yield* Story.make(ProfilePageNoDeps, props);
      s.send(PageMessage.ReceivedAgentCall(write("world.js", "// a three.js scene")));
      expect(s.model.page.files["world.js"]).toBe("// a three.js scene");
      s.expectExact(ReportPage);
      expect(s.pending[0]!.command.args).toMatchObject({ call: 1, error: null });
      s.resolve(ReportPage, PageMessage.CompletedReportPage());
      s.send(PageMessage.ReceivedAgentCall({ call: { call: 2, tool: "page_undo", request: { _tag: "Undo" } } }));
      expect(s.model.page.files["world.js"]).toBe(starter.files["world.js"]!);
      s.resolve(ReportPage, PageMessage.CompletedReportPage());
      s.send(PageMessage.ReceivedAgentCall({ call: { call: 3, tool: "page_undo", request: { _tag: "Undo" } } }));
      expect(s.pending[0]!.command.args).toMatchObject({ call: 3, error: "nothing to undo" });
      s.resolve(ReportPage, PageMessage.CompletedReportPage());
    })));
});

describe("the sealed frame's document", () => {
  const world = (files: Record<string, string>) => worldDoc({ files });

  test("carries the world's own files with it, after the policy and the reporter", () => {
    const doc = world({
      "index.html": `<!doctype html><html><head><link rel="stylesheet" href="style.css"><script type="importmap">{"imports":{"three":"https://esm.sh/three@0.170.0"}}</script></head><body><script type="module" src="./main.js"></script><script src="https://unpkg.com/x.js"></script></body></html>`,
      "style.css": "body{color:red}",
      "main.js": `import * as THREE from "three"; import { noise } from "./lib/noise.js"; console.log("</script>", THREE, noise);`,
      "lib/noise.js": `import { k } from "../k.js"; export const noise = k;`,
      "k.js": "export const k = 1;",
    });
    expect(doc.startsWith(`<!doctype html><meta http-equiv="Content-Security-Policy" content="${WORLD_CSP}"><script>`)).toBe(true);
    expect(doc).toContain("<style>body{color:red}</style>");
    expect(doc).toContain(`<script src="https://unpkg.com/x.js"></script>`);
    const map = JSON.parse(doc.match(/<script type="importmap">(.*?)<\/script>/)![1]!).imports;
    expect(map.three).toBe("https://esm.sh/three@0.170.0");
    expect(decodeURIComponent(map["@world/main.js"])).toContain(`from "@world/lib/noise.js"`);
    expect(decodeURIComponent(map["@world/lib/noise.js"])).toContain(`from "@world/k.js"`);
    expect(doc.match(/type="importmap"/g)).toHaveLength(1);
  });

  test("says what to do when there is no index.html", () => {
    expect(world({ "world.js": "" })).toContain("No index.html yet");
  });
});

test("world_build on a plain-script page gives it an index.html that runs a module, and one undo takes both back", () => {
  const page = { files: { "index.html": `<canvas></canvas><script src="world.js"></script>`, "world.js": "" } };
  const built = step({ page, past: [] }, { _tag: "Build", code: "// mine" });
  expect(built.model.page.files["world.js"]).toBe("// mine");
  expect(built.model.page.files["index.html"]).toBe(starter.files["index.html"]!);
  expect(step(built.model, { _tag: "Undo" }).model.page).toEqual(page);
});

test("screen one is the Terminal line, with the agent folder behind a link; the room never shows until the eye", () =>
  run(Effect.gen(function* () {
    const links = linksFor(props.origin, props.room), whole = prompt(links), line = claudeStart(links);
    // One command: no folder, nothing saved, and Claude starts on the build.
    expect(line).toBe(`claude "Build my world" --mcp-config '{"mcpServers":{"agentworld":{"type":"http","url":"${links.mcp}"}}}'`);
    // The other agent is asked to say it's connected before anything else, with curl alone.
    expect(whole.split("\n")[1]).toContain(`curl -sd 'connected' ${links.api}/status`);
    const s = yield* HtmlScene.make(ProfilePageNoDeps, props);
    s.expect(Locator.text(CLAUDE_LINE_LANDS)).toExist()
      .expect(Locator.text(props.room, { exact: false })).toBeAbsent()
      .expect(HtmlLocator.role("button", { name: /Agent Galaxy/ })).toBeAbsent()
      // Signed out, the folder is one button: sign in.
      .click(HtmlLocator.role("button", { name: "Using another agent?" }))
      .expect(HtmlLocator.role("button", { name: "Sign in to get your folder" })).toExist()
      .click(HtmlLocator.role("button", { name: "Show the secret link" }))
      .expect(Locator.text(line)).toExist()
      .click(HtmlLocator.role("button", { name: "Hide the secret link" }))
      .expect(Locator.text(props.room, { exact: false })).toBeAbsent()
      .click(HtmlLocator.role("button", { name: "Copy the line" }))
      .expectExact(CopyText.make({ what: "line", text: line }))
      .resolve(CopyText, PageMessage.CompletedCopy({ what: "line" }))
      .resolve(CoolCopy, PageMessage.CooledCopy({ what: "line" }))
      .expect(HtmlLocator.role("region", { name: "Waiting for your agent" })).toExist()
      .expect(Locator.text("Claude asks if you trust this folder: say yes.")).toExist();
  })));

test("signed in, Using another agent? gets your folder: what lands on your computer above Copy, the key never on screen", () =>
  run(Effect.gen(function* () {
    const key = "art_v1_0123456789abcdef0123456789abcdef", clone = `https://x:${key}@acct.artifacts.cloudflare.net/git/agentworld/agent-0123456789abcdef.git`;
    const s = yield* HtmlScene.make(ProfilePageNoDeps, { ...props, who: "Ada" });
    s.click(HtmlLocator.role("button", { name: "Using another agent?" }))
      .expectExact(FetchFolder.make({ rekey: false }))
      .resolve(FetchFolder, PageMessage.GotFolder({ clone, error: null, rekeyed: false }))
      .expect(Locator.text(WE_INSTALL_NOTHING)).toExist()
      .expect(Locator.text("git clone https://x:••••••@…/agent-••••.git my-world", { exact: false })).toExist()
      .expect(Locator.text(key, { exact: false })).toBeAbsent()
      .click(HtmlLocator.role("button", { name: "Copy the lines for your terminal" }))
      .expectExact(CopyText.make({ what: "folder", text: cloneLines(clone) }))
      .resolve(CopyText, PageMessage.CompletedCopy({ what: "folder" }))
      .resolve(CoolCopy, PageMessage.CooledCopy({ what: "folder" }))
      .expect(Locator.text("Open the folder with your agent and say: build my world.")).toExist();
  })));

test("Hide puts the console away, Show brings it back, and ?full opens with it put away", () =>
  run(Effect.gen(function* () {
    const s = yield* HtmlScene.make(ProfilePageNoDeps, props);
    s.click(HtmlLocator.role("button", { name: "Hide" }))
      .expect(HtmlLocator.role("complementary", { name: "Console" })).toBeAbsent()
      .click(HtmlLocator.role("button", { name: "Show" }))
      .expect(HtmlLocator.role("complementary", { name: "Console" })).toExist();
    const full = yield* HtmlScene.make(ProfilePageNoDeps, { ...props, full: true });
    full.expect(HtmlLocator.role("button", { name: "Show" })).toExist();
  })));

test("one screen at a time: connect your agent, connected the moment its MCP connects, building, then made; a frame error stops short", () =>
  run(Effect.gen(function* () {
    const stage = (name: string) => HtmlLocator.role("region", { name });
    const call = (n: number, request: Request) => PageMessage.ReceivedAgentCall({ call: { call: n, tool: "agent", request } });
    const s = yield* HtmlScene.make(ProfilePageNoDeps, { ...props, who: "Ada" });
    s.expect(stage("Connect your agent")).toExist()
      .expect(HtmlLocator.role("button", { name: /Agent Galaxy/ })).toBeAbsent()
      // The agent started with the MCP line: connected, by name, before it has called anything.
      .subscription("heard", PageMessage.Heard({ agent: "Claude Code", ago: 0, now: 1000, live: false }))
      .expect(stage("Connect your agent")).toBeAbsent()
      .expect(stage("Connected")).toExist()
      .expect(HtmlLocator.role("img", { name: "Claude Code is connected to AgentWorld" })).toExist()
      // Connected, the console is a window with its title bar to drag.
      .expectMount(DragConsole({ room: props.room }))
      .subscription("agent", call(1, { _tag: "Status", text: "Asking about the ground" }))
      .resolve(ReportPage, PageMessage.CompletedReportPage())
      .expect(Locator.text("Asking about the ground")).toExist()
      .subscription("agent", call(2, { _tag: "WriteFile", path: "world.js", text: "// dunes" }))
      .resolve(ReportPage, PageMessage.CompletedReportPage())
      .expect(stage("Building")).toExist()
      .subscription("seen", PageMessage.Saw({ what: "start" }))
      .subscription("seen", PageMessage.Saw({ what: "error" }))
      .subscription("seen", PageMessage.Saw({ what: "loaded" }))
      .expect(stage("Building")).toExist()
      .subscription("seen", PageMessage.Saw({ what: "start" }))
      .subscription("seen", PageMessage.Saw({ what: "loaded" }))
      .expect(stage("Your world is made")).toExist()
      // Up after the AI's write: the page saves the world as made.
      .resolve(MarkMade, PageMessage.MadeWorld({ made: true }))
      .expect(HtmlLocator.role("button", { name: "Agent Galaxy" })).toExist();
    // A status changes no file and leaves nothing to undo.
    const story = yield* Story.make(ProfilePageNoDeps, props);
    story.send(call(1, { _tag: "Status", text: "Asking about the weather" }));
    expect([story.model.caption?.text, story.model.past.length, story.model.page]).toEqual(["Asking about the weather", 0, starter]);
    story.resolve(ReportPage, PageMessage.CompletedReportPage());
  })));

test("the Galaxy is locked until your world is made: a ready-made world doesn't make it, your AI's clean write does", () =>
  run(Effect.gen(function* () {
    for (const [who, made, name] of [
      [null, false, "Agent Galaxy: Sign in and make your world first"],
      [null, true, "Agent Galaxy: Sign in and make your world first"],
      ["Ada", false, "Agent Galaxy: Make your world first"],
      ["Ada", true, "Agent Galaxy"],
    ] as const) {
      const scene = yield* HtmlScene.make(ProfilePageNoDeps, { ...props, who, made });
      if (!made) scene.subscription("heard", PageMessage.Heard({ agent: "Claude Code", ago: 0, now: 1000, live: true }));
      scene.expectMount(DragConsole({ room: props.room })).expect(HtmlLocator.role("button", { name })).toExist();
    }

    const s = yield* Story.make(ProfilePageNoDeps, { ...props, who: "Ada" });
    const loads = () => { s.send(PageMessage.Saw({ what: "start" })); s.send(PageMessage.Saw({ what: "loaded" })); };
    s.send(PageMessage.ClickedGalaxy());
    expect(s.model.galaxy).toBe(false);
    // A person's click on a ready-made world: it loads clean, and nothing is made.
    s.send(PageMessage.ClickedTry({ name: READY[0]!.name }));
    s.resolve(ReportPage, PageMessage.CompletedReportPage());
    loads();
    expect([s.model.made, s.pending.length]).toEqual([false, 0]);
    // The AI's write loads clean: the page saves it as made, and the galaxy opens.
    s.send(PageMessage.ReceivedAgentCall(write("world.js", "// dunes")));
    s.resolve(ReportPage, PageMessage.CompletedReportPage());
    loads();
    s.expectExact(MarkMade);
    expect(s.pending[0]!.command.args).toMatchObject({ room: props.room, signedIn: true, page: { files: { "world.js": "// dunes" } } });
    s.resolve(MarkMade, PageMessage.MadeWorld({ made: true }));
    s.send(PageMessage.ClickedGalaxy());
    expect([s.model.made, s.model.galaxy]).toEqual([true, true]);
  })));

test("the landing is one screen: the three steps and Create your world; How it's built opens under it and closes again", () =>
  run(Effect.gen(function* () {
    const s = yield* HtmlScene.make(ProfilePageNoDeps, { ...props, landing: true });
    const how = HtmlLocator.role("button", { name: "How it's built" });
    for (const says of ["Connect your agent", "Ask for your world", "Walk the galaxy"]) s.expect(Locator.text(says)).toExist();
    s.expect(HtmlLocator.role("button", { name: /Create your world/ })).toExist()
      .expect(HtmlLocator.role("region", { name: "How it's built" })).toBeAbsent()
      .click(how).expect(HtmlLocator.role("region", { name: "How it's built" })).toExist()
      .click(how).expect(HtmlLocator.role("region", { name: "How it's built" })).toBeAbsent();
  })));

test("Create your world signs in, or opens the studio when it can't, and Skip to the page does too", () =>
  run(Effect.gen(function* () {
    const s = yield* HtmlScene.make(ProfilePageNoDeps, { ...props, landing: true });
    const create = HtmlLocator.role("button", { name: /Create your world/ });
    s.click(create).expectExact(CreateWorld);
    expect(s.pending[0]!.command.args).toEqual({ room: props.room });
    // No sign-in to reach: the studio opens in this browser, at the first stage, Roam still shut.
    s.resolve(CreateWorld, PageMessage.CreatedWorld({ went: "off" }))
      .expect(HtmlLocator.role("region", { name: "Connect your agent" })).toExist();
    (yield* HtmlScene.make(ProfilePageNoDeps, { ...props, landing: true }))
      .click(HtmlLocator.role("button", { name: "Skip to the page" }))
      .expect(HtmlLocator.role("complementary", { name: "Console" })).toExist();
    // Signed in already: the card opens this browser's world.
    const signedIn = yield* HtmlScene.make(ProfilePageNoDeps, { ...props, landing: true, who: "Ada" });
    signedIn.expect(Locator.text("Signed in as Ada", { exact: false })).toExist()
      .click(create).resolve(CreateWorld, PageMessage.CreatedWorld({ went: "here" }))
      .expect(HtmlLocator.role("complementary", { name: "Console" })).toExist();
  })));

test("a person tries a ready-made world from the landing, no AI connected, and Undo takes it back", () =>
  run(Effect.gen(function* () {
    const story = yield* Story.make(ProfilePageNoDeps, { ...props, landing: true });
    story.send(PageMessage.ClickedTry({ name: "Coral reef" }));
    expect(story.model.landing).toBe(false);
    expect(story.model.page.files["world.js"]).toContain("fish");
    story.resolve(ReportPage, PageMessage.CompletedReportPage());
    story.send(PageMessage.ClickedUndo());
    expect(story.model.page).toEqual(starter);
    story.resolve(ReportPage, PageMessage.CompletedReportPage());
  })));

test("a fresh room lands on the landing, and the AI's first write brings up the world", () =>
  run(Effect.gen(function* () {
    const story = yield* Story.make(ProfilePageNoDeps, { ...props, landing: true });
    story.send(PageMessage.ReceivedAgentCall(write("world.js", "// mine")));
    expect(story.model.landing).toBe(false);
    story.resolve(ReportPage, PageMessage.CompletedReportPage());
  })));

test("back from signing in, the focus is sent on at each step: as you arrive, past the land picker, to the open galaxy", () =>
  run(Effect.gen(function* () {
    const s = yield* Story.make(ProfilePageNoDeps, { ...props, who: "Ada", back: true });
    const sent = (step: "first" | "ask" | "galaxy") => { s.expectExact(FocusNext); expect(s.pending.at(-1)!.command.args).toEqual({ step }); s.resolve(FocusNext, Component.noop); };
    sent("first");
    s.send(PageMessage.ClickedLand({ name: "" }));
    sent("ask");
    s.send(PageMessage.MadeWorld({ made: true }));
    sent("galaxy");
    // Not back from signing in: the page leaves the focus alone.
    const other = yield* Story.make(ProfilePageNoDeps, { ...props, who: "Ada" });
    other.send(PageMessage.ClickedLand({ name: "" }));
    expect(other.pending).toHaveLength(0);
  })));

test("the thread: a copied ask and a note each get a line, the agent's status is its reply; ideas turn over and shuffle", () =>
  run(Effect.gen(function* () {
    const s = yield* Story.make(ProfilePageNoDeps, props);
    const lines = () => s.model.log.map((l) => [l.kind, l.tool]).reverse();
    s.send(PageMessage.Heard({ agent: "Claude Code", ago: 0, now: 1000, live: false }));
    s.send(PageMessage.ClickedCopy({ what: "idea", text: ASKS[0]! }));
    s.resolve(CopyText, PageMessage.CompletedCopy({ what: "idea" }))
      .resolve(CoolCopy, PageMessage.CooledCopy({ what: "idea" }));
    s.send(PageMessage.ReceivedAgentCall({ call: { call: 1, tool: "page_status", request: { _tag: "Status", text: "Asking about the ground" } } }));
    s.resolve(ReportPage, PageMessage.CompletedReportPage());
    // Two notes wait together: each is its own line, once.
    s.send(PageMessage.ChangedNote({ waiting: "add a pond", sent: "" }));
    s.send(PageMessage.ChangedNote({ waiting: "add a pond / and a duck", sent: "" }));
    expect(lines()).toEqual([["copied", ASKS[0]!], ["say", "Asking about the ground"], ["you", "add a pond"], ["you", "and a duck"]]);

    s.send(PageMessage.Ticked({ now: 60_000 }));
    expect(s.model.idea).toBe(1);
    s.send(PageMessage.Ticked({ now: 65_000 }));
    expect(s.model.idea).toBe(1);
    const seen = new Set<number>();
    for (let i = 0; i < ASKS.length; i++) { s.send(PageMessage.ClickedShuffle()); seen.add(s.model.idea); }
    expect(seen.size).toBe(ASKS.length);
  })));

test("the pill, the card and the screen agree: a held stream, a bye, then only the time since it was heard", () =>
  run(Effect.gen(function* () {
    const s = yield* HtmlScene.make(ProfilePageNoDeps, props);
    const heard = (live: boolean) => PageMessage.Heard({ agent: "Claude Code", ago: 0, now: 0, live });
    const shows = (pill: string, screen: string, card?: string) => {
      s.expect(HtmlLocator.role("button", { name: pill })).toExist().expect(HtmlLocator.role("region", { name: screen })).toExist();
      if (card) s.expect(HtmlLocator.role("img", { name: card })).toExist();
    };
    const min = (n: number) => PageMessage.Ticked({ now: n * 60_000 });
    const connected = "Claude Code is connected to AgentWorld";
    // Held, with no check-in for a while: still connected, until the check-ins are long overdue.
    s.subscription("heard", heard(true)).expectMount(DragConsole({ room: props.room })).subscription("clock", min(20));
    shows("MCP: active", "Connected", connected);
    s.subscription("clock", min(26));
    shows("MCP: not connected", "Your agent left");
    s.subscription("heard", PageMessage.Heard({ agent: "Claude Code", ago: 0, now: 60 * 60_000, live: true }));
    s.subscription("heard", PageMessage.Left({ now: 61 * 60_000 }));
    shows("MCP: not connected", "Your agent left");
    // Gone, from whatever folder it was in: Copy gives the whole line screen one does.
    const line = claudeStart(linksFor(props.origin, props.room));
    s.click(HtmlLocator.role("button", { name: "Copy the line" }))
      .expectExact(CopyText.make({ what: "line", text: line }))
      .resolve(CopyText, PageMessage.CompletedCopy({ what: "line" }))
      .resolve(CoolCopy, PageMessage.CooledCopy({ what: "line" }));
    // Back, with no stream: only the time since it was heard.
    s.subscription("heard", heard(false)).subscription("clock", min(1));
    shows("MCP: active", "Connected", connected);
    s.subscription("clock", min(5));
    shows("MCP: last seen 5 min ago", "Connected", "Claude Code was last seen 5 min ago");
    s.subscription("clock", min(16));
    shows("MCP: not connected", "Your agent left");
  })));

test("the console you dragged stays on screen when the window shrinks", () => {
  expect(clampSpot({ x: 900, y: 500 }, 400, 600, 800, 700)).toEqual({ x: 392, y: 92 });
  expect(clampSpot({ x: -50, y: -9 }, 400, 600, 800, 700)).toEqual({ x: 8, y: 8 });
});

test("an idea you copied is shown as not sent yet, never as one of your \"you >\" lines", () =>
  run(Effect.gen(function* () {
    const s = yield* HtmlScene.make(ProfilePageNoDeps, props);
    const inThread = (says: string) => Locator.inside(Locator.attr("aria-label", "Your thread with your agent"), Locator.text(says));
    s.subscription("heard", PageMessage.Heard({ agent: "Claude Code", ago: 0, now: 1000, live: false }))
      .expectMount(DragConsole({ room: props.room }))
      .click(HtmlLocator.role("button", { name: "Copy the idea" }))
      .resolve(CopyText, PageMessage.CompletedCopy({ what: "idea" }))
      .resolve(CoolCopy, PageMessage.CooledCopy({ what: "idea" }))
      .expect(inThread("copied · paste it into Claude")).toExist()
      .expect(inThread(ASKS[0]!)).toExist()
      .expect(inThread("you >")).toBeAbsent();
  })));

test("a pressed Copy keeps its label and is off until it comes back", () =>
  run(Effect.gen(function* () {
    const s = yield* HtmlScene.make(ProfilePageNoDeps, props);
    const button = (name: string) => HtmlLocator.role("button", { name });
    s.click(button("Copy the line"))
      .expect(button("Copied")).toBeDisabled()
      .expect(button("Copied")).toHaveText("Copy")
      .resolve(CopyText, PageMessage.CompletedCopy({ what: "line" }))
      // Copying the line moved to Waiting, whose own Copy is still off.
      .expect(button("Copied")).toBeDisabled()
      .resolve(CoolCopy, PageMessage.CooledCopy({ what: "line" }))
      .expect(button("Copy the line")).toBeDisabled(false)
      .expect(button("Copy the line")).toHaveText("Copy");
  })));

test("suggestions are one place: no ask bubble once connected, and a ready-made world's own ask comes first", () =>
  run(Effect.gen(function* () {
    const level = READY[0]!;
    const s = yield* HtmlScene.make(ProfilePageNoDeps, { ...props, initial: { ...starter, files: level.files } });
    s.subscription("heard", PageMessage.Heard({ agent: "Claude Code", ago: 0, now: 1000, live: false }))
      .expectMount(DragConsole({ room: props.room }))
      .expect(Locator.text("Say this in its chat:")).toBeAbsent()
      .expect(Locator.text(level.ask)).toExist()
      .click(HtmlLocator.role("button", { name: "Shuffle: another idea" }))
      .expect(Locator.text(level.ask)).toBeAbsent();
  })));

test("a minute after Copy with nothing heard, the console says what to check", () =>
  run(Effect.gen(function* () {
    const help = HtmlLocator.role("region", { name: "Not connected yet" });
    const s = yield* HtmlScene.make(ProfilePageNoDeps, props);
    // Waiting only starts with a Copy, however long the page has been open.
    s.subscription("clock", PageMessage.Ticked({ now: 500_000 }))
      .expect(help).toBeAbsent()
      .click(HtmlLocator.role("button", { name: "Copy the line" }))
      .resolve(CopyText, PageMessage.CompletedCopy({ what: "line" }))
      .resolve(CoolCopy, PageMessage.CooledCopy({ what: "line" }))
      .subscription("clock", PageMessage.Ticked({ now: 505_000 }))
      .subscription("clock", PageMessage.Ticked({ now: 564_000 }))
      .expect(help).toBeAbsent()
      .subscription("clock", PageMessage.Ticked({ now: 565_000 }))
      .expect(help).toExist()
      .expect(Locator.text(CLAUDE_INSTALL)).toExist()
      // It asks the room what it heard since the Copy, and says the step that failed.
      .expectExact(CheckConnect.make({ room: props.room, within: 60_000 }))
      .resolve(CheckConnect, PageMessage.Checked({ verdict: "line" }))
      .expect(Locator.text("Your agent hasn't come yet. Paste the line in Terminal, not inside Claude.")).toExist()
      .expect(Locator.text(CLAUDE_INSTALL)).toExist()
      // Not again until CHECK_MS has gone by; then the room says this page can't reach it.
      .subscription("clock", PageMessage.Ticked({ now: 570_000 }))
      .subscription("clock", PageMessage.Ticked({ now: 575_000 }))
      .expectExact(CheckConnect.make({ room: props.room, within: 70_000 }))
      .resolve(CheckConnect, PageMessage.Checked({ verdict: "room" }))
      .expect(Locator.text("This page can't reach Agent World. Check your internet, then reload.")).toExist()
      .expect(Locator.text(CLAUDE_INSTALL)).toBeAbsent();
  })));

test("a made world's line asks Claude to look and ask, never to build it again", () =>
  run(Effect.gen(function* () {
    const s = yield* HtmlScene.make(ProfilePageNoDeps, { ...props, made: true });
    const line = claudeStart(linksFor(props.origin, props.room), true);
    expect(line.startsWith(`claude "${BACK_ASK}"`)).toBe(true);
    s.expectMount(DragConsole({ room: props.room }))
      .click(HtmlLocator.role("button", { name: "MCP: not connected" }))
      .click(HtmlLocator.role("button", { name: "Copy the line from the pill" }))
      .expectExact(CopyText.make({ what: "reconnect", text: line }))
      .resolve(CopyText, PageMessage.CompletedCopy({ what: "reconnect" }))
      .resolve(CoolCopy, PageMessage.CooledCopy({ what: "reconnect" }));
  })));
