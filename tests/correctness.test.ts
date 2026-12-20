import { test } from "node:test";
import assert from "node:assert/strict";
import { Chess, DEFAULT_POSITION } from "chess.js";
import { parse, opera } from "../src/game.ts";
import { variationTurns } from "../src/practice.ts";
import { Engine } from "../src/engine.ts";

test("reject impossible positions before the board or engine uses them", () => {
  for (const fen of [
    "8/8/8/8/8/8/4K3/4k3 w - - 0 1",
    "4k3/8/8/8/8/8/4R3/4K3 w - - 0 1",
    "4k3/8/8/8/8/8/8/4K3 w KQ - 0 1",
  ]) {
    assert.throws(() => parse(fen, undefined, true));
  }
  assert.throws(() =>
    parse('[SetUp "1"]\n[FEN "4k3/8/8/8/8/8/8/4K3 w KQ - 0 1"]\n\n1. Kd2 *'),
  );
  assert.doesNotThrow(() =>
    parse("4k3/8/8/8/8/8/4R3/4K3 b - - 0 1", undefined, true),
  );
});
test("unfinished PGNs keep full history in analysis mode", () => {
  const g = parse("1. e4 e5 2. Nf3 Nc6 *");
  assert.equal(g.analysis, true);
  assert.equal(g.frames.length, 5);
  for (const result of ["1-0", "0-1", "1/2-1/2"])
    assert.equal(parse("1. e4 e5 " + result).analysis, false);
});
test("claimable draws do not end play, automatic draws do", () => {
  const g = parse("1. Nf3 Nf6 2. Ng1 Ng8 3. Nf3 Nf6 4. Ng1 Ng8 5. e4 *");
  assert.equal(g.turns[7].draw, false);
  assert.equal(g.turns[7].claimable, true);
  const board = new Chess(g.frames[8]);
  const repeated = variationTurns(
    g,
    8,
    ["Nf3", "Nf6", "Ng1", "Ng8", "Nf3", "Nf6", "Ng1", "Ng8"].map((s) =>
      board.move(s),
    ),
    new Map(),
  );
  assert.equal(repeated.at(-1)?.draw, true);
  assert.equal(repeated[3].draw, false);
  for (const half of [99, 149]) {
    const fen = "4k3/8/8/8/8/8/8/R3K3 w - - " + half + " 1";
    const turn = variationTurns(
      parse(fen, undefined, true),
      0,
      [new Chess(fen).move("Ra2")],
      new Map(),
    )[0];
    assert.equal(turn.draw, half === 149);
    assert.equal(turn.claimable, half === 99);
  }
});
test("unresponsive worker times out for init and search and is released", async (t) => {
  t.mock.timers.enable({ apis: ["setTimeout"] });
  let closed = 0;
  const engine = () =>
    new Engine({
      postMessage() {},
      terminate() {
        closed++;
      },
    } as unknown as Worker);
  for (const request of [
    engine().init(),
    engine().search("position startpos", 3, 26000),
  ]) {
    const check = assert.rejects(request, /respond/);
    t.mock.timers.tick(180000);
    await check;
  }
  assert.equal(closed, 2);
});

import { encodePosition, readPosition } from "../src/position.ts";
test("shared positions restore the active path, cursor, and mainline without unrelated paths", () => {
  const g = parse(opera);
  const b = new Chess(g.frames[1]);
  const active = { base: 1, path: [b.move("c5"), b.move("Nf3")], cursor: 1 };
  const hash = encodePosition(g, 4, active);
  const state = readPosition(hash, new Map());
  assert.equal(state.ply, 4);
  assert.equal(state.variation?.cursor, 1);
  assert.equal(state.variation?.path[0].after, active.path[0].after);
  assert.equal(state.variation?.path.length, 2);
  assert.deepEqual(state.game.history, g.history);
  assert.equal(state.game.headers.White, g.headers.White);
  assert.equal(
    readPosition("#pgn=" + encodeURIComponent(opera), new Map()).summary,
    true,
  );
  assert.equal(
    readPosition("#fen=" + encodeURIComponent(DEFAULT_POSITION), new Map()).game
      .start,
    DEFAULT_POSITION,
  );
  assert.throws(() => readPosition(hash + "&ply=800", new Map()));
  assert.throws(() =>
    readPosition("#pgn=1.%20e4%20*&ply=1&line=0.1.e2e5", new Map()),
  );
});
import { branches, addLine } from "../src/branches.ts";
test("branching preserves siblings and undo of deletion preserves the common prefix", () => {
  const b = new Chess();
  const e4 = b.move("e4");
  const e5 = b.move("e5");
  b.undo();
  const c5 = b.move("c5");
  const one = { base: 0, path: [e4, e5], cursor: 2 };
  const two = { ...one, path: [e4, c5] };
  const paths = addLine(addLine([{ ...one, path: [e4] }], one), two);
  assert.equal(paths.length, 2);
  const [root] = branches(paths);
  assert.equal(root.end, 1);
  assert.equal(branches(root.group, root.end).length, 2);
  assert.deepEqual(addLine(paths.slice(0, 1), two), paths);
  assert.equal(addLine(paths, one).length, 2);
});

import { storeSession, restoreSession } from "../src/position.ts";
test("temporary session restores branches, rejects corruption and handles unavailable storage", (t) => {
  const data = new Map<string, string>();
  Object.defineProperty(globalThis, "sessionStorage", {
    configurable: true,
    value: {
      setItem: (k: string, v: string) => data.set(k, v),
      getItem: (k: string) => data.get(k),
      removeItem: (k: string) => data.delete(k),
    },
  });
  t.after(() => Reflect.deleteProperty(globalThis, "sessionStorage"));
  const g = parse(opera);
  const line = {
    base: 1,
    path: [new Chess(g.frames[1]).move("c5")],
    cursor: 1,
  };
  const state = {
    game: g,
    summary: false,
    ply: 3,
    variation: line,
    paths: [line],
    flip: true,
    keys: false,
    side: "w" as const,
  };
  assert.equal(storeSession(state), true);
  const copy = restoreSession(new Map());
  assert.equal(copy?.ply, 3);
  assert.equal(copy?.paths[0].path[0].lan, "c7c5");
  assert.equal(copy?.flip, true);
  data.set("cg.session.v1", "invalid");
  assert.equal(restoreSession(new Map()), undefined);
  Reflect.deleteProperty(globalThis, "sessionStorage");
  assert.equal(storeSession(state), false);
});
import { offered } from "../src/game.ts";
import { analyzeTurn } from "../src/scoring.ts";
import { liveFinding } from "../src/practice.ts";
test("first variation move reuses the review comparison without rating evidence", async () => {
  const turn = parse(opera).turns[0];
  const best = { pv: ["d2d4"], depth: 13, expected: 0.64, cp: 125 };
  const actual = { pv: ["e2e4"], depth: 13, expected: 0.46, cp: 0 };
  const report = analyzeTurn(
    { ...turn, book: false },
    { lines: [best, actual], actual, verified: true, nodes: 78000 },
    false,
  );
  const worker = {
    search() {
      throw Error("unexpected new evaluation");
    },
  } as unknown as Engine;
  const result = await liveFinding(
    worker,
    DEFAULT_POSITION,
    { ...turn, book: false },
    0,
    report,
  );
  assert.equal(result.grade, "Inaccurate");
  assert.equal(result.accuracy, report.accuracy);
  assert.ok(result.accuracy! < 100);
});
test("ordinary development and a recapture are not sacrifice offers", () => {
  for (const moves of ["1. e4 e5 2. Nf3 *", "1. e4 d5 2. exd5 Qxd5 *"]) {
    assert.equal(offered(parse(moves).turns.at(-1)!.move), false);
  }
});
test("castling and en passant keep legal histories", () => {
  for (const [moves, lan] of [
    ["1. e4 e5 2. Nf3 Nc6 3. Bc4 Bc5 4. O-O *", "e1g1"],
    ["1. e4 a6 2. e5 d5 3. exd6 *", "e5d6"],
  ]) {
    const g = parse(moves);
    assert.equal(g.history.at(-1), lan);
    const copy = readPosition(encodePosition(g, g.turns.length), new Map());
    assert.deepEqual(copy.game.frames, g.frames);
  }
});

test("a checkmated side cannot win or draw, but resignation and unfinished PGNs are allowed", () => {
  for (const result of ["1-0", "1/2-1/2"]) {
    assert.throws(
      () => parse('[Result "' + result + '"]\n\n1. f3 e5 2. g4 Qh4# ' + result),
      /checkmate.*Black/,
    );
  }
  assert.throws(
    () => parse("1. e4 e5 2. Qh5 Nc6 3. Bc4 Nf6 4. Qxf7# 0-1"),
    /checkmate.*White/,
  );
  assert.throws(
    () => parse('[Result "1-0"]\n\n1. f3 e5 2. g4 Qh4# 0-1'),
    /checkmate.*Black/,
  );
  assert.equal(parse("1. f3 e5 2. g4 Qh4# 0-1").headers.Result, "0-1");
  assert.equal(parse("1. f3 e5 2. g4 Qh4# *").analysis, true);
  assert.doesNotThrow(() => parse("1. e4 e5 1-0"));
});

test("automatic draws stop imported games while claimable positions stay playable", () => {
  const cycle = "Nf3 Nf6 Ng1 Ng8 ";
  assert.doesNotThrow(() => parse(cycle.repeat(2) + "e4 *"));
  assert.doesNotThrow(() => parse(cycle.repeat(4) + "1/2-1/2"));
  assert.throws(
    () => parse(cycle.repeat(4) + "e4 *"),
    /continues after an automatic draw/,
  );
  assert.throws(() => parse(cycle.repeat(4) + "1-0"), /automatic draw/);
  const fen = '[SetUp "1"]\n[FEN "4k3/8/8/8/8/8/8/R3K3 w - - 149 1"]\n\n';
  assert.throws(() => parse(fen + "1. Ra2 Kd7 *"), /automatic draw/);
  assert.doesNotThrow(() => parse(fen + "1. Ra2 1/2-1/2"));
  assert.doesNotThrow(() =>
    parse(
      '[SetUp "1"]\n[FEN "6rk/6pp/7N/8/8/8/8/3K4 w - - 149 1"]\n\n1. Nf7# 1-0',
    ),
  );
});

test("validate original en passant setup even if replay would reconstruct a missing pawn", () => {
  for (const rank of ["4P3", "3NP3", "3PP3", "3rP3"]) {
    const fen = "4k3/8/8/" + rank + "/8/8/8/4K3 w - d6 0 1";
    assert.throws(() => parse(fen, undefined, true), /en passant/);
    assert.throws(
      () => parse('[SetUp "1"]\n[FEN "' + fen + '"]\n\n1. exd6 *'),
      /en passant/,
    );
  }
  assert.throws(
    () => parse("4k3/8/8/8/4p3/8/8/4K3 b - d3 0 1", undefined, true),
    /en passant/,
  );
  assert.doesNotThrow(() =>
    parse("4k3/8/8/3p4/8/8/8/4K3 w - d6 0 1", undefined, true),
  );
  assert.doesNotThrow(() =>
    parse("4k3/8/8/8/3Pp3/8/8/4K3 b - d3 0 1", undefined, true),
  );
});

test("provider links in PGNs supply missing platform and time-control context", () => {
  for (const tag of ["Site", "Link"]) {
    const g = parse(
      "[" +
        tag +
        ' "https://lichess.org/12345678"]\n[TimeControl "480+0"]\n\n1. d4 1-0',
    );
    assert.equal(g.headers.GamePlatform, "Lichess");
    assert.equal(g.headers.GameSpeed, "Rapid");
  }
  assert.equal(
    parse('[Link "https://example.org/game"]\n\n1. e4 1-0').headers
      .GamePlatform,
    "",
  );
});
