// Introducing the course's terms (notes: the definition stop). A Dudra category is asked about only after a stop has shown its term and definition;
// everyday categories need none. A new learner meets a few everyday questions first, then the terms come one at a time, a few questions apart, from
// the lowest stage that is on up, and none while as many terms as the learner's pace allows (OPEN_CAP by default) are still not right. The questions answered afterwards grade each term: a box from 1
// to 3, up one on a right answer, back to 1 on a mistake, and a mistake brings the term's stop back a few questions later, as a repetition (the result
// names the term at once, underlined). The learner may ask for one too. A settled term not met for a long time comes back once. This is the
// whole schedule: a record per term (part of the learner's progression, practice/progress.ts), and pure functions of it and the data.
import type { Cat } from "../ai-shared/data";
import { spelled, upChain } from "../ai-shared/lookup";
import type { DataIndex } from "../ai-shared/lookup";
import { catStage, topStage } from "./stages";
import type { Stages } from "./stages";

/** A new learner's first stop comes after this many questions: the first questions are on everyday categories. */
export const FIRST_AFTER = 3;
/** The next new term comes this many questions after the last stop, at the default pace. */
export const SPACING = 3;
/** A stop the learner asked to see again comes back after this many questions. */
export const AGAIN_AFTER = 10;
/** The box of a term that holds. */
export const SETTLED = 3;
/** The most terms that are open at once (met at their stop, the last answer on them not right yet): while this many are, no new term comes. The default pace. */
export const OPEN_CAP = 3;
/**
 * The paces a learner can choose (the Progression page), by the most terms open at once; each also sets how many questions apart new terms come
 * (`paceSpacing`): careful two open and a new term every four questions at most, steady three and three, brisk five and two. Slower is calmer and surer;
 * faster brings the terms sooner, with more mistakes and review on the way.
 */
export const PACES: readonly number[] = [2, 3, 5];
const PACE_SPACING: Record<number, number> = { 2: 4, 3: SPACING, 5: 2 };
/** How many questions apart new terms come at a pace. */
export const paceSpacing = (cap: number): number => PACE_SPACING[cap] ?? SPACING;
/** A stored pace, checked; OPEN_CAP when it is not one of PACES. */
export const normPace = (raw: unknown): number => { const n = typeof raw === "string" && raw.trim() ? Number(raw) : raw; return typeof n === "number" && PACES.includes(n) ? n : OPEN_CAP; };

/** What the device keeps of one term: its box (1 to 3; absent: not introduced), how often its stop came, and when. */
export interface IntroTerm {
  box: number;
  /** stops shown */
  shows: number;
  /** the question count at its last stop */
  at?: number;
  /** when its last stop came or a question last used it (ISO) */
  seen?: string;
  /** the question count from which its stop comes again, which only the learner's own ask sets */
  due?: number;
  why?: "again";
  /** the question count of the first answer that graded it: the stage's ring puts its terms in this order */
  first?: number;
  /** the question count of the answer that last made its last answer right (box 1 to 2): the next stage comes with the one that completes the stage */
  won?: number;
}

/** The device's record: how many questions it has answered since the record began, when the next new term may come, and each term met (by category id, or a named term's key). */
export interface Intro {
  n: number;
  next: number;
  terms: Record<string, IntroTerm>;
}

/**
 * Why a stop comes: a new term, or the learner's own ask. A definition does not come back by itself: a term is reviewed in the questions, and its card is a
 * tap away on the Progression page.
 */
export type StopWhy = "new" | "again";
export interface Stop {
  cat: string;
  why: StopWhy;
}

/**
 * The named terms: course terms mutually inclusive with a category's own that some of its labels and phrases name (the data's `named`): matter
 * next to form, the same things under another definition. Such a term shares the category and its questions, since their answers can never differ, but it has a
 * definition and divisions of its own: a stop and a segment of its own, right after the category's, and a question that says one of its words
 * grades it. The record keeps it under its key ("form:Matter"), and until its stop has come its words wait (`unmet`, `wordsFor`): a pair says
 * "forms", not "matter".
 */
export const namedKey = (cat: string, term: string): string => cat + ":" + term;
/** The keys of the named terms of a category, in the data's order. */
const namedKeys = (ix: DataIndex, cat: string): string[] => (ix.CAT[cat]?.named ?? []).filter((n) => Object.hasOwn(ix.DATA.terms, n.term)).map((n) => namedKey(cat, n.term));
/**
 * The terms taught of one thing: a direct cause is a direct cause of something ("direct causes of this clay pot"), and said with no "of" the term is
 * not asked. Such a term has no category of its own: the categories about one thing say which stop introduces them (the data's `stop`), a named
 * term's ("ft:Cause" for "causes of this clay pot") or the term's own under this key ("of:Direct cause"). The stop shows the term and its definition;
 * every category it introduces waits for it, and an answer on any of them grades it.
 */
export const ofKey = (term: string): string => OF + term;
const OF = "of:";
/** The categories about one thing that the stop with this key introduces. */
const introducedBy = (ix: DataIndex, key: string): Cat[] => Object.values(ix.CAT).filter((c) => c.stop === key);
/** The category a stop or a record is for: one of the data's, for a named term its category under the term's name and words, or for a term taught of one thing the term alone, at the first stage of its categories. */
export function stopCat(ix: DataIndex, id: string): Cat | null {
  if (Object.hasOwn(ix.CAT, id)) return ix.CAT[id]!;
  if (id.startsWith(OF)) {
    const term = id.slice(OF.length), of = introducedBy(ix, id);
    return of.length && Object.hasOwn(ix.DATA.terms, term) ? { id, kind: "dudra", term, labels: [], phrases: [], type: term.toLowerCase(), st: Math.min(...of.map(catStage)) } : null;
  }
  const i = id.indexOf(":"), base = i > 0 && Object.hasOwn(ix.CAT, id.slice(0, i)) ? ix.CAT[id.slice(0, i)]! : null;
  const n = base?.named?.find((x) => x.term === id.slice(i + 1));
  if (!base || !n || !Object.hasOwn(ix.DATA.terms, n.term)) return null;
  const c: Cat = { ...base, id, term: n.term, ...(n.st !== undefined ? { st: n.st } : {}), labels: base.labels.filter((l) => n.words.includes(l)), phrases: (base.phrases ?? []).filter((p) => n.words.includes(p)) };
  delete c.named;
  return c;
}
/** A word of a negated side, as its category has it: "non-(matter)" is said of matter. */
const unNegated = (w: string): string => (w.startsWith("non-(") && w.endsWith(")") ? w.slice(5, -1) : w.startsWith("non-") ? w.slice(4) : w);
/**
 * The key a question grades when it says the category with this word (a label or a phrase): a named term's ("matter": form:Matter), for a category
 * about one thing the stop that introduces it ("causes of this clay pot": ft:Cause), else the category's.
 */
export function askedKey(ix: DataIndex, cat: string, word: string | null | undefined): string {
  const stop = ix.CAT[cat]?.stop; if (stop) return stop;
  const named = ix.CAT[cat]?.named; if (!named?.length || !word) return cat;
  const w = spelled(word), bare = spelled(unNegated(w)), n = named.find((x) => x.words.some((y) => { const k = spelled(y); return k === w || k === bare; }));
  return n ? namedKey(cat, n.term) : cat;
}
/**
 * The words (labels or phrases) a question may say the category with: none of a named term whose stop has not come (`unmet`), unless nothing
 * else is left; and while some of its terms are `open` (their last answer is not right yet), the words of those only.
 */
export function wordsFor(ix: DataIndex, cat: string, words: readonly string[], unmet?: ReadonlySet<string>, open?: ReadonlySet<string>): readonly string[] {
  if (!ix.CAT[cat]?.named?.length) return words;
  const shown = unmet?.size ? words.filter((w) => !unmet.has(askedKey(ix, cat, w))) : words, all = shown.length ? shown : words;
  const lean = open?.size ? all.filter((w) => open.has(askedKey(ix, cat, w))) : [];
  return lean.length ? lean : all;
}
/** The categories of some terms (`open`, `unmet`): a named term's is the category it shares, and each has the categories about one thing that its stop introduces. */
export function termCats(ix: DataIndex, keys: Iterable<string>): Set<string> {
  const all = new Set(keys), out = new Set<string>();
  for (const k of all) { if (k.startsWith(OF)) continue; const i = k.indexOf(":"); out.add(i > 0 ? k.slice(0, i) : k); }
  for (const c of Object.values(ix.CAT)) if (c.stop && all.has(c.stop)) out.add(c.id);
  return out;
}

/** A device's record before any question. */
export const freshIntro = (): Intro => ({ n: 0, next: FIRST_AFTER, terms: {} });

/** Whether a category has a stop of its own, which comes before it is asked about: a Dudra category with a term. */
export const needsIntro = (cat: Pick<Cat, "kind" | "term">): boolean => cat.kind === "dudra" && !!cat.term;

/** Whether the category may be asked about: an everyday one always, a Dudra one once its stop has come, one about one thing once the stop that introduces it has (`stop`). */
export const introduced = (intro: Intro, cat: Pick<Cat, "id" | "kind" | "term" | "stop">): boolean =>
  cat.stop ? (intro.terms[cat.stop]?.box ?? 0) >= 1 : !needsIntro(cat) || (intro.terms[cat.id]?.box ?? 0) >= 1;

/**
 * Every course term with a stop, as its category (`stopCat`), in the course's order (the data's): each category's own, then its named terms; a term
 * taught of one thing comes where the first category it introduces stands.
 */
function courseTerms(ix: DataIndex): Cat[] {
  const out: Cat[] = [], seen = new Set<string>();
  for (const c of Object.values(ix.CAT)) {
    if (needsIntro(c)) out.push(c, ...namedKeys(ix, c.id).map((k) => stopCat(ix, k)!));
    else if (c.stop?.startsWith(OF) && !seen.has(c.stop)) { seen.add(c.stop); const s = stopCat(ix, c.stop); if (s) out.push(s); }
  }
  return out;
}

/** The terms that open at the stage, in the course's order: the categories' ids, each followed by its named terms' keys. */
export const stageTerms = (ix: DataIndex, stage: number): string[] => courseTerms(ix).filter((c) => catStage(c) === stage).map((c) => c.id);

/** The course terms whose stop has come, as their categories, in the course's order: the lowest stage first, then the data's. */
export const metTerms = (ix: DataIndex, intro: Intro): Cat[] => courseTerms(ix).filter((c) => introduced(intro, c)).sort((a, b) => catStage(a) - catStage(b));

/**
 * The course terms open at these stages whose stop has not come yet: a category waits out of the questions (domain/stages.ts, catOpen), a
 * named term's words wait out of its category's (`wordsFor`). A named term of a later stage than its category is among them too, whatever the
 * stages: its category is asked about before it ("ultimate truths" waits for stage 12, functional things come at 5).
 */
export function unmet(ix: DataIndex, intro: Intro, on: Stages): Set<string> {
  const top = topStage(on), out = new Set<string>();
  for (const c of courseTerms(ix)) if ((catStage(c) <= top || c.id.includes(":")) && !introduced(intro, c)) out.add(c.id);
  // a category about one thing waits with the stop that introduces it ("causes of this clay pot" with cause)
  for (const c of Object.values(ix.CAT)) if (c.stop && !introduced(intro, c)) out.add(c.id);
  return out;
}

/** Whether every term of the stage has had its stop. */
export const stageMet = (ix: DataIndex, intro: Intro, stage: number): boolean => stageTerms(ix, stage).every((id) => introduced(intro, stopCat(ix, id)!));

/**
 * Where a term stands for its stage: before its stop (`wait`), met and not answered yet (`met`), its last answer right (`ok`, box 2 or more), or its
 * last answer wrong, never right yet (`miss`) or right before (`slip`). A term met and not `ok` is open (`openTerms`).
 */
export type TermMark = "wait" | "met" | "ok" | "miss" | "slip";
export function termMark(intro: Intro, id: string): TermMark {
  const t = intro.terms[id];
  if (!t || t.box < 1) return "wait";
  if (t.box >= 2) return "ok";
  return t.first === undefined ? "met" : t.won !== undefined ? "slip" : "miss";
}
/** A new term of a stage with its mark; `now`: the latest answer made it right. */
export interface StageMark { id: string; mark: TermMark; now?: true }
/** The new terms of the stage with their marks, in the order the learner first answered them; then the ones met, then the ones still to come, in the course's order. */
export function stageMarks(ix: DataIndex, intro: Intro, stage: number): StageMark[] {
  const at = (id: string) => intro.terms[id]?.first ?? Infinity, wait = (id: string) => (termMark(intro, id) === "wait" ? 1 : 0);
  return stageTerms(ix, stage).map((id, i) => ({ id, i })).sort((a, b) => at(a.id) - at(b.id) || wait(a.id) - wait(b.id) || a.i - b.i).map(({ id }) => {
    const mark = termMark(intro, id);
    return mark === "ok" && intro.terms[id]!.won === intro.n ? { id, mark, now: true as const } : { id, mark };
  });
}
/**
 * The course terms open at these stages that have had their stop and whose last answer is not right yet, whatever their stage: the new questions lean
 * to them (universe.ts, place.ts), and while OPEN_CAP of them are, no new term comes (`newTermDue`).
 */
export function openTerms(ix: DataIndex, intro: Intro, on: Stages): Set<string> {
  const top = topStage(on), out = new Set<string>();
  for (const c of courseTerms(ix)) { const m = catStage(c) <= top ? termMark(intro, c.id) : "wait"; if (m !== "wait" && m !== "ok") out.add(c.id); }
  return out;
}
/** Whether a new term may come before the next question: the spacing since the last stop has passed, and fewer terms are open than the pace (`cap`) allows. */
export const newTermDue = (ix: DataIndex, intro: Intro, on: Stages, cap = OPEN_CAP): boolean => intro.n >= intro.next && openTerms(ix, intro, on).size < cap;
/**
 * Whether the next stage comes in now: every new term of the highest stage on has had its stop, and a new term may come (`newTermDue`), which is the next
 * stage's first (stages.ts, stageOffer: the stages are chapters of one list of terms). Undefined when the next stage brings no term the learner has not
 * met: stage 0 and the steps of depth, which bring none, and one whose terms came before (the learner moved the stages, or came back down).
 */
export function nextStageDue(ix: DataIndex, intro: Intro, on: Stages, cap = OPEN_CAP): boolean | undefined {
  const top = topStage(on);
  if (!stageTerms(ix, top + 1).some((id) => !introduced(intro, stopCat(ix, id)!))) return undefined;
  return stageMet(ix, intro, top) && newTermDue(ix, intro, on, cap);
}

/** A term in the tree a stop draws: `met` unless it is a course term whose own stop has not come yet (a term the course never stops at has nothing to wait for). */
export interface TreeTerm { name: string; met: boolean }
/**
 * Where a course term sits, for its stop: the terms above it, the broadest first, and below it its divisions that are course terms. Every term above is
 * named and marked met or not; of the divisions with a stop only the met ones are named, and `more` says that others will come, later. The divisions
 * the course never stops at (primary and secondary color, the five sense powers: no plain thing defines them, so they are things of their parent, not
 * categories) are `parts`, named from the start: there is nothing for them to wait for.
 */
export function termTree(ix: DataIndex, intro: Intro, term: string): { up: TreeTerm[]; kids: string[]; more: boolean; parts: string[] } {
  const stops = new Map<string, Cat>();
  for (const c of courseTerms(ix)) stops.set(c.term!, c);
  const met = (n: string) => { const c = stops.get(n); return !c || introduced(intro, c); };
  const up = ((ix.DATA.chains || {})[term] || upChain(ix, term)).slice(1).reverse().map((name) => ({ name, met: met(name) }));
  const all = Object.keys(ix.DATA.terms).filter((n) => ix.DATA.terms[n]!.parent === term), below = all.filter((n) => stops.has(n));
  return { up, kids: below.filter(met), more: below.some((n) => !met(n)), parts: all.filter((n) => !stops.has(n) && ix.DATA.terms[n]!.ch !== CROSS_CHECK && !GREATER_PRESENTATION.has(n)) };
}

/** The chapter of the terms taken from Dampilon's tables, which are for cross-checking only: not divisions the course teaches. */
const CROSS_CHECK = "Dampilon tables";
/** The six causes and five effects of the greater presentation of causes and effects: the term data has them, the introductory presentation the stops follow does not divide cause and effect by them. */
const GREATER_PRESENTATION: ReadonlySet<string> = new Set(["Acting cause", "Concomitant cause", "Fruitional cause", "Omnipresent cause", "Similar-type cause", "Simultaneously arising cause",
  "Causally concordant effect", "Effect produced by persons' effort", "Empowered effect", "Fruitional effect", "Separative effect"]);

/**
 * The stop that comes before the next question, or null. First a term the learner asked to see again, when it is due, then the next new term once the
 * spacing allows and fewer terms are open than the pace allows (`cap`) (the lowest stage first, in the course's order). Only terms open at these stages.
 */
export function nextStop(ix: DataIndex, intro: Intro, on: Stages, cap = OPEN_CAP): Stop | null {
  const top = topStage(on), open = (id: string) => { const c = stopCat(ix, id); return !!c && catStage(c) <= top; };
  let best: { id: string; due: number } | null = null;
  for (const [id, t] of Object.entries(intro.terms)) {
    if (t.due === undefined || t.due > intro.n || !open(id)) continue;
    if (!best || t.due < best.due) best = { id, due: t.due };
  }
  if (best) return { cat: best.id, why: "again" };
  if (newTermDue(ix, intro, on, cap)) {
    for (let s = 0; s <= top; s++) {
      const id = stageTerms(ix, s).find((c) => !introduced(intro, stopCat(ix, c)!));
      if (id) return { cat: id, why: "new" };
    }
  }
  return null;
}

/** The stop for `cat` has been shown: the term is introduced (box 1 at least), its return is spent, and the next new term waits `spacing` questions (the pace's, `paceSpacing`). */
export function stopShown(intro: Intro, cat: string, now: string, spacing = SPACING): Intro {
  const t = intro.terms[cat];
  const rec: IntroTerm = { box: Math.max(1, t?.box ?? 0), shows: (t?.shows ?? 0) + 1, at: intro.n, seen: now,
    ...(t?.first !== undefined ? { first: t.first } : {}), ...(t?.won !== undefined ? { won: t.won } : {}) };     // a repetition keeps the term's mark and its place in the ring
  return { ...intro, next: intro.n + spacing, terms: { ...intro.terms, [cat]: rec } };
}

/** The learner asks to see the term again (`on`), or takes the ask back: its stop comes back after AGAIN_AFTER questions. */
export function showAgain(intro: Intro, cat: string, on = true): Intro {
  const t = intro.terms[cat]; if (!t) return intro;
  if (on) return { ...intro, terms: { ...intro.terms, [cat]: { ...t, due: intro.n + AGAIN_AFTER, why: "again" } } };
  if (t.why !== "again") return intro;
  const rest = { ...t }; delete rest.due; delete rest.why;
  return { ...intro, terms: { ...intro.terms, [cat]: rest } };
}
/** Whether the learner has asked to see the term again, and it has not come yet. */
export const againAsked = (intro: Intro, cat: string): boolean => intro.terms[cat]?.why === "again" && intro.terms[cat]?.due !== undefined;

/**
 * A question has been answered: the count goes up, and each introduced term it used is graded. `graded` are the categories with whether the learner
 * was right about each (a category listed twice counts as wrong if either is). Right: one box up. Wrong, unless `misses` is false (an exercise where a
 * mistake is mostly about its form): back to box 1, so that the questions lean to it until an answer on it is right again; its stop does not come back.
 * The first answer that grades a term is kept (`first`, the ring's order), and the one that made its last answer right (`won`).
 */
export function afterQuestion(intro: Intro, graded: readonly { cat: string | null | undefined; ok: boolean }[], now: string, misses = true): Intro {
  const n = intro.n + 1, terms = { ...intro.terms }, ok = new Map<string, boolean>();
  for (const g of graded) if (g.cat) ok.set(g.cat, (ok.get(g.cat) ?? true) && g.ok);
  for (const [cat, right] of ok) {
    const t = terms[cat];
    if (!t || t.box < 1) continue;
    const first = right || misses ? { first: t.first ?? n } : {};
    if (right) terms[cat] = { ...t, ...first, box: Math.min(SETTLED, t.box + 1), seen: now, ...(t.box === 1 ? { won: n } : {}) };
    else if (misses) terms[cat] = { ...t, ...first, box: 1, seen: now };
    else terms[cat] = { ...t, seen: now };
  }
  return { ...intro, n, terms };
}

/**
 * A pair's question (Relations, Pervasions) graded for its course terms. Right: each of them was right. Wrong: the mistake counts against each of them,
 * two as well as one: the answer cannot say which was wrong, and both are reviewed in the questions, with each other or with something else, until an
 * answer on each is right again. With the pair's `labels`, a side shown under the label of a named term grades that term (a pair that says "matter"
 * grades matter, not form).
 */
export function pairGraded(ix: DataIndex, cats: readonly (string | null | undefined)[], ok: boolean, labels: readonly (string | null | undefined)[] = []): { cat: string; ok: boolean }[] {
  const keys = cats.map((c, i) => (c ? askedKey(ix, c, labels[i]) : c));
  const course = [...new Set(keys.filter((c): c is string => !!c && !!stopCat(ix, c) && needsIntro(stopCat(ix, c)!)))];
  return course.map((cat) => ({ cat, ok }));
}

/** A stage has just been switched on: its first term comes before the next question, whatever the spacing. */
export const stageUp = (intro: Intro): Intro => ({ ...intro, next: Math.min(intro.next, intro.n) });

/** A stored record (JSON), each part checked; a fresh one when it cannot be read. */
export function normIntro(raw: unknown): Intro {
  let v: unknown = raw;
  if (typeof raw === "string") { try { v = JSON.parse(raw); } catch { return freshIntro(); } }
  if (!v || typeof v !== "object") return freshIntro();
  const o = v as Partial<Intro>, num = (x: unknown, d: number) => (typeof x === "number" && Number.isFinite(x) && x >= 0 ? x : d);
  const terms: Record<string, IntroTerm> = {};
  for (const [id, t] of Object.entries(o.terms && typeof o.terms === "object" ? o.terms : {})) {
    if (!t || typeof t !== "object") continue;
    const box = num((t as IntroTerm).box, 0);
    if (box < 1) continue;
    const r: IntroTerm = { box: Math.min(SETTLED, Math.floor(box)), shows: num((t as IntroTerm).shows, 0) };
    if (typeof (t as IntroTerm).at === "number") r.at = (t as IntroTerm).at;
    if (typeof (t as IntroTerm).seen === "string") r.seen = (t as IntroTerm).seen;
    if (typeof (t as IntroTerm).due === "number" && (t as IntroTerm).why === "again") { r.due = (t as IntroTerm).due; r.why = "again"; }
    if (typeof (t as IntroTerm).first === "number" && (t as IntroTerm).first! >= 0) r.first = (t as IntroTerm).first;
    if (typeof (t as IntroTerm).won === "number" && (t as IntroTerm).won! >= 0) r.won = (t as IntroTerm).won;
    terms[id] = r;
  }
  return { n: num(o.n, 0), next: num(o.next, FIRST_AFTER), terms };
}
