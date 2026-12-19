import { Chess, DEFAULT_POSITION, type Move } from "chess.js";
import { offered, play, stage, type Game, type Turn } from "./game.ts";
import { analyzeTurn, type Finding } from "./scoring.ts";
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
  const san = g.turns.slice(0, base).map((t) => t.move.san);
  return path.map((move) => {
    const no = board.moveNumber(),
      legal = board.moves().length,
      phase = stage(board, moves.length);
    const prefix = moves.join(" ");
    play(board, move.lan);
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
      draw: board.isDraw(),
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
) {
  const offeredPiece = turn.legal > 1 && offered(turn.move);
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
  skipped: number;
  flipped?: boolean;
  reveal?: boolean;
  solved?: boolean;
  finished?: boolean;
};
export function mistakes(
  findings: (Pick<Finding, "grade" | "side"> | undefined)[],
  side: PracticeSide,
) {
  return findings.flatMap((f, i) =>
    f &&
    (side === "both" || f.side === side) &&
    ["Inaccurate", "Foolish", "Idiotic", "Deadly", "Miss", "Fumble"].includes(
      f.grade,
    )
      ? [i]
      : [],
  );
}
// Replaying an exercise keeps any earned credit until the queue advances.
export function replay(r: Retry, correct: boolean): Retry {
  return {
    ...r,
    move: undefined,
    reveal: false,
    solved: correct || !!r.solved,
  };
}
export function advance(r: Retry, skip: boolean): Retry {
  const last = r.index === r.queue.length - 1;
  return {
    ...r,
    move: undefined,
    solved: false,
    flipped: undefined,
    reveal: false,
    index: last ? r.index : r.index + 1,
    skipped: r.skipped + Number(skip && !r.solved),
    finished: last,
  };
}
