// The way back to a game's page (back.ts) only ever goes to a path on eqosys itself: a cookie made by hand to point off the
// site is read as no way back at all, and the new account goes where it would have anyway.
import { expect, setDefaultTimeout, test } from "bun:test";
import { backCookie, backOf } from "../src/back.ts";
import { boot, ORIGIN, PASSWORD } from "./kit.ts";

setDefaultTimeout(30_000);

const OFF_SITE = ["//evil.example/app/x", "https://evil.example", "/\\evil.example", "javascript:alert(1)", "/app/../../x", "app/moon-hop", "/app/moon hop"];
const req = (back: string) => new Request(`${ORIGIN}/`, { headers: { cookie: `eqosys.back=${back}` } });

test("an off-site return address is refused, written or read; eqosys's own path is kept", async () => {
  for (const to of OFF_SITE) {
    expect({ to, read: backOf(req(to)) }).toEqual({ to, read: null });
    expect({ to, written: backCookie(req(""), to) }).toEqual({ to, written: null });
  }
  expect(backOf(req("/app/moon-hop"))).toBe("/app/moon-hop");

  // Signing up with a hand-made cookie pointing away: on to the character maker, as with none.
  const { call } = await boot();
  const up = await call("/do/signup", { form: { name: "Ivy", email: "ivy@example.com", password: PASSWORD }, cookie: "eqosys.back=//evil.example" });
  expect(up.to).toBe("/?tab=account&new=1");
});
