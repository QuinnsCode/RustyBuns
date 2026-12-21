// Sculpts a person's body off the page's thread (about 70 ms each): people.ts asks, and keeps what comes back.
import { sculpt, type Ask } from "@rustybuns/models/human";

onmessage = (e: MessageEvent<Ask>) => {
  const b = sculpt(e.data);
  postMessage(b, { transfer: [...new Set([...Object.values(b.at).map((a) => a.array.buffer), b.index.buffer, b.slots.buffer, b.tone.buffer])] });
};
