// An MCP server's answer to one JSON-RPC message, for a list of tools: initialize, ping, tools/list, tools/call.
// The transport is the app's: a line on stdio (fm-daw's scripts/studio-mcp.ts) or one POST (Excalibrawl's /api/mcp).
//
//   const m = check(McpMessage, sent);          // null: not a JSON-RPC message, the app says so its own way
//   const reply = m && await mcpAnswer(tools, m, { name: "excalibrawl", version: "0.1.0" });
//   // reply null: a notification (no id), nothing goes back
//
// A tool is a command's shape (@rustybuns/util/commands): its WebMCP tools serve here unchanged; `agent: false` hides one.
import { int, maybe, obj, oneOf, opt, raw, str, type Guard, type Of } from "./guard.ts";

/** The protocol versions answered, newest first; a client asking for another gets the newest. */
export const MCP_VERSIONS = ["2025-06-18", "2025-03-26", "2024-11-05"] as const;

const RpcId: Guard<string | number> = (v) => (typeof v === "string" ? str(200)(v) : int(-1e15, 1e15)(v));

/** One JSON-RPC message from an MCP client. Params that aren't an object read as none. */
export const McpMessage = obj({
  jsonrpc: opt(oneOf(["2.0"])),
  id: opt(RpcId),
  method: str(200),
  params: maybe(obj({ protocolVersion: opt(str(40)), name: opt(str(200)), arguments: opt(raw) })),
});
export type McpMessage = Of<typeof McpMessage>;

/** What a tool needs to be served: a command (@rustybuns/util/commands) is one. */
export interface McpTool {
  name: string;
  title?: string;
  description: string;
  inputSchema?: object;
  annotations?: object;
  agent?: boolean;
  execute(args: unknown, by: "agent"): unknown;
}

/** Who answers: serverInfo, and the instructions a client shows its model. */
export interface McpServer {
  name: string;
  title?: string;
  version: string;
  instructions?: string;
}

export type McpReply =
  | { jsonrpc: "2.0"; id: string | number; result: object }
  | { jsonrpc: "2.0"; id: string | number; error: { code: number; message: string } };

const text = (out: unknown) => (typeof out === "string" ? out : JSON.stringify(out) ?? "");

/** The reply to one message, or null for a notification (no id). A tool that throws answers isError, not a JSON-RPC error. */
export async function mcpAnswer(tools: readonly McpTool[], m: McpMessage, server: McpServer): Promise<McpReply | null> {
  const { id } = m;
  if (id === undefined) return null;
  const answer = (result: object): McpReply => ({ jsonrpc: "2.0", id, result });
  const error = (code: number, message: string): McpReply => ({ jsonrpc: "2.0", id, error: { code, message } });
  switch (m.method) {
    case "initialize": {
      const protocolVersion = MCP_VERSIONS.find((v) => v === m.params?.protocolVersion) ?? MCP_VERSIONS[0];
      const { instructions, ...serverInfo } = server;
      return answer({ protocolVersion, capabilities: { tools: { listChanged: false } }, serverInfo, ...(instructions ? { instructions } : {}) });
    }
    case "ping":
      return answer({});
    case "tools/list":
      return answer({ tools: tools.filter((t) => t.agent !== false).map((t) => ({ name: t.name, title: t.title, description: t.description,
        inputSchema: t.inputSchema ?? { type: "object", properties: {} }, ...(t.annotations ? { annotations: t.annotations } : {}) })) });
    case "tools/call": {
      const tool = tools.find((t) => t.agent !== false && t.name === m.params?.name);
      if (!tool) return error(-32602, `No tool ${m.params?.name ?? ""}`);
      try { return answer({ content: [{ type: "text", text: text(await tool.execute(m.params?.arguments ?? {}, "agent")) }] }); }
      catch (e) { return answer({ content: [{ type: "text", text: e instanceof Error ? e.message : String(e) }], isError: true }); }
    }
    default:
      return error(-32601, `No method ${m.method}`);
  }
}
