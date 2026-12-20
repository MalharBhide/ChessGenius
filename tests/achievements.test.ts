import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { opera, parse, type Game } from "../src/game.ts";
import { empty } from "../src/review.ts";
import { analyzeTurn, type Grade } from "../src/scoring.ts";
import { complete, evaluate } from "../src/achievementRules.ts";
import {
  blank,
  candidates,
  credit,
  identity,
  parseBackup,
  seen,
} from "../src/collection.ts";
import { medals } from "../src/medals.ts";
const game = (text: string) => parse(text, new Map());
const totals = blank().totals;
function report(g: Game) {
  const findings = g.turns.map((t) => {
    const actual = { cp: 0, depth: 10, expected: 0.5, pv: [t.move.lan] };
    return {
      ...analyzeTurn(t, { actual, lines: [actual], verified: false }, false),
      accuracy: 90 as number | null,
    };
  });
  return { ...empty(), done: true, findings };
}
const sample = game(opera);
const black = game(`[White "First"]
[Black "Second"]
[Result "0-1"]
[WhiteElo "2000"]
[BlackElo "1500"]

1. f3 e5 2. g4 Qh4# {[%clk 0:00:00.99]} 0-1`);

test("48 permanent IDs with artwork, and no retired IDs", () => {
  const ids = Array.from(
    { length: 50 },
    (_, i) => "cg-" + String(i + 1).padStart(2, "0"),
  ).filter((x) => !["cg-10", "cg-14"].includes(x));
  assert.deepEqual(
    medals.map((x) => x.id),
    ids,
  );
  for (const id of [...ids, "cg-locked"])
    assert.match(
      readFileSync("public/achievements/" + id + ".svg", "utf8"),
      /^<svg /,
    );
});
test("count personal grades, streaks, cumulative goals and nonconsecutive redemption", () => {
  const r = report(sample);
  const own = r.findings.filter((f) => f.side === "w");
  const grades: Grade[] = [
    "Idiotic",
    "Idiotic",
    "Idiotic",
    "Decent",
    "Genius",
    "Genius",
    "Genius",
    "Spectacular",
    "Spectacular",
    "Spectacular",
    "Smart",
  ];
  grades.forEach((grade, i) => (own[i].grade = grade));
  const a = evaluate(sample, r, "w", { genius: 22, accurate: 4 })!;
  for (const id of [
    "cg-01",
    "cg-02",
    "cg-03",
    "cg-04",
    "cg-05",
    "cg-06",
    "cg-08",
    "cg-20",
    "cg-44",
    "cg-46",
    "cg-50",
  ] as const)
    assert(a.earned[id], id);
  assert(!a.earned["cg-09"] && !a.earned["cg-07"] && !a.earned["cg-15"]);
  assert.deepEqual(a.totals, { genius: 25, accurate: 5 });
  const b = evaluate(sample, r, "b", totals)!;
  assert.equal(b.totals.genius, 0);
  assert(b.earned["cg-07"] && !b.earned["cg-46"] && !b.earned["cg-50"]);
});
test("only personal turns affect streaks, and 100 full moves means 200 plies", () => {
  const g = {
    ...sample,
    turns: Array.from({ length: 200 }, (_, i) => sample.turns[i % 2]),
  };
  const r = report(g);
  r.findings.forEach((f) => (f.grade = f.side === "b" ? "Foolish" : "Best"));
  const a = evaluate(g, r, "w", totals)!.earned;
  assert(a["cg-09"] && a["cg-15"] && a["cg-40"]);
  g.turns.pop();
  r.findings.pop();
  for (let i = 0; i < r.findings.length; i += 20)
    r.findings[i].grade = "Textbook";
  const b = evaluate(g, r, "w", totals)!.earned;
  assert(!b["cg-08"] && !b["cg-09"] && !b["cg-40"]);
});
test("phase and accuracy thresholds are inclusive, unrounded and require available evidence", () => {
  const r = report(sample);
  const own = r.findings.filter((f) => f.side === "w");
  own.forEach((f, i) => {
    f.phase = (["Opening", "Middlegame", "Endgame"] as const)[i % 3];
  });
  for (const score of [95, 94.999, 90, 89.999, 85, 84.999, null]) {
    own.forEach((f) => (f.accuracy = score));
    const a = evaluate(sample, r, "w", totals)!.earned;
    for (const id of ["cg-11", "cg-19"] as const)
      assert.equal(a[id], (score ?? 0) >= 85);
    for (const id of ["cg-12", "cg-16", "cg-17", "cg-18"] as const)
      assert.equal(a[id], (score ?? 0) >= 90);
    assert.equal(a["cg-13"], score === 95);
  }
  const short = evaluate(black, report(black), "b", totals)!.earned;
  assert(!short["cg-17"] && !short["cg-18"] && !short["cg-19"]);
});
test("only the winning side gets mate, rating, or final clock credit", () => {
  const r = report(black);
  const a = evaluate(black, r, "b", totals)!.earned;
  for (const id of [
    "cg-21",
    "cg-22",
    "cg-28",
    "cg-47",
    "cg-48",
    "cg-49",
  ] as const) {
    assert(a[id], id);
    assert(!evaluate(black, r, "w", totals)!.earned[id]);
  }
  const g = game(opera);
  const b = evaluate(g, report(g), "w", totals)!.earned;
  assert(b["cg-23"] && b["cg-37"] && !b["cg-28"] && !b["cg-49"] && !b["cg-47"]);
  const later = {
    ...black,
    turns: black.turns.map((t) => ({ ...t, clock: "0:00:01.0" })),
    headers: { ...black.headers, WhiteElo: "1800" },
  };
  const x = evaluate(later, r, "b", totals)!.earned;
  assert(!x["cg-49"] && x["cg-47"] && !x["cg-48"]);
});
function position(fen: string, move: string) {
  const g = game(`[SetUp "1"]
[FEN "${fen} 0 1"]
[Result "1-0"]

1. ${move} 1-0`);
  return evaluate(g, report(g), "w", totals)!.earned;
}
test("checkmates by promotions, en passant, castling and smothering", () => {
  const knight = position("6rk/6pp/7N/8/8/8/8/3K4 w - -", "Nf7#");
  assert(knight["cg-24"] && knight["cg-27"] && !knight["cg-35"]);
  const under = position("6br/5Ppk/6pp/8/8/8/8/3K4 w - -", "f8=N#");
  assert(
    under["cg-24"] &&
      under["cg-34"] &&
      under["cg-35"] &&
      !under["cg-26"] &&
      under["cg-30"],
  );
  assert(position("k7/2K5/B7/2B5/8/8/8/8 w - -", "Bb7#")["cg-25"]);
  assert(position("k7/2K5/1P6/2B5/8/8/8/8 w - -", "b7#")["cg-26"]);
  const ep = position("8/8/5K1p/R2pP2k/R7/8/8/8 w - d6", "exd6#");
  assert(ep["cg-31"] && ep["cg-32"]);
  assert(position("4rkr1/4p1p1/8/8/8/8/8/4K2R w K -", "O-O#")["cg-38"]);
  const queens = position("7k/P7/8/8/8/8/2QQ4/1K6 w - -", "a8=Q+");
  assert(queens["cg-33"] && queens["cg-36"]);
});
test("checking streaks and losing a queen without taking the opponent's", () => {
  const g = game(`[SetUp "1"]
[FEN "7k/8/8/8/8/8/8/1K4R1 w - - 0 1"]
[Result "1-0"]

1. Rh1+ Kg8 2. Rg1+ Kh8 3. Rh1+ Kg8 4. Rg1+ Kh8 5. Rh1+ 1-0`);
  assert(evaluate(g, report(g), "w", totals)!.earned["cg-29"]);
  assert(position("7k/P7/8/8/8/8/2QQ4/1K6 w - -", "a8=Q+")["cg-39"] === false);
  assert(evaluate(sample, report(sample), "w", totals)!.earned["cg-39"]);
});
test("mover perspective, neutral evaluations and forced mate", () => {
  const r = report(sample);
  const scores = [-500, -20, -505, 150, 149, -150, 150, -150, 150];
  scores.forEach((cp, i) => (r.findings[i].actual.cp = cp * (i % 2 ? -1 : 1)));
  const a = evaluate(sample, r, "w", totals)!.earned;
  assert(a["cg-41"] && a["cg-45"] && !a["cg-42"]);
  r.findings[8].actual.cp = 149;
  r.findings[1].actual.mate = 3;
  r.findings[1].actual.cp = 10000;
  const b = evaluate(sample, r, "w", totals)!.earned;
  assert(b["cg-42"] && !b["cg-45"]);
  const draw = { ...sample, headers: { ...sample.headers, Result: "1/2-1/2" } };
  assert(evaluate(draw, r, "w", totals)!.earned["cg-43"]);
  assert(!evaluate(draw, r, "b", totals)!.earned["cg-43"]);
});
test("profile matching, unavailable and provisional reports", () => {
  const names = { chess: "FIRST", lichess: "sEcOnD" };
  assert.deepEqual(candidates(black, names), ["w", "b"]);
  const g = {
    ...black,
    headers: { ...black.headers, GamePlatform: "Lichess" },
  };
  assert.deepEqual(candidates(g, names), ["b"]);
  assert.deepEqual(candidates(g, { chess: "second", lichess: "" }), []);
  const r = report(g);
  assert(!complete(g, { ...r, done: false }));
  assert(!complete(g, { ...r, error: "Cancelled" }));
  assert(!complete(g, { ...r, findings: [undefined] }));
  assert(!complete({ ...g, analysis: true }, r));
  assert(!complete({ ...g, headers: { ...g.headers, Result: "*" } }, r));
});
test("one game via link, archive and PGN counts once, without retaining moves or links", async () => {
  const g = {
    ...black,
    headers: {
      ...black.headers,
      Site: "https://lichess.org/abcd2345",
      GamePlatform: "Lichess",
      UTCTime: "10:20:30",
    },
  };
  const r = report(g);
  const key = await identity(g, "abcd2345");
  const c = blank({ chess: "", lichess: "second" });
  assert.equal(credit(c, g, r, "w", key), undefined);
  const { collection: p } = credit(c, g, r, "b", key)!;
  assert(!JSON.stringify(p).match(/lichess.org|Qh4|abcd2345|First/));
  assert.equal(credit(p, g, r, "b", await identity(black, "")), undefined);
  assert(
    seen(
      p,
      await identity(
        { ...g, headers: { ...g.headers, Date: "2020.04.04" } },
        "",
      ),
    ),
  );
  assert(
    !seen(
      p,
      await identity(
        { ...g, headers: { ...g.headers, UTCTime: "12:00:00" } },
        "efgh2345",
      ),
    ),
  );
  assert.deepEqual(parseBackup(JSON.stringify(p)), p);
  for (const bad of [
    { version: 2 },
    { names: [] },
    { totals: { genius: -1, accurate: 0 } },
    { games: [["invalid"]] },
    { earned: { "cg-14": new Date().toISOString() } },
    { earned: { "cg-01": "invalid" } },
    { games: [key, key] },
  ]) {
    assert.throws(() => parseBackup(JSON.stringify({ ...p, ...bad })));
  }
});

test("distinct known games count even with identical play, names and no clock metadata", async () => {
  const g = game(
    '[Site "Chess.com"]\n[Date "2026.12.10"]\n[White "Joe"]\n[Black "Bob"]\n\n1. e4 e5 1-0',
  );
  const a = await identity(g, "100"),
    b = await identity(g, "101");
  const c = blank({ chess: "joe", lichess: "" });
  const first = credit(c, g, report(g), "w", a)!.collection;
  assert(seen(first, a));
  assert(!seen(first, b));
  assert(seen(first, await identity(g, "")));
  const second = credit(first, g, report(g), "w", b)!.collection;
  assert.equal(second.games.length, 2);
  assert.equal(second.totals.accurate, 2);
});
