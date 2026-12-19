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
test("retry accepts Smart, Best, Spectacular and Genius", () => {
  const best = line(0, "e2e4");
  const c = { lines: [best, line(-10)], actual: best, verified: true };
  assert.equal(retryResult(t, c, t.move), "Best");
  assert.equal(retryResult(t, c, new Chess().move("d4")), "Smart");
  assert.equal(
    retryResult(t, c, new Chess().move("a3"), line(-15, "a2a3")),
    "Smart",
  );
  assert.equal(
    retryResult(t, c, new Chess().move("a3"), line(-65, "a2a3")),
    "Decent",
  );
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

import { passesRetry, labels } from "../src/scoring.ts";
import { advance, replay, mistakes, variationTurns } from "../src/practice.ts";
test("both retry modes use the same four success labels", () => {
  assert.deepEqual(labels.filter(passesRetry), [
    "Genius",
    "Spectacular",
    "Best",
    "Smart",
  ]);
  assert.equal(passesRetry(undefined), false);
});
test("practice queue includes exactly the six error labels in game order", () => {
  const findings = labels.map((grade, i) => ({
    grade,
    side: i % 2 ? ("b" as const) : ("w" as const),
  }));
  assert.deepEqual(mistakes(findings, "both"), [7, 8, 9, 10, 11, 12]);
  assert.deepEqual(mistakes(findings, "b"), [7, 9, 11]);
  assert.deepEqual(mistakes(findings, "w"), [8, 10, 12]);
  assert.deepEqual(mistakes([undefined, ...findings.slice(0, 7)], "both"), []);
  const next = advance(
    {
      index: 0,
      queue: [7, 10],
      drill: true,
      move: t.move,
      flipped: true,
      reveal: true,
    },
    1,
  );
  assert.equal(next.index, 1);
  assert.equal(next.move, undefined);
  assert.equal(next.flipped, undefined);
  assert.equal(next.reveal, false);
  assert.equal(advance(next, 1).index, 1);
  assert.equal(advance(next, -1).index, 0);
  assert.deepEqual(mistakes(findings, "both", ["Fumble", "Miss"]), [11, 12]);
  assert.deepEqual(mistakes(findings, "both", []), []);
});
test("live grading preserves prefix, move number, draw history and original game", () => {
  const chess = new Chess(game.frames[1]);
  const history = [...game.history];
  const turns = variationTurns(
    game,
    1,
    [chess.move("c5"), chess.move("Nf3")],
    book,
  );
  assert.equal(turns[0].prefix, "e2e4");
  assert.equal(turns[1].prefix, "e2e4 c7c5");
  assert.equal(turns[1].no, 2);
  assert.equal(turns[0].move.color, "b");
  assert.deepEqual(game.history, history);
  const repeat = parse("1. Nf3 Nf6 2. Ng1 Ng8 3. Nf3 Nf6 4. Ng1 e5 *");
  const repeated = variationTurns(
    repeat,
    7,
    [new Chess(repeat.frames[7]).move("Ng8")],
    book,
  );
  assert.equal(repeated[0].claimable, true);
  assert.equal(repeated[0].draw, false);
});
test("finishing a named opening with checkmate is Best", () => {
  const mate = parse("1. f3 e5 2. g4 Qh4# 0-1").turns[3];
  const actual = line(10000, mate.move.lan, 1);
  assert.equal(
    analyzeTurn(
      { ...mate, book: true },
      { lines: [actual], actual, verified: true },
      false,
    ).grade,
    "Best",
  );
});

test("playing another answer retains one solved exercise until advancing", () => {
  const queue = {
    queue: [7, 12],
    index: 0,

    drill: true,
    move: t.move,
    reveal: true,
    flipped: true,
  };
  const again = replay(queue, true);
  assert.equal(again.solved, true);
  assert.equal(again.move, undefined);
  assert.equal(again.reveal, false);
  assert.equal(again.flipped, true);
  const miss = replay({ ...again, move: t.move }, false);
  assert.equal(miss.solved, true);
  assert.equal(advance(miss, 1).solved, undefined);
  const next = advance(replay(miss, true), 1);
  assert.equal(next.index, 1);
  assert.equal(next.solved, undefined);
});
