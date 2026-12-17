// Security round 24 (notes/SECURITY_AUDIT.md): one test per fix, each failing on the code before it.
import { expect, test } from "bun:test";
import { handleApi } from "../src/api.ts";
import { hourly } from "../src/demo.ts";
import { ORIGIN } from "../src/local.ts";
import { privateHost } from "../src/webhooks.ts";
import { local, person, post } from "./app-kit.ts";

const cookieOf = (res: Response) => res.headers.getSetCookie().map((c) => c.split(";")[0]).join("; ");

test("a script run calls back as the person who pressed run, not whoever ran it first", async () => {
  const app = await local();
  const alice = await person(app, "alice@qcrm.test");
  const carol = await person(app, "carol@qcrm.test");
  await post(app, alice.cookie, `/api/orgs/${alice.org}/members`, { email: "carol@qcrm.test", role: "employee" });
  const scripts = `/api/orgs/${alice.org}/scripts`;
  const s = await (await post(app, alice.cookie, scripts, { name: "drop", body: "if (input.id) await qcrm.remove('contacts', input.id); return 1;" })).json();
  // Alice (admin) runs it first, which loads its Worker.
  expect((await (await post(app, alice.cookie, `${scripts}/${s.id}/run`, { input: {} })).json()).status).toBe("ok");
  const ann = await (await post(app, alice.cookie, `/api/orgs/${alice.org}/contacts`, { first_name: "Ann" })).json();
  // Carol is an employee: she may run scripts, but not delete rows.
  const run = await (await post(app, carol.cookie, `${scripts}/${s.id}/run`, { input: { id: ann.id } })).json();
  expect(run.status).toBe("error");
  expect(run.log).toContain("can't delete");
  expect((await app(alice.cookie, `/api/orgs/${alice.org}/contacts/${ann.id}`)).status).toBe(200);
});

test("the MCP server refuses a cookie POST from another site, as every other write does", async () => {
  const app = await local();
  const { cookie, org } = await person(app, "alice@qcrm.test");
  const body = JSON.stringify({ jsonrpc: "2.0", id: 1, method: "tools/call", params: { name: "create_contact", arguments: { org, body: { first_name: "Mallory" } } } });
  // Straight to the handler: the kit's caller always sends this site's Origin.
  const res = await handleApi(new Request(`${ORIGIN}/api/mcp`, { method: "POST", body, headers: { cookie, origin: "https://other.qntbr.com", "content-type": "text/plain" } }), app.env);
  expect(res.status).toBe(403);
  expect((await (await app(cookie, `/api/orgs/${org}/contacts`)).json()).items).toHaveLength(0);
  // From this site it still works.
  expect((await (await app(cookie, "/api/mcp", { method: "POST", body })).json()).result.isError).toBe(false);
});

test("a public lead form fills in what a known contact lacks, never changes what the team has", async () => {
  const app = await local();
  const { cookie, org } = await person(app, "alice@qcrm.test");
  const known = await (await post(app, cookie, `/api/orgs/${org}/contacts`, { first_name: "Grace", email: "grace@navy.example", phone: "+15550104040" })).json();
  const { inbound_url } = await (await post(app, cookie, `/api/orgs/${org}/plugins/form`, {}, "PUT")).json();
  const sent = await post(app, "", new URL(inbound_url).pathname, { email: "grace@navy.example", name: "Not Grace", phone: "+15559999999", company: "Navy" });
  expect(sent.status).toBe(201);
  const after = await (await app(cookie, `/api/orgs/${org}/contacts/${known.id}`)).json();
  expect(after).toMatchObject({ first_name: "Grace", phone: "+15550104040" });
  expect(after.last_name).toBe("Grace");
  expect(after.company_id).toBeTruthy();
});

test("a webhook URL can't name a private IPv4 address written inside IPv6", () => {
  for (const u of ["https://[::ffff:127.0.0.1]/", "https://[::ffff:10.0.0.1]/", "https://[::ffff:169.254.169.254]/"]) expect(privateHost(new URL(u).hostname)).toBe(true);
  expect(privateHost(new URL("https://[::ffff:8.8.8.8]/").hostname)).toBe(false);
});

test("an upload without a length is read only up to the file cap", async () => {
  const app = await local();
  const { cookie, org } = await person(app, "fran@qcrm.test");
  const ann = await (await post(app, cookie, `/api/orgs/${org}/contacts`, { first_name: "Ann" })).json();
  let pulled = 0;
  const chunk = new Uint8Array(1 << 20);
  const body = new ReadableStream<Uint8Array>({ pull(c) { if (pulled >= 40 << 20) c.close(); else { pulled += chunk.byteLength; c.enqueue(chunk); } } });
  const res = await app(cookie, `/api/orgs/${org}/files?entity=contacts&id=${ann.id}&name=big.bin`, { method: "POST", headers: { "content-type": "application/octet-stream" }, body, duplex: "half" } as RequestInit);
  expect(res.status).toBe(413);
  expect(pulled).toBeLessThan(20 << 20);
});

test("two demos editing the same snapshot row each keep their own edit", async () => {
  const objects = new Map<string, ArrayBuffer>();
  const DEMO = { async get(k: string) { const b = objects.get(k); return b ? { arrayBuffer: async () => b } : null; }, async put(k: string, v: ArrayBuffer) { objects.set(k, v); } };
  const app = await local({ DEMO });
  await hourly(app.env);
  const demo = async () => {
    const res = await app("", "/api/demo", { method: "POST" });
    return { cookie: cookieOf(res), org: (await res.json()).org.id as string };
  };
  const a = await demo(), b = await demo();
  const id = (await (await app(a.cookie, `/api/orgs/${a.org}/contacts?limit=1`)).json()).items[0].id;
  for (const [d, name] of [[a, "Ada"], [b, "Bea"]] as const) expect((await post(app, d.cookie, `/api/orgs/${d.org}/contacts/${id}`, { first_name: name }, "PUT")).status).toBe(200);
  expect((await (await app(a.cookie, `/api/orgs/${a.org}/contacts/${id}`)).json()).first_name).toBe("Ada");
  expect((await (await app(b.cookie, `/api/orgs/${b.org}/contacts/${id}`)).json()).first_name).toBe("Bea");
});
