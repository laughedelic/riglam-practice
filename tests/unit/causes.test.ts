// Causes and effects (stages 7 to 9, docs/DATA.md): the categories about one thing ("causes of this clay pot"), the things named by their part
// in one case ("the clay which is a cause of this clay pot"), the terms taught of one thing at a time (direct cause), and what each exercise and
// Claude make of them. Against the real open data: the relations are the ones the sources state, and nothing they leave open is graded.
import { expect, test } from "vitest";
import openData from "../../src/data/drill-data.json";
import { cardBody, catFacts, groundOf, groundsOf, leavesOpen, makeIndex, matchFor, matchItem, standing, tutorTools } from "../../src/ai-shared";
import type { AnswerView, DrillData, Item } from "../../src/ai-shared";
import {
  askedKey, buildPool, cardExamples, catOpen, catStage, cellsFor, freshIntro, inUniverse, introduced, itemStage, judgeText, judgeable, nextStop, pairGraded, pairKey, pairOf, pairStage,
  relOfCells, stageMet, stageTerms, stopCat, stopShown, termCats, termTree, unmet,
} from "../../src/domain";
import { gradeInstance, inAll, instanceQuestion } from "../../src/domain/instance";
import { caseQuestionRows, drawPlace, itemRows } from "../../src/domain/place";
import { CELLS } from "../../src/ai-shared";
import { instanceBody } from "../../src/ai-shared/instance";
import { applyInstanceVerdict } from "../../src/domain/instance";
import { givenPlace, givenQuestion } from "../../src/domain/given";
import { grade, gradeDebate } from "../../src/domain/grading";
import { parseVerdicts } from "../../src/domain/verdict";
import { fromNineStages, learnerStages, stagesFromNine, toNineStages } from "../../src/domain/stages";
import { SESSION_EXERCISES, comeBacks, pairRound, planSession, stepKey } from "../../src/domain/session";

const real = openData as unknown as DrillData;
const ix = makeIndex(real);
const pool = buildPool(ix);
const seeded = (s: number) => { let x = (s % 2147483646) + 1; return () => ((x = (x * 16807) % 2147483647) - 1) / 2147483646; };
const item = (n: string): Item => { const it = real.items.find((i) => i.n === n); if (!it) throw new Error("no thing " + n); return it; };
const upTo = (n: number) => Array.from({ length: n + 1 }, (_, i) => i);
const ABOUT = real.cats.filter((c) => c.listed);
const label = (id: string) => ix.CAT[id].labels[0];
const pair = (a: string, b: string) => pairOf(ix, a, b, label(a), label(b), seeded(1), () => 0);

// what the sources state, pair by pair (Perdue 1992, ch. 12; Lati Rinpoche's Oral Debate; the reference, ch. V): the builder fails on any other relation
const STATED: Record<string, "con" | "3" | "4"> = {
  "cpc|cpe": "con", "cpc|ft": "3", "cpe|ft": "3", "cpc|pot": "4", "cpe|pot": "4",
  "dcp|icp": "con", "dcs|ics": "con", "def|ief": "con", "cpc|dcp": "3", "cpc|icp": "3", "cpc|scp": "3", "ccp|cpc": "3", "ict|tree": "4",
  "ccp|scp": "con", "ccb|scb": "con", "ccs|scs": "con", "ccf|scf": "con", "dcp|scp": "4", "icp|scp": "4", "ccp|dcp": "4", "ccp|icp": "4",
  // with a topic from before causes and effects: each of the four cells has a thing the sources name (the clay, the potter, the shards, seeing the pot)
  "cpc|form": "4", "cpc|extf": "4", "cpe|form": "4", "cpe|extf": "4", "dcp|form": "4", "dcp|extf": "4", "ccp|form": "4", "ccp|extf": "4",
};

test("the categories about one thing: everyday in kind, said by a phrase, paired only where the sources state a relation, each with the stop of the term it applies", () => {
  expect(ABOUT.map((c) => c.id)).toEqual(["pot", "cpc", "cpe", "dcp", "icp", "dcs", "ics", "def", "ief", "ict", "scp", "ccp", "scb", "ccb", "scs", "ccs", "scf", "ccf", "sct"]);
  for (const c of ABOUT) {
    expect(c.kind, c.id).toBe("everyday");
    expect(c.phrases?.[0], c.id).toMatch(/^an? /);
    expect([7, 8, 9], c.id).toContain(catStage(c));
    for (const b of c.pairs ?? []) {
      expect(ix.CAT[b], `${c.id} pairs with ${b}`).toBeTruthy();
      if (ix.CAT[b].listed) expect(ix.CAT[b].pairs, `${b} pairs with ${c.id}`).toContain(c.id);
    }
    if (c.id === "pot") { expect(c.stop, "pots apply no term").toBeUndefined(); continue; }
    const stop = stopCat(ix, c.stop!);
    expect(stop, `${c.id}: ${c.stop}`).toMatchObject({ kind: "dudra", term: c.stop!.slice(c.stop!.indexOf(":") + 1) });
    expect(catStage(stop!), `${c.id} does not open before its term`).toBeLessThanOrEqual(catStage(c));
    expect(stageTerms(ix, catStage(stop!)), c.stop).toContain(c.stop);
  }
  expect(ABOUT.filter((c) => catStage(c) === 7).map((c) => c.id)).toEqual(["pot", "cpc", "cpe"]);
  expect(new Set(ABOUT.map((c) => c.stop).filter(Boolean))).toEqual(new Set(["ft:Cause", "ft:Effect", "of:Direct cause", "of:Indirect cause", "of:Direct effect", "of:Indirect effect", "of:Substantial cause", "of:Cooperative condition"]));
});

test("the pool asks the 29 pairs the sources settle, with the relation they state, and no other pair of such a category", () => {
  const about = pool.filter((e) => e.a !== e.b && (ix.CAT[e.a].listed || ix.CAT[e.b].listed));
  expect(Object.fromEntries(about.map((e) => [pairKey(e), e.r]))).toEqual(STATED);
  for (const e of about) {
    const cells = cellsFor(ix, e.a, e.b), st = pairStage(ix, e.a, e.b, upTo(12))!;
    expect([7, 8, 9], pairKey(e)).toContain(st);
    expect(cells.nei.length, `${pairKey(e)}: something the sources state to be neither`).toBeGreaterThan(0);
    // each filled cell has a thing of the pair's own stage or below, so the pair can be asked when it opens
    for (const c of CELLS) if (cells[c].length) expect(cells[c].some((it) => itemStage(it) <= st), `${pairKey(e)} ${c}`).toBe(true);
    // and nothing whose standing in either category is open
    for (const c of CELLS) for (const it of cells[c]) expect(leavesOpen(ix, it, e.a, e.b), `${pairKey(e)}: ${it.n}`).toBe(false);
  }
  // a pair the sources do not state is not asked: the direct causes of the clay pot against the causes of the smoke, or its indirect or substantial
  // causes against forms (all the sources name are forms, and none says that nothing else can be one)
  expect(judgeable(ix, "dcp", "dcs")).toBe(false);
  for (const c of ["icp", "scp"]) for (const f of ["form", "extf"]) expect(judgeable(ix, c, f), `${c}|${f}`).toBe(false);
  expect(judgeable(ix, "cpc", "ft")).toBe(true);
  expect(judgeable(ix, "sct", "ft"), "the table's wood: no pair at all").toBe(false);
  // the wording of the clay pot's own pair, and the relation read from its cells
  expect(relOfCells(cellsFor(ix, "cpc", "cpe"))).toBe("con");
  expect(pair("cpc", "cpe").why?.both).toBe("A thing's causes come before it and its effects come after it. They never exist together. Nothing is both “causes of this clay pot” and “effects of this clay pot”.");
});

test("how a thing stands to a category: in, outside, or open where only statements count", () => {
  const clay = item("the clay that became this clay pot"), dog = item("a dog");
  expect(clay.role).toBe(true);
  expect(standing(ix, clay, "cpc")).toBe("in");
  expect(standing(ix, clay, "cpe"), "stated: it is not an effect of the pot").toBe("out");
  expect(standing(ix, clay, "dcp"), "direct or indirect: the plain wording of stage 7 leaves it").toBe("open");
  expect(standing(ix, clay, "dcs"), "a category about another thing").toBe("open");
  expect(standing(ix, clay, "red"), "an everyday quality of a thing named by its part").toBe("open");
  expect([standing(ix, clay, "form"), standing(ix, clay, "cons")], "the course's own categories follow its class").toEqual(["in", "out"]);
  expect(standing(ix, dog, "cpc"), "a thing of the practice items: nothing is stated").toBe("open");
  expect([standing(ix, dog, "animal"), standing(ix, dog, "furn")], "elsewhere as before").toEqual(["in", "out"]);
  expect(standing(ix, item("the horn of a rabbit"), "cpc"), "what does not exist is stated outside every one").toBe("out");
  expect(standing(ix, item("a clay pot"), "pot")).toBe("in");
  expect(leavesOpen(ix, dog, "cpc", "animal")).toBe(true);
  expect(leavesOpen(ix, clay, "cpc", "cpe")).toBe(false);
  expect(leavesOpen(ix, clay, null, undefined)).toBe(false);
  // the grounds, in plain words
  expect(groundOf(clay, "cpe")).toBe("This clay pot was made from this clay: the clay produced the pot, and the pot did not produce the clay.");
  expect(groundOf(clay, "scp")).toMatch(/goes on as the pot/);
  expect(groundOf(clay, "dcp")).toBeNull();
  expect(groundsOf(clay, ["cpc", "cpe", null, "scp"]), "each once").toHaveLength(2);
  // every thing of a case has a ground for each category that applies a term to it, in or outside, and none for another (whether a person or
  // this clay pot is a pot follows from its class or its name)
  for (const it of real.items.filter((i) => i.role)) {
    for (const c of ABOUT.filter((c) => c.stop)) expect(!!groundOf(it, c.id), `${it.n} / ${c.id}`).toBe(standing(ix, it, c.id) !== "open");
    expect(it.short?.length, it.n).toBeGreaterThan(0);
  }
});

test("a thing of one case is drawn only where a category of a case is asked", () => {
  const clay = item("the clay which is a cause of this clay pot");
  expect(inUniverse(ix, clay, "cpc", "dcp")).toBe(true);
  expect(inUniverse(ix, clay, "form", "extf"), "not in the pairs of the other stages").toBe(false);
  expect(inUniverse(ix, clay, "dcs", "ics"), "nor in another case").toBe(false);
  for (const [a, b] of [["form", "extf"], ["ft", "perm"], ["extf", "hid"], ["plant", "tree"]]) {
    const cells = cellsFor(ix, a, b);
    for (const c of CELLS) expect(cells[c].filter((it) => it.role).map((it) => it.n), `${a}|${b} ${c}`).toEqual([]);
  }
  expect(cellsFor(ix, "tree", "ict").both.map((it) => it.n), "a tree that is an indirect cause of this tree").toEqual(["this oak tree of two moments before"]);
  expect(CELLS.flatMap((c) => cellsFor(ix, "cpc", "cpe")[c]).some((it) => it.n === "a dog"), "a dog says nothing about the clay pot's causes").toBe(false);
});

test("a learner's words inside a case: this clay pot, a short name, and what they do not name", () => {
  const name = (t: string, cats: string[], exact?: boolean) => matchFor(ix, t, cats, exact)?.n ?? null;
  const POT = ["cpc", "cpe"];
  expect(name("the clay pot", POT)).toBe("this clay pot");
  expect(name("clay pot", POT)).toBe("this clay pot");
  expect(name("This clay pot", POT)).toBe("this clay pot");
  expect(name("a clay pot", POT), "any clay pot is not this one").toBe("a clay pot");
  expect(name("the clay pot", ["form", "extf"]), "elsewhere the practice items' own").toBe("a clay pot");
  expect(matchItem(ix, "the book")?.role ?? false, "the practice items' book stays theirs").toBe(false);
  expect(name("the book", ["scb", "ccb"])).toBe("this book");
  // the texts' wording with another article
  expect(matchItem(ix, "the clay which is a cause of the clay pot")?.n).toBe("the clay which is a cause of this clay pot");
  expect(matchItem(ix, "the clay which is a cause of a clay pot"), "the clay of any clay pot may be another pot's").toBeNull();
  // short names: the thing of the pair's own case, the one both categories state first
  expect(name("the potter", POT)).toBe("the potter who made this clay pot");
  expect(name("potter", ["dcp", "icp"]), "direct or indirect is stated of the person who makes it").toBe("the person who makes this clay pot");
  expect(name("the clay", POT)).toBe("the clay that became this clay pot");
  expect(name("the clay", ["dcp", "icp"])).toBe("the clay which is a cause of this clay pot");
  expect(name("Shards", POT, true), "a short name counts as the thing's own").toBe("the shards, once this clay pot is broken");
  expect(name("the shards of a pot", POT), "the shards of any pot are not this one's").toBeNull();
  expect(name("the potter's wheel", ["scp", "ccp"])).toBe("the potter's wheel which is a cause of this clay pot");
  expect(name("the fire", ["dcs", "ics"])).toBe("the fire which is a cause of this smoke");
  expect(name("the fire", ["def", "ief"])).toBe("the fire which is an effect of this firewood");
  expect(name("the fire", ["scf", "ccf"])).toBe("this fire");
  expect(name("this fire", ["def", "ief"]), "a thing of another case gives way to the pair's own").toBe("the fire which is an effect of this firewood");
  expect(name("this fire", ["dcs", "ics"])).toBe("the fire which is a cause of this smoke");
  expect(name("the clay which is a cause of this clay pot", ["form", "extf"]), "the full name of a thing of a case is its own wherever it is said").toBe("the clay which is a cause of this clay pot");
  expect(matchFor(ix, "the fire", POT)?.role ?? false, "no fire is stated of the clay pot").toBe(false);
  expect(name("acorn", ["tree", "ict"])).toBe("the acorn which is a cause of this oak tree");
  // "a" and "an" name any such thing, "my" another one
  for (const t of ["a potter", "an acorn", "my hand", "some clay"]) expect(matchFor(ix, t, ["cpc", "dcp", "ict", "tree"])?.role ?? false, t).toBe(false);
  expect(matchFor(ix, "", POT)).toBeNull();
  // two things with one short name never answer a category differently (the builder checks it too)
  const by = new Map<string, Item[]>();
  for (const it of real.items) for (const s of it.short ?? []) by.set(s, [...(by.get(s) ?? []), it]);
  for (const [s, its] of by) for (const c of ABOUT) {
    const said = new Set(its.map((it) => standing(ix, it, c.id)).filter((x) => x !== "open"));
    expect(said.size, `${s} / ${c.id}`).toBeLessThanOrEqual(1);
  }
});

test("Relations: an example is graded where the sources state it, with their ground, and left alone where they do not", () => {
  const p = pair("cpc", "cpe");
  expect(p.relation).toBe("con");
  expect(p.ex?.both).toBeNull();
  expect(judgeText(ix, p, "anb", "the potter")).toEqual({ v: "ok", msg: ["Right. ", "The potter: The potter shaped this clay pot: the potter produced the pot, and the pot did not produce the potter."] });
  expect(judgeText(ix, p, "bna", "the potter")).toEqual({ v: "bad", msg: ["Belongs elsewhere. ", "The potter is A but not B. The potter shaped this clay pot: the potter produced the pot, and the pot did not produce the potter."] });
  expect(judgeText(ix, p, "nei", "the clay pot")).toMatchObject({ v: "ok", msg: ["Right. ", expect.stringContaining("Nothing is its own cause or its own effect")] });
  expect(judgeText(ix, p, "nei", "a dog"), "nothing is stated of a dog: not graded").toBeNull();
  expect(judgeText(ix, p, "nei", "a clay pot"), "any clay pot").toBeNull();
  expect(judgeText(ix, p, "nei", "the horn of a rabbit")?.v).toBe("ok");
  // four possibilities, pots and the causes of this clay pot (Perdue pp. 537-538)
  const four = pair("pot", "cpc");
  expect(four.relation).toBe("4");
  expect(judgeText(ix, four, "both", "the clay pot of the moment before")?.v).toBe("ok");
  expect(judgeText(ix, four, "anb", "this clay pot")?.v, "a pot that is not its own cause").toBe("ok");
  expect(judgeText(ix, four, "bna", "the clay")?.v).toBe("ok");
  expect(judgeText(ix, four, "nei", "the shards")?.v).toBe("ok");
  // the pair grades the term it applies, by its stop's key
  expect(pairGraded(ix, ["dcp", "icp"], true, [label("dcp"), label("icp")])).toEqual([{ cat: "of:Direct cause", ok: true }, { cat: "of:Indirect cause", ok: true }]);
  expect(pairGraded(ix, ["cpc", "ft"], false, [label("cpc"), "functional things"])).toEqual([{ cat: "ft:Cause", ok: false }, { cat: "ft", ok: false }]);
  expect(pairGraded(ix, ["pot", "cpc"], true, ["pots", label("cpc")]), "pots apply no term").toEqual([{ cat: "ft:Cause", ok: true }]);
});

test("the clay pot's causes and effects with forms: each opens with its kind of cause, and a person or a mind of the case says why it is not a form", () => {
  const at = (a: string, b: string) => pairStage(ix, a, b, upTo(12));
  for (const f of ["form", "extf"]) expect(["cpc", "cpe", "dcp", "ccp"].map((c) => at(c, f)), f).toEqual([7, 7, 8, 9]);
  const p = pair("cpc", "form"), potter = "The potter shaped this clay pot: the potter produced the pot, and the pot did not produce the potter. A potter is a person, and a person is not a form: the person's body is.";
  expect(p.relation).toBe("4");
  expect(judgeText(ix, p, "both", "the clay")?.v).toBe("ok");
  expect(judgeText(ix, p, "anb", "the potter")).toEqual({ v: "ok", msg: ["Right. ", "The potter: " + potter] });
  expect(judgeText(ix, p, "both", "the potter")).toEqual({ v: "bad", msg: ["Belongs elsewhere. ", "The potter is A but not B. " + potter] });
  expect(judgeText(ix, p, "bna", "the shards")?.v).toBe("ok");
  expect(judgeText(ix, p, "nei", "seeing the pot")).toMatchObject({ v: "ok", msg: ["Right. ", expect.stringMatching(/Seeing is a mind, and a mind is not a form\.$/)] });
  expect(judgeText(ix, p, "bna", "a wooden chair"), "a form, but nobody says whether it is a cause of the pot").toBeNull();
  expect(judgeText(ix, pair("ccp", "extf"), "both", "the hand"), "a hand is a form, and whether an external one is left alone").toBeNull();
  // the ground is of the course's own category, so a question about the case still has its rows from the case
  const seeing = item("seeing this clay pot"), rows = itemRows(ix, seeing, upTo(9));
  expect(rows.find((r) => r.cat === "form")).toMatchObject({ answer: false, why: "Seeing is a mind, and a mind is not a form." });
  for (let s = 0; s < 30; s++) expect(caseQuestionRows(ix, seeing, seeded(s), 6, rows)!.filter((r) => ix.CAT[r.cat].kind === "everyday").length).toBeGreaterThanOrEqual(5);
});

test("the terms taught of one thing: one stop each, their categories wait for it, and cause and effect come as names of functional things", () => {
  const T0 = "2026-12-05T00:00:00.000Z";
  expect(stopCat(ix, "of:Direct cause")).toEqual({ id: "of:Direct cause", kind: "dudra", term: "Direct cause", labels: [], phrases: [], type: "direct cause", st: 8 });
  expect(stopCat(ix, "of:Substantial cause")).toMatchObject({ term: "Substantial cause", st: 9 });
  expect(stopCat(ix, "of:Nothing")).toBeNull();
  expect(stopCat(ix, "of:Form"), "a term no category applies to one thing").toBeNull();
  expect([askedKey(ix, "dcp", label("dcp")), askedKey(ix, "cpc", null), askedKey(ix, "pot", "pots"), askedKey(ix, "ft", "causes"), askedKey(ix, "ft", "functional things")])
    .toEqual(["of:Direct cause", "ft:Cause", "pot", "ft:Cause", "ft"]);
  expect([...termCats(ix, new Set(["of:Direct cause", "ft:Cause"]))]).toEqual(["ft", "cpc", "dcp", "dcs"]);
  // a learner with every term up to stage 6 settled, at stage 7
  let it = freshIntro();
  for (let s = 1; s <= 6; s++) for (const id of stageTerms(ix, s)) it = stopShown(it, id, T0);
  it = { ...it, next: 0, terms: Object.fromEntries(Object.entries(it.terms).map(([k, t]) => [k, { ...t, box: 3 }])) };
  const on = upTo(7);
  expect(introduced(it, ix.CAT.cpc), "the causes of this clay pot wait for the stop of cause").toBe(false);
  expect(catOpen(ix.CAT.cpc, on, unmet(ix, it, on))).toBe(false);
  expect(catOpen(ix.CAT.pot, on, unmet(ix, it, on)), "pots wait for nothing").toBe(true);
  expect(nextStop(ix, it, on)).toEqual({ cat: "ft:Cause", why: "new" });
  it = stopShown(it, "ft:Cause", T0);
  expect(introduced(it, ix.CAT.cpc)).toBe(true);
  expect(catOpen(ix.CAT.cpc, on, unmet(ix, it, on))).toBe(true);
  expect(catOpen(ix.CAT.cpe, on, unmet(ix, it, on)), "effect has its own stop").toBe(false);
  expect(stageMet(ix, it, 7)).toBe(false);
  it = stopShown(it, "ft:Effect", T0);
  expect(stageMet(ix, it, 7)).toBe(true);
  expect(catOpen(ix.CAT.dcp, upTo(8), unmet(ix, it, upTo(8)))).toBe(false);
  it = stopShown(it, "of:Direct cause", T0);
  expect(["dcp", "dcs", "icp"].map((c) => catOpen(ix.CAT[c], upTo(8), unmet(ix, it, upTo(8)))), "one stop opens the direct causes of every case").toEqual([true, true, false]);
  // where the terms sit: the divisions of cause come as their stops do; the six causes of the greater presentation are not divisions the stops follow
  expect(termTree(ix, freshIntro(), "Cause")).toEqual({ up: [], kids: [], more: true, parts: [] });
  expect(termTree(ix, it, "Cause")).toMatchObject({ kids: ["Direct cause"], more: true, parts: [] });
  expect(termTree(ix, it, "Direct cause").up).toEqual([{ name: "Cause", met: true }]);
});

test("the stop of a term taught of one thing shows the things of its cases, a second case before a second thing of the first, each with its ground", () => {
  const got = (t: string) => cardExamples(ix, null, t);
  expect(got("Cause").map((x) => x.n)).toEqual(["the clay that became this clay pot", "the potter who made this clay pot", "this clay pot of the moment before"]);
  expect(got("Direct cause").map((x) => x.n)).toEqual(["the clay which is a cause of this clay pot", "the fire which is a cause of this smoke", "the person who makes this clay pot"]);
  expect(got("Indirect cause").map((x) => x.n)).toEqual(["the dry clay which is a cause of this clay pot", "the firewood which is a cause of this smoke", "the acorn which is a cause of this oak tree"]);
  expect(got("Direct effect")).toEqual([{ n: "the fire which is an effect of this firewood", st: 8, gloss: "This firewood produces the fire with nothing in between: a direct effect." }]);
  expect(got("Substantial cause").map((x) => x.n)).toEqual(["the clay that became this clay pot", "the paper which is a cause of this book", "the seed which is a cause of this sprout"]);
  expect(got("Cooperative condition").map((x) => x.n)).toEqual(["the potter who made this clay pot", "the author who wrote this book", "the water which is a cause of this sprout"]);
  for (const t of ["Cause", "Effect", "Direct cause", "Indirect cause", "Direct effect", "Indirect effect", "Substantial cause", "Cooperative condition"]) {
    const stage = Math.min(...ABOUT.filter((c) => c.stop?.endsWith(":" + t)).map(catStage));
    for (const x of got(t)) { expect(x.gloss, `${t}: ${x.n}`).toBeTruthy(); expect(x.st, `${t}: ${x.n}`).toBeLessThanOrEqual(Math.max(stage, 9)); }
    expect(got(t).length, t).toBeGreaterThan(0);
  }
  expect(got("Functional thing").some((x) => item(x.n).role), "other terms keep the practice items' own things").toBe(false);
});

test("Categories and Find an instance: a thing of a case is asked about its case, with the ground on each row", () => {
  const pick = item("the pickax used to dig the clay which is a cause of this clay pot");
  const rows = itemRows(ix, pick, upTo(8)), by = Object.fromEntries(rows.map((r) => [r.cat, r]));
  expect([by.cpc.answer, by.cpe.answer, by.dcp.answer, by.icp.answer, by.pot.answer]).toEqual([true, false, false, true, false]);
  expect(by.icp).toMatchObject({ reason: "", why: "It produces this clay pot only through the clay it dug: an indirect cause." });
  expect(rows.some((r) => r.cat === "dcs" || r.cat === "red"), "no row for what is open").toBe(false);
  expect(rows.some((r) => r.cat === "scp"), "nor for a stage that is not on").toBe(false);
  for (let s = 0; s < 30; s++) {
    const six = caseQuestionRows(ix, pick, seeded(s), 6, rows)!;
    expect(six.length).toBe(6);
    const of = six.filter((r) => groundOf(pick, r.cat));
    expect(of.length, "all but one row from the case").toBe(5);
    expect(of.some((r) => r.answer) && of.some((r) => !r.answer), "one of each answer").toBe(true);
  }
  let cases = 0;
  for (let s = 0; s < 200; s++) {
    const q = drawPlace(ix, null, { stages: [8], rng: seeded(s) });
    if (!q?.thing.item?.role) continue;
    cases++;
    expect(q.rows.filter((r) => ix.CAT[r.cat].listed).length, q.thing.n).toBeGreaterThan(0);
  }
  expect(cases).toBeGreaterThan(20);
  // Find an instance
  const q = instanceQuestion(ix, ["icp"], seeded(2), [8]);
  expect(q).toMatchObject({ possible: true, known: ["the dry clay which is a cause of this clay pot", pick.n, "this clay pot of two moments before"] });
  expect(gradeInstance(ix, q, { text: "the pickax" }, null, seeded(3))).toMatchObject({ v: "ok", thing: pick.n, rows: [{ cat: "icp", answer: true, why: by.icp.why }] });
  expect(gradeInstance(ix, q, { text: "the clay" }, null, seeded(3))).toMatchObject({ v: "bad", thing: "the clay which is a cause of this clay pot", rows: [{ answer: false, why: "The pot is shaped from this clay with nothing in between: a direct cause." }] });
  expect(gradeInstance(ix, q, { text: "a dog" }, null, seeded(3))).toMatchObject({ v: "open", rows: [{ answer: null, reason: "whether it is an indirect cause of this clay pot is not settled here" }] });
});

test("what Claude is told: the category applies a term to one thing, what is stated of a thing and what is not", () => {
  expect(catFacts(ix, "dcp", label("dcp"))).toMatchObject({ label: "direct causes of this clay pot", everyday_category: true, about_one_thing: expect.stringContaining("only the things the sources state"), applies_the_term: { term: "Direct cause" } });
  expect(catFacts(ix, "pot", "pots")).not.toHaveProperty("applies_the_term");
  expect(catFacts(ix, "wooden", "wooden things"), "other everyday categories as before").toEqual({ label: "wooden things", everyday_category: true, maps_to: ix.CAT.wooden.type });
  const classify = tutorTools(ix).find((t) => t.name === "classify_example")!;
  const pick = classify.execute({ thing: "the pickax used to dig the clay which is a cause of this clay pot" }) as Record<string, unknown>;
  expect(pick.categories).toEqual(expect.arrayContaining(["causes of this clay pot", "indirect causes of this clay pot", "cooperative conditions of this clay pot"]));
  expect(pick.stated_not_to_be_in).toEqual(["pots", "effects of this clay pot", "direct causes of this clay pot", "substantial causes of this clay pot"]);
  expect(pick.stated_in_the_sources).toHaveLength(4);
  expect(pick.note).toMatch(/named by its part in one case/);
  const dog = classify.execute({ thing: "a dog" }) as Record<string, unknown>;
  for (const k of ["stated_not_to_be_in", "stated_in_the_sources", "note"]) expect(dog, k).not.toHaveProperty(k);
  // the card of a pair: an example of the practice items of which nothing is stated is marked so, and a thing of the case comes with its ground
  const p = pair("cpc", "cpe");
  const u = { rel: "con", cells: { both: { t: "", none: true }, anb: { t: "the potter" }, bna: { t: "shards" }, nei: { t: "a dog" } }, res: { cells: { both: { v: "ok" }, anb: { v: "ok" }, bna: { v: "ok" }, nei: { v: "cmp" } } } } as unknown as AnswerView;
  const card = cardBody(ix, p, u);
  expect(card).toContain('"applies_the_term":{"term":"Cause"}');
  expect(card).toContain("[in the practice items as: the potter who made this clay pot, type Person; stated in the sources: The potter shaped this clay pot");
  expect(card).toContain("[in the practice items as: a dog, type Person; the sources state nothing on whether it is a cause of this clay pot or whether it is an effect of this clay pot, so the app does not grade it there and neither do you]");
});

test("a daily practice round on a pair about one thing: a thing of the case, the two side by side, and statement by statement, with no syllogism", () => {
  const o = { stages: upTo(9), rng: seeded(3) };
  // causes and effects of this clay pot have nothing in common: nothing to name, so a thing is judged; no syllogism says such a category
  const apart = pairRound(ix, "cpc", "cpe", { ...o, first: "categories", two: "practice" })!;
  expect(apart.steps.map((s) => s.given.exercise)).toEqual(["categories", "practice", "debate"]);
  expect(pairRound(ix, "cpc", "cpe", { ...o, first: "instance", two: "debate" })!.steps.map((s) => s.given.exercise), "nothing is both: a thing is judged instead").toEqual(["categories", "practice", "debate"]);
  const judged = apart.steps[0].given as { exercise: "categories"; thing: string };
  expect(item(judged.thing).role, judged.thing).toBe(true);
  for (const s of apart.steps) expect(givenQuestion(ix, s.given, o), stepKey(s)).not.toBeNull();
  expect(apart.steps.slice(1).map((s) => s.tie)).toEqual(["Two of the categories you just judged " + judged.thing + " by, now side by side.", "The same pair, now statement by statement."]);
  // a substantial cause is a cause: something can be named, and with Find in the mix the round ends on a pair of the learner's own
  expect(pairRound(ix, "cpc", "scp", { ...o, first: "instance", two: "debate" })!.steps.map((s) => s.given.exercise)).toEqual(["instance", "practice", "debate"]);
  expect(pairRound(ix, "cpc", "scp", { ...o, mix: SESSION_EXERCISES, first: "instance", two: "debate", last: "find" })!.steps.map((s) => s.given.exercise)).toEqual(["instance", "debate", "find"]);
  // with two exercises that can ask it left in the mix, a round of two; with one, none
  expect(pairRound(ix, "cpc", "cpe", { ...o, mix: ["syllogism", "categories", "practice"] })!.steps.map((s) => s.given.exercise)).toEqual(["categories", "practice"]);
  expect(pairRound(ix, "cpc", "cpe", { ...o, mix: ["syllogism", "practice"] })).toBeNull();
  // before the stop of the term a category applies, the pair is in no round
  expect(pairRound(ix, "cpc", "cpe", { ...o, words: { unmet: new Set(["cpe"]) } })).toBeNull();
  // the thing of a case is asked about its case first: the given categories and the rest of what the sources state of it, then a few of its classes
  for (let s = 1; s <= 10; s++) {
    const q = givenPlace(ix, "the potter who made this clay pot", ["cpc", "cpe"], { stages: upTo(9), rng: seeded(s) })!;
    const stated = q.rows.filter((r) => groundOf(item("the potter who made this clay pot"), r.cat));
    expect(stated.map((r) => r.cat), "seed " + s).toEqual(expect.arrayContaining(["cpc", "cpe"]));
    expect(stated.length, "seed " + s).toBeGreaterThanOrEqual(3);
    expect(q.rows.length, "seed " + s).toBeLessThanOrEqual(6);
    for (const r of q.rows) expect(standing(ix, item("the potter who made this clay pot"), r.cat), r.cat).not.toBe("open");
  }
  // drawn from the newest stage, a session at stage 7 has a round on cause and effect; what was missed in it comes back only as another exercise can ask it
  for (let s = 1; s <= 6; s++) {
    const plan = planSession(ix, { stages: upTo(7), rng: seeded(s), from: "new" }), about = plan.rounds.filter((t) => t.cats.some((id) => ix.CAT[id].listed));
    expect(about.length, "seed " + s).toBeGreaterThanOrEqual(1);
    for (const t of about) for (const st of t.steps) {
      expect(st.given.exercise, "seed " + s).not.toBe("syllogism");
      for (const back of comeBacks(ix, plan, new Set([stepKey(st)]), { stages: upTo(7), rng: seeded(s) })) expect(["instance", "categories"], stepKey(back)).toContain(back.given.exercise);
    }
  }
});

test("Find an instance, checked by Claude: of a thing the sources say nothing about, Claude is told to leave the category open, and the answer stays unchecked", () => {
  const q = instanceQuestion(ix, ["cpc"], seeded(1), upTo(9));
  const view = (text: string) => { const ir = gradeInstance(ix, q, { text }, null, seeded(1)); return { ir, a: { said: text, v: ir.v, thing: ir.thing, from: ir.from, rows: ir.rows.map((r) => ({ label: r.label, answer: r.answer, reason: r.reason, why: r.why })) } }; };
  // a thing the app knows and the sources say nothing about for this pot, and one the app does not know
  for (const text of ["a dog", "the kiln this pot was fired in"]) {
    const { ir, a } = view(text);
    expect(ir.v, text).toBe("open");
    const body = instanceBody(ix, q, a);
    expect(body, text).toContain('"about_one_thing":"It holds only the things the sources state of this one thing.');
    expect(body, text).toContain(`About one thing: ${JSON.stringify(q.labels[0])} holds only what the sources state of that thing.`);
    expect(body, text).toContain('end that line with " => unsure"');
    // Claude's line leaves it open: the result stays unchecked, with Claude's words on the row
    const after = applyInstanceVerdict(q, ir, q.labels[0] + ": the sources name the clay, the potter and the pot of the moment before, and say nothing of this => unsure")!;
    expect(after.v, text).toBe("open");
    expect(after.rows[0]).toMatchObject({ answer: null, by: "claude" });
  }
  // what the sources state is the app's to say: no check is asked for it, and the card of a set without such a category has no such line
  expect(view("the potter").ir.v).toBe("ok");
  const plain = instanceQuestion(ix, ["form"], seeded(1), upTo(9)), ir = gradeInstance(ix, plain, { text: "a made-up thingamajig" }, null, seeded(1));
  expect(instanceBody(ix, plain, { said: "a made-up thingamajig", v: ir.v, thing: ir.thing, from: ir.from, rows: [] })).not.toContain("About one thing");
});

test("a set of Find an instance with a category about a case and another beside it keeps the things of the case", () => {
  for (const n of ["the clay which is a cause of this clay pot", "the potter who made this clay pot"]) {
    expect(inAll(ix, item(n), ["cpc", "ft"]), n).toBe(true);
    expect(inAll(ix, item(n), ["ft", "cpc"]), n + ", either order").toBe(true);
    expect(inAll(ix, item(n), ["ft"]), n + ": no case asked").toBe(false);
  }
  const tree = real.items.filter((it) => it.role && it.c.includes("ict") && it.c.includes("tree"));
  expect(tree.length).toBeGreaterThan(0);
  for (const it of tree) expect(inAll(ix, it, ["ict", "tree"]), it.n).toBe(true);
});

test("a Categories question of three rows on a thing of a case has its two \"no\" rows", () => {
  const pick = item("the pickax used to dig the clay which is a cause of this clay pot"), rows = itemRows(ix, pick, upTo(8));
  for (let s = 0; s < 40; s++) {
    const three = caseQuestionRows(ix, pick, seeded(s), 3, rows);
    expect(three, String(s)).not.toBeNull();
    expect(three!.length).toBe(3);
    expect(three!.filter((r) => !r.answer).length, String(s)).toBeGreaterThanOrEqual(2);
    expect(three!.some((r) => r.answer)).toBe(true);
  }
});

test("Claude's yes or no settles nothing in a category about one thing that the sources leave open; a class that rules a thing out still does", () => {
  // Find an instance: the row stays open, with Claude's words
  const q = instanceQuestion(ix, ["cpc"], seeded(1), upTo(9)), ir = gradeInstance(ix, q, { text: "a dog" }, null, seeded(1));
  expect(ir.v).toBe("open");
  const yes = applyInstanceVerdict(q, ir, q.labels[0] + ": a dog helped the potter => yes", ix)!;
  expect(yes.v).toBe("open");
  expect(yes.rows[0]).toMatchObject({ answer: null, by: "claude", reason: "a dog helped the potter" });
  expect(applyInstanceVerdict(q, ir, q.labels[0] + ": a dog is no cause of it => no", ix)!.rows[0].answer).toBeNull();
  // Relations and Pervasions: the side about one thing is unsure, the other side as Claude says
  const p = pair("cpc", "ft"), d = { ix, p, terms: { a: "a cause of this clay pot", b: "a functional thing" } };
  expect(parseVerdicts("both: a dog | class: Animal | A yes: it guarded the workshop | B yes: it is impermanent", d)).toEqual([{ cell: "both", answer: "unsure" }]);
  expect(parseVerdicts("A not B: a dog | class: Animal | A yes: it guarded the workshop | B yes: it is impermanent", d), "the other side alone rules it out").toEqual([{ cell: "anb", answer: "no" }]);
  expect(parseVerdicts("both: space | class: Uncomposed space | A no: it produces nothing | B no: it is permanent", d), "a permanent thing is no cause").toEqual([{ cell: "both", answer: "no" }]);
  expect(parseVerdicts("both: a dog => yes", d), "a line without its sides").toEqual([{ cell: "both", answer: "unsure" }]);
  expect(parseVerdicts("both: a dog => yes", { ix, p: pair("form", "extf"), terms: { a: "a form", b: "an external form" } }), "elsewhere as before").toEqual([{ cell: "both", answer: "yes" }]);
});

test("where the result names a reference example of a case in place of the learner's, it gives the ground the sources state", () => {
  const p = pair("cpc", "cpe"), ref = p.ex!.anb!;
  expect(item(ref).role).toBe(true);
  const ground = groundsOf(item(ref), ["cpc", "cpe"]).join(" ").replace(/\.$/, "");
  expect(ground).not.toBe("");
  const empty = { t: "", none: false }, rel = grade(ix, p, { rel: "con", cells: { both: empty, anb: empty, bna: empty, nei: empty } } as never);
  expect(rel.cells.anb.msg).toEqual(["Missing. For example: ", ref + ". " + ground]);
  const none = grade(ix, p, { rel: "con", cells: { both: empty, anb: { t: "", none: true }, bna: empty, nei: empty } } as never);
  expect(none.cells.anb.msg).toEqual(["Counter-example: ", ref + ". " + ground]);
  const debate = gradeDebate(ix, p, { rel: "con", ans: [0, 1, 2, 3].map(() => ({ say: "why", text: "" })) } as never);
  expect(debate.cells.anb.msg[1]).toBe("For example: " + ref + ". " + ground + ".");
  // a reference example that is no thing of a case is named as before
  const plain = pair("form", "extf"), key = plain.ex!.both!;
  expect(grade(ix, plain, { rel: plain.relation, cells: { both: empty, anb: empty, bna: empty, nei: empty } } as never).cells.both.msg).toEqual(["Missing. For example: ", key]);
});

test("the progress document keeps its stages readable by an app from before the renumbering", () => {
  expect(toNineStages(upTo(12))).toEqual(upTo(9));
  expect(toNineStages(upTo(15))).toEqual(upTo(12));
  expect(toNineStages(upTo(9)), "the new stages have no place there").toEqual(upTo(6));
  expect(toNineStages([7, 8]), "stage 6 stands for them alone").toEqual([6]);
  expect(toNineStages([3, 11])).toEqual([3, 8]);
  // what such an app writes back is renumbered once, to where the learner was, with causes and effects on where a stage of the minds is
  for (const on of [upTo(12), upTo(15), [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11]]) expect(learnerStages(fromNineStages(toNineStages(on))), on.join()).toEqual(on);
});

test("pots is listed only to keep its pairs few: a pot the app does not know, such as a teapot, is Claude's to check as in any everyday category", () => {
  expect(ix.CAT.pot.listed).toBe(true);
  expect(catFacts(ix, "pot", "pots")).toEqual({ label: "pots", everyday_category: true, maps_to: ix.CAT.pot.type });
  expect(catFacts(ix, "cpc", "causes of this clay pot")).toHaveProperty("about_one_thing");
  const q = instanceQuestion(ix, ["pot"], seeded(1), upTo(9)), ir = gradeInstance(ix, q, { text: "a teapot" }, null, seeded(1));
  expect(ir.v).toBe("open");
  const a = { said: "a teapot", v: ir.v, thing: ir.thing, from: ir.from, rows: ir.rows.map((r) => ({ label: r.label, answer: r.answer, reason: r.reason, why: r.why })) };
  expect(instanceBody(ix, q, a)).not.toContain("About one thing");
  const yes = applyInstanceVerdict(q, ir, q.labels[0] + ": a teapot is a pot for tea => yes", ix)!;
  expect(yes.rows[0]).toMatchObject({ answer: true, by: "claude" });
  expect(parseVerdicts("both: a clay pot | class: Clay pot | A yes: it is a pot | B yes: the pot of a moment ago produced this one", { ix, p: pair("pot", "cpc"), terms: { a: "a pot", b: "a cause of this clay pot" } }), "the side about this clay pot stays unsure").toEqual([{ cell: "both", answer: "unsure" }]);
});

test("an older app that writes the progression back takes no stage away: a device keeps its own while the old numbers say the same", () => {
  expect(stagesFromNine(upTo(6), upTo(8)), "0 to 8 is 0 to 6 in the old numbers").toEqual(upTo(8));
  expect(stagesFromNine([6], [7, 8])).toEqual([7, 8]);
  expect(stagesFromNine(upTo(8), [...upTo(6), 10, 11]), "causes and effects switched off stay off").toEqual([...upTo(6), 10, 11]);
  expect(stagesFromNine(upTo(7), upTo(8)), "the learner moved up on the older app").toEqual(upTo(10));
  expect(stagesFromNine(upTo(4), upTo(8)), "or down").toEqual(upTo(4));
  expect(stagesFromNine(upTo(8), [0]), "a new device takes the account's").toEqual(upTo(11));
  expect(stagesFromNine(undefined, upTo(8)), "nothing stored").toEqual([]);
});

test("the card leaves whether a known thing is a pot to Claude, and says of a category about one thing that the sources state nothing", () => {
  const cells = { both: { t: "", none: true }, anb: { t: "a dog" }, bna: { t: "", none: true }, nei: { t: "", none: true } }, v = { v: "open" };
  const u = { rel: "con", cells, res: { cells: { both: v, anb: v, bna: v, nei: v }, relOk: false, open: true } } as unknown as AnswerView;
  const card = cardBody(ix, { ...pair("pot", "metal"), own: true }, u);
  expect(card).toContain("[in the practice items as: a dog, type Person]");
  expect(cardBody(ix, pair("pot", "cpc"), u)).toContain("[in the practice items as: a dog, type Person; the sources state nothing on whether it is a cause of this clay pot, so");
});
