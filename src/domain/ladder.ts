// The steps from an example's class to a term of the pair, from the term data: up the "is a" chain (the terms' parents) to
// the term, or up to a class the data marks as excluding a class the term is in (`contra`). A note on an example states
// these steps instead of the tutor's own, so a proof that goes up the chain says every step and an exclusion names both
// classes. Pure functions of the data, like the grading, which places a listed example by the same data.
import type { Cat, Item } from "../ai-shared/data";
import { matchFor, pairCats, upChain } from "../ai-shared/lookup";
import type { DataIndex } from "../ai-shared/lookup";
import type { PairLike } from "../ai-shared/relations";
import { FEATURE, inUniverse } from "./universe";

const PHRASE: Record<string, string> = { Permanent: "a permanent phenomenon", Existent: "an existent", Matter: "matter" };
/** A term's name as the questions say it, with its article: "an external form", "a permanent phenomenon". */
export function termPhrase(name: string): string {
  if (PHRASE[name]) return PHRASE[name];
  const w = name.toLowerCase();
  return (/^[aeiou]/.test(w) ? "an " : "a ") + w;
}
const bareOf = (name: string) => termPhrase(name).replace(/^(a|an) /, "");

// an everyday category says which of the three kinds of functional thing (or a person) its things are: "form: liquid substances";
// one whose things are all of a narrower class names that ("mental consciousness: remembering"), and one whose things are not all
// of one kind says only that they are functional things ("functional thing: things eaten as food")
const TOP: Record<string, string> = { form: "Form", person: "Person", consciousness: "Consciousness", "mental consciousness": "Mental consciousness", "functional thing": "Functional thing" };
/** The classes a category's things are in, lowest first: a Dudra category's term and its parents; for an everyday one, its kind and up. */
export function catChain(ix: DataIndex, cat: Cat): string[] {
  if (cat.kind === "dudra") return cat.term ? upChain(ix, cat.term) : [];
  const top = TOP[cat.type.split(":")[0].trim().toLowerCase()];
  return top ? upChain(ix, top) : [];
}

/** Whether the data marks the classes `x` and `y` as excluding each other (`contra` on either). */
export const excludes = (ix: DataIndex, x: string, y: string) => {
  const T = ix.DATA.terms;
  return (T[x].contra || []).includes(y) || (T[y].contra || []).includes(x);
};

/** What the data says about a side: the answer, the reason after "because", and the sentence under it ("" when none). */
export interface Rung { answer: "yes" | "no"; reason: string; why: string }

// The steps of `links` (lowest first) that the tutor's reason names. A step is named by its own name, or by an alias the data gives
// it ("a visible form" for Form source) when the reason uses the alias as a class: "a ..." ending the phrase, so that "the taste of
// salt" does not name Taste source. Names are matched whole and longest first, and what one matches is not matched again, so
// "a form source" names Form source and not Form too, and "an external form" names External form only. An alias that is another
// step's own name in this chain is left to that step.
function namedUpTo(ix: DataIndex, said: string, links: readonly string[]): number {
  let left = said.toLowerCase(), from = 0;
  const esc = (t: string) => t.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const own = new Set(links.map(bareOf));
  const names = links.flatMap((l, i) => [
    { i, n: bareOf(l), re: `\\b${esc(bareOf(l))}s?\\b` },
    ...(ix.DATA.terms[l]?.aliases || []).filter((a) => !own.has(bareOf(a)))
      .map((a) => ({ i, n: bareOf(a), re: `\\b(?:a|an) ${esc(bareOf(a))}s?(?=\\s*$|\\s*[,;.]|\\s+(?:and|or|which)\\b)` })),
  ]);
  for (const { i, re } of names.sort((x, y) => y.n.length - x.n.length)) {
    const m = new RegExp(re).exec(left);
    if (m) { from = Math.max(from, i + 1); left = left.slice(0, m.index) + " ".repeat(m[0].length) + left.slice(m.index + m[0].length); }
  }
  return from;
}

// The tutor's reason followed by the steps it does not already name: "it is a tree" + [External form, Form] gives
// "it is a tree, which is an external form, which is a form". A reason that is not a plain "it is a ..." gets "so it is".
function climb(ix: DataIndex, said: string, links: readonly string[]): string {
  const from = namedUpTo(ix, said, links), rest = links.slice(from);
  if (!said) return rest.length ? "it is " + rest.map(termPhrase).join(", which is ") : "";
  if (!rest.length) return said;
  const plain = from > 0 || /^it is (a|an) [\w' -]+$/.test(said);
  return said + (plain ? ", which is " : ", so it is ") + rest.map(termPhrase).join(", which is ");
}

/**
 * The steps for an example of the class `cls` and the category: yes with the steps up to the category's term; no with the steps up
 * to the class that excludes one the category is in, and under it why ("A sense power is an internal form, which is a form, and
 * nothing is both a consciousness and a form."); null when the data cannot tell (no such chain or exclusion, or the class is the
 * term itself, where the tutor's own reason says why). `subject` is the category's term as the note writes it ("a sense power").
 */
export function rung(ix: DataIndex, cls: string, cat: Cat, subject: string, said: string): Rung | null {
  const up = upChain(ix, cls), tc = catChain(ix, cat);
  if (!up.length || !tc.length) return null;
  if (cat.kind === "dudra" && cat.term) {
    const i = up.indexOf(cat.term);
    if (i > 0) return { answer: "yes", reason: climb(ix, said, up.slice(0, i + 1)), why: "" };
    if (i === 0) return null;
  }
  for (const [i, x] of up.entries()) {
    const j = tc.findIndex((y) => excludes(ix, x, y));
    if (j < 0) continue;
    // the steps from the category's term up to the excluded class, without the term when the note already names it so
    const y = tc[j], own = tc.slice(0, j + 1).filter((t, k) => k > 0 || termPhrase(t) !== subject.toLowerCase());
    const lead = own.length ? subject[0].toUpperCase() + subject.slice(1) + " is " + own.map(termPhrase).join(", which is ") + ", and nothing" : "Nothing";
    return { answer: "no", reason: climb(ix, said, up.slice(0, i + 1)), why: `${lead} is both ${termPhrase(x)} and ${termPhrase(y)}.` };
  }
  return null;
}

/** What the data's steps say of an example of the class `cls` and the category: yes, no, or null when they say nothing (`rung` without the words). */
export function classSays(ix: DataIndex, cls: string, cat: Cat): "yes" | "no" | null {
  return rung(ix, cls, cat, cat.term ? termPhrase(cat.term) : cat.labels[0], "")?.answer ?? null;
}

/**
 * The example as a listed practice item for the pair, or null. By default as the grading finds it (`judgeText`): an alias ("apple"
 * for "a red apple") does not count when either category is about a feature such as a color; `exactOnly` decides it instead.
 */
export function listedItem(ix: DataIndex, p: PairLike, example: string, exactOnly?: boolean): Item | null {
  const [ca, cb] = pairCats(ix, p);
  if (!ca || !cb) return null;
  const it = matchFor(ix, example, [ca, cb], exactOnly ?? (FEATURE.has(ca) || FEATURE.has(cb)));
  return it && inUniverse(ix, it, ca, cb) ? it : null;
}

/** A class name as the data spells it, or "" for one it does not have. */
export function knownClass(ix: DataIndex, name: string): string {
  const k = name.trim().toLowerCase().replace(/^(a|an|the) /, "");
  return Object.keys(ix.DATA.terms).find((t) => t.toLowerCase() === k) || "";
}
