import {
  Chess,
  DEFAULT_POSITION,
  type Color,
  type Move,
  type Square,
} from "chess.js";
import { gameLink } from "./imports.ts";

export type Phase = "Opening" | "Middlegame" | "Endgame";
export const phases: Phase[] = ["Opening", "Middlegame", "Endgame"];
export const value: Record<string, number> = {
  k: 0,
  q: 9,
  r: 5,
  b: 3,
  n: 3,
  p: 1,
};
export const opposite = (c: Color) => (c === "w" ? "b" : "w");
export const opera = `[Event "Opera Game"]
[Site "Paris"]
[Date "1858.11.02"]
[White "Paul Morphy"]
[Black "Duke & Count"]
[Result "1-0"]

1. e4 e5 2. Nf3 d6 3. d4 Bg4 4. dxe5 Bxf3 5. Qxf3 dxe5 6. Bc4 Nf6 7. Qb3 Qe7 8. Nc3 c6 9. Bg5 b5 10. Nxb5 cxb5 11. Bxb5+ Nbd7 12. O-O-O Rd8 13. Rxd7 Rxd7 14. Rd1 Qe6 15. Bxd7+ Nxd7 16. Qb8+ Nxb8 17. Rd8# 1-0`;
export function openingIndex(tsv: string) {
  const map = new Map<string, string>();
  for (const row of tsv.split(/\r?\n/)) {
    const [eco, name, moves] = row.split("\t");
    if (!moves || eco === "eco") continue;
    const key = moves.replace(/\d+\.\s*/g, "").trim();
    map.set(key, eco + " · " + name);
  }
  return map;
}
export function gameType(headers: Record<string, string>, providerSpeed = "") {
  const name = (text: string) =>
    text
      .match(
        /\b(ultrabullet|bullet|blitz|rapid|classical|daily|correspondence)\b/i,
      )?.[1]
      .toLowerCase();
  let speed =
    name(providerSpeed) ||
    name(headers.GameSpeed || "") ||
    name(headers.Event || "");
  const control = headers.TimeControl || "";
  if (!speed && /^1\/\d+$/.test(control)) speed = "daily";
  const parts = control.match(/^(\d+)(?:\+(\d+))?$/);
  if (!speed && parts) {
    const secs = Number(parts[1]) + 40 * Number(parts[2] || 0);
    const lichess =
      headers.GamePlatform === "Lichess" ||
      /lichess\.org/i.test(headers.Site || "");
    if (secs > 0)
      speed =
        lichess && secs < 29
          ? "ultrabullet"
          : secs < 180
            ? "bullet"
            : secs < (lichess ? 480 : 600)
              ? "blitz"
              : lichess && secs >= 1500
                ? "classical"
                : "rapid";
  }
  return speed ? speed[0].toUpperCase() + speed.slice(1) : "";
}
// chess.js may normalize the en passant target or reconstruct a captured
// pawn during replay. Inspect the original setup before reading the history.
function validateEnPassant(fen: string) {
  const [, turn, , target, half] = fen.trim().split(/\s+/);
  if (!target || target === "-") return;
  const b = new Chess(fen);
  const white = turn === "w";
  const pawn = b.get((target[0] + (white ? "5" : "4")) as Square);
  if (
    target[1] !== (white ? "6" : "3") ||
    b.get(target as Square) ||
    b.get((target[0] + (white ? "7" : "2")) as Square) ||
    pawn?.type !== "p" ||
    pawn.color === turn ||
    Number(half ?? 0) !== 0
  )
    throw Error(
      "Invalid en passant target. Check the last pawn move or use - in the FEN.",
    );
}

function validateStart(fen: string) {
  const b = new Chess(fen);
  const previous = opposite(b.turn());
  const king = b.findPiece({ type: "k", color: previous })[0];
  if (b.isAttacked(king, b.turn()))
    throw Error(
      "The player who just moved cannot be in check. Check king placement and whose turn it is.",
    );
  const rights = fen.split(/\s+/)[2];
  for (const side of ["w", "b"] as const) {
    const rank = side === "w" ? 1 : 8;
    for (const [right, file] of [
      ["K", "h"],
      ["Q", "a"],
    ]) {
      if (!rights.includes(side === "w" ? right : right.toLowerCase()))
        continue;
      const k = b.get(("e" + rank) as Square),
        r = b.get((file + rank) as Square);
      if (
        k?.type !== "k" ||
        k.color !== side ||
        r?.type !== "r" ||
        r.color !== side
      )
        throw Error(
          "Castling rights require the king and rook on their original squares.",
        );
    }
  }
}

// FEN move counters are not part of a position's repetition identity.
// chess.js emits the en passant target only if a legal capture exists.
export function drawState(b: Chess, frames: string[]) {
  const fen = b.fen(),
    half = Number(fen.split(" ")[4]);
  const key = fen.split(" ").slice(0, 4).join(" ") + " ";
  const count = half >= 8 ? frames.filter((f) => f.startsWith(key)).length : 0;
  const repeated = count >= 3;
  const five = count >= 5;
  const draw =
    b.isInsufficientMaterial() ||
    b.isStalemate() ||
    ((five || half >= 150) && !b.isCheckmate());
  return {
    draw,
    repeated,
    claimable: !draw && (repeated || half >= 100) && !b.isCheckmate(),
  };
}
export function parse(
  input: string,
  book = new Map<string, string>(),
  fenOnly = false,
  speed = "",
  platform = "",
) {
  const raw = input.trim();
  if (!raw || raw.length > 200000)
    throw Error("Enter one game or position under 200 KB.");
  if (!fenOnly && (raw.match(/^\[Event /gm) || []).length > 1)
    throw Error("Choose one PGN game at a time.");
  const g = fenOnly ? new Chess(raw) : new Chess();
  if (!fenOnly) g.loadPgn(raw);
  const headers = g.getHeaders();
  const setup = fenOnly ? raw : headers.FEN;
  if (setup) validateEnPassant(setup);
  const source = platform || headers.GamePlatform || headers.Site || "";
  headers.GamePlatform =
    /^(?:https?:\/\/)?(?:www\.)?lichess(?:\.org)?(?:\/|$)/i.test(source)
      ? "Lichess"
      : /^(?:https?:\/\/)?(?:www\.)?chess\.com(?:\/|$)/i.test(source)
        ? "Chess.com"
        : "";
  if (!headers.GamePlatform && headers.Link) {
    try {
      headers.GamePlatform = gameLink(headers.Link).provider;
    } catch {
      // An unrelated URL is not a platform identifier.
    }
  }
  headers.GameSpeed = gameType(headers, speed);
  if (headers.Variant && !/^(standard|chess|normal)$/i.test(headers.Variant))
    throw Error("Only standard chess is supported.");
  const moves = g.history({ verbose: true });
  if (!fenOnly && !moves.length)
    throw Error("No moves found. Use the FEN tab for a position.");
  if (moves.some((m) => m.san === "--"))
    throw Error("Null moves are not supported.");
  const start = moves[0]?.before ?? g.fen();
  validateStart(start);
  const clocks = new Map(
    g
      .getComments()
      .map((x) => [x.fen, x.comment.match(/\[%clk\s+([\d:.]+)\]/)?.[1]]),
  );
  const game = new Chess(start);
  const frames = [start],
    history: string[] = [];
  let opening = "",
    bookEnd = 0,
    sequence = "";
  let automaticDraw = moves.length > 0 && drawState(game, frames).draw;
  const turns = moves.map((move, i) => {
    if (automaticDraw)
      throw Error(
        "The PGN continues after an automatic draw. Remove the moves starting with " +
          move.san +
          " and check the result.",
      );
    const legal = game.moves().length;
    const prefix = history.join(" ");
    const no = game.moveNumber();
    const phase = stage(game, i);
    game.move(move);
    history.push(move.lan);
    frames.push(game.fen());
    sequence += (sequence ? " " : "") + move.san;
    const match = start === DEFAULT_POSITION ? book.get(sequence) : undefined;
    if (match) {
      opening = match;
      bookEnd = i + 1;
    }
    const status = drawState(game, frames);
    automaticDraw = status.draw;
    return {
      move,
      legal,
      phase,
      no,
      clock: clocks.get(game.fen()),
      prefix,
      book: false,
      ...status,
    };
  });
  // Only enforce outcomes determined by the board. Resignation, timeouts,
  // agreed draws and claimable draws may end on nonterminal positions.
  if (!fenOnly && (game.isCheckmate() || automaticDraw)) {
    // loadPgn lets the final move-text result override a conflicting tag.
    // Check both declarations so an invalid tag cannot slip through.
    const tag = raw.match(/^\s*\[Result\s+"(1-0|0-1|1\/2-1\/2)"\s*\]/m)?.[1];
    const contradicts = (expected: string) =>
      [tag, headers.Result].some(
        (value) => value && value !== "*" && value !== expected,
      );

    if (game.isCheckmate()) {
      const winner = game.turn() === "w" ? "Black" : "White";
      const result = winner === "White" ? "1-0" : "0-1";
      if (contradicts(result))
        throw Error(
          "The PGN result contradicts checkmate. " +
            winner +
            " won. Check the result (" +
            result +
            ").",
        );
    }
    if (automaticDraw && contradicts("1/2-1/2"))
      throw Error(
        "The final position is an automatic draw. Check the PGN result (1/2-1/2).",
      );
  }
  turns.forEach((t, i) => (t.book = i < bookEnd));
  return {
    raw,
    analysis: fenOnly || headers.Result === "*",
    fenOnly,
    headers,
    start,
    turns,
    frames,
    opening,
    history,
  };
}
export type Game = ReturnType<typeof parse>;
export type Turn = Game["turns"][number];
export function stage(g: Chess, i: number): Phase {
  const weight = g
    .board()
    .flat()
    .reduce((s, p) => s + (p && p.type !== "p" ? value[p.type] : 0), 0);
  if (weight <= 24) return "Endgame";
  return i < 20 && weight >= 46 ? "Opening" : "Middlegame";
}
export function play(g: Chess, uci: string) {
  return g.move({
    from: uci.slice(0, 2),
    to: uci.slice(2, 4),
    promotion: uci[4],
  });
}
export function sanLine(fen: string, pv: string[]) {
  const g = new Chess(fen),
    names: string[] = [];
  for (const m of pv.slice(0, 6)) {
    try {
      names.push(play(g, m).san);
    } catch {
      break;
    }
  }
  return names;
}
// Evaluate exchanges on a square, allowing either side to end the sequence.
function exchange(g: Chess, sq: Square, n: number): number {
  if (n === 0) return 0;
  let gain = 0;
  for (const m of g
    .moves({ verbose: true })
    .filter((m) => m.to === sq && m.captured)) {
    g.move(m);
    gain = Math.max(
      gain,
      value[m.captured!] +
        (m.promotion ? value[m.promotion] - 1 : 0) -
        exchange(g, sq, n - 1),
    );
    g.undo();
  }
  return gain;
}
export function offered(move: Move) {
  if (move.san.endsWith("#")) return false;
  const after = new Chess(move.after);
  const targets = new Set(
    after
      .moves({ verbose: true })
      .filter((m) => m.captured && m.captured !== "p")
      .map((m) => m.to),
  );
  if (!targets.size) return false;
  // A hanging piece from the previous position is not a new offer.
  const beforeFields = move.before.split(" ");
  beforeFields[1] = opposite(move.color);
  beforeFields[3] = "-";
  const before = new Chess(beforeFields.join(" "));
  const gained =
    (move.captured ? value[move.captured] : 0) +
    (move.promotion ? value[move.promotion] - 1 : 0);
  for (const sq of targets) {
    const exposed = exchange(after, sq, 5) - gained;
    if (exposed < 1) continue;
    const original = sq === move.to ? move.from : sq;
    if (
      !before.isAttacked(original, opposite(move.color)) ||
      exposed > exchange(before, original, 5)
    )
      return true;
  }
  return false;
}
