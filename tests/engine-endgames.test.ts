import { test } from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { Chess, DEFAULT_POSITION } from "chess.js";
import { compare, explore, Engine, type Line } from "../src/engine.ts";
import { drawingMoves, pawnWins } from "../src/engine/endgames.ts";
import { parse } from "../src/game.ts";
import { variationTurns } from "../src/practice.ts";
import { analyzeTurn } from "../src/scoring.ts";

test("all legal white-pawn endings agree with the Syzygy KPvK reference", () => {
  // Independent reference fingerprint generated with python-chess probe_wdl.
  // Index by pawn, white king, black king and turn (black first).
  // Each byte is 0 for illegal, 1 for draw or 2 for a forced win.
  const results = new Uint8Array(64 ** 3 * 2);
  const file = (s: number) => s % 8;
  const rank = (s: number) => Math.floor(s / 8);
  for (let p = 8; p < 56; p++)
    for (let w = 0; w < 64; w++)
      for (let b = 0; b < 64; b++) {
        if (w === p || b === p) continue;
        if (
          Math.abs(file(w) - file(b)) <= 1 &&
          Math.abs(rank(w) - rank(b)) <= 1
        )
          continue;
        const offset = ((p * 64 + w) * 64 + b) * 2;
        results[offset] = pawnWins(w, p, b, false) ? 2 : 1;
        // White cannot be on move if the black king is already in check.
        if (rank(b) === rank(p) + 1 && Math.abs(file(p) - file(b)) === 1)
          continue;
        results[offset + 1] = pawnWins(w, p, b, true) ? 2 : 1;
      }
  assert.equal(
    createHash("sha256").update(results).digest("hex"),
    "3f7c344cbe2d0aa156fcafc1f16005f0020c00c4b9ca5bde450ca10f668ad003",
  );
});

test("opposition, double pushes and black pawns use the correct side to move", () => {
  for (const [fen, onlyWin] of [
    ["8/8/8/4k3/8/8/2P5/2K5 w - - 0 1", "c1b2"],
    ["8/8/6K1/6p1/8/8/5k2/8 b - - 0 1", "g5g4"],
  ]) {
    const moves = new Chess(fen).moves({ verbose: true }).map((m) => m.lan);
    assert.deepEqual(
      drawingMoves(fen, moves),
      new Set(moves.filter((m) => m !== onlyWin)),
    );
  }
});

test("distinguishes stalemate from winning underpromotion and immediate recapture", () => {
  const moves = ["b7b8q", "b7b8r", "b7b8b", "b7b8n"];
  assert.deepEqual(
    drawingMoves("8/1P6/8/8/8/8/8/5K1k w - - 0 1", moves),
    new Set(["b7b8q", "b7b8b", "b7b8n"]),
  );
  assert.deepEqual(
    drawingMoves("8/1Pk5/8/8/8/8/8/5K2 w - - 0 1", moves),
    new Set(moves),
  );
  assert.deepEqual(
    drawingMoves("8/8/8/8/8/8/3kQ3/7K b - - 0 1", ["d2e2", "d2c3"]),
    new Set(["d2e2"]),
  );
  assert.deepEqual(
    drawingMoves("8/8/8/8/8/8/3kr3/7K b - - 0 1", ["e2g2", "e2e3"]),
    new Set(["e2g2"]),
  );
});

function line(move: string, cp: number): Line {
  return { pv: [move], depth: 15, cp, expected: 0.6 };
}

test("top lines, restricted played moves and analysis replies give the same draw score", async () => {
  const fen = "3k4/8/7K/4P3/8/8/8/8 w - - 0 1";
  const game = parse(fen, undefined, true);
  const [turn] = variationTurns(
    game,
    0,
    [new Chess(fen).move("e6")],
    new Map(),
  );
  const root = [line("h6g5", 89), line("h6g6", 83), line("h6h5", 39)];
  const engine = new Engine({} as Worker);
  engine.search = async (_cmd, count) =>
    count === 1 ? [line("e5e6", -15)] : root;
  const result = await compare(engine, fen, turn, 26000);
  assert.deepEqual(await explore(engine, fen, "", fen), result.lines);
  for (const l of [...result.lines, result.actual]) {
    assert.equal(l.cp, 0);
    assert.equal(l.expected, 0.5);
    assert.equal(l.mate, undefined);
  }
  assert.equal(analyzeTurn(turn, result, false).accuracy, 100);
  assert.deepEqual(
    root.map((l) => l.cp),
    [89, 83, 39],
  );
});

test("keeps winning mate lines and bypasses other material entirely", async () => {
  const mate = { ...line("b7b8r", 10000), mate: 11, expected: 1 };
  const engine = new Engine({} as Worker);
  engine.search = async () => [mate, line("b7b8q", 10), line("b7b8n", 8)];
  const fen = "8/1P6/8/8/8/8/8/5K1k w - - 0 1";
  const lines = await explore(engine, fen, "", fen);
  assert.equal(lines[0], mate);
  assert.deepEqual(
    lines.map((l) => l.cp),
    [10000, 0, 0],
  );
  assert.equal(drawingMoves(DEFAULT_POSITION, ["e2e4"]), undefined);
  assert.equal(
    drawingMoves("8/8/8/8/8/p7/P7/K1k5 w - - 0 1", ["a1b1"]),
    undefined,
  );
});
