// Run after starting the production preview server.
import { chromium } from "playwright-core";
import assert from "node:assert/strict";
import { Chess } from "chess.js";
const browser = await chromium.launch({
  executablePath: process.env.CHROME || "/usr/bin/chromium",
});
const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
page.setDefaultTimeout(12000);
const faults = [];
page.on("pageerror", (err) => {
  faults.push(err.message);
  console.error(err);
});
page.on("console", (msg) => {
  if (msg.type() === "error") console.error(msg.text());
});
const click = (s) => page.getByText(s, { exact: true }).first().click();
const shot = async (name) => {
  if (process.env.SHOTS)
    await page.screenshot({
      path: process.env.SHOTS + "/" + name + ".png",
      fullPage: true,
    });
};
try {
  await page.goto(process.env.PREVIEW || "http://localhost:4173/");
  await page.getByText("Analyze a game").waitFor();
  await page.evaluate(() => document.fonts.ready);
  await shot("home");
  await click("The Opera Game");
  await page.getByText("Start review").waitFor({ timeout: 40000 });
  await shot("report");
  console.log("Opera summary", await page.locator(".scorecards").innerText());
  const download = page.waitForEvent("download");
  await page.getByTitle("Download annotated PGN").click();
  const text = await (await download).createReadStream();
  let data = "";
  for await (const chunk of text) data += chunk;
  const game = new Chess();
  game.loadPgn(data);
  assert.equal(game.history().length, 33);
  await click("Start review");
  await page.locator(".variations button").first().waitFor();
  await shot("review");
  await page.locator(".variations button").first().click();
  await page.getByText("Return to game").click();
  await page.getByTitle("Share game").click();
  const href = await page.locator("dialog input").inputValue();
  assert(href.includes("#pgn="));
  await page.getByTitle("Close").click();
  await click("New game");
  await click("FEN");
  await page.locator("textarea").fill("8/8/8/8/8/8/4K3/6k1 b - - 0 21");
  await click("Analyze position");
  await page.getByText("Game over").waitFor();
  await click("New game");
  await click("PGN");
  // A legal 80-ply game with a reproducible random seed.
  let seed = 123;
  const long = new Chess();
  for (let i = 0; i < 80 && !long.isGameOver(); i++) {
    const moves = long.moves();
    seed = (seed * 48271) % 2147483647;
    long.move(moves[seed % moves.length]);
  }
  long.setHeader("Result", "1/2-1/2");
  await page.locator("textarea").fill(long.pgn());
  const start = Date.now();
  await click("Analyze game");
  await page.getByText("Start review").waitFor({ timeout: 35000 });
  console.log(
    "Long review",
    long.history().length,
    Date.now() - start,
    await page.locator(".scorecards").innerText(),
  );
  await page
    .getByTitle("Download annotated PGN")
    .isEnabled()
    .then((v) => console.log("Complete", v));
  await click("Start review");
  await page.locator(".moveList button").last().click();
  await page.getByText("Key moments").click();
  assert.equal(
    await page.evaluate(() => document.body.scrollWidth > innerWidth),
    false,
  );
  assert.deepEqual(faults, []);
} catch (e) {
  console.log((await page.locator("body").innerText()).slice(0, 600));
  throw e;
} finally {
  await browser.close();
}
