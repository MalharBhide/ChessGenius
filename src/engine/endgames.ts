import { Chess, type Color, type Square } from "chess.js";

// a1 = 0. Each bit represents one possible square of the defending king.
const bits = Array.from({ length: 64 }, (_, i) => 1n << BigInt(i));
function adjacent(mask: bigint) {
  const sides =
    ((mask & 0xfefefefefefefefen) >> 1n) | ((mask & 0x7f7f7f7f7f7f7f7fn) << 1n);
  return sides | ((mask | sides) << 8n) | ((mask | sides) >> 8n);
}
const kings = bits.map(adjacent);
const kingMoves = kings.map((king) =>
  bits.flatMap((bit, s) => (king & bit ? [s] : [])),
);
const tables = new Map<number, bigint[]>();

// Solve king and pawn versus king, starting with promotion and working
// backwards. For each pawn square the first 64 masks are defender to move,
// the next 64 pawn side to move, indexed by the pawn side's king square.
function solve(p: number): bigint[] {
  const cached = tables.get(p);
  if (cached) return cached;
  const ahead = p + 8;
  const attacks = kings[p] & ~bits[ahead] & (255n << BigInt(ahead & ~7));
  const next = p < 48 ? solve(ahead) : undefined;
  const doublePush = p < 16 ? solve(ahead + 8) : undefined;
  const valid = kings.map((king, w) =>
    w === p ? 0n : BigInt.asUintN(64, ~(king | bits[w] | bits[p])),
  );
  const win = Array<bigint>(128).fill(0n);
  for (let w = 0; w < 64; w++) {
    if (w === ahead || w === p) continue;
    // A safe promotion to queen or rook wins. The defender cannot
    // take the new piece if the attacking king protects it.
    const push = next ? next[w] : kings[w] & bits[ahead] ? ~0n : ~kings[ahead];
    win[w + 64] =
      valid[w] & ~attacks & ~bits[ahead] & (push | (doublePush?.[w] ?? 0n));
  }
  // Grow the set of forced wins to a fixed point. The defender must
  // lose after every legal reply, but the attacker needs just one win.
  // The remaining positions, including cycles, are draws.
  let changed;
  do {
    changed = false;
    for (let w = 0; w < 64; w++) {
      const destinations = valid[w] & ~attacks;
      // Capturing an unguarded pawn draws. Exclude stalemate too.
      const safe = destinations | (kings[w] & bits[p] ? 0n : bits[p]);
      win[w] = valid[w] & adjacent(safe) & ~adjacent(safe & ~win[w + 64]);
    }
    for (let w = 0; w < 64; w++) {
      let mask = win[w + 64];
      for (const d of kingMoves[w]) mask |= win[d];
      mask &= valid[w] & ~attacks;
      if (mask !== win[w + 64]) {
        changed = true;
        win[w + 64] = mask;
      }
    }
  } while (changed);
  tables.set(p, win);
  return win;
}

// Expects a legal position normalized to a white pawn on ranks 2 to 7.
export function pawnWins(
  king: number,
  pawn: number,
  defender: number,
  pawnToMove: boolean,
) {
  return !!(solve(pawn)[king + (pawnToMove ? 64 : 0)] & bits[defender]);
}

function index(square: Square) {
  return (Number(square[1]) - 1) * 8 + square.charCodeAt(0) - 97;
}

function drawn(fen: string) {
  const board = new Chess(fen);
  if (board.isInsufficientMaterial()) return true;
  const pawn = /[pP]/.exec(fen.split(" ")[0]);
  if (!pawn) {
    // A rook or queen (including a new promotion) can be lost to an
    // immediate capture. Check for stalemate separately from mate.
    return (
      board.isStalemate() ||
      board.moves({ verbose: true }).some((m) => m.captured)
    );
  }
  const color: Color = pawn[0] === "P" ? "w" : "b";
  // Mirror the ranks for a black pawn.
  const flip = color === "w" ? 0 : 56;
  const square = (piece: "p" | "k", side: Color = color) =>
    index(board.findPiece({ type: piece, color: side })[0]) ^ flip;
  return !pawnWins(
    square("k"),
    square("p"),
    square("k", color === "w" ? "b" : "w"),
    board.turn() === color,
  );
}

// Only correct provable draws. Leave Stockfish's winning evaluations, mate
// distances, principal variations and history-dependent draw handling intact.
export function drawingMoves(fen: string, candidates: string[]) {
  if (!/^[1-8Kk/]*[PpRrQq][1-8Kk/]* /.test(fen)) return;
  const draws = new Set<string>();
  for (const move of new Chess(fen).moves({ verbose: true })) {
    if (candidates.includes(move.lan) && drawn(move.after)) draws.add(move.lan);
  }
  return draws;
}
