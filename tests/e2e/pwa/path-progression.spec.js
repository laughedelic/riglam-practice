// The Progression page on the Path (src/app/path/progression.tsx): the roadmap's foot shows the stages as a row of rings, and a tap on one opens the page
// with that stage unfolded. The page is one of settings lines in two sections: Difficulty (path-difficulty.spec.js) and Stages, with Natural progression, How
// the stages work, folded, and a line for each stage with its ring at the right, the groups of three as headings between them. A stage unfolds into what it
// introduces and its new terms with their marks, and a term met opens its card on a page of its own. The sheet of the top bar's ring opens the page too.
// Back, the chevron or the system's, goes where the page was opened from: the roadmap or the exercise, and from a term's card to the stages as they were.
import { test, expect } from "../../support/test.js";
import { withCourse } from "../../support/data-key.js";

// stage 2 of 12: Form met and not answered yet, Color right; the other new terms of stages 1 and 2 still to come
const seed = () => {

  localStorage.setItem("rd-stages", "0,1,2");
  localStorage.setItem("rd-terms", JSON.stringify({ n: 9, next: 99, terms: { form: { box: 1, shows: 1, at: 1 }, col: { box: 3, shows: 1, at: 1, first: 2, won: 4 } } }));
};
const road = (page) => page.getByRole("dialog", { name: "Roadmap" });
const rings = (page) => road(page).getByRole("group", { name: "The stages: stage 2 of 12" }).getByRole("button");
const stages = (page) => page.locator("#path .pprog .prgl");
const terms = (page) => page.locator("#path .pprog .prg-tl li");
const term = (page, name) => terms(page).filter({ has: page.locator(".ttn", { hasText: new RegExp("^" + name + "$") }) });
const exercise = (page) => page.locator("#path .chs .crow");
const open = async (page) => {
  await page.addInitScript(seed);
  await page.goto("/");
  await expect(exercise(page)).toHaveCount(5);
};

test("the roadmap's rings open the Progression page with that stage unfolded; a term met opens its card, and Back goes to the stages, then to the roadmap", async ({ page }) => {
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await open(page);
  await page.locator(".tstn").click();
  // stages 1 to 12, without stage 0 of everyday things
  await expect(rings(page)).toHaveCount(12);
  await expect(rings(page).nth(0)).toHaveAccessibleName(/^Stage 1, /);
  await expect(rings(page).nth(1)).toHaveAccessibleName("Stage 2, 1 of 3 new terms answered right. Progression");
  await expect(rings(page).nth(1).locator(".halo")).toHaveCount(1);
  await rings(page).nth(1).click();
  await expect(page.locator("#path .ptb-t")).toHaveText("Progression");
  await expect(page.locator(".ppage .ptitle")).toHaveCount(0);
  await expect(page.locator(".ppage .psub")).toHaveCount(0);
  await expect(page.locator("#path .pprog .sgh")).toHaveText(["Difficulty", "Stages"]);
  await expect(page.locator("#path .pprog .prg-st .sgnote")).toHaveText(/^stage 2 of 12 · 1 of \d+ terms right$/);
  await expect(page.locator(".tstn")).toHaveAccessibleName("Back to the roadmap");
  await expect(page.getByRole("button", { name: /^Continue practice/ })).toHaveCount(0);
  // the stages move by themselves: no switch on a stage
  await expect(page.getByRole("switch", { name: "Natural progression" })).toHaveAttribute("aria-checked", "true");
  await expect(stages(page).locator(".olsw[role=switch]")).toHaveCount(0);
  // the stages, stage 0 first, folded but the one tapped, each with its ring at the right; how they work folded above them; the groups of three as headings between them
  await expect(stages(page)).toHaveCount(13);
  await expect(stages(page).nth(0).locator(".oltx b")).toHaveText("Stage 0 · Things around you");
  await expect(stages(page).nth(0).locator(".oltx small")).toHaveText("no new terms");
  await expect(stages(page).locator(".prgd .rgs")).toHaveCount(13);
  await expect(page.locator("#path .pprog .prg-gh")).toHaveText(["I · Form, from outside", "II · What things are made of, and what exists", "III · Causes and effects", "IV · Minds, and how things are known"]);
  const before = await page.locator("#path .pprog .prg-gh").evaluateAll((a) => a.map((h) => h.nextElementSibling.querySelector(".olhit").dataset.stage));
  expect(before, "each heading comes right before the first stage of its group").toEqual(["1", "4", "7", "10"]);
  await expect(stages(page).nth(7).locator(".oltx b"), "causes and effects, between what exists and the minds").toHaveText("Stage 7 · Cause and effect");
  await expect(stages(page).nth(7).locator(".oltx small")).toHaveText("2 new terms");
  await expect(stages(page).nth(2).locator(".oltx small")).toHaveText("now · 1 of 3 right");
  await expect(stages(page).nth(5).locator(".oltx small")).toHaveText(/^\d+ new terms?$/);
  await expect(stages(page).locator(".olhit[aria-expanded=true]")).toHaveCount(1);
  await expect(stages(page).nth(2).locator(".olhit")).toHaveAttribute("aria-expanded", "true");
  const how = page.getByRole("button", { name: "How the stages work" });
  await expect(how).toHaveAttribute("aria-expanded", "false");
  await how.click();
  await expect(page.locator("#path .pprog .tup-bul li").first()).toHaveText(/^Each stage adds a new kind of thing/);
  await expect(page.locator("#path .pprog .tup-bul")).toContainText("like the negations: Depth, above.");
  await how.click();
  // the new terms of stage 2 with their marks: a term met is a button, one whose stop is still to come is not
  await expect(terms(page)).toHaveCount(3);
  await expect(term(page, "Color")).toHaveClass(/\bok\b/);
  await expect(term(page, "Color").getByRole("button")).toHaveAccessibleName("Color, last answer right. Its card");
  await expect(term(page, "Shape")).toHaveClass(/\bwait\b/);
  await expect(term(page, "Shape").getByRole("button")).toHaveCount(0);
  // the difficulty above the stages, each with its choice
  await expect(page.getByRole("group", { name: "Pace" }).getByRole("button", { name: "Steady" })).toHaveAttribute("aria-pressed", "true");
  // stage 1 unfolds with Form, met and not asked yet, and Matter, still to come
  await stages(page).nth(1).locator(".olhit").click();
  await expect(term(page, "Form").getByRole("button")).toHaveAccessibleName("Form, not asked yet. Its card");
  await expect(term(page, "Matter")).toHaveClass(/\bwait\b/);
  await expect(term(page, "Matter").getByRole("button")).toHaveCount(0);
  // Color's card on a page of its own, as its stop showed it
  await term(page, "Color").getByRole("button").click();
  await expect(page.locator("#path .sechead .ph")).toHaveText(/^Stage 2\s*What the eye sees · last answer right$/);
  await expect(page.locator("#path .tstop .stm.thing .cs").first()).toHaveText("Color");
  await expect(page.locator("#path .tstop-sech")).toHaveText(withCourse ? ["Definition", "Categories", "Examples"] : ["Categories", "Examples"]);
  await expect(page.locator("#path .ttree li.me")).toHaveText("Color");
  await expect(page.locator(".tstn")).toHaveAccessibleName("Back to Progression");
  await expect(page.locator(".tstn"), "the card's Back has the focus, as on any page that comes in").toBeFocused();
  // Back: the stages as they were, then the roadmap, with the exercise under it
  await page.locator(".tstn").click();
  await expect(stages(page)).toHaveCount(13);
  await expect(term(page, "Color").getByRole("button"), "focus back on the term that opened the card").toBeFocused();
  await expect(stages(page).nth(1).locator(".olhit")).toHaveAttribute("aria-expanded", "true");
  await expect(stages(page).nth(2).locator(".olhit")).toHaveAttribute("aria-expanded", "true");
  await page.locator(".tstn").click();
  await expect(road(page)).toBeVisible();
  await expect(road(page).locator("[aria-current=page]"), "the exercise is under the roadmap again").toBeVisible();
  // Review is Review again
  await road(page).getByRole("button", { name: /^Review/ }).click();
  await expect(page.locator(".ppage .ptitle")).toHaveText("Review");
  expect(errors).toEqual([]);
});

test("the system Back from a term's card goes to the stages, and from the stages to the roadmap the page was opened from", async ({ page }) => {
  await open(page);
  await page.locator(".tstn").click();
  await rings(page).nth(1).click();
  await term(page, "Color").getByRole("button").click();
  await expect(page.locator("#path .ttree li.me")).toHaveText("Color");
  await page.goBack();
  await expect(stages(page)).toHaveCount(13);
  await expect(page.locator("#path .ptb-t")).toHaveText("Progression");
  await page.goBack();
  await expect(road(page)).toBeVisible();
  await expect(road(page).locator("[aria-current=page]")).toBeVisible();
  await road(page).locator("[aria-current=page]").click();
  await expect(exercise(page)).toHaveCount(5);
});

test("the sheet of the top bar's ring opens the page at the stage the learner is on, and Back goes to the exercise", async ({ page }) => {
  await open(page);
  const fromSheet = async () => {
    await page.getByRole("button", { name: /^Progression: stage 2/ }).click();
    await page.getByRole("button", { name: "All stages and their terms" }).click();
    await expect(page.locator("#path .ptb-t")).toHaveText("Progression");
    await expect(stages(page).nth(2).locator(".olhit")).toHaveAttribute("aria-expanded", "true");
    await expect(stages(page).nth(2)).toBeInViewport();
  };
  await fromSheet();
  await expect(page.locator(".tstn")).toHaveAccessibleName("Back to Relations");
  await page.locator(".tstn").click();
  await expect(exercise(page)).toHaveCount(5);
  await expect(road(page)).toBeHidden();
  await fromSheet();
  await page.goBack();
  await expect(exercise(page)).toHaveCount(5);
  await expect(road(page)).toBeHidden();
});

// Causes and effects became stages 7 to 9 (src/domain/stages.ts, LADDER): a device that kept its stages on the ladder of nine has them renumbered
// once, when the page starts, and a kept progress document without the numbering's mark is renumbered when the page takes it.
test("a device that kept its stages before causes and effects were stages opens on the same stages by their new numbers, once", async ({ page }) => {
  await page.addInitScript(() => {
    if (localStorage.getItem("rd-ladder") !== null) return;      // only the first start is an old device's
    localStorage.setItem("rd-stages", "0,1,2,3,4,5,6,7,8"); localStorage.setItem("rd-ladder", "1");
  });
  await page.goto("/");
  await expect(exercise(page)).toHaveCount(5);
  // the minds were stages 7 and 8: now 10 and 11, and causes and effects are on between them and stage 6
  expect(await page.evaluate(() => [localStorage.getItem("rd-stages"), localStorage.getItem("rd-ladder")])).toEqual(["0,1,2,3,4,5,6,7,8,9,10,11", "2"]);
  await page.locator(".tstn").click();
  await expect(road(page).getByRole("group", { name: "The stages: stage 11 of 12" })).toBeVisible();
  await page.reload();
  await expect(exercise(page)).toHaveCount(5);
  expect(await page.evaluate(() => localStorage.getItem("rd-stages")), "not a second time").toBe("0,1,2,3,4,5,6,7,8,9,10,11");
  // a progress document without the numbering's mark (written by the app before the change, here or on another device) is on the ladder of nine
  await page.evaluate(async () => {
    await (await window.__riglam.platform.db()).collection("progress").doc("learner").set({ stages: [0, 1, 2, 3, 4, 5, 6, 7], terms: { n: 1, next: 99, terms: {} }, negation: "off", run: { up: 0, down: 0 }, exercises: {}, negOfferAt: "" });
  });
  await page.reload();
  await expect(exercise(page)).toHaveCount(5);
  await expect.poll(() => page.evaluate(() => localStorage.getItem("rd-stages"))).toBe("0,1,2,3,4,5,6,7,8,9,10");
});
