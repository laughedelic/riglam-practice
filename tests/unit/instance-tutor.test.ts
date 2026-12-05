// src/ai-shared/instance.ts: what the tutor is told about a set of Find an instance. The card is made from sets of the real open data and the page's own grading,
// so it says what the page says.
import { expect, test } from "vitest";
import { GUIDE, makeIndex } from "../../src/ai-shared";
import type { DrillData } from "../../src/ai-shared";
import { INSTANCE_ASK, INSTANCE_CHECK, INSTANCE_NOTE, instanceAsk, instanceBody, instanceCard, instanceCats } from "../../src/ai-shared/instance";
import type { InstanceAnswerView } from "../../src/ai-shared/instance";
import { gradeInstance, instanceQuestion } from "../../src/domain/instance";
import type { InstanceQuestion } from "../../src/domain/instance";
import { applyInstanceVerdict } from "../../src/domain/instance";
import openData from "../../src/data/drill-data.json";

const real = makeIndex(openData as unknown as DrillData);
const fixed = () => 0.5;
const view = (q: InstanceQuestion, text: string | null): InstanceAnswerView => {
  const ir = gradeInstance(real, q, text === null ? { none: true } : { text }, null, fixed);
  return { said: text, v: ir.v, thing: ir.thing, from: ir.from, rows: ir.rows.map((r) => ({ label: r.label, answer: r.answer, reason: r.reason, why: r.why })) };
};
const someCat = (kind: "dudra" | "everyday") => real.DATA.cats.find((c) => c.kind === kind && real.DATA.items.some((it) => it.c.includes(c.id)))!.id;

test("a thing the app does not know: the card names the categories, says something can be in them and that the app cannot place it, and asks for a verdict line each", () => {
  const q = instanceQuestion(real, [someCat("dudra"), someCat("everyday")], fixed), a = view(q, "a made-up thingamajig");
  expect(a.v).toBe("open");
  const body = instanceBody(real, q, a);
  expect(body.startsWith(INSTANCE_NOTE)).toBe(true);
  for (const l of q.labels) expect(body).toContain(`"label":${JSON.stringify(l)}`);
  expect(body).toContain("Can something be in all of them: yes");
  expect(body).toContain('The learner named: "a made-up thingamajig" (the app does not know it).');
  expect(body).toContain("App verdict: not settled");
  expect(instanceAsk(a)).toBe(INSTANCE_CHECK);
  expect(INSTANCE_CHECK).toContain('" => yes"');
  expect(instanceCard(real, q, a).startsWith(GUIDE + "\n\n" + body)).toBe(true);
  expect(instanceCats(q)).toEqual(q.cats);
});

test("a settled answer is explained, with the app's rows; a set nothing can be in gives the reason", () => {
  const q = instanceQuestion(real, [someCat("dudra")], fixed), name = q.known[0];
  const a = view(q, name);
  expect(a.v).toBe("ok");
  const body = instanceBody(real, q, a);
  expect(body).toContain("(the practice item " + JSON.stringify(name));
  expect(body).toContain("The app's rows:\n- " + q.labels[0] + ": yes");
  expect(instanceAsk(a)).toBe(INSTANCE_ASK);
  const apart = { ...q, possible: false, known: [], apart: { why: "Nothing is both a form and a consciousness." } };
  expect(instanceBody(real, apart, { ...a, said: null, v: "ok", rows: [] })).toContain("Can something be in all of them: no: Nothing is both a form and a consciousness.\nThe learner said that nothing is in all of them.");
});

test("Claude's check, in the form the request asks for, settles an answer the app left open", () => {
  const q = instanceQuestion(real, [someCat("dudra"), someCat("everyday")], fixed), ir = gradeInstance(real, q, { text: "a made-up thingamajig" }, null, fixed);
  const text = q.labels.map((l) => l[0].toUpperCase() + l.slice(1) + ": it is one => yes").join("\n") + "\nExplanation: none.";
  expect(applyInstanceVerdict(q, ir, text)).toMatchObject({ v: "ok", by: "claude" });
});
