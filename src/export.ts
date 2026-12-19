import { Chess } from "chess.js";
import type { Game } from "./game.ts";
import type { Report } from "./review.ts";
import { play, sanLine } from "./game.ts";
export function exportGame(g: Game, r?: Report) {
  const board = new Chess(g.start);
  for (const k of [
    "White",
    "Black",
    "Result",
    "WhiteElo",
    "BlackElo",
    "Date",
    "Event",
    "Round",
    "TimeControl",
    "GameSpeed",
    "GamePlatform",
  ]) {
    const value = g.headers[k];
    if (value) board.setHeader(k, value.replace(/["\\\r\n]/g, ""));
  }
  g.turns.forEach(({ move, clock }, i) => {
    play(board, move.lan);
    const f = r?.findings[i];
    const extras = [];
    if (clock) extras.push("[%clk " + clock + "]");
    if (f) {
      const { actual: l } = f,
        sign = f.side === "w" ? 1 : -1;
      extras.push(
        "[%eval " +
          (l.mate !== undefined ? "#" + l.mate * sign : (l.cp * sign) / 100) +
          "]",
      );
      extras.push(
        f.grade +
          ". Top moves " +
          f.lines.map((x) => sanLine(move.before, x.pv)[0]).join(", ") +
          ".",
      );
    }
    if (extras.length) board.setComment(extras.join(" "));
  });
  return board.pgn();
}
export function share(g: Game) {
  const input = g.fenOnly ? g.start : exportGame(g);
  return (
    location.href.split("#")[0] +
    (g.fenOnly ? "#fen=" : "#pgn=") +
    encodeURIComponent(input)
  );
}
export function download(g: Game, r: Report) {
  const url = URL.createObjectURL(
    new Blob([exportGame(g, r)], { type: "application/x-chess-pgn" }),
  );
  const link = document.createElement("a");
  link.href = url;
  link.download = "ChessGenius.pgn";
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 3000);
}
