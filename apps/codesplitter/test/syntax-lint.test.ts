import { describe, expect, test } from "bun:test";
import { apply, empty, fromText, merge, text, type Doc } from "../src/lines.ts";
import { lintedMerge } from "../src/lint.ts";
import { diffToOps } from "../src/sync.ts";

/** Main and the branch each edit `content` as an agent would, as plain text diffed to line ops. */
function sides(content: string, onMain: string, onBranch: string) {
  const main = empty();
  apply(main, fromText(content), "me");
  const base = structuredClone(main), branch = structuredClone(main);
  apply(main, diffToOps(main.lines, onMain.split("\n")), "ana");
  apply(branch, diffToOps(branch.lines, onBranch.split("\n")), "bot");
  return { base, main, branch };
}

/** What lands on main: the merged text, or null when something was left for a person. */
function lands(path: string, s: { base: Doc; main: Doc; branch: Doc }) {
  const m = lintedMerge(s.base, s.branch, s.main, {}, "bot", path, "ryan");
  if (m.conflicts.length) return { conflicts: m.conflicts, text: null };
  const out = structuredClone(s.main);
  apply(out, m.ops, m.by, 0, out.rev);
  return { conflicts: [], text: text(out) };
}

const L = (...lines: string[]) => lines.join("\n");

describe("a Rust or Python merge that settles every line but no longer parses is left for a person (#2446)", () => {
  test("Rust: main rounds the total, the branch clamps the rate; their blend leaves a bracket open", () => {
    const fn = (expr: string) => L("pub fn total(items: &[Item], rate: f64) -> f64 {", `    let total = ${expr};`, "    total", "}");
    const s = sides(fn("sum(items, rate)"), fn("round(sum(items, rate))"), fn("sum(items, clamp(rate))"));
    // Without the check the blend would land as one line neither side wrote.
    expect(merge(s.base, s.branch, s.main, {}, "bot", "src/lib.rs", "ryan").conflicts).toEqual([]);
    const got = lands("src/lib.rs", s);
    expect(got.text).toBeNull();
    expect(got.conflicts).toMatchObject([{ main: "    let total = round(sum(items, rate));", branch: "    let total = sum(items, clamp(rate));" }]);
  });

  test("Python: each side deletes a different line of one block, and the block is left empty", () => {
    const base = L("def run(x):", "    if x:", "        a()", "", "        b()", "    done()");
    const s = sides(base, L("def run(x):", "    if x:", "", "        b()", "    done()"), L("def run(x):", "    if x:", "        a()", "", "    done()"));
    const got = lands("app.py", s);
    expect(got.text).toBeNull();
    expect(got.conflicts).toEqual([{ line: "lint:syntax:expected-indent", base: "", main: null, branch: null, lint: "the block opened on line 2 has nothing in it (line 2)" }]);
  });

  test("a clean merge of each still lands as it did", () => {
    const rs = L("fn run() {", "    one();", "}", "", "fn two() {", "    two();", "}");
    const r = lands("src/lib.rs", sides(rs, rs.replace("one();", "one(\"{\");"), rs.replace("two();\n}", "two('}');\n    let s = r#\")\"#;\n}")));
    expect(r.conflicts).toEqual([]);
    expect(r.text).toBe(L("fn run() {", "    one(\"{\");", "}", "", "fn two() {", "    two('}');", "    let s = r#\")\"#;", "}"));

    const py = L("def run(x):", "    if x:", "        a()", "", "    done()");
    const p = lands("app.py", sides(py, py.replace("a()", "a('(')"), py.replace("    done()", "    done(\n        x,\n    )  # [")));
    expect(p.conflicts).toEqual([]);
    expect(p.text).toBe(L("def run(x):", "    if x:", "        a('(')", "", "    done(", "        x,", "    )  # ["));
  });
});
