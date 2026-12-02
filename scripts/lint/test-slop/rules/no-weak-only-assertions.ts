import { defineRule } from "@oxlint/plugins";

import { innermost, matcherCall, testCallback, type Range } from "../shared/calls.ts";

const weak = (matcher: string, negated: boolean): boolean =>
  negated ? matcher === "toThrow" || matcher === "toBeNull" || matcher === "toBeUndefined"
    : matcher === "toBeDefined" || matcher === "toBeTruthy";

/** A test that only checks "something came back" proves nothing about what. */
export const noWeakOnlyAssertionsRule = defineRule({
  meta: {
    type: "problem",
    docs: { description: "Disallow tests whose only assertions are toBeDefined, toBeTruthy, not.toThrow, not.toBeNull or not.toBeUndefined." },
    messages: {
      weak: "This test only checks that a value exists or nothing throws. Assert the value itself: `expect(result).toEqual({ ... })` or `.toBe(...)`.",
    },
  },
  createOnce(context) {
    let tests: { range: Range; node: import("@oxlint/plugins").ESTree.Node }[] = [];
    let asserts: { at: Range; weak: boolean }[] = [];
    return {
      Program() { tests = []; asserts = []; },
      CallExpression(node) {
        const range = testCallback(node);
        if (range) tests.push({ range, node });
        const m = matcherCall(node);
        if (m) asserts.push({ at: node.range, weak: weak(m.matcher, m.negated) });
      },
      "Program:exit"() {
        const ranges = tests.map((t) => t.range);
        for (const t of tests) {
          const mine = asserts.filter((a) => innermost(a.at, ranges) === t.range);
          if (mine.length > 0 && mine.every((a) => a.weak)) context.report({ node: t.node, messageId: "weak" });
        }
      },
    };
  },
});
