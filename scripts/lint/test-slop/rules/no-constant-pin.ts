import { defineRule } from "@oxlint/plugins";

import { matcherCall } from "../shared/calls.ts";

/** `expect(LIMIT).toBe(5)` with LIMIT imported: the test fails only when someone edits the constant, never when the code is wrong. */
export const noConstantPinRule = defineRule({
  meta: {
    type: "problem",
    docs: { description: "Disallow expect(importedConstant).toBe(literal)." },
    messages: {
      pin: "This pins an imported constant to its own value. Call the code that uses it and assert on what that does, e.g. `expect(clamp(99)).toBe(LIMIT)`.",
    },
  },
  createOnce(context) {
    let imported = new Set<string>();
    return {
      Program() { imported = new Set(); },
      ImportDeclaration(node) {
        if (node.importKind === "type") return;
        for (const s of node.specifiers) imported.add(s.local.name);
      },
      CallExpression(node) {
        const m = matcherCall(node);
        if (!m || m.matcher !== "toBe" || m.negated || m.subject?.type !== "Identifier" || !imported.has(m.subject.name)) return;
        const arg = node.arguments[0];
        const literal = arg?.type === "Literal"
          || (arg?.type === "UnaryExpression" && arg.argument.type === "Literal")
          || (arg?.type === "TemplateLiteral" && arg.expressions.length === 0);
        if (literal) context.report({ node, messageId: "pin" });
      },
    };
  },
});
