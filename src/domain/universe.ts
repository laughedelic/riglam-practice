// The practice universe: which items fall in which cell for two categories, which relation that gives, the pool of
// category pairs, and the draw of the next pair. Functions of the term data (a DataIndex), with the randomness passed
// in, so the same data and the same random numbers give the same pairs.
import type { DrillData, Item } from "../ai-shared/data";
import { catByLabel, leavesOpen, standing } from "../ai-shared/lookup";
import type { DataIndex } from "../ai-shared/lookup";
import { CELLS, NEG_CELL, negLabel, negSides, plainLabel } from "../ai-shared/relations";
import type { CellId, Neg, RelKey } from "../ai-shared/relations";
import { termCats, wordsFor } from "./intro";
import { itemKnown, itemOn, poolAt, topStage } from "./stages";
import type { Unmet } from "./stages";
import type { StagedEntry, Stages } from "./stages";
import type { HistoryEntry, Pair, PoolEntry } from "./types";
import { cap, isMiss, pick } from "./util";

/** Returns a number in [0, 1), like `Math.random`. */
export type Rng = () => number;

/** Returns the current time in milliseconds, like `Date.now`; a pair's id is made from it. */
export type Clock = () => number;

// An alias ("key") names the thing without the feature the practice item has ("a metal key"),
// so it cannot settle color, material, shape, temperature or whether it runs on electricity.
export const FEATURE: ReadonlySet<string> = new Set([
  "wooden", "metal", "glass", "plastic", "fabric", "leather", "ceramic", "paper", "white", "black", "red", "green", "blue", "yellow", "round", "square", "hot", "cold", "electric",
]);

/** Whether a thing of one case (`role`: "the clay which is a cause of this clay pot") is kept out of these categories: it is drawn only where one of them is about a case (`listed`). */
const offCase = (ix: DataIndex, it: Pick<Item, "role">, a: string, b: string): boolean => !!it.role && !ix.CAT[a].listed && !ix.CAT[b].listed;

/**
 * Whether the item can be used for the two categories: not one that says nothing about either (its name leaves it open, "a chair" for wooden
 * things, or nothing is stated of it for a category about one case: `leavesOpen`), no thing of a case where neither category is about one, no
 * sense-object items for sense categories, no body items where the body is skipped. `cased`: a category about a case is among the others the two are
 * asked with (a set of Find an instance), so a thing of a case is not kept out for these two alone.
 */
export function inUniverse(ix: DataIndex, it: Item, a: string, b: string, cased = false): boolean {
  if (leavesOpen(ix, it, a, b) || (!cased && offCase(ix, it, a, b))) return false;
  const sense = ix.CAT[a].sense || ix.CAT[b].sense;
  if (sense && it.comp) return false;
  if (it.body && (ix.DATA.bodySkip.includes(a) || ix.DATA.bodySkip.includes(b))) return false;
  return true;
}

/** More references for the cells of a pair of categories (the reference examples, src/domain/reference.ts): an example per cell it can fill, with `ne` where it does not exist. */
export type Witnesses = (a: string, b: string) => Record<CellId, readonly { n: string; ne?: boolean }[]>;

// Per category, what each item (by its place in the list) is: 1 in it, 2 left open (by its name, or with nothing stated: `standing`), 0 outside it. The pool and the syllogism
// drill ask for the cells of every pair, so the lists are read once per data, not once per pair; kept per data, as in syllogism.ts.
const OUT = 0, IN = 1, OPEN = 2;
const memberships = new WeakMap<DrillData, Map<string, Uint8Array>>();
function membership(ix: DataIndex, cat: string): Uint8Array {
  let byCat = memberships.get(ix.DATA);
  if (!byCat) memberships.set(ix.DATA, (byCat = new Map()));
  let m = byCat.get(cat);
  if (!m) {
    m = Uint8Array.from(ix.DATA.items, (it) => { const s = standing(ix, it, cat); return s === "open" ? OPEN : s === "in" ? IN : OUT; });
    byCat.set(cat, m);
  }
  return m;
}

/** The items in each cell of the grid for two categories (those `inUniverse` allows). */
export function cellsFor(ix: DataIndex, a: string, b: string): Record<CellId, Item[]> {
  const out: Record<CellId, Item[]> = { both: [], anb: [], bna: [], nei: [] };
  const A = membership(ix, a), B = membership(ix, b), items = ix.DATA.items;
  const sense = ix.CAT[a].sense || ix.CAT[b].sense, body = ix.DATA.bodySkip.includes(a) || ix.DATA.bodySkip.includes(b), cases = !!ix.CAT[a].listed || !!ix.CAT[b].listed;
  for (let i = 0; i < items.length; i++) {
    const it = items[i];
    if (A[i] === OPEN || B[i] === OPEN || (sense && it.comp) || (body && it.body) || (it.role && !cases)) continue; // as inUniverse
    const x = A[i] === IN, y = B[i] === IN;
    out[x && y ? "both" : x ? "anb" : y ? "bna" : "nei"].push(it);
  }
  return out;
}

/**
 * The relation the filled cells show. The neither cell does not enter: a pair with a negated side can have it empty (the horn of a rabbit is in
 * no category, so it is neither for every plain pair, but a negation takes it in), and the pair is still four possibilities.
 */
export function relOfCells(c: Record<CellId, readonly unknown[]>): RelKey {
  if (!c.both.length) return "con";
  if (!c.anb.length && !c.bna.length) return "mi";
  if (!c.anb.length) return "3ab";
  if (!c.bna.length) return "3ba";
  return "4";
}

/** The cells of a pair with a side negated (NEG_CELL), from the plain pair's. */
export function negateCells<T>(cells: Record<CellId, T>, neg: Neg): Record<CellId, T> {
  const out = {} as Record<CellId, T>;
  for (const c of CELLS) out[NEG_CELL[neg][c]] = cells[c];
  return out;
}

const typeText = (ix: DataIndex, cid: string): string => ix.CAT[cid].type.split(":")[0];

type Names = Pick<Pair, "a" | "b" | "typeA" | "typeB">;
// "black things" and "trees" are both form: that is no reason for them to have nothing in common, so only the list's word is given
const sameType = (p: Names): boolean => p.typeA === p.typeB;
// a pair with a negated side says why with the plain pair's reason: "furniture" and "non-(wooden things)" have nothing in both because all furniture is wooden
// `stated`: the reason the reference gives for the plain pair having nothing in both (statedApart), which comes before the classes
function whyEmpty(cell: CellId, p: Names, plain?: Names, neg?: Neg, stated?: string | null): string {
  if (plain && neg) return whyEmpty(NEG_CELL[neg][cell], plain, undefined, undefined, stated);
  const A = p.a, B = p.b;
  const q = (x: string) => "“" + x + "”";
  if (cell === "both" && stated) return stated + " Nothing is both " + q(A) + " and " + q(B) + ".";
  if (cell === "both") return sameType(p) ? "Nothing in the reference is both " + q(A) + " and " + q(B) + "." : q(A) + " are " + p.typeA + "; " + q(B) + " are " + p.typeB + ". Nothing is both.";
  if (cell === "anb") return "Whatever falls under " + q(A) + " also falls under " + q(B) + ".";
  if (cell === "bna") return "Whatever falls under " + q(B) + " also falls under " + q(A) + ".";
  return "Whatever exists falls under " + q(A) + " or under " + q(B) + "; only a non-existent is neither.";
}
function noteFor(p: Names & { relation: RelKey }, plain?: Names & { relation: RelKey }, neg?: Neg, stated?: string | null): string {
  if (plain && neg) {
    const outside = negSides({ neg }).flatMap((n, i) => (n ? ["“" + (i ? p.b : p.a) + "” takes in everything outside “" + (i ? plain.b : plain.a) + "”"] : []));
    return outside.join(", and ") + ", what does not exist included. " + noteFor(plain, undefined, undefined, stated);
  }
  const t: Record<RelKey, string> = {
    mi: '"' + p.a + '" and "' + p.b + '" pick out the same class: ' + p.typeA + ".",
    con: stated ? stated + " So “" + p.a + "” and “" + p.b + "” have no common locus." : sameType(p) ? "No common locus: nothing in the reference is both " + p.a + " and " + p.b + "." : cap(p.a) + " are " + p.typeA + " and " + p.b + " are " + p.typeB + ": no common locus.",
    "3ab": "Whatever falls under “" + p.a + "” also falls under “" + p.b + "”, but not the reverse.",
    "3ba": "Whatever falls under “" + p.b + "” also falls under “" + p.a + "”, but not the reverse.",
    "4": cap(p.a) + " and " + p.b + " overlap without either containing the other.",
  };
  return t[p.relation];
}

/**
 * Whether the items of the data can tell the relation of two different categories: not a pair the data lists as no-pair, not an everyday category
 * with a sense one, and a category about one case (`pairs`: "causes of this clay pot") only with the categories it names, each a pair a source states.
 */
export function judgeable(ix: DataIndex, a: string, b: string): boolean {
  const A = ix.CAT[a], B = ix.CAT[b];
  if ((A.pairs && !A.pairs.includes(b)) || (B.pairs && !B.pairs.includes(a))) return false;
  if ((ix.DATA.nopair || []).some((x) => x.join("|") === [a, b].sort().join("|"))) return false;
  return !((A.kind === "everyday" || B.kind === "everyday") && (A.sense || B.sense));
}

// What the data states about pairs of categories, by pair key: the pairs it leaves open, and the reasons of the exclusions it states.
// Kept per data, as the memberships are.
const grounds = new WeakMap<DrillData, { open: Set<string>; apart: Map<string, string> }>();
function groundsOf(ix: DataIndex) {
  let g = grounds.get(ix.DATA);
  if (!g) {
    const key = (x: readonly string[]) => [...x].sort().join("|");
    g = { open: new Set((ix.DATA.open || []).map(key)), apart: new Map((ix.DATA.apart || []).flatMap((s) => s.pairs.map((x) => [key(x), s.why] as const))) };
    grounds.set(ix.DATA, g);
  }
  return g;
}

/**
 * Whether the reference settles the relation of two different categories. A filled cell has a thing that shows it; an empty cell says that
 * nothing can be there, and a missing thing is no ground for that: the term hierarchy, a stated pervasion or a stated exclusion is. The data
 * lists the pairs with an empty cell that nothing it states backs (`open`): the app neither asks nor grades their relation, and a learner who
 * names such a pair has named a pair of their own (findPair). What the things do show of such a pair stays in use: a thing in both, a
 * counter-example to a pervasion (the syllogism drill, Find an instance).
 */
export function settled(ix: DataIndex, a: string, b: string): boolean {
  return judgeable(ix, a, b) && !groundsOf(ix).open.has([a, b].sort().join("|"));
}

/** A pair kept from before, as far as the check needs it: its categories, with `a` and `b` its labels, and whether it is the learner's own. */
export interface KeptPair { a?: string; b?: string; catA?: string | null; catB?: string | null; own?: boolean }

/**
 * Why a pair kept from before (a mistake to retry, a skipped pair, a favorite, an attempt put away) can no longer be asked and graded as it
 * was made, or null when it still can. A kept pair carries the relation and the reasons it was drawn with. "open": the reference has since
 * left its relation open, or taken the pair out of what it judges (`nopair`). "renamed": it no longer calls a category by the label the
 * pair says ("sentient beings" for persons, "sense powers" for the physical sense powers); with `a` and `b`, the pair's labels, a label
 * that does not name its category any more is not asked again, also in a pair of one category's two labels, though the reference may
 * well settle the pair under the label it uses now. A pair of the learner's own, and one whose categories the data does not know, stay
 * as they were.
 */
export function keptGone(ix: DataIndex, p: KeptPair): "open" | "renamed" | null {
  const a = p.catA, b = p.catB;
  if (p.own || !a || !b || !ix.CAT[a] || !ix.CAT[b]) return null;
  // a negated side is said by a label of its category ("non-(wooden things)"), and a category may have a label that is a negation itself
  const names = (label: string | undefined, cid: string) => label == null || catByLabel(ix, label) === cid || catByLabel(ix, plainLabel(label)) === cid;
  if (!names(p.a, a) || !names(p.b, b)) return "renamed";
  return a === b || settled(ix, a, b) ? null : "open";
}
/** Whether a pair kept from before can still be asked and graded as it was made (`keptGone` says why not). */
export const stillSettled = (ix: DataIndex, p: KeptPair): boolean => keptGone(ix, p) === null;

/** The reason the reference states for nothing being in both of two categories ("A liquid is not a solid thing."), or null where it states none in words. */
export function statedApart(ix: DataIndex, a: string, b: string): string | null {
  return groundsOf(ix).apart.get([a, b].sort().join("|")) ?? null;
}

/**
 * Every pair of categories worth drilling whose relation the reference settles (`settled`), with its relation, and every Dudra category that has two labels (a pair of its own labels: two names
 * of one term). An everyday category's labels are only other wordings ("kitchen things", "kitchenware"), so they make no pair: nothing is told apart.
 */
export function buildPool(ix: DataIndex): PoolEntry[] {
  const ids = Object.keys(ix.CAT), out: PoolEntry[] = [];
  for (let i = 0; i < ids.length; i++) {
    for (let j = i + 1; j < ids.length; j++) {
      const a = ids[i], b = ids[j];
      if (!settled(ix, a, b)) continue;
      const r = relOfCells(cellsFor(ix, a, b));
      out.push({ a, b, r: r === "3ab" || r === "3ba" ? "3" : r });
    }
  }
  for (const id of ids) if (ix.CAT[id].kind !== "everyday" && ix.CAT[id].labels.length > 1) out.push({ a: id, b: id, r: "mi" });
  return out;
}

/**
 * A pair from a pool entry: a random order and random labels, the relation the data gives, an example per cell where
 * there is one, and the reason where a cell is empty. The random numbers are drawn in a fixed order; the id is made from
 * the clock and one more random number, so with both given the whole pair is reproducible. With `on`, the examples are
 * things of those stages (see pairOf). With `neg`, A, B or both are negated, under a label that is not a negation already where the category has one.
 * With `words`, a label that names a term the learner has not met waits, and while a named term is open a side says it (intro.ts, wordsFor); a
 * pair of one category's own two labels then has the open term's label first ("matter" and "forms").
 */
export function makePair(ix: DataIndex, cand: PoolEntry, rng: Rng = Math.random, now: Clock = Date.now, more?: Witnesses, on?: Stages, neg?: Neg, brackets = true, words?: PairWords): Pair {
  let a = cand.a, b = cand.b, la: string, lb: string;
  // `lean` false: every label the learner has met, none preferred
  const [na, nb] = negSides({ neg }), labels = (cid: string, n: boolean, lean = true) => {
    const all = ix.CAT[cid].labels, plain = all.filter((l) => !l.startsWith("non-"));
    return wordsFor(ix, cid, n && plain.length ? plain : all, words?.unmet, lean ? words?.open : undefined);
  };
  if (a === b) {
    const ls = labels(a, na || nb, false).slice().sort(() => rng() - 0.5), lean = labels(a, na || nb);
    if (lean.length < ls.length) ls.sort((x, y) => Number(lean.includes(y)) - Number(lean.includes(x)));
    la = ls[0]; lb = ls[1] ?? ls[0];
  } else {
    if (rng() < 0.5) [a, b] = [b, a];
    la = pick(labels(a, na), rng); lb = pick(labels(b, nb), rng);
  }
  return pairOf(ix, a, b, la, lb, rng, now, more, on, neg, brackets);
}

/** What a draw knows of the learner's terms for the labels of a pair: those not met (`unmet`) and those met and not right yet (`open`), as intro.ts has them. */
export interface PairWords { unmet?: Unmet; open?: ReadonlySet<string> }

/**
 * The pair for two categories in this order, shown under these labels (the learner's words in the pair-finding mode, a label of the category in a draw).
 * `more` adds references to the cells: the practice list decides the relation and which cells are empty, so a reference only joins a cell the list
 * fills, and one the list does not agree with never makes a cell hold what the relation says it cannot. With `on`, a cell's example from the list
 * is a thing of those stages (`itemOn`) where the cell has one, else one the learner knows from a stage below (`itemKnown`), else any thing of the cell.
 * With `neg`, the labels of the negated sides become their negations ("non-(wooden things)", or "non-wooden things" without `brackets`) and the cells move as NEG_CELL says.
 */
export function pairOf(ix: DataIndex, a: string, b: string, la: string, lb: string, rng: Rng = Math.random, now: Clock = Date.now, more?: Witnesses, on?: Stages, neg?: Neg, brackets = true): Pair {
  const plainCells = cellsFor(ix, a, b), plainExtra = more ? more(a, b) : null;
  const cells = neg ? negateCells(plainCells, neg) : plainCells, extra = plainExtra && neg ? negateCells(plainExtra, neg) : plainExtra;
  const relation = relOfCells(cells), [na, nb] = negSides({ neg });
  const ex: Partial<Record<CellId, string | null>> = {}, why: Partial<Record<CellId, string>> = {};
  const p: Pair = {
    id: "g-" + now().toString(36) + rng().toString(36).slice(2, 6), a: na ? negLabel(la, brackets) : la, b: nb ? negLabel(lb, brackets) : lb, catA: a, catB: b,
    typeA: typeText(ix, a), typeB: typeText(ix, b), relation, ex, why, generated: true, ...(neg ? { neg } : {}),
  };
  const plain = neg ? { a: la, b: lb, typeA: p.typeA, typeB: p.typeB, relation: relOfCells(plainCells) } : undefined, stated = statedApart(ix, a, b);
  for (const c of CELLS) {
    // the neither cell prefers an existent, as in debate; a non-existent only when nothing existent fits (with a negated side, any cell, as a negation takes in what does not exist)
    const listed = on ? [cells[c].filter((it) => itemOn(ix, it, a, b, on)), cells[c].filter((it) => itemKnown(ix, it, a, b, on))].find((l) => l.length) ?? cells[c] : cells[c];
    const all: readonly { n: string; ne?: boolean }[] = extra && cells[c].length ? [...listed, ...extra[c]] : listed;
    const pool = (c === "nei" || neg) && all.some((i) => !i.ne) ? all.filter((i) => !i.ne) : all;
    ex[c] = pool.length ? pick(pool, rng).n : null;
    if (!ex[c]) why[c] = whyEmpty(c, p, plain, neg, stated);
  }
  p.note = noteFor(p, plain, neg, stated);
  return p;
}

/** The key of a pair of categories, the same for either order. */
export const pairKey = (c: { a: string; b: string }): string => [c.a, c.b].sort().join("|");

/** How many recently drawn pairs are remembered, so that they are not drawn again soon. */
export const RECENT_MAX = 20;

export interface DrawState {
  /** the earlier answers, oldest first */
  hist: readonly HistoryEntry[];
  /** keys of the pairs drawn lately; the draw appends to it and keeps the last RECENT_MAX */
  recent: string[];
  /** whether the pair is hidden for now (skipped); when every pair of a relation is hidden, the hiding gives way */
  isHidden?: (c: PoolEntry) => boolean;
  rng?: Rng;
  /** the clock for the id of the pair that `nextPair` makes */
  now?: Clock;
  /** more references for the cells than the practice list has */
  more?: Witnesses;
  /**
   * the stages the learner draws from (stages.ts): only pairs that can be drawn with them, about half of them new at the highest stage
   * and the rest from below, with examples of those stages; none, or stages that can draw no pair: every pair, as before the ladder
   */
  stages?: Stages;
  /** the Dudra categories whose term the learner has not met yet (intro.ts): pairs with one of them wait, unless nothing else can be drawn */
  unmet?: Unmet;
  /** the learner has just reached the highest stage that is on: its first pairs lean to three possibilities, with familiar things inside familiar kinds */
  fresh?: boolean;
  /** every pair the stages can draw weighs the same, none more for being new at the highest stage: a device that kept its settings from before the ladder draws as it did */
  even?: boolean;
  /** the share of the pairs new at the highest stage (stages.ts, newShare): a quarter while the exercise is new to the learner; none: half */
  newShare?: number;
  /** the terms met whose last answer is not right yet, at any stage (intro.ts, openTerms): the share of new pairs goes to theirs while any can be drawn, and they say a named term's label */
  open?: ReadonlySet<string>;
  /**
   * the negation track: about a third of the pairs have one side negated, A or B alike ("one", as the tutors negate either), or, with "both", half
   * of those have A and B negated. None: no negation, and the draw takes the same random numbers as before the track.
   */
  negation?: "one" | "both";
  /** a negated name of more than one word is written in brackets ("non-(wooden things)"), as the course book does; false: "non-wooden things". Default: with brackets */
  brackets?: boolean;
}

/** How many of the pairs have a negated side when the negation track is on. */
export const NEG_SHARE = 1 / 3;

/** How much more likely a three-possibility pair is while the learner has just reached a stage (`fresh`). */
const FRESH_THREE = 2.5;

/** The weight of a pair of two everyday categories from stage 1 on, against 1 for a pair with a course category (stage 0 is only such pairs, and a third of stage 5 is). */
export const EVERYDAY_ONLY = 0.35;

/** Whether the pair is of two everyday categories, with no course term in it. A category about one thing that applies a term ("causes of this clay pot", `stop`) has one. */
const everydayOnly = (ix: DataIndex, c: PoolEntry): boolean => [c.a, c.b].every((id) => ix.CAT[id].kind === "everyday" && !ix.CAT[id].stop);

/** A relation with fewer pairs than this in reach is drawn in proportion to how many it has, so that its one or two pairs do not come back every few questions. */
const THIN_RELATION = 8;

/**
 * The pool entry for the next pair: the relation that has been seen least lately, then a pair of categories weighted by what the learner got
 * wrong. With `stages`, from the pairs those stages can draw, the stage comes first: half the time (or `newShare`) the highest, else one of the
 * stages below, each as likely as the others (not each pair: stage 0 has a third of all the pairs), a stage made of pairs of two everyday
 * categories counting for less (EVERYDAY_ONLY) once a course term is in play; the highest stage's share goes to the pairs with an `open` term, at
 * whatever stage, while one can be drawn (a named term of the highest stage shares its category's pairs: the two truths of stage 12 are said on those
 * of functional and permanent things).
 */
export function chooseEntry(ix: DataIndex, full: readonly PoolEntry[], st: DrawState): PoolEntry {
  const { hist, recent } = st, rng = st.rng || Math.random, isHidden = st.isHidden || (() => false);
  // stages whose things cannot fill a single pair (only the upper stages, which the practice list has nothing of) draw from every pair
  const staged = st.stages ? poolAt(ix, full, st.stages) : [], drawable: readonly (PoolEntry & Partial<StagedEntry>)[] = staged.length ? staged : full;
  // a pair waits while one of its categories has a term the learner has not met; if that leaves nothing, the stages' pairs are drawn as they are
  // and a pair of one category's own two labels while it has one label to show (the other names a term not met yet: "internal matter")
  const two = (c: PoolEntry) => c.a !== c.b || wordsFor(ix, c.a, ix.CAT[c.a].labels, st.unmet).length > 1;
  const met = st.unmet?.size ? drawable.filter((c) => !st.unmet!.has(c.a) && !st.unmet!.has(c.b) && two(c)) : drawable;
  const top = staged.length && !st.even ? topStage(st.stages!) : null;
  const all = met.length ? met : drawable;
  // the stage first: the highest `newShare` of the time (a quarter while the exercise is new to the learner), else one below it, in proportion to what it teaches
  let pool = all;
  if (top !== null) {
    const size = new Map<number, number>(), plain = new Map<number, number>();
    for (const c of all) { size.set(c.st!, (size.get(c.st!) || 0) + 1); if (everydayOnly(ix, c)) plain.set(c.st!, (plain.get(c.st!) || 0) + 1); }
    const below = [...size.keys()].filter((s) => s !== top).sort((a, b) => a - b);
    const weight = (s: number) => (top >= 1 ? 1 - (1 - EVERYDAY_ONLY) * ((plain.get(s) || 0) / size.get(s)!) : 1);
    // the highest stage's pairs, and those of the categories of the open terms: a named term opens in a later stage than its category (intro.ts, stopCat)
    const oc = st.open?.size ? termCats(ix, st.open) : null, ofTop = (c: (typeof all)[number]) => c.st === top || (!!oc && (oc.has(c.a) || oc.has(c.b)));
    let stage = top;
    if (below.length && (!all.some(ofTop) || rng() >= (st.newShare ?? 0.5))) {
      let x = rng() * below.reduce((sum, s) => sum + weight(s), 0);
      stage = below[below.length - 1];
      for (const s of below) { if ((x -= weight(s)) <= 0) { stage = s; break; } }
    }
    pool = all.filter((c) => (stage === top ? ofTop(c) : c.st === stage));
    // the new questions go to the terms met whose last answer is not right yet, wherever they are: a new term waits while too many are
    if (stage === top && st.open?.size) {
      const cats = termCats(ix, st.open), lean = all.filter((c) => cats.has(c.a) || cats.has(c.b));
      if (lean.length) pool = lean;
    }
  }
  // a stage or the open terms' pairs that are all skipped give way to the stages' other pairs before the skips do
  if (pool !== all && !pool.some((c) => !isHidden(c)) && all.some((c) => !isHidden(c))) pool = all;
  const last = hist.slice(-8).map((x) => (x.key === "3ab" || x.key === "3ba" ? "3" : x.key));
  const seen = new Set(hist.slice(-60).map((x) => [x.catA, x.catB].sort().join("|")).concat(recent));
  const weak: Record<string, number> = Object.create(null);
  for (const x of hist.slice(-40)) {
    if (!isMiss(x)) continue;
    if (x.catA) weak[x.catA] = (weak[x.catA] || 0) + 1;
    if (x.catB) weak[x.catB] = (weak[x.catB] || 0) + 1;
  }
  // the relation least seen lately comes first, so the stream stays mixed
  const rw: Record<string, number> = { mi: 1, con: 1, "3": st.fresh ? 1.3 * FRESH_THREE : 1.3, "4": 1 };
  for (const r of last) if (r && Object.hasOwn(rw, r)) rw[r] = Math.max(0.15, rw[r] * 0.45); // an answer without a relation counts for none
  const depth: Record<string, number> = Object.create(null);
  for (const c of pool) depth[c.r] = (depth[c.r] || 0) + 1;
  for (const r of Object.keys(rw)) rw[r] *= Math.min(1, (depth[r] || 0) / THIN_RELATION);
  const rels = Object.keys(rw).filter((r) => depth[r]); // a relation the pool lacks cannot be drawn
  if (!rels.length) throw new Error("no pair to draw from");
  let tot = rels.reduce((s, r) => s + rw[r], 0), x = rng() * tot, R = rels[0];
  for (const r of rels) { if ((x -= rw[r]) <= 0) { R = r; break; } }
  let cands = pool.filter((c) => c.r === R && !isHidden(c));
  if (!cands.length) cands = pool.filter((c) => c.r === R); // everything of this relation is skipped: the skips give way

  const w = cands.map((c) => {
    let v = 1;
    if (seen.has(pairKey(c))) v *= 0.08;
    v *= 1 + 1.5 * ((weak[c.a] || 0) + (weak[c.b] || 0));
    // two everyday categories teach little once a course term is in play: at stage 0 only the exclusive pairs (white things, black things) are damped, from stage 1 on all of them
    if (everydayOnly(ix, c)) v *= top !== null && top >= 1 ? EVERYDAY_ONLY : R === "con" ? 0.35 : 1;
    return v;
  });
  tot = w.reduce((s, v) => s + v, 0); x = rng() * tot;
  let ci = 0;
  for (; ci < w.length; ci++) { if ((x -= w[ci]) <= 0) break; }
  return cands[Math.min(ci, cands.length - 1)];
}

/** The next pair to practice: chooses an entry (see chooseEntry), remembers it in `st.recent`, and makes the pair. */
export function nextPair(ix: DataIndex, pool: readonly PoolEntry[], st: DrawState): Pair {
  const c = chooseEntry(ix, pool, st), rng = st.rng || Math.random;
  st.recent.push(pairKey(c));
  if (st.recent.length > RECENT_MAX) st.recent.shift();
  const neg: Neg | undefined = st.negation && rng() < NEG_SHARE ? (st.negation === "both" && rng() < 0.5 ? "ab" : rng() < 0.5 ? "a" : "b") : undefined;
  return makePair(ix, c, rng, st.now || Date.now, st.more, st.stages, neg, st.brackets, { unmet: st.unmet, open: st.open });
}
