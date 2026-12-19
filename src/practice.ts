import { Chess, DEFAULT_POSITION, type Move } from "chess.js";
import {
  drawState,
  offered,
  play,
  stage,
  type Game,
  type Turn,
} from "./game.ts";
import { analyzeTurn, type Finding, type Grade } from "./scoring.ts";
import { compare, type Engine } from "./engine.ts";

export type Variation = { base: number; path: Move[]; cursor: number };

// Rebuild the position with history, so even a repeated position in a
// variation has the right draw status and Stockfish move prefix.
export function variationTurns(
  g: Game,
  base: number,
  path: Move[],
  book: Map<string, string>,
): Turn[] {
  const board = new Chess(g.start);
  const moves = g.history.slice(0, base);
  for (const uci of moves) play(board, uci);
  const frames = g.frames.slice(0, base + 1);
  const san = g.turns.slice(0, base).map((t) => t.move.san);
  return path.map((move) => {
    const no = board.moveNumber(),
      legal = board.moves().length,
      phase = stage(board, moves.length);
    const prefix = moves.join(" ");
    play(board, move.lan);
    frames.push(board.fen());
    moves.push(move.lan);
    san.push(move.san);
    return {
      move,
      no,
      legal,
      phase,
      prefix,
      clock: undefined,
      book: g.start === DEFAULT_POSITION && book.has(san.join(" ")),
      ...drawState(board, frames),
    };
  });
}

// Grade the move from its own root. The top replies to the new position
// are a separate search and cannot tell us what the mover gave up.
export async function liveFinding(
  engine: Engine,
  start: string,
  turn: Turn,
  previousLoss = 0,
  reference?: Finding,
) {
  const offeredPiece = turn.legal > 1 && offered(turn.move);
  if (reference?.nodes) {
    // The report already searched this exact position. Reuse the original
    // choices, repeating its search budget if a different move needs scoring.
    const actual = [...reference.lines, reference.actual].find(
      (l) => l.pv[0] === turn.move.lan,
    );
    const evaluated =
      actual ?? (await compare(engine, start, turn, reference.nodes)).actual;
    return analyzeTurn(
      turn,
      {
        lines: reference.lines,
        actual: turn.draw
          ? { ...evaluated, cp: 0, mate: undefined, expected: 0.5 }
          : evaluated,
        prior: reference.prior,
        verified: reference.verified,
        nodes: reference.nodes,
      },
      offeredPiece,
      previousLoss,
    );
  }
  const first = await compare(engine, start, turn, 26000);
  const result = analyzeTurn(turn, first, offeredPiece, previousLoss);
  if (!result.verify) return result;
  const deeper = await compare(engine, start, turn, 78000, first);
  return analyzeTurn(turn, deeper, offeredPiece, previousLoss);
}

export type PracticeSide = "w" | "b" | "both";
export type Retry = {
  queue: number[];
  index: number;
  drill: boolean;
  move?: Move;

  flipped?: boolean;
  reveal?: boolean;
  solved?: boolean;
};
export const categories: Grade[] = [
  "Inaccurate",
  "Foolish",
  "Idiotic",
  "Deadly",
  "Miss",
  "Fumble",
];
export function mistakes(
  findings: (Pick<Finding, "grade" | "side"> | undefined)[],
  side: PracticeSide,
  selected: Grade[] = categories,
) {
  return findings.flatMap((f, i) =>
    f && (side === "both" || f.side === side) && selected.includes(f.grade)
      ? [i]
      : [],
  );
}
// A redo should not lock the Next button after a successful attempt.
export function replay(r: Retry, correct: boolean): Retry {
  return {
    ...r,
    move: undefined,
    reveal: false,
    solved: correct || !!r.solved,
  };
}
export function advance(r: Retry, direction: 1 | -1): Retry {
  return {
    queue: r.queue,
    drill: r.drill,
    reveal: false,
    index: Math.max(0, Math.min(r.queue.length - 1, r.index + direction)),
  };
}
