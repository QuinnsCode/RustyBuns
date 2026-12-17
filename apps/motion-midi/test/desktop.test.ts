// The desktop host opens no world socket: the page talks to it through server actions alone, so a guest let in
// with a join passphrase (who reaches only the world's path) finds nothing there to relay through.
import { expect, test } from "bun:test";
import config from "../rustybuns.config.ts";

test("the desktop host has no world for a guest to reach", () => {
  expect(config.targets?.desktop?.world).toBe(false);
});
