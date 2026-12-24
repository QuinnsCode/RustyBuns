// A symbol for every part of the Book, in its red ink, so a page can be read by its marks before its words. The five
// chapters use their frontispieces (ornaments.ts); these are the parts inside them, drawn to match: 48 x 48, thick
// outline, hatching for shade.
const ln = (d: string, w = 1.8) => `<path d="${d}" stroke-width="${w}"/>`, sh = (d: string) => `<path d="${d}" stroke-width="1" opacity="0.75"/>`, ink = (d: string) => `<path d="${d}" fill="currentColor" stroke="none"/>`;
const MARKS = {
  three: ln("M24 41c-8 0-12-3-11-8 1-4 5-4 7-8 1-2 7-2 8 0 2 4 6 4 7 8 1 5-3 8-11 8z") + ink("M8 24a3 4.500 -20 1 1 6-2a3 4.500 -20 1 1-6 2zM16 15a3 5 -8 1 1 6 0a3 5 -8 1 1-6 0zM26 15a3 5 8 1 1 6 0a3 5 8 1 1-6 0zM34 22a3 4.500 20 1 1 6 2a3 4.500 20 1 1-6-2z") + ln("M8 16l-2-5M18 8l-1-5M30 8l1-5M40 16l2-5", 1.6) + sh("M18 36l2-5M22 37l2-7M26 37l2-6M30 36l1-3"),
  rest: ln("M9 41l30-7M9 34l30 7") + ln("M24 32c-9 0-11-8-6-13 1 3 3 4 4 3-2-7 2-12 6-16 0 7 7 9 6 17 0 5-4 9-10 9z") + ink("M25 30c-5 0-5-5-1-9 0 3 4 4 4 6 0 2-1 3-3 3z"),
  pack: ln("M10 19h28l3 22H7zM16 19c0-16 16-16 16 0M10 19c1 11 27 11 28 0") + ln("M21 24h6v8h-6z") + sh("M12 34l-1 5M16 34v5M20 35v4M28 35v4M32 34v5M36 34l1 5"),
  notes: ln("M15 34C15 20 25 9 41 5c0 15-9 26-26 29z") + ln("M7 44L31 16") + sh("M20 28v-8M24 24v-10M29 19v-9M21 30h7M25 25h8M30 19h7") + ln("M20 43c5-3 7 2 11 0s5 0 8-1", 1.5),
  bound: ln("M24 4C17 16 10 22 10 31a14 14 0 0 0 28 0C38 22 31 16 24 4z") + ln("M15 31q9-9 18 0q-9 8-18 0z") + ink("M24 27.500a3.500 3.500 0 1 1 0 7a3.500 3.500 0 1 1 0-7z") + sh("M23 11l-5 8M26 13l3 7M24 14v7"),
  seen: ln("M5 29q19-20 38 0q-19 17-38 0z") + ln("M24 22a7 7 0 1 1 0 14a7 7 0 1 1 0-14z") + ink("M24 26a3 3 0 1 1 0 6a3 3 0 1 1 0-6z") + ln("M10 13q5-5 9 0t9 0t10-1M15 7q4-3 7 0t8-1", 1.4),
  unmet: ink("M22 8c7-3 9 4 14 5 6 2 4 8 5 12s-1 8-5 10-7 6-12 4-9 1-12-4-7-8-3-13 4-11 13-14z") + ink("M41 7a2 2 0 1 1 0 4a2 2 0 1 1 0-4zM7 38a2.500 2.500 0 1 1 0 5a2.500 2.500 0 1 1 0-5zM40 39a1.500 1.500 0 1 1 0 3a1.500 1.500 0 1 1 0-3z") + `<path d="M19 20c0-7 11-7 11 0 0 4-5.500 4-5.500 8.500M24.500 33v.5" stroke="var(--parchment, #e6d3a6)" stroke-width="2.600"/>`,
  folio: ln("M10 5h20l8 8v30H10zM30 5v8h8") + ln("M17 15c-2 6 1 7 3 8M31 15c2 6-1 7-3 8M20 22h8l1 5-5 6-5-6z", 1.6) + ink("M21 25h2v1.500h-2zM25 25h2v1.500h-2z") + sh("M15 37h18M15 40h12"),
  keeper: ln("M16 38l2-29 11-5 5 34") + ln("M22 14v10M22 17l5-3M22 21l5-3", 1.6) + ln("M8 40c0-4 32-4 32 0s-32 4-32 0z", 1.6) + sh("M20 28l1 7M24 27l1 8M28 26l1 9M31 24l1 10"),
  titan: ln("M3 42C8 34 10 18 17 14l4 5 7-14c7 5 12 24 17 37z") + ink("M20 24l6 2-1 3-4-1zM36 23l-6 3 1 3 4-2z") + sh("M12 28l-2 10M16 30l-1 9M37 30l3 9M33 33l2 7") + ln("M25 42v-4M25 36v.1", 2.200),
  tape: ln("M22 6a17 17 0 1 1 0 34a17 17 0 1 1 0-34z") + ln("M22 12.500a4 4 0 1 1 0 8a4 4 0 1 1 0-8zM15 24a4 4 0 1 1 0 8a4 4 0 1 1 0-8zM29 24a4 4 0 1 1 0 8a4 4 0 1 1 0-8z", 1.5) + ink("M22 21.500a1.800 1.800 0 1 1 0 3.600a1.800 1.800 0 1 1 0-3.600z") + ln("M22 40c8 3 14 3 22 0M36 42.500v-3M41 41.500v-3", 1.5),
  remembered: ln("M12 5h24M12 43h24M15 5c0 11 7 13 7 19s-7 8-7 19M33 5c0 11-7 13-7 19s7 8 7 19") + ink("M18 13h12c-2 4-4 6-6 9-2-3-4-5-6-9zM24 33c4 2 6 5 7 8H17c1-3 3-6 7-8z") + sh("M24 24v8"),
  met: ln("M24 4c-9 0-12 9-11 17L7 43h34l-6-22c1-8-2-17-11-17z") + ink("M24 11c-6 0-7 6-6 11q6 5 12 0c1-5 0-11-6-11z") + sh("M15 28l-3 12M19 30l-1 11M29 30l1 11M33 28l3 12"),
  quest: ln("M11 11a4 4 0 0 1 4-5h23c-4 0-4 5-4 7v24c0 3-2 5-5 5H9c4 0 4-3 4-6V13") + ln("M18 15h11M18 20h11M18 25h7", 1.4) + ink("M29 27a4.500 4.500 0 1 1 0 9a4.500 4.500 0 1 1 0-9zM26 34l-1 8 4-2 4 2-1-8z"),
  token: ln("M24 16a14 14 0 1 1 0 28a14 14 0 1 1 0-28zM21 27h6v6h-6z") + ln("M24 27C14 12 20 3 24 3s10 9 0 24", 1.5) + sh("M13 32h4M14 36l4-1M31 30h4M30 35l4 1M24 37v4"),
  travel: ln("M15 5h13v18c4 5 13 4 14 11v3H12c0-11 4-20 3-32z") + ln("M11 42h31", 2.600) + sh("M20 14h8M20 18h8M21 22h8M16 30v5M20 31v4M24 32v3") ,
  combat: ink("M10 5c10 11 11 26 5 38 2-13 1-26-5-38zM21 4c10 12 12 28 5 41 2-15 1-28-5-41zM33 5c10 11 10 25 4 37 2-13 1-25-4-37z"),
  play: ln("M8 42h32l-3-10H11z") + ln("M24 32V19") + ink("M24 6a7 7 0 1 1 0 14a7 7 0 1 1 0-14z") + ln("M8 20c-3-5-1-11 4-14M40 20c3-5 1-11-4-14", 1.5) + sh("M15 36h8M15 39h12") + ink("M32 35h3v3h-3z"),
} satisfies Record<string, string>;
export type Mark = keyof typeof MARKS;
/** The symbol `k`, sized by the text beside it (src/tome.css `.mark`). */
export const mark = (k: Mark): string => `<svg class="mark" viewBox="0 0 48 48" aria-hidden="true" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round">${MARKS[k]}</svg>`;
