import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { Chess } from "chess.js";
import { parse, opera, openingIndex, offered, play } from "../src/game.ts";
import { gameLink } from "../src/imports.ts";
import { analyzeTurn, quality, accuracy } from "../src/scoring.ts";
import { parseLine, type Line } from "../src/engine.ts";
import { estimate } from "../src/rating.ts";

const book = openingIndex(readFileSync("openings/c.tsv", "utf8"));
const game = parse(opera, book);
const t = { ...game.turns[0], book: false };
function line(cp: number, m = "d2d4", mate?: number): Line {
  return { pv: [m], cp, mate, depth: 14, expected: 0.5 };
}
function score(cp: number, best = 0) {
  return analyzeTurn(
    t,
    {
      lines: [line(best), line(cp, "e2e4")],
      actual: line(cp, "e2e4"),
      verified: true,
    },
    false,
  );
}
test("replay, opening and rejected variants", () => {
  assert.equal(game.turns.length, 33);
  assert.match(game.opening, /Philidor/);
  assert.equal(new Chess(game.frames.at(-1)).isCheckmate(), true);
  assert.throws(() => parse('[Variant "Chess960"]\n\n1. e4 *'));
  assert.throws(() => parse("1. e5 *"));
  assert.equal(
    parse("8/8/8/8/8/8/4K3/6k1 b - - 0 21", book, true).fenOnly,
    true,
  );
});
test("legal queen offer can be declined", () => {
  assert.equal(offered(game.turns[30].move), true);
  assert.equal(offered(game.turns[0].move), false);
});
test("native move curve and arithmetic mean without forced moves", () => {
  const m = score(-30);
  assert.equal(m.grade, "Smart");
  assert.ok(
    Math.abs(
      m.accuracy! -
        100 *
          Math.exp(
            -21.42704255760559 *
              (0.5 - 1 / (1 + Math.exp(0.21367705872097242 * 0.3))),
          ),
    ) < 1e-8,
  );
  const f = analyzeTurn(
    { ...t, legal: 1 },
    { lines: [line(10, "e2e4")], actual: line(10, "e2e4"), verified: true },
    false,
  );
  assert.equal(f.grade, "Forced");
  assert.equal(f.accuracy, null);
  assert.equal(accuracy([m, f], "w"), m.accuracy);
  assert.equal(accuracy([m, f], "b"), null);
  assert.equal(quality(line(300), line(250), false), 100);
});
test("grading thresholds, prior miss, book override", () => {
  assert.deepEqual(
    [-10, -65, -125, -220, -450].map((n) => score(n).grade),
    ["Smart", "Decent", "Inaccurate", "Foolish", "Idiotic"],
  );
  assert.equal(analyzeTurn(t, score(0, 400), false, 0.3).grade, "Miss");
  assert.equal(
    analyzeTurn({ ...t, book: true }, score(-10), false).grade,
    "Textbook",
  );
  assert.equal(
    analyzeTurn({ ...t, book: true }, score(-450), false).grade,
    "Idiotic",
  );
});
test("mate labels and alternatives", () => {
  const f = (a: number, b: number) =>
    analyzeTurn(
      t,
      {
        lines: [line(0, "d2d4", a || undefined)],
        actual: line(0, "e2e4", b || undefined),
        verified: true,
      },
      false,
    );
  assert.equal(f(0, -3).grade, "Deadly");
  assert.equal(f(3, 0).grade, "Fumble");
  assert.equal(f(3, 4).grade, "Smart");
});
test("positive labels need a second pass", () => {
  const best = line(350, "e2e4"),
    c = { lines: [best, line(-100)], actual: best, verified: true };
  assert.equal(analyzeTurn(t, c, false).grade, "Spectacular");
  assert.equal(analyzeTurn(t, c, true).grade, "Genius");
  assert.equal(analyzeTurn(t, { ...c, verified: false }, true).grade, "Best");
});
test("UCI bounds, mates and root-side win draw loss", () => {
  assert.equal(
    parseLine("info depth 10 score cp 30 upperbound wdl 60 900 40 pv d2d4"),
    undefined,
  );
  assert.equal(
    parseLine("info depth 10 score cp 30 wdl 60 900 40 pv d2d4")?.expected,
    0.51,
  );
  assert.equal(
    parseLine("info depth 10 score mate -3 wdl 0 0 1000 pv e7e5")?.mate,
    -3,
  );
  const g = new Chess("8/P7/8/8/8/8/4K3/6k1 w - - 0 1");
  assert.equal(play(g, "a7a8n").promotion, "n");
  assert.equal(estimate([]), null);
});
test("link validation", () => {
  assert.equal(gameLink("https://www.chess.com/game/live/1234").id, "1234");
  assert.equal(gameLink("https://lichess.org/abcDef12/black").id, "abcDef12");
  assert.throws(() => gameLink("https://chess.com.bad.test/game/live/1"));
});

import { gameType } from "../src/game.ts";
import { ratingPool } from "../src/rating.ts";
import { retryResult } from "../src/scoring.ts";
import { exportGame } from "../src/export.ts";

test("Lichess web, app, analysis and export URLs strip private suffixes", () => {
  for (const url of [
    "https://lichess.org/game/abcDef12wXyZ",
    "lichess.org/abcDef12/black#12",
    "https://www.lichess.org/analysis/game/abcDef12/white",
    "https://lichess.org/game/export/abcDef12.pgn?clocks=true",
    "https://lichess.org/analysis/abcDef12",
    "https://lichess.org/embed/game/abcDef12",
  ]) {
    assert.equal(gameLink(url).id, "abcDef12");
  }
  assert.throws(() =>
    gameLink("https://lichess.org.bad.example/game/abcDef12"),
  );
  assert.throws(() => gameLink("https://lichess.org/study/abcDef12"));
});
test("game speed, pool and PGN share roundtrip", () => {
  for (const [TimeControl, label] of [
    ["60+1", "Bullet"],
    ["180+0", "Blitz"],
    ["120+12", "Rapid"],
    ["1/86400", "Daily"],
  ]) {
    assert.equal(gameType({ TimeControl }), label);
  }
  assert.equal(
    gameType({ Event: "Rated rapid game", TimeControl: "60+0" }),
    "Rapid",
  );
  assert.equal(
    gameType({ Site: "https://lichess.org/abcDef12", TimeControl: "1500+0" }),
    "Classical",
  );
  assert.equal(gameType({}), "");
  const g = parse(opera, book, false, "rapid", "Chess.com");
  const copy = parse(exportGame(g));
  assert.equal(copy.headers.GamePlatform, "Chess.com");
  assert.equal(copy.headers.GameSpeed, "Rapid");
  assert.equal(ratingPool(2080, "Chess.com", "Blitz").value, 2000);
  assert.equal(ratingPool(2080, "Lichess", "Blitz").value, 2080);
  assert.equal(ratingPool(2080, "Lichess", "Rapid").value, 2170);
  assert.equal(ratingPool(2080, "Chess.com", "Rapid").value, 2000);
  assert.equal(ratingPool(1800, "Chess.com", "Daily").baseline, true);
  assert.equal(ratingPool(800, "Lichess", "Bullet").baseline, true);
  assert.equal(ratingPool(null, "Lichess", "Rapid").value, null);
});
test("critical saves qualify, unstable gaps and overwhelming alternatives do not", () => {
  const best = line(0, "e2e4"),
    other = line(-400);
  const save = { lines: [best, other], actual: best, verified: true };
  assert.equal(analyzeTurn(t, save, false).grade, "Spectacular");
  assert.equal(
    analyzeTurn(t, { ...save, prior: [best, line(-10)] }, false).grade,
    "Best",
  );
  const winning = line(1400, "e2e4");
  assert.equal(
    analyzeTurn(
      t,
      { ...save, lines: [winning, line(700)], actual: winning },
      true,
    ).grade,
    "Best",
  );
  assert.equal(
    analyzeTurn(
      t,
      { ...save, lines: [line(1400), winning], actual: winning },
      true,
    ).grade,
    "Smart",
  );
  assert.equal(
    offered(parse("1. e4 d5 2. exd5 Qxd5 3. Nc3 Qe5+ 4. Be2").turns[2].move),
    false,
  );
});
test("retry accepts only Best, Spectacular and Genius", () => {
  const best = line(0, "e2e4");
  const c = { lines: [best, line(-10)], actual: best, verified: true };
  assert.equal(retryResult(t, c, t.move), "Best");
  assert.equal(retryResult(t, c, new Chess().move("d4")), undefined);
  assert.equal(retryResult(t, c, new Chess().move("a3")), undefined);
  assert.equal(
    retryResult(t, { ...c, lines: [best, line(-400)] }, t.move),
    "Spectacular",
  );
  const q = game.turns[30],
    queen = line(900, q.move.lan, 2);
  assert.equal(
    retryResult(q, { ...c, actual: queen, lines: [queen, line(0)] }, q.move),
    "Genius",
  );
});
