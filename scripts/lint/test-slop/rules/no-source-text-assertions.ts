import { defineRule } from "@oxlint/plugins";
import type { ESTree } from "@oxlint/plugins";

import { innermost, matcherCall, testCallback, type Range } from "../shared/calls.ts";

const SOURCE = /\.(?:ts|tsx|js)$/;

/** Does this path argument end in a source extension? A string, a template, or `join(a, "b.ts")`. */
function sourcePath(arg: ESTree.Node | undefined): boolean {
  if (!arg) return false;
  if (arg.type === "Literal") return typeof arg.value === "string" && SOURCE.test(arg.value);
  if (arg.type === "TemplateLiteral") return SOURCE.test(arg.quasis[arg.quasis.length - 1]?.value.cooked ?? "");
  if (arg.type === "CallExpression") return sourcePath(arg.arguments[arg.arguments.length - 1]);
  return false;
}

const READERS = new Set(["readFileSync", "readFile"]);

/** `readFileSync("x.ts")`, `fs.promises.readFile(...)`, or `Bun.file("x.ts").text()`. */
function readsSource(call: ESTree.CallExpression): boolean {
  const c = call.callee;
  const name = c.type === "Identifier" ? c.name : c.type === "MemberExpression" && c.property.type === "Identifier" ? c.property.name : "";
  if (READERS.has(name)) return sourcePath(call.arguments[0]);
  if (c.type === "MemberExpression" && c.property.type === "Identifier" && c.property.name === "text") {
    const o = c.object;
    return o.type === "CallExpression" && o.callee.type === "MemberExpression"
      && o.callee.object.type === "Identifier" && o.callee.object.name === "Bun"
      && o.callee.property.type === "Identifier" && o.callee.property.name === "file" && sourcePath(o.arguments[0]);
  }
  return false;
}

/** Checking that source says something tests the text, so it breaks on a rename and passes on a bug. */
export const noSourceTextAssertionsRule = defineRule({
  meta: {
    type: "problem",
    docs: { description: "Disallow tests that read a .ts/.tsx/.js source file and assert on its text." },
    messages: {
      sourceText: "This test reads a source file and asserts on its text. Import the code and assert on what it does: call the function, or drive the running app.",
    },
  },
  createOnce(context) {
    let reads: ESTree.CallExpression[] = [];
    let tests: Range[] = [];
    let expects: Range[] = [];
    return {
      Program() { reads = []; tests = []; expects = []; },
      CallExpression(node) {
        const t = testCallback(node);
        if (t) tests.push(t);
        if (readsSource(node)) reads.push(node);
        if (matcherCall(node)) expects.push(node.range);
      },
      "Program:exit"() {
        for (const read of reads) {
          const home = innermost(read.range, tests);
          // A read inside a test is checked against that test's expects; one outside (a top-level or beforeAll read) against the file's.
          const asserted = expects.some((e) => (home ? innermost(e, tests) === home : true));
          if (asserted) context.report({ node: read, messageId: "sourceText" });
        }
      },
    };
  },
});
