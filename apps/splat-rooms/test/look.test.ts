import { expect, test } from "bun:test";
import { DEFAULT_LOOK, lookFrom } from "../src/ui/look.ts";

test("?look= picks a take; anything else gets the default", () => {
  expect(lookFrom("?look=d")).toBe("d");
  expect(lookFrom("?look=z")).toBe(DEFAULT_LOOK);
  expect(lookFrom("?look=")).toBe(DEFAULT_LOOK);
  expect(lookFrom("")).toBe(DEFAULT_LOOK);
});
