import { describe, expect, test } from "bun:test";
import { deckDemandOf, demandOf, menuLineOf, pageLineOf, reactionOf, settingsLineOf, thumbAt, worldLineOf, type Back, type Outcome } from "../src/demand.ts";
import { bind, clearSection, elusive, newJourney, owns, sections, TRAIL_REGIONS } from "../src/journey.ts";
import { ROSTER } from "../src/roster.ts";

describe("the book's demands", () => {
  test("it keeps a ledger: the item counts what you have bound, names what you met, describes what you have not", () => {
    expect(demandOf(null)).toStartWith("Item 1:");
    const j = newJourney(["hodag", "squonk", "jackalope"])!;
    const fresh = demandOf(j);
    expect(fresh).toStartWith(`Item ${j.party.length + 1}:`);
    expect(fresh).toEndWith("Bring it.");
    // not a region's boss: the ink can't hold one before its lair (the next test)
    const met = ROSTER.find((c) => !j.party.some((m) => m.id === c.id) && !elusive(j, c.id))!;
    j.seen.push(met.id);
    expect(demandOf(j)).toContain(met.name);
  });

  test("it never demands a boss its ink can't hold yet, though you have met it, until you have beaten it at its lair", () => {
    const j = newJourney(["hodag", "squonk", "jackalope"])!;
    j.seen.push("mothman");
    expect(demandOf(j)).not.toContain("Mothman");
    for (let k = 0; k < 12; k++) clearSection(j, 2, k);
    expect(demandOf(j)).toContain("Mothman");
  });

  test("with every beast bound it goes quiet", () => {
    const j = newJourney(["hodag", "squonk", "jackalope"])!;
    j.journal = ROSTER.filter((c) => !j.party.some((m) => m.id === c.id)).map((c) => ({ ...j.party[0]!, id: c.id }));
    expect(demandOf(j)).toBe(`Item ${ROSTER.length + 1}: nothing. Every cryptid is in my pages. For now.`);
  });

  test("under the title's menu it answers the word under the pen: a short line each, and New game reads your journey", () => {
    const j = newJourney(["hodag", "squonk", "jackalope"])!;
    const lines = (["continue", "new", "duel", "versus", "info"] as const).map((w) => menuLineOf(w, j));
    expect(new Set(lines).size).toBe(lines.length);
    for (const l of lines) expect(l.length).toBeLessThanOrEqual(60);
    expect(new Set([menuLineOf("new", null), menuLineOf("new", j), menuLineOf("new", j, true)]).size).toBe(3);
  });

  test("the thumbprint lands on the page, somewhere new each time", () => {
    const at = Array.from({ length: 12 }, (_, n) => thumbAt(n));
    for (const t of at) for (const v of [t.x, t.y]) expect(v).toBeWithin(0, 101);
    expect(new Set(at.map((t) => `${t.x},${t.y}`)).size).toBeGreaterThan(8);
    expect(thumbAt(5)).toEqual(thumbAt(5));
  });
});

describe("the book on a result note", () => {
  const j = newJourney(["hodag", "squonk", "jackalope"])!;
  test.each([
    [{ kind: "bound", item: 4, repeat: false }, "No. 4 in the Compendium.", false],
    [{ kind: "bound", item: 4, repeat: true }, "You already have one of these.", true],
    [{ kind: "won", foe: "keeper" }, "A keeper is not an item. Item 4:", true],
    [{ kind: "won", foe: "wild" }, "You beat it, then you let it go.", true],
    [{ kind: "rival", more: true }, "One down.", false], // nothing was there to bind, so nothing got away
    [{ kind: "rival", more: false }, "They lost. You won.", false],
    [{ kind: "down", next: true, deadly: false }, "This one can't fight.", false],
    [{ kind: "down", next: false, deadly: false }, "No creatures left to fight. Back to the last stone.", false],
    [{ kind: "down", next: false, deadly: false, near: true }, "No creatures left to fight. Try it again.", false],
    [{ kind: "versus" }, "Practice.", false],
  ] satisfies [Outcome, string, boolean][])("%o", (o, start, signed) => {
    const r = reactionOf(o, j);
    expect(r.ask).toStartWith(start);
    expect(r.signed).toBe(signed);
    expect(r.ask.length).toBeLessThan(120);
  });
});

describe("the book on the bestiary deck", () => {
  test("it wants the top card it does not have, by name, and keeps quiet once it has them all", () => {
    expect(deckDemandOf(null)).toEqual({ ask: `Item 1: the ${ROSTER[0]!.name}, top of this deck. Then the rest, in order.`, signed: true });
    const j = newJourney(["hodag", "squonk", "jackalope"])!;
    const top = ROSTER.find((c) => !j.party.some((m) => m.id === c.id))!;
    expect(deckDemandOf(j)).toEqual({ ask: `Item 4: the ${top.name}, top of my deck. Go and find it.`, signed: true });
    j.seen.push(top.id);
    expect(deckDemandOf(j).ask).toEndWith("You have seen it. Bring it.");
    j.journal = ROSTER.filter((c) => !j.party.some((m) => m.id === c.id)).map((c) => ({ ...j.party[0]!, id: c.id }));
    expect(deckDemandOf(j)).toEqual({ ask: "Every card in this deck is mine. Keep them in order.", signed: false });
  });

  test("the Settings card: a different note over a fight than on the title, and it notices the quill turned down", () => {
    const lines = [settingsLineOf({ paused: false, quillMuted: false }), settingsLineOf({ paused: true, quillMuted: false }), settingsLineOf({ paused: true, quillMuted: true })];
    expect(new Set(lines).size).toBe(3);
    expect(lines[2]).toContain("quill");
  });
});

describe("the book in the world's toast after a fight", () => {
  test("it enters a bind and names the next item, and sends you on from a cleared section", () => {
    const j = newJourney(["hodag", "squonk", "jackalope"])!;
    const sec = { kind: "cleared", section: "The Sunk Road", of: 12, mythic: "Jersey Devil" } as const;
    const cases: [Back, string][] = [
      [{ kind: "bound", repeat: false }, `Entered. ${demandOf(j)}`],
      [{ kind: "bound", repeat: true }, `A copy. I keep one of each. ${demandOf(j)}`],
      [{ ...sec, k: 2, beat: false }, "The Sunk Road, written in. The next stone is lit. Walk."],
      [{ ...sec, k: 10, beat: false }, "The Sunk Road, written in. The Jersey Devil is at the arena. Bring it."],
      [{ ...sec, k: 11, beat: true }, "The Sunk Road, written in. The roads are open. The Jersey Devil is not in my pages yet. Go back for it."],
    ];
    for (const [b, ask] of cases) expect(worldLineOf(b, j)).toEqual({ ask, signed: true });
  });
});

describe("the book at the head of each compendium chapter (#4166)", () => {
  const sunk = () => newJourney(["hodag", "squonk", "jackalope"], 1)!;
  test("each chapter's line is about what you did there, and none repeats another", () => {
    const j = sunk();
    const before = (["lineup", "bestiary", "regions"] as const).map((ch) => pageLineOf(ch, j).ask);
    expect(before[0]).toStartWith("The Hodag leads.");
    expect(before[1]).toContain("my own five");
    expect(before[2]).toStartWith("Not one page written.");
    // play a little: the squonk is hurt, a beast is bound in the first section, and that section's page is written
    j.party[1]!.hp = 0.4;
    const pb = TRAIL_REGIONS[0]!, sec = sections(pb)[0]!, wild = ROSTER.find((c) => !owns(j, c.id))!;
    bind(j, wild.id, 4, `${sec.name}, ${pb.name}`, 2);
    clearSection(j, pb.n, 0);
    expect(pageLineOf("lineup", j)).toEqual({ ask: "The Hodag leads. The Squonk is dripping on my page.", signed: false });
    expect(pageLineOf("bestiary", j).ask).toBe(`Last in: the ${wild.name}, ${sec.name}. The ink is dry. Next.`);
    expect(pageLineOf("regions", j).ask).toBe(`${sec.name}, ${pb.name}: the last page you wrote me. Write the next.`);
    // a lost streak takes over the regions page; a downed lead takes over the line-up
    j.talk = { heard: [], said: {}, losses: 3 };
    expect(pageLineOf("regions", j).ask).toStartWith(`3 lost in a row past ${sec.name}.`);
    j.party[0]!.hp = 0;
    expect(pageLineOf("lineup", j).ask).toStartWith("The Hodag leads, flat on its back.");
    for (const ch of ["lineup", "bestiary", "regions", "factions"] as const) expect(pageLineOf(ch, j).ask.length).toBeLessThan(95);
  });
});
