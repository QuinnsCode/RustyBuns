// `local()`: the app in this process, no browser and no network. The real relay (the MCP and HTTP doors) with a
// stand-in page behind it that does what the open page does with a call: the same check (decode), the same change and
// undo history (step), the same answers (answers.ts). The sealed frame doesn't run, so page_read hears no errors.
import { check } from "@rustybuns/util/guard";
import { parseJson } from "@rustybuns/util/http";
import { changed, checked, fileRead, looked, noteBox } from "../src/answers.ts";
import { type Page, starter } from "../src/page.ts";
import { step } from "../src/ProfilePage.ts";
import { linksFor, Relay } from "../src/relay.ts";
import { BUILD_TOOLS, decode, decodeReadFile, READ, READ_FILE, ToPage, TOOLS } from "../src/tools.ts";
import type { Rpc } from "../../../scripts/mcp-session.ts";

export function local() {
  const links = linksFor("http://localhost:4799", "testroom0001");
  let model: { page: Page; past: readonly Page[] } = { page: starter, past: [] };
  const answer = (name: string, args: unknown): { ok: boolean; result: unknown; error?: string } => {
    if (name === READ.name) return { ok: true, result: looked(model.page, []) };
    if (name === READ_FILE.name) {
      const r = fileRead(model.page, decodeReadFile(args).path);
      return { ok: !("error" in r), result: r, error: "error" in r ? r.error : undefined };
    }
    const build = BUILD_TOOLS.find((t) => t.name === name);
    const out = step(model, decode(build ?? TOOLS.find((t) => t.name === name)!, args));
    model = out.model;
    // No frame runs here, so a change that lands has nothing to report.
    if (build) return { ok: true, result: checked(out.error === null ? [] : [out.error]) };
    return { ok: out.error === null, result: changed(out.error, model.page), error: out.error ?? undefined };
  };
  const notes = noteBox();
  const relay: Relay = new Relay(() => (frame) => {
    const m = check(ToPage, parseJson(frame));
    if (!m) return; // a hello (an agent connected): no call to answer
    queueMicrotask(() => { const a = answer(m.name, m.args); relay.heard({ t: "reply", id: m.id, ...a, result: notes.carry(a.result) }); });
  });
  let id = 0;
  const rpc: Rpc = async (method, params) => (await relay.mcp({ jsonrpc: "2.0", id: ++id, method, params }, links)).json();
  /** The room's plain HTTP doors: a POST when there is a body. */
  const http = (path: string, body?: string) => relay.http(new Request(`${links.api}${path}`, body === undefined ? {} : { method: "POST", body }), path, links);
  /** `note`: what the person types on the page for their agent. */
  return { rpc, http, links, page: () => model.page, note: notes.leave };
}
