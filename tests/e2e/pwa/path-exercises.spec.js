// The exercises on the Path (src/app/path) beyond Relations: Syllogisms, Pervasions, Find a pair, Categories and Find an instance, each from its first step to
// its result. The rules and what is stored are src/domain's and have their own unit tests; these check that the Path draws each step, takes
// the answers through the same steps and stores the answer. The page's state is read through the test hook.
import { test, expect } from "../../support/test.js";
import { exerciseAtRest } from "../../support/page.js";
import { dataKey, KEY_STORE, serveCourse, withCourse } from "../../support/data-key.js";
import { readOpen } from "../../../scripts/lib/course-files.mjs";

const onPath = () => {
  window.__riglamTest = (t) => { window.__t = t; };
};
const choices = (page) => page.locator("#path .chs .crow");
const choice = (page, text) => choices(page).filter({ hasText: text }).first();
const station = (page) => page.locator("#stn");
const verdict = (page) => page.locator("#path .pvline");
const saved = (page, mode, col = "answers") => page.evaluate(async ([m, c]) => (await (await window.__riglam.platform.db()).collection(c).get()).docs.map((d) => d.data()).filter((d) => d.mode === m), [mode, col]);

async function open(page, name) {
  await page.goto("/");
  await expect(choices(page)).toHaveCount(5);   // Relations first
  await page.locator(".tstn").click();
  await page.getByRole("dialog", { name: "Roadmap" }).getByRole("button", { name: new RegExp("^" + name) }).click();
  await expect(page.locator(".ptb-t")).toContainText(name);
  await exerciseAtRest(page);
}

test.beforeEach(async ({ page }) => { await page.addInitScript(onPath); });

test("Syllogisms: the syllogism in its three parts, the three replies, and the result with the three checks", async ({ page }) => {
  await open(page, "Syllogisms");
  await expect(page.locator("#path .stm")).toHaveCount(3);   // S, P and R, a line each
  await expect(choices(page)).toHaveCount(3);
  const c = await page.evaluate(() => ({ answer: window.__t.cur.c.answer }));
  const say = { accept: "I accept", reason: "The reason is not established", pervasion: "There is no pervasion" }[c.answer];
  await choice(page, say).click();
  if (c.answer === "pervasion") {
    await expect(page.locator("#sylex")).toBeVisible();   // a counter-example may follow; left empty, the result comes without one
    await page.locator("#sylex").blur();
    await station(page).click();
  }
  await expect(verdict(page)).toContainText("Right");
  await expect(page.locator("#path .plead")).toHaveText(say + ".");   // the reply as it was said, with no "You answered" before it
  await expect(station(page), "the next station says what comes next").toHaveAccessibleName(/^Next syllogism/);
  await expect(page.locator("#path .chk")).toHaveCount(3);
  await expect.poll(async () => (await saved(page, "syllogism")).length).toBe(1);
  expect((await saved(page, "syllogism"))[0]).toMatchObject({ said: c.answer, answer: c.answer });
});

// Claude at work, in Syllogisms as in the other exercises (wait.tsx): the app's server stands in with routes (and needs the Magic Key, tests/support/test.js)
const withKey = withCourse ? test : test.skip;
const sse = (...events) => events.map((e) => `event: ${e.type}\ndata: ${JSON.stringify(e)}\n\n`).join("");
const ANSWER = sse({ type: "delta", text: "Stand-in tutor: " }, { type: "delta", text: "this is the stand-in answer." }, { type: "done", truncated: false });

withKey("Syllogisms: while Claude explains, the wait is said once on a stop over the station, with Stop, and the station waits muted", async ({ page }) => {
  let release;
  const held = new Promise((r) => { release = r; });
  await page.route("**/api/health", (route) => route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ ok: true, tutor: "on" }) }));
  await page.route("**/api/tutor", async (route) => { await held; return route.fulfill({ status: 200, contentType: "text/event-stream", body: ANSWER }); });
  await open(page, "Syllogisms");
  const c = await page.evaluate(() => ({ answer: window.__t.cur.c.answer }));
  await choice(page, { accept: "I accept", reason: "The reason is not established", pervasion: "There is no pervasion" }[c.answer]).click();
  if (c.answer === "pervasion") { await page.locator("#sylex").blur(); await station(page).click(); }
  await expect(verdict(page)).toContainText("Right");
  const explain = page.locator(".cwex .crow");   // Explain, a choice beside the line
  await expect(explain).toBeVisible();
  await explain.click();
  const stop = page.locator(".cwstop.on");
  await expect(stop, "Claude at work is said on the stop over the station").toBeVisible();
  await expect(stop.locator(".think")).toContainText(/\d+s$/);   // the seconds at the right end, by Stop
  await expect(stop.getByRole("button", { name: "Stop" })).toBeVisible();
  await expect(page.locator("#path .think"), "said once").toHaveCount(1);
  await expect(station(page), "the next station waits muted").toHaveClass(/\bcwait\b/);
  release();
  await expect(page.locator(".cwstop.on")).toHaveCount(0);
  await expect(page.locator(".wtext")).toContainText("this is the stand-in answer.");
  await expect(station(page)).not.toHaveClass(/\bcwait\b/);
});

test("Syllogisms: a wrong 'there is no pervasion' holds its verdict too, until the counter-example is given or left out, and the result then strikes the reply", async ({ page }) => {
  await open(page, "Syllogisms");
  expect(await page.evaluate(() => { for (let i = 0; i < 600; i++) { if (window.__t.cur.c.answer !== "pervasion") return true; window.__t.next(); } return false; })).toBe(true);
  await choice(page, "There is no pervasion").click();
  await expect(page.locator("#sylex")).toBeVisible();      // asked whether the reply is right or not: nothing yet says which
  await expect(verdict(page)).toHaveCount(0);
  await expect(page.locator("#path .sylsaid")).toContainText("Can you show it?");
  await expect(page.locator("#path .sylsaid .mark")).toHaveCount(0);
  await page.locator("#sylex").blur();
  await station(page).click();
  await expect(verdict(page)).toContainText("Not quite");
  await expect(page.locator("#path .plead s.no")).toHaveText("There is no pervasion");
  await expect.poll(async () => (await saved(page, "syllogism")).length).toBe(1);
  expect((await saved(page, "syllogism"))[0]).toMatchObject({ said: "pervasion", correct: false });
});

test("Syllogisms at Hints: only the check that decides, with its formula; a reason that fails says nothing of the counter-example", async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem("rd-guided", JSON.stringify({ syllogism: "hints" })));
  await open(page, "Syllogisms");
  expect(await page.evaluate(() => { for (let i = 0; i < 600; i++) { if (window.__t.cur.c.answer === "reason") return true; window.__t.next(); } return false; })).toBe(true);
  await choice(page, "There is no pervasion").click();
  await page.locator("#sylex").fill("a pot");
  await page.locator("#sylex").blur();
  await station(page).click();
  await expect(verdict(page)).toContainText("Not quite");
  await expect(page.locator("#path .chk")).toHaveCount(1);
  await expect(page.locator("#path .chk .lab2")).toHaveText("Reason · not established");
  await expect(page.locator("#path .chk p").first()).toHaveText("S is not R.");
  await expect(page.locator("#path .mine"), "the counter-example's verdict would tell whether the pervasion holds").toHaveCount(0);
  await expect(page.locator("#path .conf"), "nor what was mixed up").toHaveCount(0);
});

// the practice options under Syllogisms (src/app/path/options.tsx): thesis first, and the counter-example asked or not
const drawUntil = (page, fits) => page.evaluate((src) => {
  const ok = new Function("c", "return " + src);
  for (let i = 0; i < 600; i++) { if (ok(window.__t.cur.c)) return true; window.__t.next(); }
  return false;
}, fits);

test("Syllogisms, thesis first: the thesis alone with I accept or Why?; a true one ends there, and Why? of a false one brings the reason and the two denials", async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem("rd-syllogism-thesis", "1"));
  await open(page, "Syllogisms");
  await expect(page.locator("#path .stm"), "S and P alone").toHaveCount(2);
  await expect(choices(page)).toHaveCount(2);
  await expect(choices(page).nth(0)).toContainText("I accept");
  await expect(choices(page).nth(1)).toContainText("Why?");
  // a true thesis: I accept is right, and the result is about the thesis alone
  expect(await drawUntil(page, "c.checks.t.ok")).toBe(true);
  await choice(page, "I accept").click();
  await expect(verdict(page)).toContainText("Right");
  await expect(page.locator("#path .plead")).toHaveText("I accept.");
  await expect(page.locator("#path .chk")).toHaveCount(1);
  await expect(page.locator("#path .chk .lab2")).toHaveText("Thesis · true");
  await expect.poll(async () => (await saved(page, "syllogism")).length).toBe(1);
  expect((await saved(page, "syllogism"))[0]).toMatchObject({ thesis: "accept", said: "accept", answer: "accept", correct: true });
  // a false thesis: Why?, then the reason under it with the two denials, graded as the plain drill grades them
  await station(page).click();
  await exerciseAtRest(page);
  expect(await drawUntil(page, "!c.checks.t.ok && c.answer === 'reason'")).toBe(true);
  await choice(page, "Why?").click();
  await expect(choices(page)).toHaveCount(2);
  await expect(choices(page).nth(0)).toContainText("The reason is not established");
  await expect(choices(page).nth(1)).toContainText("There is no pervasion");
  await expect(page.locator("#path .sylwhy")).toHaveText("Why?");
  await expect(page.locator("#path .stm"), "S and P of the thesis, and R under the Why?").toHaveCount(3);
  await choice(page, "The reason is not established").click();
  await expect(verdict(page)).toContainText("Right");
  await expect(page.locator("#path .plead")).toHaveText("Why? The reason is not established.");
  await expect(page.locator("#path .chk")).toHaveCount(3);
  await expect.poll(async () => (await saved(page, "syllogism")).length).toBe(2);
  expect((await saved(page, "syllogism")).find((d) => d.thesis === "why")).toMatchObject({ said: "reason", answer: "reason", correct: true });
});

test("Syllogisms, thesis first: Why? of a true thesis is wrong and ends the attempt there", async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem("rd-syllogism-thesis", "1"));
  await open(page, "Syllogisms");
  expect(await drawUntil(page, "c.checks.t.ok")).toBe(true);
  await choice(page, "Why?").click();
  await expect(verdict(page)).toContainText("Not quite");
  await expect(page.locator("#path .plead s.no")).toHaveText("Why?");
  await expect(page.locator("#path .plead .fix")).toHaveText("I accept.");
  await expect(page.locator("#path .chk .lab2")).toHaveText("Thesis · true");
  await expect.poll(async () => (await saved(page, "syllogism")).length).toBe(1);
  expect((await saved(page, "syllogism"))[0]).toMatchObject({ thesis: "why", said: null, answer: "accept", correct: false });
});

test("Syllogisms, counter-example not asked: a right 'there is no pervasion' gives its result at once, and a counter-example may be named on it", async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem("rd-syllogism-counter", "0"));
  await open(page, "Syllogisms");
  expect(await drawUntil(page, "c.answer === 'pervasion' && !!c.witness && c.witness !== c.subject")).toBe(true);
  const witness = await page.evaluate(() => window.__t.cur.c.witness);
  await choice(page, "There is no pervasion").click();
  await expect(verdict(page)).toContainText("Right");
  await expect(page.locator("#sylex")).toHaveCount(0);
  await expect(station(page)).toHaveAccessibleName(/^Next syllogism/);
  await page.locator("#path .sylopt button").click();
  await expect(page.locator("#sylex")).toBeVisible();
  await page.locator("#sylex").fill(witness);
  await expect(station(page)).toHaveAccessibleName(/^Check/);
  await station(page).click();
  await expect(page.locator("#path .mine")).toContainText("Your counter-example:");
  await expect(page.locator("#path .sylopt")).toHaveCount(0);
  await expect(station(page)).toHaveAccessibleName(/^Next syllogism/);
  await expect.poll(async () => (await saved(page, "syllogism"))[0]?.example?.verdict).toBe("ok");
  expect((await saved(page, "syllogism"))[0]).toMatchObject({ said: "pervasion", grade: "ok" });
});

test("Syllogisms: S, P and R sit a line each (no room kept for a star the syllogism has none of), and the heading's stop stays yellow while the counter-example is asked", async ({ page }) => {
  await open(page, "Syllogisms");
  const rows = page.locator("#path .stm");
  await expect(rows).toHaveCount(3);
  await expect(page.locator("#path .pstar")).toHaveCount(0);
  await expect(page.locator("#path .stm.hasstar")).toHaveCount(0);
  const h = await rows.evaluateAll((els) => els.map((e) => e.getBoundingClientRect().height));
  expect(h[0], "S is no taller than a wrapped line of text, not a row kept for a star under Skip").toBeLessThan(70);
  expect(await page.evaluate(() => window.__t.cur.c.answer === "pervasion" || (() => { for (let i = 0; i < 600; i++) { window.__t.next(); if (window.__t.cur.c.answer === "pervasion") return true; } return false; })())).toBe(true);
  await choice(page, "There is no pervasion").click();
  await expect(page.locator("#sylex")).toBeVisible();
  await expect(page.locator("#path .sx.first .d.sec")).toHaveClass(/\bnow\b/);   // the step is still open: yellow, like the headings of the other steps
});

// The line says whether the way on is open (docs/ARCHITECTURE.md, "The line"): dotted while a choice or an unanswered question blocks it, solid once it is answered.
// A piece's own line is its `::before`; the dotted ones paint a repeating gradient, the solid ones a plain one.
const dotted = (page, sel) => page.locator(sel).first().evaluate((e) => getComputedStyle(e, "::before").backgroundImage.includes("repeating-linear-gradient"));

test("the line: Find a pair's fields are dotted while a word is missing and solid once both are named, and so is the trail", async ({ page }) => {
  await open(page, "Find a pair");
  expect(await dotted(page, "#path .sx.first"), "the fields, empty").toBe(true);
  expect(await dotted(page, "#path .sx.ptail"), "the trail").toBe(true);
  await page.locator("#fw-a").fill("pot");
  expect(await dotted(page, "#path .sx.first"), "one word").toBe(true);
  await page.locator("#fw-b").fill("clay things");
  await expect(page.locator(".pa")).toHaveClass(/\bready\b/);
  expect(await dotted(page, "#path .sx.first"), "both named").toBe(false);
  expect(await dotted(page, "#path .sx.ptail"), "the trail, once the way is open").toBe(false);
});

test("the line: the questions still to come in Pervasions are dotted yellow, and the trail stays dotted until the last one", async ({ page }) => {
  await open(page, "Pervasions");
  expect(await dotted(page, "#path .sx.later"), "Q2 to Q4").toBe(true);
  expect(await dotted(page, "#path .sx.ptail")).toBe(true);
  await choice(page, "Why?").click();
  await page.locator("#dex").fill("a stone");
  await expect(page.locator(".pa")).toHaveClass(/\bready\b/);   // the station is ready, the questions after this one still are not asked
  expect(await dotted(page, "#path .sx.later")).toBe(true);
  expect(await dotted(page, "#path .sx.ptail"), "a ready station does not open the way past the questions still to come").toBe(true);
});

test("the line: Categories' options under the rule are dotted, the ones lifted over it sit on the solid line, and Check is ready from the start", async ({ page }) => {
  await open(page, "Categories");
  const below = "#path .sx:has(.chs.down)", above = "#path .sx:has(.chs.up)";
  await expect(page.locator(".pa")).toHaveClass(/\bready\b/);   // nothing lifted answers "none of these"
  expect(await dotted(page, below)).toBe(true);
  await choices(page).first().click();
  await expect(page.locator(above)).toHaveCount(1);
  expect(await dotted(page, above)).toBe(false);
  expect(await dotted(page, below)).toBe(true);
});

test("the line: Syllogisms' counter-example may stay empty, and its piece of line is dotted until something is written", async ({ page }) => {
  await open(page, "Syllogisms");
  expect(await page.evaluate(() => { for (let i = 0; i < 600; i++) { if (window.__t.cur.c.answer === "pervasion") return true; window.__t.next(); } return false; })).toBe(true);
  await choice(page, "There is no pervasion").click();
  await expect(page.locator("#sylex")).toBeVisible();
  expect(await dotted(page, "#path .sx.er"), "the field, empty").toBe(true);
  expect(await dotted(page, "#path .sx.ptail"), "the trail, although the Result station is ready").toBe(true);
  expect(await dotted(page, "#path .sx.first"), "what was answered stays solid").toBe(false);
  await page.locator("#sylex").fill("a stone");
  await expect.poll(() => dotted(page, "#path .sx.er"), { message: "written" }).toBe(false);      // the path redraws on the next frame
  await expect.poll(() => dotted(page, "#path .sx.ptail")).toBe(false);
});

test("Pervasions: four questions answered on the path, a counter-example for Why, then the relation, and the result", async ({ page }) => {
  await open(page, "Pervasions");
  await expect(choices(page)).toHaveCount(2);   // Accept and Why?
  // a question is numbered in the margin (Q1), its concise form (A → not B) opens its row; the heading's line asks ("do you accept it?"), no lead stands above the stop
  const now = page.locator("#path .sb.now");
  await expect(now.locator(".qnm")).toHaveText("Q1");
  await expect(now.locator(".qsym")).toHaveText(/^A\s*not B$/);
  await expect(page.locator("#path .sechead")).toContainText("do you accept it?");
  await expect(page.locator("#path .qlead")).toHaveCount(0);   // no "Do you accept that…" over the statement
  const sym0 = await now.locator(".qsym").boundingBox(), dia0 = await now.locator(".d").boundingBox();
  expect(Math.abs(dia0.y + dia0.height / 2 - (sym0.y + sym0.height / 2)), "the diamond stays level with the question's short form").toBeLessThan(10);
  await expect(page.locator("#path .sb.later .qnm")).toHaveText(["Q2", "Q3", "Q4"]);
  const [num, dia, form] = await Promise.all([now.locator(".qnm").boundingBox(), now.locator(".d").boundingBox(), now.locator(".qsym").boundingBox()]);
  expect(num.x + num.width).toBeLessThan(dia.x);   // left of the stop, in the margin
  expect(num.x).toBeGreaterThan(0);
  expect(Math.abs(num.y + num.height / 2 - (form.y + form.height / 2))).toBeLessThan(6);   // level with the notation
  await choice(page, "Accept").click();
  await expect(page.locator("#path .sb.done")).toHaveCount(1);
  await expect(page.locator("#path .sb.done .qnm")).toHaveText("Q1");
  await expect(now.locator(".qsym")).toHaveText(/^A\s*B$/);
  await choice(page, "Why?").click();
  const field = page.locator("#dex");
  await expect(field).toBeVisible();
  await field.fill("a stone");
  await field.press("Enter");
  await expect(page.locator("#path .sb.done")).toHaveCount(2);
  await choice(page, "Accept").click();
  await expect(page.locator("#path .sb.done")).toHaveCount(3);
  await choice(page, "Accept").click();
  await expect(choices(page)).toHaveCount(5);   // the relation the answers give
  await choices(page).first().click();
  await expect(verdict(page)).toBeVisible();
  await expect(page.locator("#path .qres")).toHaveCount(4);
  await expect(page.locator("#path .qres .qnm")).toHaveText(["Q1", "Q2", "Q3", "Q4"]);
  await expect(page.locator("#path .qres").nth(1)).toContainText("a stone");
  await expect(station(page), "Pervasions goes on to the next pair").toHaveAccessibleName(/^Next pair/);
  await expect.poll(async () => (await saved(page, "debate", "debates")).length).toBe(1);
});

test("Find a pair: the relation asked, two words, an example for each case, and the result with the pair", async ({ page }) => {
  await open(page, "Find a pair");
  await page.locator("#fw-a").fill("jugs");                 // two words the data has no category for ("pots" is one, since the stages on causes and effects)
  await page.locator("#fw-b").fill("clay things");
  await page.locator("#fw-b").blur();
  await station(page).click();
  const cell = page.locator("#cin");
  await expect(cell).toBeVisible();
  for (let i = 0; i < 8 && (await cell.isVisible()); i++) {   // a case for each the relation has; an Enter that lands as the next case comes in takes another round
    await cell.fill("thing " + (i + 1));
    await cell.press("Enter");
    // the next cell's empty field, or none after the last cell (a relation may have two or three): not a field on its way out
    await expect.poll(() => page.evaluate(() => { const c = document.getElementById("cin"); return !c || c.value === ""; })).toBe(true);
  }
  await expect(cell).toHaveCount(0);
  await station(page).click();
  await expect(verdict(page)).toBeVisible();
  await expect(page.locator("#path .pairv")).toContainText("does not cover this pair");   // a pair of its own words: the tutor would judge it
  await expect.poll(async () => (await saved(page, "find")).length).toBe(1);
  expect((await saved(page, "find"))[0]).toMatchObject({ a: "jugs", b: "clay things" });
  await expect(station(page), "Find a pair goes on to the next relation").toHaveAccessibleName(/^Next relation/);
});

test("Pervasions: Escape in the counter-example goes back to the two answers, and with words in it the station goes on", async ({ page }) => {
  await open(page, "Pervasions");
  await choice(page, "Why?").click();
  const field = page.locator("#dex");
  await expect(field).toBeFocused();
  await field.press("Escape");
  await expect(field).toHaveCount(0);
  await expect(choices(page)).toHaveCount(2);
  await choice(page, "Why?").click();
  await field.fill("a stone");
  await field.blur();
  await station(page).click();   // the station takes the counter-example, as Enter does
  await expect(page.locator("#path .sb.done")).toHaveCount(1);
});

// Changing an answer (debate/flow.js changeQ): outside Sprint an answered question opens to its statement with "Change answer", the question is asked again in its place with
// the old answer marked, the answers after it stay, and the attempt goes back to where it was; the relation, which checks the pair, is what ends it.
const change = (page, n) => page.getByRole("button", { name: "Change the answer to question " + n });
async function answerQ(page, say, text) {
  const done = await page.locator("#path .sb.done").count();
  await choice(page, say).click();
  if (text) { await page.locator("#dex").fill(text); await page.locator("#dex").press("Enter"); }
  await expect(page.locator("#path .sb.done")).toHaveCount(done + 1);
}

test("Pervasions: an answer is changed while the relation is open, the answers after it stay, and the new one is what is saved", async ({ page }) => {
  await open(page, "Pervasions");
  await answerQ(page, "Accept");
  await answerQ(page, "Why?", "a stone");
  const rows = page.locator("#path .sbb");
  await rows.first().click();
  await change(page, 1).click();
  const now = page.locator("#path .sb.now");
  await expect(now.locator(".qnm"), "Q1 is asked again in its place").toHaveText("Q1");
  await expect(page.locator("#path .sechead")).toContainText("1 of 4");
  await expect(choice(page, "Accept"), "the answer it had is marked").toHaveAttribute("aria-pressed", "true");
  await expect(choice(page, "Why?")).toHaveAttribute("aria-pressed", "false");
  await expect(page.locator("#path .sb.qkept"), "Q2 keeps what it said, below the choices").toContainText("a stone");
  await expect(page.locator("#path .sb.later .qnm")).toHaveText(["Q3", "Q4"]);
  await expect(page.getByRole("button", { name: "Keep my answer" })).toBeVisible();
  await expect(page.locator("#stnp")).toHaveAccessibleName(/^Relation/);
  await choice(page, "Why?").click();
  await expect(page.locator("#dex"), "Accept had no example: the field is empty").toHaveValue("");
  await page.locator("#dex").fill("a pebble");
  await page.locator("#dex").press("Enter");
  await expect(now.locator(".qnm"), "back at the question it was at").toHaveText("Q3");
  await expect(page.locator("#path .sb.done")).toHaveCount(2);
  await expect(page.locator("#path .sb.done").first()).toContainText("a pebble");
  await expect(page.locator("#path .sb.done").nth(1)).toContainText("a stone");
  await answerQ(page, "Accept");
  await choice(page, "Accept").click();
  await expect(choices(page)).toHaveCount(5);   // the relation
  // from the relation step: Q2 comes back with its example to be changed, and Keep my answer leaves it as it was
  await rows.nth(1).click();
  await change(page, 2).click();
  await expect(now.locator(".qnm")).toHaveText("Q2");
  await expect(choice(page, "Why?")).toHaveAttribute("aria-pressed", "true");
  await choice(page, "Why?").click();
  await expect(page.locator("#dex"), "the example it had comes back to be changed").toHaveValue("a stone");
  await page.getByRole("button", { name: "keep my answer" }).click();
  await expect(choices(page)).toHaveCount(5);
  await expect(page.locator("#path .sb.done")).toHaveCount(4);
  await choices(page).first().click();
  await expect(verdict(page)).toBeVisible();
  await expect(page.locator("#path .qres").nth(0)).toContainText("a pebble");
  await expect(page.locator("#path .qres").nth(1)).toContainText("a stone");
  await expect.poll(async () => (await saved(page, "debate", "debates")).length).toBe(1);
  const doc = (await saved(page, "debate", "debates"))[0];
  expect(doc.qs.map((q) => [q.say, q.text])).toEqual([["why", "a pebble"], ["why", "a stone"], ["accept", ""], ["accept", ""]]);
});

test("Pervasions: Why? changed to Accept drops its counter-example, and the last question changed goes back to the relation", async ({ page }) => {
  await open(page, "Pervasions");
  await answerQ(page, "Why?", "a stone");
  await answerQ(page, "Accept");
  await answerQ(page, "Accept");
  await answerQ(page, "Accept");
  await expect(choices(page)).toHaveCount(5);
  await page.locator("#path .sbb").first().click();
  await change(page, 1).click();
  await expect(choice(page, "Why?")).toHaveAttribute("aria-pressed", "true");
  await expect(page.locator("#path .sb.qkept")).toHaveCount(3);   // the three answers after it, as they were
  await choice(page, "Why?").click();
  await page.locator("#dex").press("Escape");      // back to the two answers: the old one is still marked, and still the answer
  await expect(page.locator("#dex")).toHaveCount(0);
  await expect(choice(page, "Why?")).toHaveAttribute("aria-pressed", "true");
  await choice(page, "Accept").click();
  await expect(choices(page), "the answers after it were all given: the relation is next").toHaveCount(5);
  await expect(page.locator("#path .sb.done").first()).toContainText("Accepted");
  await choices(page).first().click();
  await expect(verdict(page)).toBeVisible();
  await expect.poll(async () => (await saved(page, "debate", "debates")).length).toBe(1);
  const doc = (await saved(page, "debate", "debates"))[0];
  expect(doc.qs.map((q) => [q.say, q.text])).toEqual([["accept", ""], ["accept", ""], ["accept", ""], ["accept", ""]]);
});

test("Pervasions: another answer can be picked to change while one is open, and the first stays as it was", async ({ page }) => {
  await open(page, "Pervasions");
  await answerQ(page, "Accept");
  await answerQ(page, "Why?", "a stone");
  await answerQ(page, "Accept");
  await page.locator("#path .sbb").nth(1).click();
  await change(page, 2).click();
  await expect(page.locator("#path .sb.now .qnm")).toHaveText("Q2");
  await page.locator("#path .sbb").first().click();       // Q1 is above the open question: it can be picked while Q2 waits
  await change(page, 1).click();
  await expect(page.locator("#path .sb.now .qnm")).toHaveText("Q1");
  await expect(page.locator("#path .sb.qkept").first(), "Q2 is as it was").toContainText("a stone");
  await page.getByRole("button", { name: "Keep my answer" }).click();
  await expect(page.locator("#path .sb.now .qnm"), "the attempt is back at Q4").toHaveText("Q4");
  await expect(page.locator("#path .sb.done")).toHaveCount(3);
});

test("Pervasions: in Sprint a question that is answered opens to its statement and cannot be changed", async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem("rd-blitz", "1"));
  await open(page, "Pervasions");
  await answerQ(page, "Accept");
  await page.locator("#path .sbb").first().click();
  await expect(page.locator("#path .sbb").first()).toHaveAttribute("aria-expanded", "true");
  await expect(page.locator("#path .sb.done .qq")).toBeVisible();
  await expect(page.getByRole("button", { name: /^Change the answer/ })).toHaveCount(0);
});

test("Find a pair: where there is a keyboard of keys, the first word takes the cursor", async ({ page, isMobile }) => {
  test.skip(!!isMobile, "a touch screen keeps its keyboard down");
  await open(page, "Find a pair");
  await expect(page.locator("#fw-a")).toBeFocused();
});

// the examples are invented (a plain one for every term of the open data) and served by a stand-in for the server, as in categories.spec.js
const examples = () => ({
  version: "e1",
  part: {
    format: "riglam-examples-device", version: 2, sources: {},
    items: Object.keys(readOpen().terms).map((term) => ({ n: `a ${term.toLowerCase()} sample`, cls: [term], lv: 1, k: "thing", cf: "confirmed", s: [] })),
  },
});

test("Categories: the categories ticked on the path, and the check ends the thing", async ({ page }) => {
  await page.addInitScript(([store, key]) => { try { localStorage.setItem(store, key); } catch { /* storage unavailable */ } }, [KEY_STORE, dataKey]);
  await serveCourse(page, dataKey, { stub: true, examples: examples() });
  await page.goto("/");
  await expect.poll(() => page.evaluate(() => !!window.__t.EX)).toBe(true);
  await page.locator(".tstn").click();
  await page.getByRole("dialog", { name: "Roadmap" }).getByRole("button", { name: /^Categories/ }).click();
  await expect(page.locator(".ptb-t")).toContainText("Categories");
  await exerciseAtRest(page);
  const rows = await page.evaluate(() => window.__t.cur.q.rows.map((r) => ({ phrase: r.phrase, answer: r.answer })));
  await expect(choices(page)).toHaveCount(rows.length);   // no "None of these": nothing over the rule is that answer
  await expect(page.locator("#path .stm.thing small")).toHaveCount(0);   // the thing alone, without its stage
  const right = rows.filter((r) => r.answer);
  for (const r of right) await choices(page).filter({ hasText: new RegExp("^" + r.phrase + "$") }).click();
  await expect(page.locator("#path .thold .chs.up .crow")).toHaveText(right.map((r) => r.phrase));   // lifted over the rule, in the list's order
  if (right.length) await page.keyboard.press("Enter");   // the last one lifted keeps the focus where it lands, and Enter there checks (it does not drop it)
  else await station(page).click();   // Check is ready with nothing lifted
  await expect(verdict(page)).toContainText("Right");
  await expect(page.locator("#path .thold.tres .chs.up .crow")).toHaveText(right.map((r) => new RegExp("^" + r.phrase)));   // the check keeps them where they were left, each marked
  await expect(page.locator("#path .thold.tres .crow .mark")).toHaveCount(rows.length);
  await expect(station(page)).toHaveAccessibleName(/^Next question/);   // no second step: the check ends the thing
  await expect.poll(async () => (await saved(page, "categories")).length).toBe(1);
});

test("Categories: a tap lifts a category over the rule and back, reset drops them all, and Check with none lifted answers none of these", async ({ page }) => {
  await page.addInitScript(([store, key]) => { try { localStorage.setItem(store, key); } catch { /* storage unavailable */ } }, [KEY_STORE, dataKey]);
  await serveCourse(page, dataKey, { stub: true, examples: examples() });
  await page.goto("/");
  await expect.poll(() => page.evaluate(() => !!window.__t.EX)).toBe(true);
  await page.locator(".tstn").click();
  await page.getByRole("dialog", { name: "Roadmap" }).getByRole("button", { name: /^Categories/ }).click();
  await exerciseAtRest(page);
  const phrases = await page.evaluate(() => window.__t.cur.q.rows.map((r) => r.phrase));
  const up = page.locator("#path .thold .chs.up .crow"), down = page.locator("#path .thold .chs.down .crow"), reset = page.locator("#path .threset");
  await expect(reset).toHaveCount(0);   // nothing to reset yet
  const words = page.locator("#path .thold .thh");
  await expect(words).toHaveText(["is", "not"]);
  for (const w of await words.all()) await expect(w, "nothing is selected yet: no is or not in the margin").toHaveCSS("opacity", "0");
  await expect(station(page)).toHaveAccessibleName(/^Check.*none of these/);
  await down.filter({ hasText: new RegExp("^" + phrases[1] + "$") }).click();
  for (const w of await words.all()) await expect(w, "a category stands beside is, the rest beside not").toHaveCSS("opacity", "1");
  await down.filter({ hasText: new RegExp("^" + phrases[0] + "$") }).click();
  await expect(up).toHaveText([phrases[0], phrases[1]]);   // in the list's order, not the order of the taps
  await expect(up.first()).toHaveAttribute("aria-pressed", "true");
  await expect(down).toHaveCount(phrases.length - 2);
  await expect(station(page)).toHaveAccessibleName(/^Check.*2 categories/);
  await up.filter({ hasText: new RegExp("^" + phrases[1] + "$") }).click();   // dropped back
  await expect(up).toHaveText([phrases[0]]);
  await reset.click();
  await expect(up).toHaveCount(0);
  await expect(down).toHaveCount(phrases.length);
  for (const w of await words.all()) await expect(w, "all dropped again: the words go").toHaveCSS("opacity", "0");
  // Detailed guidance says what to do between the heading and the thing, without repeating the thing; the scan's stop stays right under the thing, and the thing stays where it is through the check
  const hint = page.locator("#path .qlead.above"), box = (sel) => page.locator(sel).evaluate((e) => { const r = e.getBoundingClientRect(); return { top: r.top, bottom: r.bottom }; });
  await expect(hint).toHaveText("Select each category that applies to");
  const [head, hintBox, thing0] = [await box("#path .sechead"), await box("#path .qlead.above"), await box("#path .stm.thing")];
  expect(head.bottom, "the hint is under the heading").toBeLessThanOrEqual(hintBox.top + 2);
  expect(hintBox.bottom, "and over the thing").toBeLessThanOrEqual(thing0.top + 2);
  expect(await page.locator("#path .cstop").evaluate((e) => e.getBoundingClientRect().top - e.previousElementSibling.getBoundingClientRect().bottom)).toBeLessThan(1);
  await station(page).click();
  await expect(page.locator("#path .pscan")).toHaveCount(1);   // the Check slides up through the categories as every check does
  await expect(page.locator("#path .thold .crow.scn")).not.toHaveCount(0);
  await expect(verdict(page)).toBeVisible();
  await expect(hint, "the result keeps the hint, so that the thing stays where it is").toHaveText("Select each category that applies to");
  expect(Math.abs((await box("#path .stm.thing")).top - thing0.top), "the thing has not moved").toBeLessThan(2);
  await expect(page.locator("#path .pathc > .sx.first .sechead")).toContainText("1 Categories");   // the heading stays through the check, its diamond in ink
  await expect(page.locator("#path .pathc > .sx.first .sechead .d.sec.done")).toHaveCount(1);
  const applies = await page.evaluate(() => window.__t.cur.q.rows.filter((r) => r.answer).length);
  if (applies) await expect(verdict(page)).toContainText(new RegExp("Not quite.*" + applies + " missed"));   // not a score: what went wrong, each way
  await expect(page.locator("#path .thold.tres .chs.up .crow")).toHaveCount(0);   // nothing over the rule: the answer was "none of these"
  await expect(page.locator("#path .thold.tres .chs.down .crow")).toHaveCount(phrases.length);
  expect(await page.evaluate(() => window.__t.ui.g1.rows.filter((r) => r.picked).length)).toBe(0);
});

const esc = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
for (const level of ["detailed", "hints"]) {
  test(`Categories at ${level}: the hint says what to select, the result says what was missed${level === "detailed" ? ", spells out the wrong ones and shows every reason" : ""}`, async ({ page }) => {
    await page.addInitScript(([store, key, lv]) => { try { localStorage.setItem(store, key); localStorage.setItem("rd-guided", JSON.stringify({ categories: lv })); } catch { /* storage unavailable */ } }, [KEY_STORE, dataKey, level]);
    await serveCourse(page, dataKey, { stub: true, examples: examples() });
    await page.goto("/");
    await expect.poll(() => page.evaluate(() => !!window.__t.EX)).toBe(true);
    await page.locator(".tstn").click();
    await page.getByRole("dialog", { name: "Roadmap" }).getByRole("button", { name: /^Categories/ }).click();
    await exerciseAtRest(page);
    const q = await page.evaluate(() => ({ thing: window.__t.cur.q.thing.n, rows: window.__t.cur.q.rows.map((r) => ({ phrase: r.phrase, answer: r.answer })) }));
    await expect(page.locator("#path .sechead")).toHaveText("1 Categories");   // what to select is said once, by the hint
    await expect(page.locator("#path .qlead.above")).toHaveText(level === "detailed" ? "Select each category that applies to" : "Select all that apply.");   // over the thing, which it does not repeat
    const [headBox, hintBox, thingBox] = await Promise.all(["#path .sechead", "#path .qlead.above", "#path .stm.thing"].map((sel) => page.locator(sel).evaluate((e) => { const r = e.getBoundingClientRect(); return { top: r.top, bottom: r.bottom }; })));
    expect(headBox.bottom).toBeLessThanOrEqual(hintBox.top + 2);
    expect(hintBox.bottom).toBeLessThanOrEqual(thingBox.top + 2);
    // one wrong category lifted, every right one left: all of them wrong
    const wrong = q.rows.filter((r) => !r.answer).slice(0, 1), missed = q.rows.filter((r) => r.answer);
    expect(wrong.length + missed.length).toBeGreaterThan(0);
    for (const r of wrong) await choices(page).filter({ hasText: new RegExp("^" + esc(r.phrase) + "$") }).click();
    await station(page).click();
    await expect(verdict(page)).toBeVisible();
    const row = (phrase) => page.locator("#path .thold.tres .crow").filter({ has: page.locator(".line1 b", { hasText: new RegExp("^" + esc(phrase) + "$") }) });
    await expect(page.locator("#path .thold.tres")).not.toContainText("you left it under");   // the meaning, not the place on the screen
    const spelled = (phrase, text) => level === "detailed" ? expect(row(phrase).locator(".xnote.spelled")).toHaveText(text) : expect(row(phrase).locator(".xnote.spelled")).toHaveCount(0);
    for (const r of missed) {
      await expect(row(r.phrase).locator(".ctag")).toHaveText("missed");
      await spelled(r.phrase, `${q.thing} is ${r.phrase}`);
    }
    for (const r of wrong) await spelled(r.phrase, `${q.thing} is not ${r.phrase}`);
    // the reasons of the right ones: shown from the start at Detailed, folded (a tap opens them) at Hints
    const folded = page.locator("#path .thold.tres button.crow[aria-expanded]");
    for (let i = 0; i < await folded.count(); i++) await expect(folded.nth(i)).toHaveAttribute("aria-expanded", level === "detailed" ? "true" : "false");
  });
}

// Find an instance draws its categories at random: another set (a skip, nothing entered yet) until one of the kind the test needs is on screen
async function drawInstance(page, possible) {
  for (let i = 0; i < 60; i++) {
    const q = await page.evaluate(() => window.__t.cur.iq);
    if (q.possible === possible) return q;
    await page.evaluate(() => window.__t.skipPair());
  }
  throw new Error("no set with possible " + possible);
}

test("Find an instance: the categories as stops, a thing written, the check, and a row for each category", async ({ page }) => {
  await open(page, "Find an instance");
  const q = await drawInstance(page, true);
  await expect(page.locator("#path .pskip")).toHaveAccessibleName("Skip these categories");   // Skip, under the first stop's mark
  await expect(page.locator("#path .icat")).toHaveCount(q.cats.length);
  await expect(page.locator("#path .icat").first()).toHaveText(q.labels[0]);
  const field = page.locator("#iin");
  await field.fill(q.known[0].slice(0, 4));
  await expect(page.locator("#iin-things option")).not.toHaveCount(0);   // the things the data knows, as the words are typed
  await field.fill(q.known[0]);
  await field.press("Enter");
  await expect(verdict(page)).toContainText("Right");
  await expect(page.locator("#path .catrow")).toHaveCount(q.cats.length);
  await expect(station(page)).toHaveAccessibleName(/^Next set/);
  await expect.poll(async () => (await saved(page, "instance")).length).toBe(1);
  expect((await saved(page, "instance"))[0]).toMatchObject({ cats: q.cats, possible: true, said: q.known[0], thing: q.known[0], grade: "ok" });
});

// A thing the reference does not know: Not checked, and Check & explain asks Claude, whose line for each category settles the rows and the kept answer
withKey("Find an instance: a thing the reference does not know is checked by Claude, which settles each category and the kept answer", async ({ page }) => {
  const asked = [];
  await page.route("**/api/health", (route) => route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ ok: true, tutor: "on" }) }));
  await open(page, "Find an instance");
  const q = await drawInstance(page, true);
  const lines = q.labels.map((l) => l[0].toUpperCase() + l.slice(1) + ": the stand-in says it is one => yes").join("\n");
  await page.route("**/api/tutor", (route) => { asked.push(route.request().postDataJSON()); return route.fulfill({ status: 200, contentType: "text/event-stream", body: sse({ type: "delta", text: lines + "\nPervasion: none." }, { type: "done", truncated: false }) }); });
  await page.locator("#iin").fill("a quite unheard-of gizmo");
  await page.locator("#iin").press("Enter");
  await expect(verdict(page)).toContainText("Not checked");
  await expect.poll(async () => (await saved(page, "instance"))[0]?.grade).toBe("pend");
  const check = page.locator(".cwex .crow");
  await expect(check).toContainText("Check & explain");
  await check.click();
  await expect(verdict(page)).toContainText("Right");
  await expect(verdict(page)).toContainText("checked by Claude");
  await expect(page.locator("#path .catrow.tut")).toHaveCount(q.cats.length);
  await expect(page.locator("#path .catrow.tut .tnote").first()).toContainText(/the stand-in says it is one/i);
  await expect(page.locator("#path .catrow.tut .pflg"), "Claude's note on each category can be flagged").toHaveCount(q.cats.length);
  await expect(page.locator(".wtext .pflg"), "and so can the explanation").toHaveCount(1);
  await expect(page.locator(".wtext"), "no Quorum note: Find an instance has no examples for it").not.toContainText("Quorum");
  await expect(page.locator(".wtext")).toContainText("Pervasion: none.");
  await expect(page.locator(".wtext"), "the lines on the categories are on their rows").not.toContainText(/stand-in says/i);
  expect(asked[0]).toMatchObject({ kind: "explain", cats: q.cats });
  expect(asked[0].turns[0].content).toContain("This is the Find an instance mode.");
  await expect.poll(async () => (await saved(page, "instance"))[0]?.grade).toBe("ok");
  expect((await saved(page, "instance"))[0]).toMatchObject({ by: "claude", rows: q.cats.map((cat) => ({ cat, answer: true, by: "claude" })) });
});

// A device that has met the terms of stage 2 at their stops and is still meeting them (box 1): the terms are open, and the exercises that cannot grade them
// by their own question still ask them (src/domain/syllogism.ts, instance.ts) and count a right answer for each
const OPEN2 = ["extf", "col", "shape", "vis"];
const meeting = () => {
  const terms = { form: { box: 3, shows: 1 } };
  for (const id of ["extf", "col", "shape", "vis"]) terms[id] = { box: 1, shows: 1, at: 0 };
  localStorage.setItem("rd-stages", "1,2"); localStorage.setItem("rd-terms", JSON.stringify({ n: 10, next: 1000, terms }));
};

test("Syllogisms at stage 2 ask the terms of the stage that are not right yet, with the course's words", async ({ page }) => {
  await page.addInitScript(meeting);
  await open(page, "Syllogisms");
  expect(await page.evaluate((ids) => { for (let i = 0; i < 80; i++) { const c = window.__t.cur.c; if (ids.includes(c.catR) || ids.includes(c.catP)) return true; window.__t.next(); } return false; }, OPEN2)).toBe(true);
});

test("Syllogisms, thesis first at stage 2: a syllogism that asks an open term has a false thesis, so the whole syllogism comes", async ({ page }) => {
  await page.addInitScript(() => {
    const terms = { form: { box: 3, shows: 1 } };
    for (const id of ["extf", "col", "shape", "vis"]) terms[id] = { box: 1, shows: 1, at: 0 };
    localStorage.setItem("rd-stages", "0,1,2"); localStorage.setItem("rd-terms", JSON.stringify({ n: 10, next: 1000, terms }));   // with stage 0's everyday things as subjects
    localStorage.setItem("rd-syllogism-thesis", "1");
  });
  await open(page, "Syllogisms");
  const asked = await page.evaluate((ids) => { const out = []; for (let i = 0; i < 200; i++) { const c = window.__t.cur.c; if (ids.includes(c.catR) || ids.includes(c.catP)) out.push(c.checks.t.ok); window.__t.next(); } return out; }, OPEN2);
  expect(asked.length, "some syllogisms ask an open term").toBeGreaterThan(10);
  expect(asked.filter(Boolean), "none with a true thesis").toEqual([]);
});

test("Syllogisms, thesis first: a right I accept counts for no term, and a wrong thesis reply is a miss on the predicate's term", async ({ page }) => {
  await page.addInitScript(() => {
    localStorage.setItem("rd-stages", "0,1,2,3,4,5"); localStorage.setItem("rd-terms", JSON.stringify({ n: 10, next: 1000, terms: {} }));   // past stage 4: the course's terms in every draw
    localStorage.setItem("rd-syllogism-thesis", "1");
  });
  await open(page, "Syllogisms");
  // every course term met and settled, so none is open (an open term is asked with a false thesis) and none moves up when right
  await page.evaluate(() => {
    const t = window.__t.intro.terms;
    for (const c of window.__t.DATA.cats) if (c.kind === "dudra" && c.term) for (const id of [c.id, ...(c.named || []).map((n) => c.id + ":" + n.term)]) t[id] = { box: 3, shows: 1, at: 0 };
  });
  const terms = () => page.evaluate(() => JSON.stringify(window.__t.intro.terms));
  const drawCourse = (t) => page.evaluate((t) => { for (let i = 0; i < 600; i++) { const c = window.__t.cur.c; if (window.__t.DATA.cats.find((x) => x.id === c.catP)?.kind === "dudra" && c.checks.t.ok === t) return c.catP; window.__t.next(); } return null; }, t);
  // a true thesis about a course term: I accept is right, and no term moves
  expect(await drawCourse(true), "a true thesis about a course term").not.toBeNull();
  const before = await terms(), n = await page.evaluate(() => window.__t.intro.n);
  await choice(page, "I accept").click();
  await expect(verdict(page)).toContainText("Right");
  expect(await terms()).toBe(before);
  expect(await page.evaluate(() => window.__t.intro.n), "the question is counted all the same").toBe(n + 1);
  // a false one: I accept is wrong, and it is a miss on the predicate's term, back to the first box
  await station(page).click();
  await exerciseAtRest(page);
  const p = await drawCourse(false);
  expect(p, "a false thesis about a course term").not.toBeNull();
  const was = JSON.parse(await terms());
  await choice(page, "I accept").click();
  await expect(verdict(page)).toContainText("Not quite");
  const now = JSON.parse(await terms()), moved = Object.keys(now).filter((k) => JSON.stringify(now[k]) !== JSON.stringify(was[k]));
  expect(moved.length, "one term: the predicate's").toBe(1);
  expect(moved[0] === p || moved[0].startsWith(p + ":"), moved[0]).toBe(true);
  expect(now[moved[0]].box).toBe(1);
});

test("Find an instance at stage 2 asks the open terms, and a right thing counts for each category of its set", async ({ page }) => {
  await page.addInitScript(meeting);
  await open(page, "Find an instance");
  const q = await page.evaluate((ids) => { for (let i = 0; i < 80; i++) { const q = window.__t.cur.iq; if (q.possible && q.cats.some((c) => ids.includes(c))) return q; window.__t.skipPair(); } return null; }, OPEN2);
  expect(q, "a set with an open term").not.toBeNull();
  await page.locator("#iin").fill(q.known[0]);
  await page.locator("#iin").press("Enter");
  await expect(verdict(page)).toContainText("Right");
  const boxes = await page.evaluate(([cats]) => cats.map((c) => [c, window.__t.intro.terms[c]?.box]), [q.cats]);
  for (const [c, box] of boxes) if (OPEN2.includes(c)) expect(box, c).toBe(2);
});

test("Find an instance: \"nothing is\" where the categories exclude each other, and why", async ({ page }) => {
  await open(page, "Find an instance");
  const q = await drawInstance(page, false);
  await page.locator("#path .help button").click();
  await expect(page.locator("#iin")).toHaveCount(0);
  await station(page).click();
  await expect(verdict(page)).toContainText("Right");
  await expect(page.locator("#path")).toContainText(q.apart.why);
  await expect.poll(async () => (await saved(page, "instance")).length).toBe(1);
  expect((await saved(page, "instance"))[0]).toMatchObject({ cats: q.cats, possible: false, said: null, grade: "ok" });
});

test("Find an instance: things are suggested as you write at Detailed guidance only; Hints in the practice options turns the field's list off, and the device keeps it", async ({ page }) => {
  await open(page, "Find an instance");
  const field = page.locator("#iin");
  await expect(field).toHaveAttribute("list", "iin-things");
  await page.getByRole("button", { name: "Practice options" }).click();
  const sheet = page.getByRole("dialog", { name: "Practice options" }), levels = sheet.getByRole("group", { name: "Guidance" });
  await expect(sheet.getByRole("button", { name: "Difficulty: more" }), "the stages and the difficulty are on the Progression page").toHaveCount(0);
  await expect(levels.getByRole("button", { name: "Detailed" })).toHaveAttribute("aria-pressed", "true");
  await levels.getByRole("button", { name: "Hints" }).click();
  await expect(levels.getByRole("button", { name: "Hints" })).toHaveAttribute("aria-pressed", "true");
  await page.keyboard.press("Escape");
  await expect(field).not.toHaveAttribute("list", /./);
  await expect(page.locator("#iin-things")).toHaveCount(0);
  expect(await page.evaluate(() => JSON.parse(localStorage.getItem("rd-guided")))).toEqual({ instance: "hints" });
});
