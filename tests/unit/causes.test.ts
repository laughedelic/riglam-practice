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
import { gradeInstance, instanceQuestion } from "../../src/domain/instance";
import { caseQuestionRows, drawPlace, itemRows } from "../../src/domain/place";
import { CELLS } from "../../src/ai-shared";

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

test("the pool asks the 21 pairs the sources settle, with the relation they state, and no other pair of such a category", () => {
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
  // a pair the sources do not state is not asked: the direct causes of the clay pot against the causes of the smoke, or against forms
  expect(judgeable(ix, "dcp", "dcs")).toBe(false);
  expect(judgeable(ix, "dcp", "form")).toBe(false);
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
  expect(matchItem(ix, "the clay which is a cause of a clay pot")?.n).toBe("the clay which is a cause of this clay pot");
  // short names: the thing of the pair's own case, the one both categories state first
  expect(name("the potter", POT)).toBe("the potter who made this clay pot");
  expect(name("potter", ["dcp", "icp"]), "direct or indirect is stated of the person who makes it").toBe("the person who makes this clay pot");
  expect(name("the clay", POT)).toBe("the clay that became this clay pot");
  expect(name("the clay", ["dcp", "icp"])).toBe("the clay which is a cause of this clay pot");
  expect(name("Shards", POT, true), "a short name counts as the thing's own").toBe("the shards, once this clay pot is broken");
  expect(name("the potter's wheel", ["scp", "ccp"])).toBe("the potter's wheel which is a cause of this clay pot");
  expect(name("the fire", ["dcs", "ics"])).toBe("the fire which is a cause of this smoke");
  expect(name("the fire", ["def", "ief"])).toBe("the fire which is an effect of this firewood");
  expect(name("the fire", ["scf", "ccf"])).toBe("this fire");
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
