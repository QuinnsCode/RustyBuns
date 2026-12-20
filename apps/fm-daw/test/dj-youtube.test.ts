// A YouTube link onto a deck (src/dj/youtube.ts): the links people paste from the address bar, Share and the app all
// give the video, and the deck's channel sets the player's volume (the player itself is in YouTube's frame, so the
// page test can't hear it; `qdecks.tube` drives it in a browser with the network).
import { expect, test } from "bun:test";
import { tubeVolume, videoId } from "../src/dj/youtube.ts";
import type { ChannelState } from "../src/dj/mixer.ts";

test("the links people paste give the video; anything else is refused", () => {
  const id = "M7lc1UVf-VE";
  const pasted: [string, string | null][] = [
    [`https://www.youtube.com/watch?v=${id}`, id],
    [`https://www.youtube.com/watch?v=${id}&list=PL123&t=42s`, id],
    [`https://youtu.be/${id}?si=abc`, id],
    [`youtube.com/watch?v=${id}`, id],
    [`https://m.youtube.com/watch?v=${id}`, id],
    [`https://music.youtube.com/watch?v=${id}`, id],
    [`https://www.youtube.com/shorts/${id}`, id],
    [`https://www.youtube.com/live/${id}?feature=share`, id],
    [`https://www.youtube.com/embed/${id}`, id],
    [`  ${id}  `, id],
    ["https://vimeo.com/123456", null],
    ["https://www.youtube.com/@somechannel", null],
    ["not a link", null],
  ];
  expect(pasted.map(([p]) => videoId(p))).toEqual(pasted.map(([, want]) => want));
});

test("the deck's channel sets the video's volume: full at the defaults, down with the fader, out on the crossfader", () => {
  const ch = (o: Partial<ChannelState> = {}): ChannelState => ({ trim: 0, high: 0, hiMid: 0, loMid: 0, low: 0, send1: 0, send2: 0, fader: 0.8, filter: 0, cue: false, xf: "x", ...o });
  expect([
    tubeVolume(ch(), 0, "smooth", 0.8),
    tubeVolume(ch({ fader: 0.4 }), 0, "smooth", 0.8),
    tubeVolume(ch({ fader: 0 }), 0, "smooth", 0.8),
    tubeVolume(ch(), 1, "smooth", 0.8),
    tubeVolume(ch({ xf: "off" }), 1, "smooth", 0.8),
    tubeVolume(ch({ fader: 1, trim: 1 }), 0, "smooth", 1),
  ]).toEqual([100, 25, 0, 0, 100, 100]);
});

test("cue held and let go on a YouTube deck, then play plays, even when YouTube's PLAYING lands after the pause", async () => {
  // a stand-in for YouTube's player: it records what it was asked, and its state changes come when the test says
  const asked: string[] = [];
  let say: ((data: number) => void) | null = null, at = 12;
  class Player {
    constructor(_host: unknown, o: { events: { onReady: (e: { data: number; target: unknown }) => void; onStateChange: (e: { data: number; target: unknown }) => void } }) {
      say = (data) => o.events.onStateChange({ data, target: this });
      queueMicrotask(() => o.events.onReady({ data: -1, target: this }));
    }
    playVideo() { asked.push("play"); }
    pauseVideo() { asked.push("pause"); }
    seekTo() {}
    getCurrentTime() { return at; }
    getDuration() { return 200; }
    getPlayerState() { return 2; }
    setVolume() {}
    setPlaybackRate() {}
    getPlaybackRate() { return 1; }
    loadVideoById() {}
    destroy() {}
  }
  // a stand-in window and document, put back after: bun runs a lane's files in one process, and a `document` left
  // behind tells the next file (drums.ts's canPaint, in fingers.test.ts) it can paint a canvas when it can't
  const was = { window: Object.getOwnPropertyDescriptor(globalThis, "window"), document: Object.getOwnPropertyDescriptor(globalThis, "document") };
  Object.assign(globalThis, { window: { YT: { Player } }, document: { createElement: () => ({}) } });
  try {
    const { TubeDeck } = await import("../src/dj/youtube.ts");
    const deck = new TubeDeck("M7lc1UVf-VE", { replaceChildren() {} } as unknown as HTMLElement);
    await deck.ready;
    deck.press("cueDown");
    deck.press("cueUp");
    say!(3); say!(2); say!(1); // buffering, paused, then the PLAYING the held cue asked for, arriving last
    deck.press("play");
    expect(asked.at(-1)).toBe("play");
    expect(deck.isPlaying()).toBe(true);

    // the same as a file's deck: PLAY pressed while CUE is held plays on, and CUE let go after it stops nothing
    deck.press("cueDown");
    const mark = deck.cue;
    deck.press("cueDown");
    deck.press("play");
    deck.press("cueUp");
    expect([asked.at(-1), deck.isPlaying()]).toEqual(["play", true]);
    // played on, then cued twice at once: YouTube still says the old place, and the mark stays where it was
    at = 60;
    deck.press("cueDown");
    deck.press("cueDown");
    expect(deck.cue).toBe(mark);
  } finally {
    for (const k of ["window", "document"] as const) { const d = was[k]; if (d) Object.defineProperty(globalThis, k, d); else Reflect.deleteProperty(globalThis, k); }
  }
});
