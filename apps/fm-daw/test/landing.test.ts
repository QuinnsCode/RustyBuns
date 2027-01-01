// Where a visit lands on the web: / and /green-room are home's one page, /home and /paths go to it with what they carry,
// a set's listen link is its page, the desk lives at /desk and hands out a new sesh, and an old /?room= link still finds its sesh.
import { expect, test } from "bun:test";
import worker from "../src/worker.ts";

test("home, its old addresses, a listen link, /desk and old ?room= links", async () => {
  const env = { ASSETS: { fetch: async (r: Request) => new Response(new URL(r.url).pathname + new URL(r.url).search) } } as unknown as Parameters<typeof worker.fetch>[1];
  const at = async (path: string) => {
    const r = await worker.fetch(new Request(`https://fm-daw.test${path}`), env), to = r.headers.get("Location");
    return to ? { status: r.status, to: to.replace("https://fm-daw.test", "") } : { status: r.status, page: await r.text() };
  };
  expect(await at("/")).toEqual({ status: 200, page: "/door" });
  expect(await at("/?code=ABC123")).toEqual({ status: 200, page: "/door?code=ABC123" });
  expect(await at("/green-room?path=mix")).toEqual({ status: 200, page: "/door?path=mix" });
  expect(await at("/home?path=mix")).toEqual({ status: 302, to: "/green-room?path=mix" });
  expect(await at("/paths")).toEqual({ status: 302, to: "/green-room" });
  expect(await at("/listen/abcdefghij")).toEqual({ status: 200, page: "/listen" });
  expect(await at("/?room=Old%20Groove")).toEqual({ status: 302, to: "/sesh/old-groove" });
  const desk = await at("/desk");
  expect(desk.status).toBe(302);
  expect(desk.to).toMatch(/^\/sesh\/[a-z]+-[a-z]+-[a-z]+$/);
});
