// Formulas as native MathML, written by these few helpers (no KaTeX or MathJax): the browser lays them out. A lesson
// builds one with `math(...)`; the page puts its `mathml` in place. Text is escaped here, so a lesson can't inject markup.
export interface Formula { readonly mathml: string }
/** A piece of a formula: MathML markup made by the helpers below. */
export type Part = { readonly ml: string };

const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]!);
const part = (ml: string): Part => ({ ml });
const join = (ps: readonly Part[]) => ps.map((p) => p.ml).join("");

/** A quantity's letter, in italics: I, Q, t. */
export const v = (name: string) => part(`<mi>${esc(name)}</mi>`);
/** A label in a formula, upright: the C in I_C, the "sat" in V_CE(sat). */
export const up = (name: string) => part(`<mi mathvariant="normal">${esc(name)}</mi>`);
/** A number. */
export const n = (num: string | number) => part(`<mn>${esc(String(num))}</mn>`);
/** An operator: =, ×, −, ≈. */
export const o = (op: string) => part(`<mo>${esc(op)}</mo>`);
/** A unit or a word, upright: C, kg, A, "electrons". */
export const u = (unit: string) => part(`<mtext> ${esc(unit)}</mtext>`);
export const row = (...ps: Part[]) => part(`<mrow>${join(ps)}</mrow>`);
export const frac = (top: Part, bottom: Part) => part(`<mfrac>${top.ml}${bottom.ml}</mfrac>`);
export const sup = (base: Part, power: Part) => part(`<msup>${base.ml}${power.ml}</msup>`);
export const sub = (base: Part, index: Part) => part(`<msub>${base.ml}${index.ml}</msub>`);
/** `mant` × 10^`exp`, as a teacher writes it: sci("1.602", -19) is 1.602 × 10⁻¹⁹. */
export const sci = (mant: string, exp: number) => row(n(mant), o("×"), sup(n(10), n(exp < 0 ? `−${-exp}` : exp)));
/** One whole formula, on its own line. */
export const math = (...ps: Part[]): Formula => ({ mathml: `<math display="block"><mrow>${join(ps)}</mrow></math>` });
