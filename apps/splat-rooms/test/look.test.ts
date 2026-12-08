import { expect, test } from "bun:test";
import { lookFrom } from "../src/ui/look.ts";

test("no ?look= gets the dark-glass dossier (c); a, b and d stay on the flag", () => {
  expect(lookFrom("")).toBe("c");
  expect(lookFrom("?look=")).toBe("c");
  expect(lookFrom("?look=z")).toBe("c");
  expect(lookFrom("?look=a")).toBe("a");
  expect(lookFrom("?look=b")).toBe("b");
  expect(lookFrom("?look=d")).toBe("d");
});
