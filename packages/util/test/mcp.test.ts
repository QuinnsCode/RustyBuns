// What an MCP client gets from the shared answerer when it does something odd: old protocol, a notification,
// a hidden or missing tool, a tool that throws. The happy path is each app's own journey (fm-daw, Excalibrawl).
import { expect, test } from "bun:test";
import { check } from "../src/guard.ts";
import { McpMessage, mcpAnswer, type McpTool } from "../src/mcp.ts";

const tools: McpTool[] = [
  { name: "t_ok", description: "answers", execute: () => "plain" },
  { name: "t_boom", description: "throws", execute: () => { throw new Error("nope"); } },
  { name: "t_person", description: "palette only", agent: false, execute: () => "secret" },
];
const server = { name: "t", version: "1" };
const ask = (m: unknown) => mcpAnswer(tools, check(McpMessage, m)!, server);

test("odd clients get a proper answer, and a person-only command stays out of reach", async () => {
  expect(await ask({ jsonrpc: "2.0", id: "a", method: "initialize", params: { protocolVersion: "2024-11-05" } }))
    .toMatchObject({ id: "a", result: { protocolVersion: "2024-11-05", serverInfo: server } });
  expect(await ask({ jsonrpc: "2.0", id: 1, method: "initialize", params: { protocolVersion: "1999-01-01" } }))
    .toMatchObject({ result: { protocolVersion: "2025-06-18" } });
  expect(await ask({ jsonrpc: "2.0", method: "notifications/initialized" })).toBeNull();
  expect(await ask({ jsonrpc: "2.0", id: 2, method: "tools/list", params: "junk" }))
    .toEqual({ jsonrpc: "2.0", id: 2, result: { tools: [
      { name: "t_ok", title: undefined, description: "answers", inputSchema: { type: "object", properties: {} } },
      { name: "t_boom", title: undefined, description: "throws", inputSchema: { type: "object", properties: {} } },
    ] } });
  expect(await ask({ id: 3, method: "tools/call", params: { name: "t_person" } })).toMatchObject({ error: { code: -32602 } });
  expect(await ask({ id: 4, method: "tools/call", params: { name: "t_ok" } })).toMatchObject({ result: { content: [{ text: "plain" }] } });
  expect(await ask({ id: 5, method: "tools/call", params: { name: "t_boom" } })).toMatchObject({ result: { content: [{ text: "nope" }], isError: true } });
  expect(await ask({ id: 6, method: "resources/list" })).toMatchObject({ error: { code: -32601 } });
  expect(check(McpMessage, { jsonrpc: "1.0", id: 7, method: "ping" })).toBeNull();
});
