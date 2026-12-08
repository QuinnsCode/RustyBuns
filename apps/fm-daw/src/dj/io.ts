// The decks' sound card, in and out. OUT: your speakers are the shared sound card's picked output and pair
// (../sound-card.ts); the master (what the room's PA and REC get) can also play to a second output you pick here: an
// interface's other outputs, or a virtual cable into OBS or a streaming app, so a set goes anywhere your computer can
// send sound, with nothing uploaded by us. IN: an input (a turntable, a mic, another computer) into mixer channel 1 or
// 4, the two the decks leave free, raw (no echo cancelling, no noise gate, no auto gain), the stereo pair from the
// sound card's picked channel (inputs 3-4 of an 8-in interface, not only 1-2).
// Picking that second output needs `setSinkId` on a media element (Chrome, Edge, Firefox 116+); Safari plays to the default.
import { devices, openInput, type CardInput, type Device } from "../sound-card.ts";
import { DECK_CHANNEL, type Ch, type Mixer } from "./mixer.ts";

export type { Device };
/** The channels a line in may take: the ones no deck plays into. */
export const LINE_CHANNELS: readonly Ch[] = ([0, 1, 2, 3] as const).filter((c) => !(DECK_CHANNEL as readonly number[]).includes(c));

type Sinkable = HTMLAudioElement & { setSinkId(id: string): Promise<void>; sinkId: string };
const sinkable = (a: HTMLAudioElement): a is Sinkable => "setSinkId" in a;

interface LineIn { id: string; input: CardInput }

export class DeckIo {
  private out: { id: string; tag: Sinkable } | null = null;
  private ins = new Map<Ch, LineIn>();
  constructor(private readonly mixer: Mixer) {}

  /** Whether this browser can send to an output other than the default one. */
  static canPickOutput(): boolean { return typeof HTMLAudioElement !== "undefined" && "setSinkId" in HTMLAudioElement.prototype; }

  /** The sound card's inputs and outputs. `names`: ask for the microphone once, so the browser gives their names. */
  devices(names = false): Promise<{ inputs: Device[]; outputs: Device[] }> { return devices(names); }

  /** Send the master to output `id` as well as your speakers (null: stop). Resolves false when the output can't be used. */
  async sendTo(id: string | null): Promise<boolean> {
    this.out?.tag.pause();
    if (this.out) this.out.tag.srcObject = null;
    this.out = null;
    if (id === null) return true;
    const tag = new Audio();
    if (!sinkable(tag)) return false;
    tag.srcObject = this.mixer.stream;
    try { await tag.setSinkId(id); await tag.play(); } catch { tag.srcObject = null; return false; }
    this.out = { id, tag };
    return true;
  }

  /** Input `id` into channel `ch` (1 or 4 on the mixer; null: unplug it). Resolves false when the input can't be opened. */
  async lineIn(ch: Ch, id: string | null): Promise<boolean> {
    if (!LINE_CHANNELS.includes(ch)) return false;
    this.ins.get(ch)?.input.close();
    this.ins.delete(ch);
    if (id === null) return true;
    const input = await openInput(this.mixer.ctx, { device: id, stereo: true }).catch(() => null);
    if (!input) return false;
    input.node.connect(this.mixer.channels[ch]!.input);
    this.ins.set(ch, { id, input });
    return true;
  }

  /** What's plugged: the output the master goes to, and each line in by channel. */
  state(): { out: string | null; playing: boolean; ins: Partial<Record<Ch, string>> } {
    return { out: this.out?.id ?? null, playing: !!this.out && !this.out.tag.paused, ins: Object.fromEntries([...this.ins].map(([c, l]) => [c, l.id])) };
  }
}
