// Who is on which track (src/presence.ts): both ends drop a message of the wrong shape, and one person with two
// tabs is one entry, on the track a tab of theirs said.
import { expect, test } from "bun:test";
import { decodeOnTrackClient, decodeOnTrackServer, tracksOn } from "../src/presence.ts";
import { TRACKS } from "../src/engine/params.ts";

const amy = "a".repeat(16), bo = "b".repeat(16);

test("a page's track and the room's list read back; the wrong shape is dropped at either end", () => {
  expect(decodeOnTrackClient({ t: "on-track", track: 3 })).toEqual({ t: "on-track", track: 3 });
  expect(decodeOnTrackClient({ t: "on-track", track: null })).toEqual({ t: "on-track", track: null });
  for (const bad of [{ t: "on-track", track: TRACKS }, { t: "on-track", track: -1 }, { t: "on-track", track: "3" }, { t: "on-track" }, { t: "tracks-on", track: 1 }, null, "on-track"])
    expect(decodeOnTrackClient(bad)).toBeNull();

  expect(decodeOnTrackServer({ t: "tracks-on", on: { [amy]: 5, [bo]: null } })).toEqual({ t: "tracks-on", on: { [amy]: 5, [bo]: null } });
  for (const bad of [{ t: "tracks-on", on: { [amy]: 99 } }, { t: "tracks-on", on: [5] }, { t: "tracks-on" }, { t: "on-track", on: {} }])
    expect(decodeOnTrackServer(bad)).toBeNull();
  // a key that isn't a person id is left out, the rest stays
  expect(decodeOnTrackServer({ t: "tracks-on", on: { [amy]: 1, "<img>": 2 } })).toEqual({ t: "tracks-on", on: { [amy]: 1 } });
});

test("one person in two tabs is one entry; a tab that said nothing doesn't wipe the other's track", () => {
  expect(tracksOn([{ me: amy, on: 2 }, { me: amy, on: null }, { me: bo, on: null }])).toEqual({ t: "tracks-on", on: { [amy]: 2, [bo]: null } });
});
