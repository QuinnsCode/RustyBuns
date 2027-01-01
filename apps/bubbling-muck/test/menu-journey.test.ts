// The whole page from its menu: find a decision, answer it over the open card, take it back. And an agent at the same
// commands, over WebMCP and window.__commands, may look and move the view but settles nothing.
import { afterAll, beforeAll, expect, setDefaultTimeout, test } from "bun:test";
import { join } from "node:path";
import { launchChrome, load, openTab, startVite, waitFor } from "../../../scripts/chrome.ts";

setDefaultTimeout(120_000); // slow: vite serves the page cold in headless Chrome

let chrome: Awaited<ReturnType<typeof launchChrome>>, vite: Awaited<ReturnType<typeof startVite>>;
beforeAll(async () => { [chrome, vite] = await Promise.all([launchChrome(), startVite(join(import.meta.dir, ".."))]); });
afterAll(() => { chrome?.stop(); vite?.stop(); });

const SETTLES = ["muck_answer_1", "muck_steer_now", "muck_make_rule", "muck_sink", "muck_close", "muck_undo"];

test("a person settles a decision from the menu, and an agent can't", async () => {
  const tab = await openTab(chrome.cdp, { w: 1280, h: 800 });
  // A browser with WebMCP that writes down what it is offered.
  await tab.call("Page.addScriptToEvaluateOnNewDocument", { source: "window.tools = new Set(); Object.defineProperty(document, 'modelContext', { value: { registerTool(t, o) { tools.add(t.name); o.signal.addEventListener('abort', () => tools.delete(t.name)); } } });" });
  await load(chrome.cdp, tab, `${vite.url}?sample`, 0);
  await waitFor(tab, "the muck", "window.bubblingMuck?.state().bubbles.length > 50", 60_000);

  const key = async (name: string, more: object = {}) => { for (const type of ["keyDown", "keyUp"]) await tab.call("Input.dispatchKeyEvent", { type, key: name, code: name, ...(name === "Enter" ? { text: "\r", windowsVirtualKeyCode: 13 } : {}), ...more }); };
  /** Opens the menu and types, as a person does: the words land only if the menu can be typed in. */
  const type = async (words: string) => {
    await key("k", { code: "KeyK", modifiers: 2 });
    await waitFor(tab, "the menu", "document.querySelector('.rb-pal')?.hidden === false && document.activeElement.matches('.rb-pal input')");
    await tab.call("Input.insertText", { text: words });
  };
  const menu = async (words: string, line?: string) => { await type(words); await key("Enter"); if (line) { await tab.call("Input.insertText", { text: line }); await key("Enter"); } };
  const offered = () => tab.eval<string[]>("[...document.querySelectorAll('.rb-pal-list li[data-i] > span:first-of-type')].map((s) => s.textContent)");
  const waits = "bubblingMuck.state().waiting.some((w) => w.id === 'who-for')";
  /** What an agent's call comes to: what it answers, or why it was refused. */
  const agent = (name: string, args: object = {}) => tab.eval<string>(`__commands.run(${JSON.stringify(name)}, ${JSON.stringify(args)}).then((a) => "ran " + JSON.stringify(a), (e) => e.message)`);

  // With no card open the menu has nothing to answer with.
  await type("steer now");
  expect(await offered()).not.toContain("Steer now");
  await key("Escape");

  // An agent looks, moves the view and opens a decision for the person.
  await agent("muck_quest_shop");
  expect(await tab.eval<string>("bubblingMuck.state().view.area")).toBe("Shop");
  await agent("muck_all");
  expect(await agent("muck_open", { decision: "no such words" })).toContain("Nothing waiting matches");
  expect(await agent("muck_open", { decision: "alone friends" })).toContain("who-for");
  await waitFor(tab, "the card", "document.getElementById('card').open");

  // It can't answer, by either door, nor swap the card for another.
  for (const name of SETTLES) expect(await agent(name)).toContain("Only the person at the page");
  expect(await agent("muck_open", { decision: "soundtrack" })).toContain("has a decision open");
  const tools = await tab.eval<string[]>("[...tools]");
  expect(tools).toContain("muck_open");
  expect(tools.filter((t) => SETTLES.includes(t))).toEqual([]);
  expect(await tab.eval<boolean>(`${waits} && document.getElementById('card').open && !document.querySelector('#card .tile[aria-pressed=true]')`)).toBe(true);

  // The person does, from the menu over the open card.
  await menu("answer 2");
  await waitFor(tab, "the second answer picked", "document.querySelector('#card .tile:nth-child(2)').ariaPressed === 'true'");
  await menu("steer now");
  await waitFor(tab, "it settled", `!${waits} && !document.getElementById('card').open`);
  await menu("undo the last");
  await waitFor(tab, "it waits again", waits);

  // By its words, in another font.
  await menu("open a decision", "soundtrack own");
  await waitFor(tab, "the soundtrack's card", "document.getElementById('card').open && document.getElementById('q').textContent.includes('soundtrack')");
  await menu("close the decision");
  await waitFor(tab, "the card to close", "!document.getElementById('card').open");
  await menu("change the font", "fira code");
  await waitFor(tab, "the font", "bubblingMuck.state().font === 'Fira Code'");
  expect(tab.noise.filter((n) => n.startsWith("uncaught"))).toEqual([]);
});
