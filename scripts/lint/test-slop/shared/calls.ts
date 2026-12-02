import type { ESTree } from "@oxlint/plugins";

type Node = ESTree.Node;
type Call = ESTree.CallExpression;

export type Range = readonly [number, number];

/** `it(...)`, `test(...)`, `it.only(...)`, `test.skip(...)`: a test with a function callback, as its callback's range. */
export function testCallback(call: Call): Range | null {
  const c = call.callee;
  const name = c.type === "Identifier" ? c.name
    : c.type === "MemberExpression" && c.object.type === "Identifier" && c.property.type === "Identifier" ? c.object.name
    : "";
  if (name !== "it" && name !== "test") return null;
  const fn = call.arguments.find((a) => a.type === "ArrowFunctionExpression" || a.type === "FunctionExpression");
  return fn ? fn.range : null;
}

/** `expect(x).not.toBe(y)`: the matcher name, whether `.not` came before it, and the `expect` argument. */
export function matcherCall(call: Call): { matcher: string; negated: boolean; subject: Node | null } | null {
  const c = call.callee;
  if (c.type !== "MemberExpression" || c.property.type !== "Identifier") return null;
  let negated = false;
  let obj: Node = c.object;
  while (obj.type === "MemberExpression" && obj.property.type === "Identifier") {
    if (obj.property.name === "not") negated = !negated;
    obj = obj.object;
  }
  if (obj.type !== "CallExpression" || obj.callee.type !== "Identifier" || obj.callee.name !== "expect") return null;
  const first = obj.arguments[0];
  return { matcher: c.property.name, negated, subject: first ?? null };
}

export const inside = (inner: Range, outer: Range): boolean => inner[0] >= outer[0] && inner[1] <= outer[1];

/** The smallest range in `ranges` holding `at`, or null. */
export function innermost(at: Range, ranges: readonly Range[]): Range | null {
  let best: Range | null = null;
  for (const r of ranges) if (inside(at, r) && (!best || r[1] - r[0] < best[1] - best[0])) best = r;
  return best;
}
