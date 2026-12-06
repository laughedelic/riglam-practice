// Find an instance: one to three categories are shown, and the learner names something that is all of them, or says that nothing is. The rules
// (which sets are asked, what is right and why) are in src/domain/instance.ts; this is the page around them: the screen state and the saved
// answer. An answer is kept in the collection "answers" with `mode: "instance"`, so it is stored and synced like the others, and the lists that
// mean the Relations exercise leave it out (practice/universe.js, answerList). The exercise is drawn by path/instance.tsx.
import { state } from "../state.js";
import { persist } from "../practice/answers.js";
import { explainByItself } from "../ai/tutor.js";
import { freshUi } from "../practice/queue.js";
import { catsStageNow, shareNow, stageStep } from "../practice/stage-offer.ts";
import { gradeTerms, openNow, unmetNow } from "../practice/stops.ts";
import { render, top0 } from "../shell/render.js";
import { drawInstance, gradeInstance, instanceExample, instanceGraded, instanceKey } from "../../domain/instance.ts";
import { timeUpView } from "../../domain/sprint.ts";
import { guidance } from "../practice/guided.ts";
import { givenRanOut, nextGiven } from "../practice/given.ts";
import type { InstanceQuestion, InstanceResult } from "../../domain/instance.ts";
import type { DataIndex } from "../../ai-shared/lookup.ts";
import type { InstanceDoc, Ui } from "../types.ts";

/** How many sets asked lately the draw passes over. */
const RECENT = 16;
const GRADE: Record<InstanceResult["v"], InstanceDoc["grade"]> = { ok: "ok", bad: "bad", open: "pend" };
/** The page's state is the data index the rules take (types.ts, State), once the data is in. */
const ix = () => state as unknown as DataIndex;

/** A new attempt: what is written (`said`), or "nothing is" (`none`); `ir` is the result once checked. */
export function freshInstanceUi(): Ui {
  return Object.assign(freshUi(), { inst: true, said: "", none: false, ir: null as InstanceResult | null, focusIn: true }) as unknown as Ui;
}
/** The set on screen, or undefined while the data has none to ask. */
export const shownSet = (): InstanceQuestion | undefined => (state.cur && state.cur.inst ? state.cur.iq : undefined);

/** Draws the next set at the stages that are on, leaning away from the ones asked lately and towards the terms of the stage that are not right yet (practice/stops.ts). */
export function advanceInstance(): void {
  const q = state.DATA ? drawInstance(ix(), { rng: Math.random, avoid: new Set(state.instRecent), stages: state.stages, unmet: unmetNow(), open: openNow(), newShare: shareNow() }) : null;
  if (q) state.instRecent = [...state.instRecent, instanceKey(q.cats)].slice(-RECENT);
  state.cur = { p: null as never, inst: true, iq: q ?? undefined };
  state.ui = freshInstanceUi(); state.mode = "quiz";
}
/** Skip: another set, with nothing kept. */
export function skipInstance(): void { advanceInstance(); render(); top0(); }

/** Whether this attempt has begun: something written, or "nothing is" said. */
export const instanceBegun = (u: Ui): boolean => !!String(u.said || "").trim() || !!u.none;

const live = () => { const u = state.ui; return u && u.inst && !u.checked ? u : null; };
/** The words in the field; writing takes back a "nothing is". */
export function writeInstance(text: string): void {
  const u = live(); if (!u) return;
  u.said = text; u.none = false;
}
/** "Nothing is": the answer that nothing is all of them; again, back to writing. */
export function sayNothing(on = true): void {
  const u = live(); if (!u) return;
  u.none = on; if (on) u.said = "";
  render();
}

/**
 * Time up (Sprint, shell/timers.js): what is written, or "nothing is", stands and is checked. With nothing there it is a miss, with nothing kept: at Detailed and Hints the answer
 * is shown (`gave`: a thing of the course that fits, or that nothing can be; path/instance.tsx) and Next goes on, at None the next set comes (domain/sprint.ts, timeUpView).
 */
export function timeUpInstance(): void {
  const u = live(); if (!u) return;
  if (!instanceBegun(u)) {
    givenRanOut();                               // (a miss with nothing kept: a given set's giver hears of it)
    const q = shownSet(), example = q && q.possible ? instanceExample(ix(), q) : null;
    if (q && (example || !q.possible) && timeUpView(guidance("instance")) !== "skip") {
      u.ranOut = true; u.gave = true; u.checked = true; u.ir = { v: "bad", thing: "", from: null, rows: [], example };
      render(); top0(); return;
    }
    if (!nextGiven(true)) advanceInstance();     // a given set: the one who gave it says what comes
    render(); top0(); return;
  }
  u.ranOut = true;
  checkInstance();
}
const docId = () => "instance-" + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
/** Check: grades what was written, or "nothing is"; the result shows and the answer is kept. */
export function checkInstance(): void {
  const u = live(), q = shownSet(), said = String((u && u.said) || "").trim();
  if (!u || !q || (!u.none && !said)) return;
  const ir = gradeInstance(ix(), q, u.none ? { none: true } : { text: said }, state.EX);
  u.ir = ir; u.checked = true;
  gradeTerms(instanceGraded(q, ir, !!u.none, ix()), false);     // a right answer proves each course term of the set; a mistake is mostly about knowing the thing, so it counts for none (practice/stops.ts)
  if (ir.v !== "open") stageStep("instance", catsStageNow(q.cats), ir.v === "ok");     // the run towards the next stage (practice/stage-offer.ts)
  const doc: InstanceDoc = {
    pairId: docId(), mode: "instance", cats: q.cats, labels: q.labels, possible: q.possible, said: u.none ? null : said,
    ...(ir.from ? { thing: ir.thing } : {}), grade: GRADE[ir.v], ...(u.ranOut ? { timeout: true } : {}), at: new Date().toISOString(),
  };
  render(); top0();
  // (kept also where nothing is stored: persist() tells the giver of a given question, and writes only where there is storage)
  u.saveId = doc.pairId; u.doc = doc as never;     // the stored shape of Find an instance is not a pair's (types.ts); persist() only reads its keys
  persist(u, "Your answer");
  explainByItself(u);     // with Explanations by Claude on Every answer, the check or the explanation comes by itself (instance/tutor.ts)
}
