// "Since you were here" under the Green Room's Back to card (#7532, part of #7527): at most three short lines of what
// changed since you were last in that room. A friend asking you into a room (eqosys hub notes, studio/door.ts
// invitesIn) and a ready-made room that is new since then. Pure: the Green Room feeds it what it has.

/** Ready-made rooms by the day they came, newest first. A new one goes on top, with its studio id and name. */
export const ROOMS_ADDED: readonly { studio: string; name: string; on: string }[] = [
  { studio: "mixing-room", name: "The mixing room", on: "2026-12-08" },
];
/** The most lines the card shows. */
export const SINCE_MAX = 3;

/** What changed since `since` (ms), newest first, at most SINCE_MAX lines. Nothing before your first visit (0). */
export function sinceLines(since: number, invites: readonly { from: string; name: string; at: number }[], rooms = ROOMS_ADDED): string[] {
  if (!since) return [];
  const lines = [
    ...invites.filter((i) => i.at > since).map((i) => ({ at: i.at, text: `${i.from} asked you into ${i.name || "a room"}` })),
    ...rooms.map((r) => ({ at: Date.parse(r.on), text: `New ready-made room: ${r.name}` })).filter((r) => r.at > since),
  ];
  return lines.sort((a, b) => b.at - a.at).slice(0, SINCE_MAX).map((l) => l.text);
}
