// Every line a person reads, found where it is written: the strings in `content/*.json` and the ones still inside
// `src/*.ts` and `index.html`. TypeScript's own parser reads both, so a line is edited in place: its few characters
// change and nothing else in the file does. A hole the game fills (`${foe.name}`) shows as `{foe.name}` and has to
// stay; a string that holds HTML shows only the words between its tags.
import ts from "typescript";

export interface Line {
  /** Where it is in the file: `finish`, `cities/1/people/doctor/day`. Array entries go by their `id` or `n`. */
  path: string;
  text: string;
  /** The characters it takes up in the file. */
  start: number;
  end: number;
  /** The holes as the box shows them, and what the file says there. */
  holes: Hole[];
  quote: Quote;
  /** Fills a gap in the line before it ("a drop" in "They hand you {ink} of ink"). */
  inside?: boolean;
}
interface Hole { show: string; raw: string }
type Quote = '"' | "'" | "`" | "html";
type Atom = { at: number; end: number; text: string; hole?: Hole };

/** JSON keys that hold something other than words: where a picture came from, whose it is, a book it was read in. */
const KEYS = new Set(["file", "page", "license", "artist", "sources", "at", "cue", "needs", "status"]);
/** Calls whose strings are for the browser or a developer. */
const CALLS = /^(?:.*\.)?(?:\$|\$\$|querySelector(?:All)?|closest|matches|addEventListener|removeEventListener|createElement(?:NS)?|getElementById|getItem|setItem|removeItem|log|warn|error|info|debug|toggle|add|remove|contains|has|get|startsWith|endsWith|includes|indexOf|split|shape|field|must|call|getAttribute|setProperty|getPropertyValue)$/;
const CODE = /\b(?:void main|varying|uniform|vec[234]\(|gl_|smoothstep|feTurbulence)\b|\b(?:px|vec[234]) ?[,)*;]|px$|^translate|data:image|\d(?:px|vh|ms|deg)\b|[{;]\s*[\w-]+\s*:\s*[^ ]+;|^[.#][\w-]+[ >.[]|^\w+=["']/;

const name = (n: ts.Node | undefined): string | undefined =>
  n && (ts.isIdentifier(n) || ts.isStringLiteralLike(n) || ts.isNumericLiteral(n)) ? n.text : undefined;

/** An array entry's own name: its `id` or `n`, else its place. */
function entry(list: ts.ArrayLiteralExpression, e: ts.Node): string {
  const i = list.elements.indexOf(e as ts.Expression);
  if (ts.isObjectLiteralExpression(e)) for (const key of ["id", "n"]) for (const p of e.properties)
    if (ts.isPropertyAssignment(p) && name(p.name) === key) { const v = name(p.initializer); if (v && !list.elements.some((o, k) => k < i && ts.isObjectLiteralExpression(o) && o.properties.some((q) => ts.isPropertyAssignment(q) && name(q.name) === key && name(q.initializer) === v))) return v; }
  return String(i);
}

/** False for a string no player reads: a key, a thrown error, a selector, an agent's `mm_` tool, a compared value. */
function shown(n: ts.Node): boolean {
  let of: ts.Node = n;
  for (let p = n.parent; p; of = p, p = p.parent) {
    if (ts.isImportDeclaration(p) || ts.isExportDeclaration(p) || ts.isTypeNode(p) || ts.isThrowStatement(p) || ts.isCaseClause(p) && p.expression === of) return false;
    if (ts.isNewExpression(p) && /Error|Response|Request/.test(p.expression.getText())) return false;
    if (ts.isPropertyAssignment(p) && (p.name === of || KEYS.has(name(p.name) ?? ""))) return false;
    if (/^(?:className|cssText|font|filter|transform)$/.test(ts.isPropertyAssignment(p) ? name(p.name) ?? "" : ts.isBinaryExpression(p) && ts.isPropertyAccessExpression(p.left) ? p.left.name.text : "")) return false;
    if (ts.isElementAccessExpression(p) && p.argumentExpression === of) return false;
    if (of === n && ts.isBinaryExpression(p) && [ts.SyntaxKind.EqualsEqualsEqualsToken, ts.SyntaxKind.ExclamationEqualsEqualsToken, ts.SyntaxKind.InKeyword].includes(p.operatorToken.kind)) return false;
    if (ts.isCallExpression(p) && p.expression !== of && of === n && CALLS.test(p.expression.getText())) return false;
    if (ts.isObjectLiteralExpression(p) && p.properties.some((q) => ts.isPropertyAssignment(q) && name(q.name) === "name" && (name(q.initializer) ?? "").startsWith("mm_"))) return false;
  }
  return true;
}

function pathOf(n: ts.Node, sf: ts.SourceFile): string {
  const out: string[] = [];
  for (let c = n, p = n.parent; p && c !== sf; c = p, p = p.parent) {
    if (ts.isPropertyAssignment(p)) out.push(name(p.name) ?? "?");
    else if (ts.isArrayLiteralExpression(p)) out.push(entry(p, c));
    else if (ts.isIfStatement(p) && p.thenStatement === c) { const take = /^take === "(\w)"$/.exec(p.expression.getText(sf)); if (take) out.push(`take-${take[1]}`); }
    else if (ts.isVariableDeclaration(p) && p.parent.parent.parent === sf || ts.isFunctionDeclaration(p) || ts.isClassDeclaration(p) || ts.isMethodDeclaration(p)) out.push(name(p.name) ?? "?");
  }
  return out.reverse().join("/");
}

const ESC: Record<string, string> = { n: "\n", t: "\t", r: "\r", b: "\b", f: "\f", v: "\v", "0": "\0" };
/** The characters of `src` from..to as the reader sees them, each with the place it came from. */
function atoms(src: string, from: number, to: number, html = false): Atom[] {
  const out: Atom[] = [];
  const re = html ? /[^]/g : /\\u\{([0-9a-fA-F]+)\}|\\u([0-9a-fA-F]{4})|\\x([0-9a-fA-F]{2})|\\\r?\n|\\([^])|[^]/g;
  for (const m of src.slice(from, to).matchAll(re)) {
    const code = m[1] ?? m[2] ?? m[3];
    const text = html || m[0][0] !== "\\" ? m[0] : code ? String.fromCodePoint(parseInt(code, 16)) : m[4] ? ESC[m[4]] ?? m[4] : "";
    out.push({ at: from + m.index, end: from + m.index + m[0].length, text });
  }
  return out;
}

const holeName = (expr: string, taken: Hole[]) => {
  // a short name for a long sum: the `.name` it reads, else the first thing it looks at that is not a call
  const seen = [...expr.replace(/(["'`])(?:(?!\1)[^])*\1/g, "").matchAll(/[A-Za-z_]\w*(?:\??\.[A-Za-z_]\w*)*(?![\w(.?]*\()/g)].map((m) => m[0].replace(/\?/g, ""));
  const plain = /^[\w.$]+$/.test(expr) ? expr : /\?\.name\b|\]\.name\b/.test(expr) ? "name" : seen.find((v) => v.endsWith(".name")) ?? seen[0] ?? /["'](\w[\w -]*)["']/.exec(expr)?.[1] ?? /^\w+/.exec(expr)?.[0] ?? "…"; // `cap("jump")` is {jump}
  let show = `{${plain}}`;
  for (let i = 2; taken.some((h) => h.show === show); i++) show = `{${plain} ${i}}`;
  return show;
};

const words = (t: string) => t.replace(/\{[^{}]*\}/g, " ").trim();
const reads = (t: string, json: boolean) => {
  const w = words(t);
  if (!/[A-Za-z]{2}/.test(w) || CODE.test(w)) return false;
  return json ? !/^[a-z0-9:._#/+-]+$/.test(w) : /[A-Za-z,.!?] +[A-Za-z&{]/.test(w) || /^[A-Z][a-z'-]+[a-z][.!?:…]*$/.test(w);
};

/** The words between a string's tags, and the ones a pointer brings up (`title="..."`). */
function runs(all: Atom[], push: (run: Atom[]) => void) {
  let run: Atom[] = [], tag = "", inTag: Atom[] = [];
  const first = all.findIndex((a) => a.text === "<" || a.text === ">");
  // a string that opens halfway through a tag another one began: skip to the tag's end
  let i = first >= 0 && all[first]!.text === ">" && /["'\w]$/.test(all[first - 1]?.text ?? "") ? first + 1 : 0;
  for (; i < all.length; i++) {
    const a = all[i]!;
    if (tag) {
      inTag.push(a); tag += a.hole ? "\0" : a.text;
      if (a.text !== ">" || a.hole) continue;
      const m = /\s(?:title|placeholder|data-hint)="([^"]*)"/.exec(tag);
      if (m) push(inTag.slice(m.index + m[0].length - 1 - m[1]!.length, m.index + m[0].length - 1));
      tag = ""; inTag = [];
    } else if (a.text === "<" && !a.hole && /[\w/!]/.test(all[i + 1]?.text ?? "")) { push(run); run = []; tag = "<"; inTag = [a]; }
    else run.push(a);
  }
  if (!tag) push(run);
}

function toLines(all: Atom[], path: string, quote: Quote, json: boolean, out: Line[], inside = false) {
  runs(all, (run) => {
    // an icon in front, and the space round the words, stay as they are
    const skip = (a: Atom | undefined) => !!a && (a.hole ? /^\$\{(?:icon|mark|marker)\(/.test(a.hole.raw) : /^\s*$/.test(a.text));
    let a = 0, b = run.length;
    while (a < b && skip(run[a])) a++;
    while (b > a && skip(run[b - 1])) b--;
    const kept = run.slice(a, b), text = kept.map((x) => x.text).join("");
    if (kept.length && reads(text, json)) out.push({ path, text, start: kept[0]!.at, end: kept.at(-1)!.end, holes: kept.flatMap((x) => x.hole ?? []), quote, ...(inside && { inside }) });
  });
}

/** Every line in one file, in the order it is written. */
export function linesOf(file: string, src: string): Line[] {
  const out: Line[] = [];
  if (file.endsWith(".html")) {
    const blank = (s: string) => s.replace(/[^\n]/g, " ");
    toLines(atoms(src.replace(/<!--[^]*?-->|<(script|style|svg|head)\b[^]*?<\/\1>/g, blank), 0, src.length, true), "", "html", false, out);
    const screens = [...src.matchAll(/^ {4}<\w+ [^>]*?id="([\w-]+)"/gm)];
    for (const l of out) l.path = screens.findLast((m) => m.index < l.start)?.[1] ?? "page";
    return out;
  }
  const json = file.endsWith(".json");
  const sf = json ? ts.parseJsonText(file, src) : ts.createSourceFile(file, src, ts.ScriptTarget.Latest, true);
  const visit = (n: ts.Node, parent: ts.Node | undefined, within = false) => {
    if (json && parent && !n.parent) Object.assign(n, { parent });
    const text = ts.isStringLiteralLike(n), tpl = ts.isTemplateExpression(n);
    if ((text || tpl) && shown(n) && !(ts.isNoSubstitutionTemplateLiteral(n) && ts.isTaggedTemplateExpression(n.parent))) {
      const from = n.getStart(sf) + 1, quote = src[from - 1] as Quote;
      let all: Atom[] = [];
      if (tpl) {
        const holes: Hole[] = [];
        all = atoms(src, from, n.head.end - 2);
        for (const s of n.templateSpans) {
          const at = s.expression.pos - 2, end = s.literal.getStart(sf) + 1, raw = src.slice(at, end);
          const hole = { raw, show: holeName(s.expression.getText(sf), holes) };
          holes.push(hole);
          all.push({ at, end, text: hole.show, hole });
          all.push(...atoms(src, end, s.literal.end - (ts.isTemplateTail(s.literal) ? 1 : 2)));
        }
      } else all = atoms(src, from, n.end - 1);
      toLines(all, pathOf(n, sf), quote, json, out, within);
    }
    ts.forEachChild(n, (c) => visit(c, n, ts.isTemplateSpan(n) || within));
  };
  visit(sf, undefined);
  return out;
}

/** What the file should say for the new words, or why it can't. */
export function written(l: Line, now: string): { raw: string } | { no: string } {
  const text = now.replace(/\r\n?/g, "\n").trim();
  if (!text) return { no: "Left empty. The game needs some words here." };
  if (/<[\w/!]/.test(text)) return { no: "No HTML tags here, only words." };
  let raw = l.quote === "html" ? text.replace(/&(?!\w+;)/g, "&amp;") : JSON.stringify(text).slice(1, -1).replace(/\\"/g, '"');
  if (l.quote === '"' ) raw = raw.replace(/"/g, '\\"');
  if (l.quote === "'") raw = raw.replace(/'/g, "\\'");
  if (l.quote === "`") raw = raw.replace(/`/g, "\\`").replace(/\$\{/g, "\\${").replace(/\\n/g, "\n");
  for (const h of l.holes) {
    if (raw.split(h.show).length !== 2) return { no: `Keep ${h.show} in the line, once. The game fills it in.` };
    raw = raw.replace(h.show, () => `\0${l.holes.indexOf(h)}\0`);
  }
  // a hole the JSON fills by name (`{city}`) is only text to the parser, so it is checked by name
  const named = (s: string) => (s.match(/\{\w+\}/g) ?? []).sort().join(" ");
  if (!l.holes.length && named(l.text) !== named(text)) return { no: `Keep ${named(l.text) || "it free of {holes}"}. The game fills those in.` };
  return { raw: raw.replace(/\0(\d+)\0/g, (_, i) => l.holes[Number(i)]!.raw) };
}
