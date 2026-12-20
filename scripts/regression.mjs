// Test the built Pages site, including real reloads and fresh sharing contexts.
import { chromium } from "playwright-core";
import assert from "node:assert/strict";
const browser = await chromium.launch({
  executablePath: process.env.CHROME || "/usr/bin/chromium",
});
const url = process.env.PREVIEW || "http://localhost:4173/";
const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
const faults = [];
function track(p) {
  p.setDefaultTimeout(15000);
  p.on("pageerror", (err) => faults.push(err.message));
}
track(page);
const click = (text, p = page) =>
  p.getByRole("button", { name: text, exact: true }).click();
const square = (name, p = page) =>
  p.locator('.board .square[aria-label^="' + name + '"]');
async function expectPiece(name, piece, p = page) {
  await p.locator('.square[aria-label="' + name + " " + piece + '"]').waitFor();
}
async function move(from, to) {
  await square(from).click();
  await square(to).click();
}
async function open(type, raw) {
  await click("New game");
  await click(type);
  await page.locator("textarea").fill(raw);
  await click(type === "FEN" ? "Analyze position" : "Analyze game");
}
async function share() {
  await page.getByTitle("Share game").click();
  const link = await page.getByLabel("Game link").inputValue();
  await page.getByTitle("Close").click();
  const other = await browser.newPage();
  track(other);
  await other.goto(link);
  return other;
}
try {
  await page.goto(url + "?before");
  await page.goto(url);
  await click("Achievements");
  await click("Settings");
  await click("Back to home");
  await page.waitForURL(url);
  await page.goBack();
  await page.waitForURL(url + "?before");
  await page.goto(url);
  await page.goto(url + "#pgn=" + encodeURIComponent("1. d4 d5 *") + "&ply=1");
  await expectPiece("d4", "white pawn");
  await page.getByTitle("Home", { exact: true }).click();
  await move("e2", "e4");
  const fresh = await share();
  await expectPiece("e4", "white pawn", fresh);
  await fresh.getByText("Black to move", { exact: true }).waitFor();
  await fresh.close();
  await move("e7", "e5");
  await page.keyboard.press("z");
  await move("c7", "c5");
  await page.reload();
  await expectPiece("c5", "black pawn");
  await page.getByTitle("Delete variation ending in e5").click();
  await expectPiece("c5", "black pawn");
  await click("Undo delete");
  await page.getByTitle("Delete variation ending in e5").waitFor();
  await page.keyboard.press("z");
  await page.keyboard.press("y");
  await expectPiece("c5", "black pawn");
  await square("d5").click({ button: "right" });
  await page.locator(".marks rect").waitFor();
  const from = await square("a1").boundingBox(),
    to = await square("a5").boundingBox();
  await page.mouse.move(from.x + 8, from.y + 8);
  await page.mouse.down({ button: "right" });
  await page.mouse.move(to.x + 8, to.y + 8);
  await page.mouse.up({ button: "right" });
  await page.locator(".marks path").waitFor();
  await page.route("**/version.json", (r) =>
    r.fulfill({ json: { entry: "assets/index-future.js" } }),
  );
  await page.evaluate(() =>
    document.dispatchEvent(new Event("visibilitychange")),
  );
  await click("Update available · Reload");
  await page.waitForLoadState("load");
  await expectPiece("c5", "black pawn");
  await page.unroute("**/version.json");
  console.log(
    "Passed home sharing, annotations, forks, deletion, undo and session update",
  );
  await open("PGN", "1. e4 e5 2. Nf3 Nc6 *");
  await expectPiece("c6", "black knight");
  assert.equal(await page.getByText("Game report").count(), 0);
  await page.getByTitle("Previous move").click();
  await expectPiece("b8", "black knight");
  await move("b8", "c6");
  await page.locator(".liveGrade .badge").waitFor();
  await page.locator(".board .badge").waitFor();
  await page.getByTitle("Previous move").click();
  await expectPiece("b8", "black knight");
  await move("d7", "d6");
  await page.locator(".liveGrade .badge").waitFor();
  await click("Return to game");
  await expectPiece("d7", "black pawn");
  await open("FEN", "8/8/8/8/8/8/4K3/4k3 w - - 0 1");
  await page.getByRole("alert").waitFor();
  await page.locator("textarea").fill("8/8/8/8/8/8/4K3/6k1 b - - 0 21");
  await click("Analyze position");
  await page.getByText("Game over", { exact: true }).waitFor();
  assert(await page.locator(".board").evaluate((e) => e.inert));
  for (const [fen, from, to, side] of [
    ["8/P7/8/8/8/8/4K3/6k1 w - - 0 1", "a7", "a8", "white"],
    ["8/4k3/8/8/8/8/p7/6K1 b - - 0 1", "a2", "a1", "black"],
  ]) {
    await open("FEN", fen);
    await move(from, to);
    await click("Promote to n");
    await expectPiece(to, side + " knight");
  }
  await open("PGN", "1. Nf3 Nf6 2. Ng1 Ng8 3. Nf3 Nf6 4. Ng1 Ng8 5. e4 *");
  await page.getByTitle("Previous move").click();
  await page.getByText("Draw available by repetition").waitFor();
  await move("d2", "d4");
  await expectPiece("d4", "white pawn");
  console.log("Passed unfinished PGNs, draws, illegal kings and promotions");
  await click("New game");
  await page.getByText("The Opera Game").click();
  await click("Cancel analysis");
  await page.getByText("Analysis cancelled.", { exact: false }).waitFor();
  await click("Start review");
  await page.getByText(/Top moves unavailable/).waitFor();
  assert.equal(await page.locator(".variations").count(), 0);
  await click("Report");
  await click("Retry analysis");
  await page.getByText("Resume review").waitFor({ timeout: 40000 });
  await page.locator(".practiceChoice .categories summary").click();
  const toggle = page.locator(".categories input");
  const count = async () =>
    Number(await page.locator(".practiceChoice .wide span").innerText());
  const total = await count();
  assert.equal(await toggle.count(), 6);
  for (const box of await toggle.all()) await box.uncheck();
  assert.equal(await count(), 0);
  await toggle.first().check();
  assert((await count()) > 0 && (await count()) < total);
  await click("Resume review");
  await page.locator(".moveList button").nth(8).click();
  const original = await page.locator(".decision h2").innerText();
  await click("Explore from here");
  await move("b8", "c6");
  await page.locator(".liveGrade .badge").waitFor();
  const other = await share();
  await expectPiece("c6", "black knight", other);
  await click("Return to game", other);
  assert.equal(await other.locator(".decision h2").innerText(), original);
  await other.close();
  await click("Return to game");
  await page.locator(".moveList .branchGroup button").first().click();
  await expectPiece("c6", "black knight");
  for (const width of [320, 375, 768, 1024]) {
    await page.setViewportSize({ width, height: 740 });
    assert(
      await page.evaluate(() => document.body.scrollWidth <= innerWidth),
      "overflow at " + width,
    );
  }
  console.log(
    "Passed cancellation, category selection, selected-ply sharing, nested navigation and widths",
  );
  await page.getByTitle("Home", { exact: true }).click();
  const requests = [];
  await page.route("https://api.chess.com/**", (route) => {
    const path = route.request().url();
    requests.push(path);
    const archives = ["01", "02", "03", "04"].map(
      (month) => "https://api.chess.com/pub/player/example/games/2025/" + month,
    );
    const num = Number(path.slice(-2));
    const games = [
      {
        pgn: "1. e4 1-0",
        rules: "chess",
        time_class: num === 4 ? "blitz" : "rapid",
        white: { username: "example", result: "win" },
        black: { username: "test" + num, result: "resigned" },
        end_time: 10000 + num,
        url: "https://www.chess.com/game/live/" + num,
      },
    ];
    return route.fulfill({
      json: path.endsWith("/archives") ? { archives } : { games },
    });
  });
  await page.getByLabel("Username").fill("example");
  await click("Find games");
  await page.getByLabel("Time", { exact: true }).selectOption("rapid");
  await page.getByText("test2", { exact: true }).waitFor();
  assert.equal(requests.length, 4);
  assert.equal(await page.locator(".game").count(), 2);
  await click("Load more");
  await page.getByText("test1", { exact: true }).waitFor();
  assert.equal(new Set(requests).size, 5);
  assert.deepEqual(faults, []);
  console.log("Passed bounded filter loading and Load more");
} catch (e) {
  console.error((await page.locator("body").innerText()).slice(-650));
  throw e;
} finally {
  await browser.close();
}
