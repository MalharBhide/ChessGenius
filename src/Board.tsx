import { useRef, useState, type CSSProperties } from "react";
import { Chess, type Square, type Color, type Move } from "chess.js";
import { defaultPieces } from "react-chessboard";
import { X, Clock3, UserRound } from "lucide-react";
import { type Game, value } from "./game.ts";
import { Badge } from "./report.tsx";
import type { Grade } from "./scoring.ts";
export const themes = {
  Forest: ["#f3efdc", "#729c78"],
  Ocean: ["#e3edf2", "#6592ae"],
  Walnut: ["#f3e0c5", "#b68563"],
  Iris: ["#eeebff", "#9182c0"],
};
export function player(g: Game, side: Color) {
  const key = side === "w" ? "White" : "Black";
  return g.headers[key] && g.headers[key] !== "?" ? g.headers[key] : key;
}
export function Player({
  g,
  side,
  ply,
  variation,
}: {
  g: Game;
  side: Color;
  ply: number;
  variation: Move[];
}) {
  const past = g.turns.slice(0, ply);
  const clock = past
    .filter((t) => t.move.color === side && t.clock)
    .at(-1)?.clock;
  const taken = past.map((t) => t.move).concat(variation);
  const captured = taken.filter((m) => m.color === side && m.captured);
  const material = new Chess(variation.at(-1)?.after || g.frames[ply])
    .board()
    .flat()
    .reduce(
      (a, p) => a + (p ? value[p.type] * (p.color === side ? 1 : -1) : 0),
      0,
    );
  const rating = g.headers[side === "w" ? "WhiteElo" : "BlackElo"];
  return (
    <div className="player">
      <span className={"avatar " + side}>
        <UserRound />
      </span>
      <b>{player(g, side)}</b>
      {rating && rating !== "?" && <span>{rating}</span>}
      <div className="taken">
        {captured
          .sort((a, b) => value[a.captured!] - value[b.captured!])
          .map((m, i) => (
            <i key={i}>
              {defaultPieces[
                (side === "w" ? "b" : "w") + m.captured!.toUpperCase()
              ]()}
            </i>
          ))}
        {material > 0 && <small>+{material}</small>}
      </div>
      {clock && !variation.length && (
        <strong>
          <Clock3 />
          {clock}
        </strong>
      )}
      {ply === g.turns.length &&
        !variation.length &&
        g.headers.Result &&
        g.headers.Result !== "*" && (
          <strong>
            {g.headers.Result === "1/2-1/2"
              ? "½"
              : g.headers.Result[side === "w" ? 0 : 2]}
          </strong>
        )}
    </div>
  );
}
export function Board({
  fen,
  flip,
  theme,
  last,
  arrow,
  grade,
  wrong,
  locked,
  move,
}: {
  fen: string;
  flip: boolean;
  theme: keyof typeof themes;
  last?: Move;
  arrow?: string;
  grade?: Grade;
  wrong?: boolean;
  locked?: boolean;
  move: (m: Move) => void;
}) {
  const g = new Chess(fen);
  const [from, choose] = useState<Square | null>(null);
  const [promotion, setPromotion] = useState<Square | null>(null);
  const targets = from ? g.moves({ square: from, verbose: true }) : [];
  const origin = useRef<string>("");
  const [marks, mark] = useState<string[]>([]);
  const cells = g.board().flat();
  if (flip) cells.reverse();
  const files = flip ? "hgfedcba" : "abcdefgh";
  const ranks = flip ? "12345678" : "87654321";
  function select(sq: Square, origin = from, promote?: string) {
    if (origin && origin !== sq) {
      const legal = g
        .moves({ square: origin, verbose: true })
        .filter((m) => m.to === sq);
      if (legal.length > 1 && !promote) {
        choose(origin);
        setPromotion(sq);
        return;
      }
      if (legal.length) {
        const m = g.move({ from: origin, to: sq, promotion: promote });
        setPromotion(null);
        choose(null);
        move(m);
        return;
      }
    }
    choose(g.get(sq)?.color === g.turn() && from !== sq ? sq : null);
  }
  const point = (s: string) => [
    files.indexOf(s[0]) * 100 + 50,
    ranks.indexOf(s[1]) * 100 + 50,
  ];
  const [x, y] = point(arrow?.slice(0, 2) || "a1"),
    [a, b] = point(arrow?.slice(2, 4) || "a1");
  const angle = Math.atan2(b - y, a - x),
    len = Math.hypot(a - x, b - y);
  const [light, dark] = themes[theme];
  return (
    <div className="board" inert={locked} aria-label="Chessboard">
      {cells.map((piece, i) => {
        const sq = (files[i % 8] + ranks[Math.floor(i / 8)]) as Square;
        const color = (i + Math.floor(i / 8)) % 2;
        const active = last?.to === sq || last?.from === sq;
        const dest = targets.some((m) => m.to === sq);
        const style: CSSProperties = {
          background: color ? dark : light,
          color: color ? light : dark,
        };
        const check =
          piece?.type === "k" && piece.color === g.turn() && g.inCheck();
        return (
          <button
            key={sq}
            style={style}
            className={
              "square " +
              (from === sq ? "chosen " : active ? "last " : "") +
              (check ? "check" : "")
            }
            aria-label={
              sq +
              (piece
                ? " " +
                  (piece.color === "w" ? "white " : "black ") +
                  {
                    p: "pawn",
                    q: "queen",
                    k: "king",
                    n: "knight",
                    r: "rook",
                    b: "bishop",
                  }[piece.type]
                : "")
            }
            onContextMenu={(e) => e.preventDefault()}
            onMouseDown={(e) => {
              origin.current = e.button === 2 ? sq : "";
              if (e.button === 2) e.preventDefault();
            }}
            onMouseUp={(e) => {
              if (e.button !== 2 || !origin.current) return;
              const next = origin.current + sq;
              origin.current = "";
              mark((old) =>
                old.includes(next)
                  ? old.filter((v) => v !== next)
                  : [...old, next],
              );
            }}
            onClick={() => {
              mark([]);
              select(sq);
            }}
            onDragOver={(e) => e.preventDefault()}
            onDrop={(e) => {
              e.preventDefault();
              const origin = e.dataTransfer.getData("application/x-square");
              if (/^[a-h][1-8]$/.test(origin)) select(sq, origin as Square);
            }}
          >
            {piece && (
              <span
                className="piece"
                draggable={piece.color === g.turn()}
                onDragStart={(e) => {
                  e.dataTransfer.setData("application/x-square", sq);
                  choose(sq);
                }}
              >
                {defaultPieces[piece.color + piece.type.toUpperCase()]()}
              </span>
            )}
            {i % 8 === 0 && <span className="rank">{sq[1]}</span>}
            {i >= 56 && <span className="file">{sq[0]}</span>}
            {dest && <i className={piece ? "capture" : "dot"} />}
            {wrong && last?.to === sq && (
              <span className="badge wrong" aria-label="Incorrect">
                <X />
              </span>
            )}
            {grade && last?.to === sq && <Badge grade={grade} />}
          </button>
        );
      })}
      {marks.length > 0 && (
        <svg viewBox="0 0 800 800" className="arrow marks" aria-hidden="true">
          {marks.map((m) => {
            const [x, y] = point(m.slice(0, 2)),
              [a, b] = point(m.slice(2));
            const len = Math.hypot(a - x, b - y);
            return len === 0 ? (
              <rect
                key={m}
                x={x - 50}
                y={y - 50}
                width={100}
                height={100}
                fill="#e84655"
                opacity=".6"
              />
            ) : (
              <g
                key={m}
                transform={`translate(${x} ${y}) rotate(${(Math.atan2(b - y, a - x) * 180) / Math.PI})`}
                fill="#9c45fc"
                opacity=".85"
              >
                <path
                  d={`M0 -10 H${len - 40} V-28 L${len} 0 L${len - 40} 28 V10 H0Z`}
                />
              </g>
            );
          })}
        </svg>
      )}
      {arrow && (
        <svg viewBox="0 0 800 800" className="arrow" aria-hidden="true">
          <g
            transform={
              "translate(" +
              x +
              " " +
              y +
              ") rotate(" +
              (angle * 180) / Math.PI +
              ")"
            }
            fill="#fbaf25"
            opacity=".9"
          >
            <path
              d={
                "M 0 -10 H " +
                (len - 45) +
                " V -29 L " +
                len +
                " 0 L " +
                (len - 45) +
                " 29 V 10 H 0 Z"
              }
            />
          </g>
        </svg>
      )}
      {promotion && (
        <div className="promotion">
          {["q", "r", "b", "n"].map((p) => (
            <button
              key={p}
              aria-label={"Promote to " + p}
              onClick={() => select(promotion, from, p)}
            >
              {defaultPieces[g.turn() + p.toUpperCase()]()}
            </button>
          ))}
          <button onClick={() => setPromotion(null)}>Cancel</button>
        </div>
      )}
    </div>
  );
}
