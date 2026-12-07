// Learn's lesson heads (src/learn/heads.ts, #7441) come from the bodies, never a second list kept by hand: a body with no
// head, a head with no body, or a head that says what its body no longer does fails here. The fix is always
// `bun scripts/learn-heads.ts` in apps/fm-daw.
import { expect, test } from "bun:test";
import { heads } from "../scripts/learn-heads.ts";
import { CONCEPT_HEADS, EXPLORE_HEADS } from "../src/learn/heads.ts";

const said = (list: readonly { body: unknown }[]) => list.map(({ body: _, ...head }) => head);

test("every lesson body has its head, in its order, saying what the body says (else run scripts/learn-heads.ts)", async () => {
  const want = await heads();
  expect({ concept: said(CONCEPT_HEADS), explore: said(EXPLORE_HEADS) })
    .toEqual({ concept: want.concept.map(({ file: _, ...h }) => h), explore: want.explore.map(({ file: _, ...h }) => h) });
});

test("each head's body loads that same lesson", async () => {
  const got = await Promise.all([...CONCEPT_HEADS, ...EXPLORE_HEADS].map(async (h) => [h.id, (await h.body()).id]));
  expect(got.filter(([head, body]) => head !== body)).toEqual([]);
});
