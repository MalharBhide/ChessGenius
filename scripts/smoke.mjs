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
  // Compare the dot centers with the actual rendered curve. Clicking the
  // slider directly must agree with clicking a move, even near either end.
  const graph = page.locator(".graph");
  for (const width of [375, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    await graph.scrollIntoViewIfNeeded();
    await page.waitForFunction(() => {
      const el = document.querySelector(".graph");
      const points = el.querySelector("polyline").points;
      const buttons = el.querySelectorAll(".graphMarker");
      const dots = el.querySelectorAll(".graphAnchors circle");
      const { x, y, width, height } = el.getBoundingClientRect();
      return (
        buttons.length > 0 &&
        dots.length === buttons.length &&
        [...buttons].every((btn, i) => {
          const ply =
            2 * parseInt(btn.title) - (btn.title.includes("…") ? 0 : 1);
          const point = points[ply];
          const box = dots[i].getBoundingClientRect();
          return (
            Math.abs(box.x + box.width / 2 - x - (point.x * width) / 100) <
              0.5 &&
            Math.abs(box.y + box.height / 2 - y - (point.y * height) / 100) <
              0.5
          );
        })
      );
    });
    for (const ply of [1, 5, 16, 30, 32]) {
      const rect = await graph.boundingBox();
      await graph.locator("input").click({
        position: { x: (rect.width * ply) / 33, y: rect.height - 4 },
      });
      assert.equal(await graph.locator("input").inputValue(), String(ply));
    }
  }
  const marker = page
    .locator(".graphMarker")
    .filter({ has: page.locator(".Genius") })
    .first();
  await marker.click();
  assert.match(await page.locator(".decision h2").innerText(), /Nxb5/);
  await page.getByTitle("Achievements").click();
  await page.getByText("Back to review").click();
  assert.match(await page.locator(".decision h2").innerText(), /Nxb5/);
  await page.getByRole("slider", { name: "Jump to position" }).fill("1");
  assert.match(await page.locator(".decision h2").innerText(), /1\. e4/);
  await page.locator(".variations button").first().click();
  await click("New game");
  await click("Back to analysis");
  await page.getByText("Return to game").click();
  assert.match(await page.locator(".decision h2").innerText(), /1\. e4/);
  // Returning from either a variation or a retry restores the saved offset
  // in an animation frame. Wait before scrolling or measuring the list.
  async function waitForReviewRestore() {
    await page.locator(".moveList").waitFor();
    await page.evaluate(
      () => new Promise((done) => requestAnimationFrame(() => done(true))),
    );
  }
  await waitForReviewRestore();
  const reviewScroll = () =>
    page.locator(".moveList").evaluate((el) => el.scrollTop);
  await page.locator(".moveList").evaluate((el) => {
    el.scrollTop = 89;
  });
  const savedOffset = await reviewScroll();
  assert(savedOffset > 0);
  await click("Report");
  await page.getByRole("button", { name: /Retry your mistakes/ }).click();
  await click("Return to review");
  await waitForReviewRestore();
  assert.equal(await reviewScroll(), savedOffset);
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
          id: "12345678",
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
  await page.locator(".game").first().click();
  await page.getByText("Start review").waitFor();
  assert.equal(
    await page.locator(".practiceChoice button[aria-pressed=true]").innerText(),
    "White",
  );
  assert(await page.locator(".practiceChoice .wide").isDisabled());
  await page.getByTitle("Home", { exact: true }).click();
  await click("Lichess");
  await click("Find games");
  await page.locator(".game .analyzed").waitFor();
  await click("New search");
  await click("Chess.com");
  await click("Game link");
  await page
    .getByPlaceholder("https://…")
    .fill("https://www.chess.com/game/live/12345678");
  await page.getByLabel("Month").waitFor();
  // A pasted provider PGN should mark just its own row without a profile.
  await click("PGN");
  await page
    .locator("textarea")
    .fill(
      '[Link "https://www.chess.com/game/live/10"]\n[Result "1-0"]\n\n1. e4 e5 1-0',
    );
  await click("Analyze game");
  await page.getByText("Start review").waitFor();
  await page.getByTitle("Home", { exact: true }).click();
  await click("Chess.com");
  const boardTop = async () =>
    page
      .locator(".landing .board")
      .evaluate((node) => node.getBoundingClientRect().top + window.scrollY);
  await page.setViewportSize({ width: 375, height: 810 });
  const beforeSearch = await boardTop();
  assert(
    beforeSearch <
      (await page
        .locator("aside")
        .evaluate((e) => e.getBoundingClientRect().top + window.scrollY)),
  );
  await click("Find games");
  await page.locator(".game").nth(1).locator(".analyzed").waitFor();
  assert.equal(await page.locator(".game .analyzed").count(), 1);
  assert.equal(await boardTop(), beforeSearch);
  await page.setViewportSize({ width: 1440, height: 900 });
  await click("New search");
  await page.getByTitle("Settings").click();
  assert(page.url().endsWith("/Settings/"));
  const audio = page.getByRole("switch", { name: "Move sounds" });
  assert.equal(await audio.getAttribute("aria-checked"), "true");
  await page.getByLabel("Volume", { exact: true }).fill("35");
  await audio.click();
  await page.getByTitle("Light mode").click();
  await click("Ocean");
  await page.reload();
  assert.equal(await audio.getAttribute("aria-checked"), "false");
  assert.equal(
    await page.getByLabel("Volume", { exact: true }).inputValue(),
    "35",
  );
  await click("Back to home");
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
    assert.equal(id, "r5gVgqIP");
    return route.fulfill({
      contentType: "application/x-chess-pgn",
      body: '[Event "Rated rapid game"]\n[Result "1-0"]\n\n1. f3 e5 2. g4 Nc6 1-0',
    });
  });
  await click("Game link");
  await page
    .getByPlaceholder("https://…")
    .fill("https://lichess.org/game/r5gVgqIPbfYM");
  await click("Analyze game");
  await page.getByText("Start review").waitFor();
  assert.match(await page.locator(".summary").innerText(), /Lichess Rapid/);
  assert.equal(await page.getByRole("button", { name: "Overview" }).count(), 0);
  const startPractice = () =>
    page.getByRole("button", { name: /Retry your mistakes/ }).click();
  const countPractice = async (n) =>
    assert.equal(
      await page.locator(".practiceChoice .wide span").innerText(),
      String(n),
    );
  const originalReport = await page.locator(".scorecards").innerText();
  await countPractice(2);
  await page
    .locator(".practiceChoice")
    .getByText("White", { exact: true })
    .click();
  await countPractice(1);
  await page
    .locator(".practiceChoice")
    .getByText("Black", { exact: true })
    .click();
  await countPractice(1);
  await page
    .locator(".practiceChoice")
    .getByText("Both", { exact: true })
    .click();
  await shot("drillReport");
  await startPractice();
  const assertBottom = async (side) => {
    const corner = await page
      .locator(".board .square")
      .first()
      .getAttribute("aria-label");
    assert.equal(corner.slice(0, 2), side === "white" ? "a8" : "h1");
  };
  const reveal = async (san) => {
    await click("Show best answer");
    await page.locator(".board .arrow").waitFor({ state: "attached" });
    assert((await page.locator(".answerPreview b").innerText()).endsWith(san));
  };
  await page.getByText("Mistake 1 of 2").waitFor();
  await assertBottom("white");
  await reveal("e4");
  assert.doesNotMatch(
    await page.locator(".retry").innerText(),
    /solved|skipped|assisted/i,
  );
  await click("Hide best answer");
  await page.locator(".board .arrow").waitFor({ state: "detached" });
  await move("g2", "g4");
  await page.locator(".retry .Deadly").waitFor();
  await click("New game");
  await click("Back to analysis");
  await page.locator(".retry .Deadly").waitFor();
  await page.getByText("Mistake 1 of 2").waitFor();
  await click("Continue playing");
  await page.locator(".variations button").nth(2).waitFor();
  await move("e5", "e4");
  await page.locator(".path .badge").nth(1).waitFor();
  await move("c2", "c4");
  await page.locator(".path .badge").nth(2).waitFor();
  await page.getByTitle("Undo move").click();
  await page.getByTitle("Redo move").click();
  await click("Return to exercise");
  await page.locator(".retry .Deadly").waitFor();
  await page.getByText("Mistake 1 of 2").waitFor();
  await click("Try again");
  await move("b1", "c3");
  await page.locator(".retry .Smart").waitFor();
  await move("e5", "e4");
  await page.locator(".path .badge").nth(1).waitFor();
  await page.keyboard.press("Escape");
  await page.locator(".retry .Smart").waitFor();
  await reveal("e4");
  assert.match(await square("b1").getAttribute("aria-label"), /white knight/);
  await click("Hide best answer");
  assert.match(await square("c3").getAttribute("aria-label"), /white knight/);
  await shot("smart");
  await reveal("e4");
  await click("Try again");
  await assertBottom("white");
  assert.equal(await page.locator(".answerPreview").count(), 0);
  assert.equal(
    await page.getByText("Next mistake", { exact: true }).count(),
    1,
  );
  await move("g2", "g4");
  await page.locator(".retry .Deadly").waitFor();
  assert.equal(
    await page.getByText("Next mistake", { exact: true }).count(),
    1,
  );
  await click("Try again");
  await move("e2", "e4");
  await page.locator(".retry .Best").waitFor();
  assert.equal(
    await page.getByText("Next mistake", { exact: true }).count(),
    1,
  );

  await click("Next mistake");
  await page.getByText("Mistake 2 of 2").waitFor();
  await assertBottom("black");
  assert.equal(await page.locator(".answerPreview").count(), 0);
  await reveal("Qh4#");
  await shot("bestBlack");
  await move("d8", "h4");
  await page.locator(".retry .Best").waitFor();
  assert.equal(await page.locator(".answerPreview").count(), 0);
  await click("Try again");
  await assertBottom("black");
  await move("d8", "h4");
  await page.locator(".retry .Best").waitFor();
  await click("Finish practice");
  await page.locator(".decision h2").waitFor();
  assert.match(await page.locator(".decision h2").innerText(), /e5/);
  await page.getByTitle("First position").click();
  await page.getByTitle("Next move").click();
  const selection = await page.locator(".decision h2").innerText();
  await click("Report");
  assert.equal(await page.locator(".scorecards").innerText(), originalReport);
  await startPractice();
  await assertBottom("white");
  await page.getByTitle("Flip board").click();
  await page.getByTitle("Flip board").click();
  await reveal("e4");
  await click("Skip");
  await page.getByText("Mistake 2 of 2").waitFor();
  await assertBottom("black");
  await click("Previous mistake");
  await assertBottom("white");
  await click("Skip");
  await assertBottom("black");
  assert.equal(await page.locator(".answerPreview").count(), 0);
  await click("Return to review");
  assert.equal(await page.locator(".decision h2").innerText(), selection);
  await assertBottom("white");
  await click("Report");
  await move("d7", "d5");
  await page.locator(".liveGrade .badge").waitFor();
  await page.locator(".variations button").nth(2).waitFor();
  await shot("lineGrade");
  await click("Return to game");
  assert.equal(await page.locator(".decision h2").innerText(), selection);

  await page.getByTitle("Last position").click();
  const before = await page.locator(".decision h2").innerText();
  assert.match(before, /Nc6/);
  await page.locator(".decision button").click();
  // Na6 is outside the top three and wasn't played. It must receive
  // a fresh restricted search and be graded for missing mate.
  await move("b8", "a6");
  await page.locator(".retry .Fumble").waitFor();
  await click("Try again");
  await move("b8", "c6");
  await square("c6").locator(".wrong").waitFor({ state: "attached" });
  assert.match(await square("c6").getAttribute("aria-label"), /black knight/);
  await shot("retry");
  await reveal("Qh4#");
  assert.match(await square("b8").getAttribute("aria-label"), /black knight/);
  assert.equal(await page.locator(".board .wrong").count(), 0);
  await click("Hide best answer");
  await square("c6").locator(".wrong").waitFor({ state: "attached" });
  await reveal("Qh4#");
  await click("Try again");
  assert.equal(await page.locator(".answerPreview").count(), 0);
  await move("d8", "h4");
  await page.locator(".retry .Best").waitFor();
  assert.equal(
    await page.getByRole("button", { name: "Try again" }).count(),
    0,
  );
  await click("Return to review");
  assert.equal(await page.locator(".decision h2").innerText(), before);
  await page.getByTitle("Previous move").click();
  await move("d8", "h4");
  await page.getByText("Game over").waitFor();
  await page.locator(".liveGrade .Best").waitFor();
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

  await page.getByTitle("Home", { exact: true }).click();
  await move("e2", "e4");
  await page.locator(".liveGrade .badge").waitFor();
  await page.locator(".variations button").nth(2).waitFor();
  await move("e7", "e5");
  await move("g1", "f3");
  await page.locator(".path .badge").nth(2).waitFor();
  await page.locator(".variations button").nth(2).waitFor();
  assert.match(await page.locator(".liveGrade").innerText(), /Nf3/);
  await shot("analysis");
  await page.getByTitle("Undo move").click();
  assert.match(await page.locator(".liveGrade").innerText(), /e5/);
  await page.getByTitle("Redo move").click();
  assert.match(await page.locator(".liveGrade").innerText(), /Nf3/);
  console.log(
    "Passed practice filters, Smart acceptance, Skip, restore and live grades",
  );
  // The first exercise can itself be Black's. Reproduce the reported move-four board.
  await click("New game");
  await click("PGN");
  await page
    .locator("textarea")
    .fill(
      '[SetUp "1"]\n[FEN "rnbqkbnr/pp1p2pp/2p1pp2/4P3/3P4/2N5/PPP2PPP/R1BQKBNR b KQkq - 0 4"]\n[Result "1-0"]\n\n4... g5 5. Qh5+ 1-0',
    );
  await click("Analyze game");
  await page.getByText("Start review").waitFor();
  await page
    .locator(".practiceChoice")
    .getByText("Both", { exact: true })
    .click();
  await startPractice();
  await page.getByText("Black to move").waitFor();
  await assertBottom("black");
  assert.match(await page.locator(".retry").innerText(), /Move 4/);
  await page
    .getByRole("button", { name: "Show best answer", exact: true })
    .click();
  await page.locator(".board .arrow").waitFor({ state: "attached" });
  assert.match(await page.locator(".answerPreview b").innerText(), /4…/);
  assert.doesNotMatch(
    await page.locator(".retry").innerText(),
    /solved|skipped|assisted/i,
  );
  await shot("blackFirst");
  assert.deepEqual(faults, []);
  console.log("Passed both import fixtures, navigation and username storage");
} catch (e) {
  console.log((await page.locator("body").innerText()).slice(0, 600));
  throw e;
} finally {
  await browser.close();
}
