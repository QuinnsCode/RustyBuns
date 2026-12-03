// Does a merged Rust or Python file still parse? (#2446) A merge can settle every line and leave a bracket open
// (`round(sum(items, clamp(rate));`, each side's wrap blended into one line) or a Python block with no body (each
// side deleted a different line of it). This is a tokenizer, not a parser: strings, comments, raw strings, char
// literals and lifetimes are read so that what is inside them doesn't count. Then brackets must pair, and in Python the
// indentation must open and close blocks the way the grammar wants. Pure and deterministic, so it runs in the Worker
// on every merge; `cargo check` and Python's own parser come later, only with test merges on (`syntaxCheck` in deps.ts).
//
// Only a problem neither side had counts (`newProblems` in lint.ts), so a construct this misreads on both sides is never
// reported. Keys hold no line number for the same reason: the line moves between versions, the problem doesn't.

import type { Problem } from "./lint.ts";

const PAIR: Record<string, string> = { ")": "(", "]": "[", "}": "{" };
const IDENT = /[\p{L}\p{N}_]/u;

/** Brackets opened, with the line each opened on; the first that doesn't pair is the problem. */
class Brackets {
  open: { ch: string; line: number }[] = [];
  push(ch: string, line: number) { this.open.push({ ch, line }); }
  close(ch: string, line: number): Problem | null {
    const top = this.open.pop();
    if (!top) return { key: `syntax:unexpected:${ch}`, message: `\`${ch}\` closes nothing`, line };
    if (top.ch !== PAIR[ch]) return { key: `syntax:mismatched:${top.ch}${ch}`, message: `\`${ch}\` closes the \`${top.ch}\` opened on line ${top.line}`, line };
    return null;
  }
  unclosed(): Problem | null {
    const top = this.open.at(-1);
    return top ? { key: `syntax:unclosed:${top.ch}`, message: `\`${top.ch}\` is never closed`, line: top.line } : null;
  }
}

/** The end of a quoted string starting at `i` (just past its opening quote), or -1; `\` skips the next character. */
function endOfString(src: string, i: number, quote: string, multiline: boolean): number {
  for (; i < src.length; i++) {
    const c = src[i];
    if (c === "\\") { i++; continue; }
    if (src.startsWith(quote, i)) return i + quote.length;
    if (c === "\n" && !multiline) return -1;
  }
  return -1;
}

const lineAt = (src: string, i: number) => { let n = 1; for (let k = 0; k < i && k < src.length; k++) if (src[k] === "\n") n++; return n; };
const unterminated = (src: string, i: number, what: string): Problem => ({ key: `syntax:unterminated:${what}`, message: `a ${what} is never closed`, line: lineAt(src, i) });

/** What stops a Rust file parsing, as far as tokens and brackets can tell: at most one problem, the first. */
export function rustProblems(src: string): Problem[] {
  const b = new Brackets();
  let line = 1;
  for (let i = 0; i < src.length;) {
    const c = src[i]!;
    if (c === "\n") { line++; i++; continue; }
    if (src.startsWith("//", i)) { const n = src.indexOf("\n", i); i = n < 0 ? src.length : n; continue; }
    if (src.startsWith("/*", i)) {
      let depth = 0, k = i;
      for (; k < src.length; k++) {
        if (src.startsWith("/*", k)) { depth++; k++; } else if (src.startsWith("*/", k)) { depth--; k++; if (!depth) break; }
      }
      if (depth) return [unterminated(src, i, "comment")];
      line += src.slice(i, k + 1).split("\n").length - 1; i = k + 1; continue;
    }
    if (IDENT.test(c)) {
      // A raw string (`r"..."`, `br#"..."#`, `cr##"..."##`): no escapes, it ends at a quote with as many `#`s.
      const raw = /^(?:[bc]?r)(#*)"/.exec(src.slice(i, i + 260));
      if (raw && (i === 0 || !IDENT.test(src[i - 1]!))) {
        const close = `"${raw[1]}`, end = src.indexOf(close, i + raw[0].length);
        if (end < 0) return [unterminated(src, i, "string")];
        line += src.slice(i, end).split("\n").length - 1; i = end + close.length; continue;
      }
      while (i < src.length && IDENT.test(src[i]!)) i++;
      if (src[i] === "#" && src.slice(i - 1, i) === "r" && IDENT.test(src[i + 1] ?? "")) i++; // r#type, a raw identifier
      continue;
    }
    if (c === '"') {
      const end = endOfString(src, i + 1, '"', true);
      if (end < 0) return [unterminated(src, i, "string")];
      line += src.slice(i, end).split("\n").length - 1; i = end; continue;
    }
    if (c === "'") {
      // A char literal ('a', '\n', '\u{1F600}') or a lifetime or label ('a, 'static, 'outer:).
      if (src[i + 1] === "\\") {
        const end = src.indexOf("'", i + 3);
        if (end < 0 || end - i > 12) return [unterminated(src, i, "character")];
        i = end + 1; continue;
      }
      const ch = String.fromCodePoint(src.codePointAt(i + 1) ?? 32);
      if (src[i + 1 + ch.length] === "'") { i += 2 + ch.length; continue; }
      i++; continue;
    }
    if (c === "(" || c === "[" || c === "{") b.push(c, line);
    else if (c === ")" || c === "]" || c === "}") { const p = b.close(c, line); if (p) return [p]; }
    i++;
  }
  const p = b.unclosed();
  return p ? [p] : [];
}

const PREFIX = /^[rRuUbBfFtT]{1,2}$/;

/**
 * What stops a Python file parsing, as far as tokens, brackets and indentation can tell: at most one problem, the
 * first. A line that ends in `:` outside brackets opens a block, so the next line must sit deeper; a line deeper than
 * the one before it needs that `:`; a line that comes back out must land on a level some outer line used.
 */
export function pythonProblems(src: string): Problem[] {
  const b = new Brackets(), levels = [0];
  let line = 1, i = 0, last = "", opener = 0, bol = true;
  const at = (kind: string, message: string, l = line): Problem[] => [{ key: `syntax:${kind}`, message, line: l }];
  while (i < src.length) {
    // The start of a physical line, outside brackets and not after a `\`: a new statement, so its indentation counts.
    if (bol && !b.open.length) {
      let col = 0, k = i;
      for (; k < src.length; k++) {
        const c = src[k];
        if (c === " ") col++; else if (c === "\t") col = (Math.floor(col / 8) + 1) * 8; else if (c === "\f") col = 0; else break;
      }
      const next = src[k];
      if (next !== undefined && next !== "\n" && next !== "\r" && next !== "#") {
        const top = levels.at(-1)!;
        if (opener) {
          if (col <= top) return at("expected-indent", `the block opened on line ${opener} has nothing in it`, opener);
          levels.push(col); opener = 0;
        } else if (col > top) return at("unexpected-indent", "this line is indented more than the block it is in");
        else if (col < top) {
          while (levels.length > 1 && levels.at(-1)! > col) levels.pop();
          if (levels.at(-1) !== col) return at("dedent", "this line's indentation matches no block around it");
        }
      }
      i = k;
      if (i >= src.length) break;
    }
    bol = false;
    const c = src[i]!;
    if (c === "\n") {
      if (!b.open.length && last === ":") opener = line;
      if (!b.open.length) last = "";
      line++; i++; bol = true; continue;
    }
    if (c === " " || c === "\t" || c === "\r" || c === "\f") { i++; continue; }
    if (c === "#") { const n = src.indexOf("\n", i); i = n < 0 ? src.length : n; continue; }
    if (c === "\\" && (src[i + 1] === "\n" || src.startsWith("\r\n", i + 1))) {
      i = src.indexOf("\n", i) + 1; line++; continue;
    }
    if (IDENT.test(c)) {
      let k = i;
      while (k < src.length && IDENT.test(src[k]!)) k++;
      // A string prefix (r, b, f, rb, ...) right before its quote belongs to the string.
      if (!((src[k] === '"' || src[k] === "'") && PREFIX.test(src.slice(i, k)))) { last = "w"; i = k; continue; }
      i = k;
    }
    const q = src[i];
    if (q === '"' || q === "'") {
      const triple = src.startsWith(q.repeat(3), i), quote = triple ? q.repeat(3) : q;
      const end = endOfString(src, i + quote.length, quote, triple);
      if (end < 0) return [unterminated(src, i, "string")];
      line += src.slice(i, end).split("\n").length - 1; i = end; last = "s"; continue;
    }
    if (c === "(" || c === "[" || c === "{") b.push(c, line);
    else if (c === ")" || c === "]" || c === "}") { const p = b.close(c, line); if (p) return [p]; }
    last = c; i++;
  }
  const p = b.unclosed();
  if (p) return [p];
  if (last === ":" || opener) return at("expected-indent", `the block opened on line ${opener || line} has nothing in it`, opener || line);
  return [];
}
