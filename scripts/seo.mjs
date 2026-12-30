// Exercise real directory indexes and the initial HTML as well as the mounted app.
import assert from "node:assert/strict";
import { chromium } from "playwright-core";
import { guides, site } from "../src/seo.ts";

const browser = await chromium.launch({
  executablePath: process.env.CHROME || "/usr/bin/chromium",
});
const root = process.env.PREVIEW || "http://localhost:4173/";
const paths = ["", ...guides.map((g) => g.slug + "/")];
const errors = [];
async function checkPage(page, path) {
  const response = await page.goto(root + path);
  assert.equal(response.status(), 200);
  const url = site + path;
  assert.equal(await page.locator("h1").count(), 1, path);
  assert.equal(
    await page.locator('link[rel="canonical"]').getAttribute("href"),
    url,
  );
  assert.equal(
    await page.locator('meta[property="og:url"]').getAttribute("content"),
    url,
  );
  assert.equal(
    JSON.parse(
      await page.locator('script[type="application/ld+json"]').textContent(),
    ).url,
    url,
  );
  assert.equal(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
    true,
    path,
  );
}
try {
  const initial = await browser.newPage({
    javaScriptEnabled: false,
    viewport: { width: 320, height: 680 },
  });
  const xml = await (await initial.request.get(root + "sitemap.xml")).text();
  assert.deepEqual(
    [...xml.matchAll(/<loc>(.*?)<\/loc>/g)].map((m) => m[1]).sort(),
    paths.map((p) => site + p).sort(),
  );
  const titles = new Set();
  for (const path of paths) {
    await checkPage(initial, path);
    titles.add(await initial.title());
    if (path === "chess-achievements/") {
      assert.equal(await initial.locator("article dt").count(), 48);
      assert.equal(await initial.locator("article dd").count(), 48);
    }
    const links = await initial
      .locator("a")
      .evaluateAll((nodes) => nodes.map((a) => a.href));
    for (const g of guides)
      if (path !== g.slug + "/")
        assert(links.includes(root + g.slug + "/"), path);
    if (path) assert(links.includes(root));
  }
  assert.equal(titles.size, paths.length);
  const page = await browser.newPage({ viewport: { width: 390, height: 820 } });
  page.setDefaultTimeout(12000);
  page.on("pageerror", (e) => errors.push(e.message));
  await page.goto(root);
  await page.getByText("Analyze a game", { exact: true }).waitFor();
  await page.getByRole("link", { name: guides[2].link }).click();
  await page.getByText("Play this position", { exact: true }).click();
  await page.getByLabel("b3 white queen", { exact: true }).waitFor();
  await page.getByLabel("d7 black knight", { exact: true }).waitFor();
  await page.goto(root + "pgn-vs-fen/");
  await page.getByText("Review the full Opera Game").click();
  await page
    .getByRole("heading", { name: "Game report" })
    .waitFor({ timeout: 45000 });
  assert.deepEqual(errors, []);
  console.log(
    "Passed sitemap, static links, canonical URLs, mobile layout and interactive examples",
  );
} finally {
  await browser.close();
}
