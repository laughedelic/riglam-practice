// The tutor's part for Find an instance (src/domain/instance.ts): what the mode is, the card of one set of categories with the learner's answer, and the two
// requests: to judge a thing the app could not place in every category (its lines end in a verdict the page reads, src/domain/instance.ts, applyInstanceVerdict),
// and to explain an answer the app has settled. Pure functions of the term data like the rest of this folder: the types below are the fields of the page's question
// and result that the card reads, so this file does not depend on the domain.
import { finePoints, stageLine } from "./card";
import { catFacts } from "./facts";
import { aboutOneThing, matchItem } from "./lookup";
import type { DataIndex } from "./lookup";
import { GUIDE } from "./prompts";

/** The set the card describes: the fields of the domain's `InstanceQuestion` that it reads. */
export interface InstanceView {
  cats: string[];
  labels: string[];
  possible: boolean;
  /** the practice items the learner knows that are in all of them */
  known: string[];
  /** why nothing can be in all of them, when nothing can */
  apart: { why: string } | null;
}

/** The learner's answer and the app's grading, as the card reads them. */
export interface InstanceAnswerView {
  /** what the learner wrote; null for "nothing is" */
  said: string | null;
  /** the app's verdict: "open" when it could not place the thing in every category */
  v: "ok" | "bad" | "open";
  /** the thing as the app names it, and where it knows it from */
  thing: string;
  from: "item" | "example" | null;
  /** the app's row for each category it has one for: yes, no, or null where it cannot tell, and why */
  rows: { label: string; answer: boolean | null; reason: string; why: string }[];
  /** Sprint: the time ran out, and what was written stood */
  timeout?: boolean;
  /** the highest stage of the learning ladder the learner has on, for how the tutor speaks (stageLine) */
  stage?: number;
}

export const INSTANCE_NOTE = `This is the Find an instance mode. The learner is shown one to three categories and names one thing that is in all of them (with one category: one thing that is in it), or says that nothing is. A thing is right when it is in every category; "nothing is" is right only when nothing can be in all of them. The app asks a set only where the term data settles whether something can be, so whether something can be, and the reason when nothing can, are settled: never question them.`;

/** The request when the app could not place the learner's thing in every category: Claude judges each category, in lines the page reads. */
export const INSTANCE_CHECK = `Judge this answer: the app cannot place the learner's thing in every category. Use these lines, in this order:
- one line per category, in the order of the card, starting with the category's label exactly as the card gives it and a colon, then what the thing is, in a few words down to its class, and why that makes it the category or not; then " => yes" if the thing is in the category, " => no" if it is not, or " => unsure" if the sources disagree or the learner's words are too vague to say (then say what is missing, as "a ball does not say its color"). Write nothing after the verdict. Where the app has a row for a category with yes or no, it is settled: give its verdict and add to its reason only what it leaves out. Judge the thing as the learner named it, by its ordinary reading. An everyday category means what it means in ordinary speech: settle it by that meaning, and never leave it open over a stretched or technical reading of its word (a toaster is an electric device, whatever powers which of its parts). Example: Red things: it is a ripe tomato, whose color is red => yes;
- "Explanation:" only if the thing is not in some category: two sentences on what to look at, and one thing that is in all of them;
- "Misconception:" only if the thing is not in some category, one sentence.`;

/** The request when the app has settled the answer: the app's rows are in the card, so the lines add what they leave out. */
export const INSTANCE_ASK = `Explain this answer. The app has settled it and shows the learner its row for each category (they are in the card), so do not say them again in the same words: add what they leave out. Use these lines, in this order:
- when the learner named a thing, one line per category, in the order of the card, starting with the category's label exactly as the card gives it and a colon: what the thing is, down to its class, and why that makes it the category or not;
- when the learner said that nothing is: "Why nothing is:" the reason in the card, in your own words, if nothing can be; else "For example:" one thing that is in all of them and why;
- "Explanation:" only if the answer is wrong: two sentences on what to look at to get it right;
- "Misconception:" only if the answer is wrong, one sentence.`;

/** The request for this answer: a check when the app left it open, else the explanation. */
export const instanceAsk = (a: Pick<InstanceAnswerView, "v">): string => (a.v === "open" ? INSTANCE_CHECK : INSTANCE_ASK);

const cut = (s: string, n: number) => (s.length > n ? s.slice(0, n) : s);
const yn = (a: boolean | null) => (a === true ? "yes" : a === false ? "no" : "cannot tell");

/**
 * The card without the standing instructions and without the fine points: what the data says about the categories, whether something can be in all of them, the
 * learner's answer and the app's rows. A server that holds the instructions and the fine points itself asks the page for this part only; `instanceCard` is the three together.
 */
export function instanceBody(ix: DataIndex, q: InstanceView, a: InstanceAnswerView): string {
  const cats = q.cats.map((c, i) => catFacts(ix, c, q.labels[i] ?? c) ?? { label: q.labels[i] ?? c });
  const can = q.possible
    ? "yes" + (q.known.length ? "; things the practice items have in all of them: " + q.known.slice(0, 4).map((n) => JSON.stringify(n)).join(", ") : "")
    : "no: " + (q.apart ? q.apart.why : "two of them exclude each other");
  const item = a.said !== null && a.from === "item" ? matchItem(ix, a.thing, true) : null;
  const answer = a.said === null
    ? "The learner said that nothing is in all of them."
    : `The learner named: ${JSON.stringify(cut(a.said, 200))}` + (a.from === "item" ? ` (the practice item ${JSON.stringify(a.thing)}${item ? ", type " + item.t : ""})` : a.from === "example" ? ` (the reference example ${JSON.stringify(a.thing)})` : " (the app does not know it)") + ".";
  const verdict = a.v === "ok" ? "right" : a.v === "bad" ? "wrong" : "not settled: the app could not place it in every category";
  // a category about one thing ("causes of this clay pot") holds only what the sources state of that thing (facts.ts, catFacts): what they do not state stays open
  const one = q.cats.flatMap((c, i) => (aboutOneThing(ix.CAT[c]) ? [JSON.stringify(q.labels[i] ?? c)] : []));
  const stated = one.length
    ? `\nAbout one thing: ${one.join(" and ")} ${one.length > 1 ? "hold" : "holds"} only what the sources state of that thing. Where the app has no "yes" or "no" for such a category, the sources state nothing of the learner's thing there: say so, say what they do state (the things in the card), and end that line with " => unsure".`
    : "";
  const rows = a.rows.length ? "\nThe app's rows:\n" + a.rows.map((r) => `- ${r.label}: ${yn(r.answer)}` + (r.reason || r.why ? " (" + [r.reason, r.why].filter(Boolean).join(" ") + ")" : "")).join("\n") : "";
  return `${INSTANCE_NOTE}
CARD (from the reference's term data; the categories in the order shown):
${JSON.stringify(cats)}
Can something be in all of them: ${can}
${answer}${a.timeout ? " The time ran out (Sprint), and what was written stood." : ""}
App verdict: ${verdict}.${rows}${stated}${stageLine(a.stage)}`;
}

/** The categories the tutor's fine points are taken from: those of the set. */
export const instanceCats = (q: Pick<InstanceView, "cats">): string[] => [...new Set(q.cats)];

/** The first message of a tutor chat on Find an instance: the standing instructions, the card, and the fine points of its categories. */
export function instanceCard(ix: DataIndex, q: InstanceView, a: InstanceAnswerView): string {
  const notes = finePoints(ix, instanceCats(q));
  return GUIDE + "\n\n" + instanceBody(ix, q, a) + (notes.length ? "\nFine points (from the sources; apply them):\n" + notes.map((n) => "- " + n).join("\n") : "");
}
