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
  assert.match(await page.locator(".decision h2").innerText(), /1\. e4/);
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
  // Exercise the importer on deterministic offline provider fixtures.
  await click("New game");
  const games = Array.from({ length: 12 }, (_, i) => ({
    pgn: "1. e4 e5 1-0",
    rules: "chess",
    time_class: i % 2 ? "bullet" : "blitz",
    white: { username: "example", result: "win" },
    black: { username: "player" + i, result: "resigned" },
    end_time: 1000000 + i,
    url: "https://www.chess.com/game/live/" + i,
  }));
  await page.route("https://api.chess.com/**", (route) =>
    route.fulfill({
      json: route.request().url().endsWith("/archives")
        ? {
            archives: [
              "https://api.chess.com/pub/player/example/games/2025/02",
            ],
          }
        : { games },
    }),
  );
  await page.getByLabel("Username").fill("example");
  await click("Find games");
  await page.locator(".game").first().waitFor();
  assert.equal(await page.locator(".game").count(), 10);
  assert.match(await page.locator(".game").first().innerText(), /player11/);
  await click("Load more");
  assert.equal(await page.locator(".game").count(), 12);
  await page.getByLabel("Time", { exact: true }).selectOption("bullet");
  assert.equal(await page.locator(".game").count(), 6);
  await page.getByLabel("Side", { exact: true }).selectOption("b");
  assert.equal(await page.locator(".game").count(), 0);
  await click("New search");
  await page.route("https://lichess.org/**", (route) =>
    route.fulfill({
      body:
        JSON.stringify({
          variant: "standard",
          status: "mate",
          id: "example1",
          pgn: "1. e4 e5 1-0",
          players: {
            white: { user: { name: "example" } },
            black: { user: { name: "demo" } },
          },
          speed: "blitz",
          winner: "white",
          createdAt: 1234567,
        }) + "\n",
    }),
  );
  await click("Lichess");
  await page.getByLabel("Username").fill("example");
  await click("Find games");
  await page.locator(".game").first().waitFor();
  assert.match(await page.locator(".game").first().innerText(), /demo/);
  assert.deepEqual(
    await page.evaluate(() => Object.keys(localStorage).sort()),
    ["cg.username.Chess.com", "cg.username.Lichess"],
  );
  const square = (name) =>
    page.locator('.board .square[aria-label^="' + name + '"]');
  async function move(from, to) {
    await square(from).click();
    await square(to).click();
  }
  await page.getByTitle("Home", { exact: true }).click();
  await page.getByTitle("Light mode").click();
  await page.getByTitle("Board settings").click();
  await click("Ocean");
  await page.getByTitle("Close").click();
  await page.reload();
  await page.getByTitle("Dark mode").waitFor();
  assert.match(await square("a1").getAttribute("style"), /101, 146, 174/);
  assert.equal(
    await page.evaluate(() => getComputedStyle(document.body).backgroundColor),
    "rgb(249, 249, 253)",
  );
  await shot("light");
  await page.setViewportSize({ width: 375, height: 810 });
  await shot("mobile");
  assert(await page.evaluate(() => document.body.scrollWidth <= innerWidth));
  await page.setViewportSize({ width: 1280, height: 820 });
  await page.route("https://lichess.org/game/export/**", (route) => {
    const id = new URL(route.request().url()).pathname.split("/").pop();
    assert.equal(id, "abcDef12");
    return route.fulfill({
      contentType: "application/x-chess-pgn",
      body: '[Event "Rated rapid game"]\n[Result "1-0"]\n\n1. f3 e5 2. g4 Nc6 1-0',
    });
  });
  await click("Game link");
  await page
    .getByPlaceholder("https://…")
    .fill("https://lichess.org/game/abcDef12wXyZ");
  await click("Analyze game");
  await page.getByText("Start review").waitFor();
  assert.match(await page.locator(".summary").innerText(), /Lichess Rapid/);
  assert.equal(await page.getByRole("button", { name: "Overview" }).count(), 0);
  await click("Start review");
  await page.getByTitle("Last position").click();
  const before = await page.locator(".decision h2").innerText();
  assert.match(before, /Nc6/);
  await page.locator(".decision button").click();
  await move("b8", "c6");
  await square("c6").locator(".wrong").waitFor({ state: "attached" });
  assert.match(await square("c6").getAttribute("aria-label"), /black knight/);
  await shot("retry");
  await click("Try again");
  await move("d8", "h4");
  await page.locator(".retry .Best").waitFor();
  await click("Return to review");
  assert.equal(await page.locator(".decision h2").innerText(), before);
  await page.getByTitle("Previous move").click();
  await move("d8", "h4");
  await page.getByText("Game over").waitFor();
  await page.getByTitle("Undo move").click();
  await page.getByTitle("Redo move").click();
  await page.getByText("Game over").waitFor();
  await page.keyboard.press("ArrowLeft");
  await move("g8", "f6");
  await page.getByTitle("Undo move").click();
  await page.getByText("Qh4#", { exact: true }).first().click();
  await click("Return to game");
  assert.match(await page.locator(".decision h2").innerText(), /g4/);
  await page.setViewportSize({ width: 375, height: 810 });
  assert(await page.evaluate(() => document.body.scrollWidth <= innerWidth));
  await shot("phoneReview");
  console.log(
    "Passed theme persistence, mobile, direct link, retry and variation tests",
  );

  assert.deepEqual(faults, []);
  console.log("Passed both import fixtures, navigation and username storage");
} catch (e) {
  console.log((await page.locator("body").innerText()).slice(0, 600));
  throw e;
} finally {
  await browser.close();
}
