// Settings › About on the Path (src/app/path/about.tsx): what the app is and how to reach its author, the licenses, and, on Your data, what the app does with your data. The pages
// are plain words and links out of the app; what a link opens is GitHub's. The wording is the author's to judge, so the specs hold the facts and the places, not the sentences.
import { test, expect } from "../../support/test.js";
import { giveKey } from "../../support/data-key.js";

const REPO = "https://github.com/laughedelic/riglam-practice";

async function openSettings(page) {
  await page.goto("/");
  await expect(page.locator("#path .chs .crow")).toHaveCount(5);
  await page.locator(".tstn").click();
  await page.locator(".road .rfoot").getByRole("button", { name: "Settings" }).click();
  await expect(page.locator("#path .ptb-t")).toHaveText("Settings");
}
/** The address a link line opens: a link that opens in a tab of its own, safe against the opened page reaching back. */
async function opens(page, name, href) {
  const a = page.getByRole("link", { name: name + " (opens in a new tab)" });
  await expect(a).toHaveAttribute("href", href);
  await expect(a).toHaveAttribute("target", "_blank");
  await expect(a).toHaveAttribute("rel", /noopener/);
}

test("Settings › About lists Version and updates, About and Licenses, in that order, each with its way back to Settings", async ({ page }) => {
  await openSettings(page);
  const about = page.locator(".sgrp", { has: page.getByRole("heading", { name: "About" }) });
  await expect(about.locator(".oltx b")).toHaveText(["Version and updates", "About Riglam Practice", "Licenses"]);
  for (const title of ["Version and updates", "About Riglam Practice", "Licenses"]) {
    await page.getByRole("button", { name: title + ": more" }).click();
    await expect(page.locator("#path .ptb-t")).toHaveText(title);
    await page.getByRole("button", { name: "Back to Settings", exact: true }).click();
    await expect(page.locator("#path .ptb-t")).toHaveText("Settings");
  }
});

test("Version and updates holds What's new, and opening it counts the changes as seen", async ({ page }) => {
  await page.addInitScript(() => { if (!sessionStorage.getItem("once")) { sessionStorage.setItem("once", "1"); localStorage.setItem("rd-news-seen", "2026-10-30-claude"); } });
  await openSettings(page);
  await expect(page.locator(".ppage .ol", { hasText: "Version and updates" })).toContainText(/\d+ new changes?/);   // said on its line
  await page.getByRole("button", { name: "Version and updates: more" }).click();
  const body = page.locator(".ppage");
  await expect(body).toContainText(/Version \d+\.\d+\.\d+ · build /);   // the version, where the update stands
  await expect(body.locator(".sgh", { hasText: "What's new" })).toBeVisible();   // and what changed, under it
  await expect(page.locator("#path .nwi.new").first()).toBeVisible();
  await expect(page.locator("#path .nwi", { hasText: "About, licenses and privacy" })).toBeVisible();
  await page.getByRole("button", { name: "Back to Settings", exact: true }).click();
  await expect(page.locator(".ppage .ol", { hasText: "Version and updates" })).not.toContainText("new change");
});

/** An older last-seen item, so that What's new has items new on this device (its items with a link among them). */
const olderSeen = (page) => page.addInitScript(() => { if (!sessionStorage.getItem("once")) { sessionStorage.setItem("once", "1"); localStorage.setItem("rd-news-seen", "2026-10-30-claude"); } });

test("an item of What's new that links to Settings shows Settings over the roadmap it came from, and Back goes to the roadmap", async ({ page }) => {
  await olderSeen(page);
  await page.goto("/");
  await expect(page.locator("#path .chs .crow")).toHaveCount(5);
  await page.locator(".tstn").click();
  await page.locator(".road").getByRole("button", { name: "Read", exact: true }).click();   // the roadmap's line opens What's new, the way back of which is the roadmap
  await expect(page.locator("#path .ptb-t")).toHaveText("Version and updates");
  await page.getByRole("button", { name: "Open Settings" }).first().click();
  await expect(page.locator("#path .ptb-t")).toHaveText("Settings");
  await expect(page.locator("#path .ppage.sfull")).toBeInViewport({ ratio: 0.9 });   // in front, not behind the roadmap
  await page.getByRole("button", { name: "Languages: more" }).click();   // and it answers
  await expect(page.locator("#path .ptb-t")).toHaveText("Languages");
  await page.getByRole("button", { name: "Back to Settings", exact: true }).click();
  await page.getByRole("button", { name: "Back to the roadmap", exact: true }).click();
  await expect(page.locator(".road .rfoot").getByRole("button", { name: "Settings" })).toBeVisible();
  await expect(page.locator("#path .ppage.sfull")).toHaveCount(0);
});

test("an item of What's new opened from the Settings list: its link to Settings goes back to that list, and its link to an exercise opens the exercise", async ({ page }) => {
  await olderSeen(page);
  await openSettings(page);
  await page.getByRole("button", { name: "Version and updates: more" }).click();
  await page.getByRole("button", { name: "Open Settings" }).first().click();
  await expect(page.locator("#path .ptb-t")).toHaveText("Settings");
  await expect(page.locator("#path .ppage.sfull")).toBeInViewport({ ratio: 0.9 });
  await page.getByRole("button", { name: "Version and updates: more" }).click();
  await page.getByRole("button", { name: "Try it" }).first().click();
  await expect(page.locator("#path .ppage.sfull")).toHaveCount(0);   // Settings is closed, and the exercise is there to answer
  // the newest item's exercise: its choices, or the field of Find an instance, there to answer
  const answer = page.locator("#path .chs .crow, #path #iin").first();
  await expect(answer).toBeVisible();
  await answer.click();
});

test("About Riglam Practice says what the app is and is not, then the source, then where to send feedback", async ({ page }) => {
  // a device with Claude, so that the point about flagging its explanations applies
  await giveKey(page);
  await page.route("**/api/health", (r) => r.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ ok: true, tutor: "on", accounts: "on", reports: "on", learns: "on", known: "on" }) }));
  await openSettings(page);
  await page.getByRole("button", { name: "About Riglam Practice: more" }).click();
  const body = page.locator(".ppage");
  await expect(body).toContainText("Riglam Practice is a personal project");
  await expect(body).toContainText("does not replace practicing together or with a teacher");
  await expect(body).toContainText("not affiliated with any course and not endorsed by any organization");
  await expect(body.locator(".sgh")).toHaveText(["Source code", "Feedback"]);
  // the ways to give feedback are bullets, and the one about flagging Claude's explanations is among them, with the flag drawn in its text
  const bullets = body.locator(".sbul li");
  await expect(bullets).toHaveCount(3);
  await expect(bullets.nth(0)).toContainText("Tell whoever shared the app with you");
  await expect(bullets.nth(1)).toContainText("explanation from Claude looks wrong or unclear, tap the flag");
  await expect(bullets.nth(1).locator("svg.inflag")).toBeVisible();
  await expect(bullets.nth(2)).toContainText("write on GitHub");
  await opens(page, "Source code", REPO);
  await opens(page, "Ideas and questions", REPO + "/discussions");
  await opens(page, "Bug reports", REPO + "/issues");
  await expect(page.locator("#path .ptb-t")).toHaveText("About Riglam Practice");
});

test("About leaves out the point about flagging Claude's explanations on a device that cannot ask Claude", async ({ page }) => {
  await openSettings(page);
  await page.getByRole("button", { name: "About Riglam Practice: more" }).click();
  await expect(page.locator(".ppage .sbul li")).toHaveCount(2);
  await expect(page.locator(".ppage")).not.toContainText("explanation from Claude");
  await expect(page.locator(".ppage svg.inflag")).toHaveCount(0);
});

test("Licenses names the code's license, the fonts' license and what the definitions are, with links to the texts", async ({ page }) => {
  await openSettings(page);
  await page.getByRole("button", { name: "Licenses: more" }).click();
  const body = page.locator(".ppage");
  await expect(body.locator(".sgh")).toHaveText(["The code", "Fonts", "Terms and definitions"]);
  await expect(body).toContainText("GNU Affero General Public License, version 3");
  await expect(body).toContainText("SIL Open Font License 1.1");
  await expect(body).toContainText("The definitions and notes are not");
  await expect(body).toContainText("shown only on a device with the Magic Key, for educational purposes only");
  await expect(body).toContainText("the code’s license does not cover them");
  await expect(body).toContainText("the published translations, commentaries, and other materials available online");
  await opens(page, "License text", REPO + "/blob/main/LICENSE");
  await opens(page, "Font licenses", REPO + "/blob/main/public/licenses/fonts-OFL.txt");
  await opens(page, "Source code", REPO);
});

test("Your data says, under Export and import, what stays on the device and, where the server is in play, who can read what it keeps", async ({ page }) => {
  // a server with its tutor, accounts, reports and learned facts on, and a device with the Magic Key: every part of the text applies
  await giveKey(page);
  await page.addInitScript(() => localStorage.setItem("rd-voice-natural", "1"));   // the natural voices are an experiment, on for this device
  await page.route("**/api/health", (r) => r.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ ok: true, tutor: "on", accounts: "on", reports: "on", learns: "on", known: "on", speak: "on" }) }));
  await openSettings(page);
  await expect(page.locator(".ppage .ol", { hasText: "Your data" })).toContainText("privacy");
  await page.getByRole("button", { name: "Your data: more" }).click();
  const body = page.locator(".ppage");
  await expect(body.locator(".sgh")).toHaveText(["Export and import", "Privacy"]);
  await expect(page.getByRole("button", { name: "Export your data to a file" })).toBeVisible();
  await expect(body).toContainText("stay in this browser, on this device");
  await expect(body).toContainText("no ads and no analytics");
  await expect(body).toContainText("passkey: no email, no password");
  await expect(body).toContainText("sent through the app’s server to Anthropic");
  await expect(body).toContainText("never the words, apart from the examples you agree to share");
  await expect(body).toContainText("the person who runs the app can read them");
  await expect(body).toContainText("No name, no email");
  await expect(body).toContainText("the words of each question are sent through the app’s server to Google");
  await expect(body).toContainText("Your answers are not sent");
});

test("Privacy leaves out what this server does not do: with no server, only what stays on the device", async ({ page }) => {
  await page.route("**/api/health", (r) => r.fulfill({ status: 503, contentType: "application/json", body: "{}" }));
  await openSettings(page);
  await page.getByRole("button", { name: "Your data: more" }).click();
  await expect(page.locator(".ppage")).toContainText("stay in this browser, on this device");
  await expect(page.locator(".ppage")).not.toContainText("Anthropic");
  await expect(page.locator(".ppage")).not.toContainText("passkey");
  await expect(page.locator(".ppage")).not.toContainText("Natural voices");
});

test("a page of Settings opens at its top, and Back finds Settings where it was left", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 520 });   // a short screen: Settings scrolls
  await openSettings(page);
  const sc = page.locator("#path .ppage.sfull");
  // Settings learns where it is scrolled from its scroll events, and the browser sends one with its next frame, not at the scroll. A finger always lets a frame pass before a tap; a script
  // can tap first (on a slow runner), and then Back would find the top. So it waits for the event of its scroll.
  await sc.evaluate((e) => new Promise((done) => { e.addEventListener("scroll", () => done(), { once: true }); e.scrollTop = e.scrollHeight; }));
  const was = await sc.evaluate((e) => e.scrollTop);
  expect(was).toBeGreaterThan(0);
  await page.getByRole("button", { name: "Your data: more" }).evaluate((b) => b.click());   // a tap in the page: no scrolling to the line first
  await expect(page.locator("#path .ptb-t")).toHaveText("Your data");
  expect(await sc.evaluate((e) => e.scrollTop)).toBe(0);
  await page.getByRole("button", { name: "Back to Settings", exact: true }).click();
  await expect(page.locator("#path .ptb-t")).toHaveText("Settings");
  const back = await sc.evaluate((e) => e.scrollTop);
  expect(Math.abs(back - was), `Settings was left scrolled to ${was} and Back found it at ${back}`).toBeLessThan(2);
});
