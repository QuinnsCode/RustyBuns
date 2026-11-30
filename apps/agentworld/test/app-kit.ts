// `local()`: the app in this process, no browser and no network. The real relay (the MCP and HTTP doors) with a
// stand-in page behind it that does what the open page does with a call: the same check, change and undo history and
// the same answers (run.ts, which the page and the server share). The sealed frame doesn't run, so page_read hears no
// errors.
import { check } from "@rustybuns/util/guard";
import { parseJson } from "@rustybuns/util/http";
import { noteBox } from "../src/answers.ts";
import { starter } from "../src/page.ts";
import { linksFor, Relay } from "../src/relay.ts";
import { answer, type Held } from "../src/run.ts";
import { ToPage } from "../src/tools.ts";
import type { Rpc } from "../../../scripts/mcp-session.ts";

export function local() {
  const links = linksFor("http://localhost:4799", "testroom0001");
  let model: Held = { page: starter, past: [] };
  const notes = noteBox();
  const relay: Relay = new Relay(() => (frame) => {
    const m = check(ToPage, parseJson(frame));
    if (!m) return; // a hello (an agent connected): no call to answer
    queueMicrotask(() => {
      const a = answer(model, m.name, m.args);
      model = a.model;
      relay.heard({ t: "reply", id: m.id, ok: a.ok, error: a.error, result: notes.carry(a.result) });
    });
  });
  let id = 0;
  const rpc: Rpc = async (method, params) => (await relay.mcp({ jsonrpc: "2.0", id: ++id, method, params }, links)).json();
  /** The room's plain HTTP doors: a POST when there is a body. */
  const http = (path: string, body?: string) => relay.http(new Request(`${links.api}${path}`, body === undefined ? {} : { method: "POST", body }), path, links);
  /** `note`: what the person types on the page for their agent. */
  return { rpc, http, links, page: () => model.page, note: notes.leave };
}
