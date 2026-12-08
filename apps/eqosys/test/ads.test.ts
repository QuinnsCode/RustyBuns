// Ads (scripts/trailer-ads) list themselves one file each in src/ads, and play on their app's page after its own clips.
import { expect, test } from "bun:test";
import { clipsOf } from "../src/trailers.ts";

test("an ad's file in src/ads plays on its app's page, after the app's own clips", () => {
  const clips = clipsOf("fm-daw");
  expect(clips[0]?.file).toBe("fm-daw-the-studio.mp4");
  expect(clips.find((c) => c.file === "ad-quantum-to-stage.mp4")?.src).toBe("/trailers/ad-quantum-to-stage.mp4");
});
