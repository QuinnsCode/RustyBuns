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

/** `import.meta.dir`, `import.meta.dirname` or `__dirname`: a path from the test file, so into the repo. */
const fromTestFile = (n: ESTree.Node): boolean =>
  (n.type === "Identifier" && n.name === "__dirname")
  || (n.type === "MemberExpression" && n.object.type === "MetaProperty" && n.property.type === "Identifier" && (n.property.name === "dir" || n.property.name === "dirname"));

/** Where the path starts: a literal, or the first expression of a template or of `join(a, ...)`. */
function base(arg: ESTree.Node): ESTree.Node | null {
  if (arg.type === "TemplateLiteral") return arg.quasis[0]?.value.cooked || !arg.expressions[0] ? null : base(arg.expressions[0]);
  if (arg.type === "CallExpression") return arg.arguments[0] ? base(arg.arguments[0]) : null;
  return arg;
}

/** The literal parts of a path. */
function parts(arg: ESTree.Node): string[] {
  if (arg.type === "Literal") return typeof arg.value === "string" ? [arg.value] : [];
  if (arg.type === "TemplateLiteral") return arg.quasis.map((q) => q.value.cooked ?? "");
  if (arg.type === "CallExpression") return arg.arguments.flatMap((a) => parts(a));
  return [];
}

/** The repo's own source: a relative literal or a path from the test file, and not built output. A file in a scratch dir the test made is not. */
function repoSource(arg: ESTree.Node | undefined): boolean {
  if (!arg || !sourcePath(arg)) return false;
  const start = base(arg);
  if (start && start.type !== "Literal" && !fromTestFile(start)) return false;
  return !parts(arg).some((p) => /(?:^|\/)(?:dist|public|build)\//.test(p));
}

const READERS = new Set(["readFileSync", "readFile"]);

/** `readFileSync("x.ts")`, `fs.promises.readFile(...)`, or `Bun.file("x.ts").text()`. */
function readsSource(call: ESTree.CallExpression): boolean {
  const c = call.callee;
  const name = c.type === "Identifier" ? c.name : c.type === "MemberExpression" && c.property.type === "Identifier" ? c.property.name : "";
  if (READERS.has(name)) return repoSource(call.arguments[0]);
  if (c.type === "MemberExpression" && c.property.type === "Identifier" && c.property.name === "text") {
    const o = c.object;
    return o.type === "CallExpression" && o.callee.type === "MemberExpression"
      && o.callee.object.type === "Identifier" && o.callee.object.name === "Bun"
      && o.callee.property.type === "Identifier" && o.callee.property.name === "file" && repoSource(o.arguments[0]);
  }
  return false;
}

/** The source is handed to the code under test (`remake(readFileSync("x.tsx"))`): what comes back is behaviour, not the text. */
function handedOn(read: ESTree.CallExpression): boolean {
  let at: ESTree.Node = read;
  // through `await`, `.split("\n")`, `.trim()` and the like: still the text
  for (let p = at.parent; p; at = p, p = p.parent) {
    if (p.type === "AwaitExpression" || (p.type === "MemberExpression" && p.object === at) || (p.type === "CallExpression" && p.callee === at)) continue;
    return p.type === "CallExpression" && p.arguments.some((a) => a === at) && !(p.callee.type === "Identifier" && p.callee.name === "expect");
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
        if (readsSource(node) && !handedOn(node)) reads.push(node);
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
