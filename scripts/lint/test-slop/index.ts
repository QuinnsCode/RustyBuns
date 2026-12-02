// Three rules that flag a test proving nothing: it reads source text, only checks that a value exists, or
// pins an imported constant to its own value. Written for this repo from the rule descriptions in #6813.
// Same shape as ../anti-slop; .oxlintrc.json turns them on in test files only.
import { eslintCompatPlugin } from "@oxlint/plugins";

import { noConstantPinRule } from "./rules/no-constant-pin.ts";
import { noSourceTextAssertionsRule } from "./rules/no-source-text-assertions.ts";
import { noWeakOnlyAssertionsRule } from "./rules/no-weak-only-assertions.ts";

export default eslintCompatPlugin({
  meta: { name: "test-slop" },
  rules: {
    "no-constant-pin": noConstantPinRule,
    "no-source-text-assertions": noSourceTextAssertionsRule,
    "no-weak-only-assertions": noWeakOnlyAssertionsRule,
  },
});
