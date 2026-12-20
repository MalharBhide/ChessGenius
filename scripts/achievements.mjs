import { chromium } from "playwright-core";
import assert from "node:assert/strict";
const browser = await chromium.launch({
  executablePath: process.env.CHROME || chromium.executablePath(),
});
const context = await browser.newContext({
  viewport: { width: 1440, height: 900 },
});
const page = await context.newPage();
const url = process.env.PREVIEW || "http://localhost:4173/";
const errors = [];
page.setDefaultTimeout(15000);
page.on("pageerror", (e) => errors.push(e.message));
const button = (name) => page.getByRole("button", { name, exact: true });
const click = (name) => button(name).click();
const key = "cg.achievements.local.v1";
const data = () =>
  page.evaluate((k) => JSON.parse(localStorage.getItem(k)), key);
const shot = async (name) => {
  if (process.env.SHOTS)
    await page.screenshot({
      path: process.env.SHOTS + "/awards-" + name + ".png",
    });
};
const pgn = `[White "Opp"]
[Black "Winner"]
[Date "2026.05.01"]
[WhiteElo "1800"]
[BlackElo "1200"]
[Result "0-1"]

1. f3 e5 2. g4 Qh4# {[%clk 0:00:00.8]} 0-1`;
async function analyze(raw) {
  await click("PGN");
  await page.locator("textarea").fill(raw);
  await click("Analyze game");
  await page.locator(".summary").waitFor({ timeout: 35000 });
}
try {
  await page.goto(url);
  await click("Achievements");
  assert(page.url().endsWith("/Achievements/"));
  await page.reload();
  await page.locator(".albumGrid").waitFor();
  const cards = page.locator(".medal");
  assert.equal(await cards.count(), 48);
  for (const [width, columns] of [
    [1440, 8],
    [860, 4],
    [360, 2],
  ]) {
    await page.setViewportSize({ width, height: 900 });
    assert.equal(
      await page
        .locator(".albumGrid")
        .evaluate(
          (x) => getComputedStyle(x).gridTemplateColumns.split(" ").length,
        ),
      columns,
    );
    assert(
      await page
        .locator(".awardPage")
        .evaluate((d) => d.scrollWidth <= d.clientWidth),
    );
    await shot("grid" + width);
  }
  await cards.first().focus();
  await page.keyboard.press("Enter");
  await page.getByText("Play a Genius move.", { exact: true }).waitFor();
  await page.keyboard.press("Escape");
  assert(await cards.first().evaluate((x) => x === document.activeElement));
  await click("Back to home");
  await page.setViewportSize({ width: 1280, height: 820 });
  await analyze(pgn);
  assert.equal(await data(), null);
  await page.reload();
  await click("Set up achievements");
  await page.getByLabel("Lichess username", { exact: true }).fill("winner");
  // Pause only the first reveal so the skip test does not race a slow CI runner.
  const pause = await page.addStyleTag({
    content: ".revealing * { animation-play-state: paused !important }",
  });
  await click("Save profile");
  const modal = page.getByRole("dialog", {
    name: "New achievement",
    exact: true,
  });
  await modal.waitFor();
  const first = await data();
  assert.equal(first.games.length, 1);
  for (const id of ["21", "22", "28", "47", "48", "49"])
    assert(first.earned["cg-" + id], id);
  assert(!JSON.stringify(first).includes("Qh4"));
  const artwork = modal.locator(".unlockArt > img");
  const original = await artwork.getAttribute("src");
  const skip = button("Skip animation");
  await skip.click();
  assert.equal(await artwork.getAttribute("src"), original);
  assert.equal(await modal.locator(".unlockLock").count(), 0);
  await pause.evaluate((el) => el.remove());
  await shot("win");
  await click("Next achievement");
  assert.match(await modal.innerText(), /2 of /);
  assert.notEqual(await artwork.getAttribute("src"), original);
  await skip.waitFor();
  await skip.waitFor({ state: "hidden" });
  assert.equal(await modal.locator(".unlockLock").count(), 0);
  await page.emulateMedia({ reducedMotion: "reduce" });
  await click("Next achievement");
  assert.equal(await skip.isVisible(), false);
  assert.equal(
    await modal.evaluate((el) => el.getAnimations({ subtree: true }).length),
    0,
  );
  assert.deepEqual(await data(), first);
  await page.emulateMedia({ reducedMotion: "no-preference" });
  await click("Close New achievement");
  await click("Achievements");
  assert.equal(
    await page.locator('.medal[data-earned="true"]').count(),
    Object.keys(first.earned).length,
  );
  await page
    .locator(".medal img")
    .evaluateAll((list) => Promise.all(list.map((x) => x.decode())));
  await shot("earned");
  await page.getByText("Royal Execution", { exact: true }).click();
  assert.equal(await page.locator(".unlockArt").count(), 0);
  await page
    .locator(".medalDetail strong")
    .filter({ hasText: "Earned" })
    .waitFor();
  await page.keyboard.press("Escape");
  await click("Manage profile");
  const download = page.waitForEvent("download");
  await click("Export JSON");
  const path = await (await download).path();
  await click("Reset achievements");
  await click("Cancel");
  assert.deepEqual(await data(), first);
  await click("Reset achievements");
  await click("Confirm reset");
  assert.equal((await data()).names.lichess, "winner");
  assert.equal((await data()).games.length, 0);
  await click("Manage profile");
  const file = page.locator(".awardProfile input[type=file]");
  await file.setInputFiles({
    name: "bad.json",
    mimeType: "application/json",
    buffer: Buffer.from("{}"),
  });
  await page.getByText(/Invalid achievement backup/).waitFor();
  await file.setInputFiles(path);
  await page.getByText("Replace collection?", { exact: true }).waitFor();
  assert.equal((await data()).games.length, 0);
  await click("Replace collection");
  assert.deepEqual(await data(), first);
  await click("Back to report");
  await page.reload();
  await button("Start review").waitFor({ timeout: 35000 });
  await click("New game");
  await analyze(pgn);
  await click("Start review");
  assert.deepEqual(await data(), first);
  await click("New game");
  await analyze(
    pgn
      .replace("2026.05.01", "2026.05.02")
      .replace("1. f3 e5 2. g4 Qh4#", "1. c3 e5 2. a3 e4 3. d4 exd3"),
  );
  await modal.waitFor();
  assert((await data()).earned["cg-31"]);
  while (await button("Next achievement").isVisible())
    await click("Next achievement");
  await click("Continue to review");
  await page.locator(".review").waitFor();
  await click("New game");
  await analyze(
    pgn
      .replace("Opp", "winner")
      .replace("Winner", "winner")
      .replace("2026.05.01", "2026.05.03"),
  );
  await click("White · winner");
  await page.waitForFunction(
    (k) => JSON.parse(localStorage.getItem(k)).games.length === 3,
    key,
  );
  // Shared games and the sample must leave the collection unchanged.
  const third = await data();
  const share = await page.context().newPage();
  await share.goto(
    url + "#pgn=" + encodeURIComponent(pgn.replace("2026.05.01", "2026.05.04")),
  );
  await share
    .getByRole("button", { name: "Start review", exact: true })
    .click({ timeout: 35000 });
  assert.deepEqual(await data(), third);
  await share.close();
  await page.goto(url + "?home");
  await page.getByText("The Opera Game", { exact: true }).click();
  await button("Start review").click({ timeout: 40000 });
  assert.deepEqual(await data(), third);
  await click("New game");
  await click("Achievements");
  await click("Manage profile");
  await page.getByLabel("Lichess username", { exact: true }).fill("WINNER");
  await click("Save profile");
  await click("Back to import");
  await page.route("https://lichess.org/game/export/**", (route) =>
    route.fulfill({
      contentType: "application/x-chess-pgn",
      body: pgn.replace("2026.05.01", "2026.05.04"),
    }),
  );
  await click("Game link");
  await page
    .getByPlaceholder("https://…")
    .fill("https://lichess.org/game/abcd1234");
  await click("Analyze game");
  await page.waitForFunction(
    (k) => JSON.parse(localStorage.getItem(k)).games.length === 4,
    key,
  );
  const after = await data();
  assert(after.games[3][2].length === 64);
  if (await modal.isVisible()) await click("Close New achievement");
  await click("New game");
  await page.evaluate((k) => {
    const save = Storage.prototype.setItem;
    Storage.prototype.setItem = function (name, value) {
      if (name === k)
        throw new DOMException("Quota exceeded", "QuotaExceededError");
      save.call(this, name, value);
    };
  }, key);
  await analyze(pgn.replace("2026.05.01", "2026.05.05"));
  await page.locator(".awardWarning").waitFor();
  await click("Start review");
  assert.deepEqual(await data(), after);
  assert.deepEqual(errors, []);
  console.log(
    "Achievements grid, unlocks, profile, deduplication, reset, backup and identity checks passed",
  );
} catch (error) {
  console.error(errors, (await page.locator("body").innerText()).slice(-700));
  await shot("failure");
  throw error;
} finally {
  await browser.close();
}
