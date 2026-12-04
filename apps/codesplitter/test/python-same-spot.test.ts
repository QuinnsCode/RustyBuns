import { describe, expect, test } from "bun:test";
import { apply, empty, fromText, merge, text, type Doc } from "../src/lines.ts";
import { diffToOps } from "../src/sync.ts";

// Cut down from the Python files Mervin settled clean and wrong in the numpy head to head (#7151).

function sides(content: string, onMain: string, onBranch: string) {
  const main = empty();
  apply(main, fromText(content), "me");
  const base = structuredClone(main), branch = structuredClone(main);
  apply(main, diffToOps(main.lines, onMain.split("\n")), "ana");
  apply(branch, diffToOps(branch.lines, onBranch.split("\n")), "bot");
  return { base, main, branch };
}

/** The merged text, or null when a card was left for a person. */
function lands(path: string, s: { base: Doc; main: Doc; branch: Doc }) {
  const m = merge(s.base, s.branch, s.main, {}, "bot", path, "ryan");
  if (m.conflicts.length) return null;
  const out = structuredClone(s.main);
  apply(out, m.ops, m.by, 0, out.rev);
  return text(out);
}

const L = (...lines: string[]) => lines.join("\n");

describe("Python: both sides add different lines at one spot", () => {
  const fn = (...body: string[]) => L("def wrap(f):", "    api = make(f)", ...body, "    return api");

  test("two statements added in one function body are a card: their order is the program", () => {
    const s = sides(fn(), fn("    api.wrapped = f"), fn("    if module:", "        api.module = module"));
    expect(lands("wrap.py", s)).toBeNull();
    // The same in Rust still lands in order, main's first: braces, not indentation, say where a line belongs.
    const rs = (...body: string[]) => L("fn wrap() {", "    let api = make();", ...body, "    api", "}");
    expect(lands("wrap.rs", sides(rs(), rs("    api.wrapped();"), rs("    api.module();")))).toContain("api.wrapped();\n    api.module();");
  });

  test("a decorator one side added over the next function is a card when the other side added a function above it", () => {
    const file = (...top: string[]) => L("import pytest", "", ...top, "def test_old():", "    assert True");
    const s = sides(file(), file("@pytest.mark.slow"), file("def test_new():", "    assert 1", "", ""));
    expect(lands("test_x.py", s)).toBeNull();
  });

  test("an item without its comma, added to one import list beside the other side's items, is a card", () => {
    const imp = (...names: string[]) => L("from numpy import (", "    a,", ...names, ")");
    expect(lands("m.pyi", sides(imp(), imp("    b"), imp("    c,", "    d,")))).toBeNull();
    expect(lands("m.pyi", sides(imp(), imp("    b,"), imp("    c,", "    d,")))).toBe(imp("    b,", "    c,", "    d,"));
  });

  test("two whole new functions side by side still both land, main's first", () => {
    const cls = (...added: string[]) => L("class TestRegression:", "    def test_one(self):", "        pass", "", ...added, "    def test_last(self):", "        pass");
    const s = sides(cls(), cls("    def test_main(self):", "        assert 1", ""), cls("    def test_branch(self):", "        assert 2", ""));
    expect(lands("test_r.py", s)).toBe(cls("    def test_main(self):", "        assert 1", "", "    def test_branch(self):", "        assert 2", ""));
  });
});

test("a file one side rewrote whole while the other side edited it is one card for the whole file", () => {
  const old = Array.from({ length: 24 }, (_, i) => `OPTION_${i} = ${i}`);
  const rewritten = L("#!/usr/bin/env python", "", "def configuration():", "    return Configuration('distutils')", ...old.slice(0, 2));
  const edited = L("#!/usr/bin/env python", ...old.slice(0, 10), "import os", "if os.path.exists('MANIFEST'): os.remove('MANIFEST')", ...old.slice(10));
  const s = sides(L(...old), rewritten, edited);
  const m = merge(s.base, s.branch, s.main, {}, "bot", "setup.py", "ryan");
  expect(m.conflicts).toMatchObject([{ line: "file", whole: true }]);
  expect(merge(s.base, s.branch, s.main, { file: "main" }, "bot", "setup.py", "ryan").conflicts).toEqual([]);
});
