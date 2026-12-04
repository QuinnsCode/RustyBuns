import { expect, test } from "bun:test";
import { lookFrom } from "../src/ui/look.ts";

test("no ?look= gets the control panel (d); a, b and c stay on the flag", () => {
  expect(lookFrom("")).toBe("d");
  expect(lookFrom("?look=")).toBe("d");
  expect(lookFrom("?look=z")).toBe("d");
  expect(lookFrom("?look=a")).toBe("a");
  expect(lookFrom("?look=b")).toBe("b");
  expect(lookFrom("?look=c")).toBe("c");
});
