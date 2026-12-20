import { Chess, type Color, type Move, type Square } from "chess.js";
import { opposite, phases, value, type Game } from "./game.ts";
import { categories } from "./practice.ts";
import type { Report } from "./review.ts";
import { accuracy, passesRetry } from "./scoring.ts";
import type { MedalId } from "./medals.ts";

export type Totals = { genius: number; accurate: number };

export function complete(g: Game, r: Report) {
  return (
    !g.analysis &&
    !g.fenOnly &&
    ["1-0", "0-1", "1/2-1/2"].includes(g.headers.Result) &&
    r.done &&
    !r.error &&
    g.turns.length > 0 &&
    r.findings.length === g.turns.length &&
    g.turns.every((t, i) => r.findings[i]?.side === t.move.color)
  );
}

function longest(values: boolean[]) {
  let best = 0,
    run = 0;
  for (const hit of values) {
    run = hit ? run + 1 : 0;
    best = Math.max(best, run);
  }
  return best;
}

function smothered(m: Move) {
  const b = new Chess(m.after),
    enemy = opposite(m.color);
  const king = b.findPiece({ type: "k", color: enemy })[0];
  if (!b.attackers(king, m.color).includes(m.to)) return false;
  for (const file of "abcdefgh")
    for (const rank of "12345678") {
      const sq = (file + rank) as Square;
      if (
        Math.abs(file.charCodeAt(0) - king.charCodeAt(0)) <= 1 &&
        Math.abs(+rank - +king[1]) <= 1 &&
        b.get(sq)?.color !== enemy
      )
        return false;
    }
  return true;
}

function deficit(m: Move) {
  return new Chess(m.before)
    .board()
    .flat()
    .reduce(
      (sum, p) =>
        p ? sum + (p.color === m.color ? -1 : 1) * value[p.type] : sum,
      0,
    );
}

function ratingDifference(g: Game, side: Color) {
  const { WhiteElo: w, BlackElo: b } = g.headers;
  if (![w, b].every((x) => /^[1-9]\d{0,4}$/.test(x))) return 0;
  return side === "w" ? +b - +w : +w - +b;
}

// Compare the same unrounded, mover-relative scores that the report displays.
export function evaluate(g: Game, r: Report, side: Color, previous: Totals) {
  if (!complete(g, r)) return;
  const own = g.turns.filter((t) => t.move.color === side);
  if (!own.length) return;
  const moves = own.map((t) => t.move);
  const grades = r.findings.flatMap((f) => (f?.side === side ? [f.grade] : []));
  const count = (name: (typeof grades)[number]) =>
    grades.filter((x) => x === name).length;
  const genius = count("Genius"),
    spectacular = count("Spectacular");
  const streak = longest(grades.map(passesRetry));
  const score = accuracy(r.findings, side) ?? -1;
  const phase = phases.map((p) => accuracy(r.findings, side, p) ?? -1);
  const totals = {
    genius: previous.genius + genius,
    accurate: previous.accurate + Number(score >= 85),
  };
  const won = g.headers.Result === (side === "w" ? "1-0" : "0-1");
  const last = g.turns.at(-1)!;
  const m = last.move;
  const mate =
    won &&
    m.color === side &&
    m.san.endsWith("#") &&
    new Chess(m.after).isCheckmate();
  const piece = m.promotion || m.piece;
  const queen = side === "w" ? "Q" : "q";
  const lastClock = own.at(-1)?.clock || "";
  const diff = ratingDifference(g, side);
  let worst = Infinity,
    threatened = false,
    lead = 0,
    changes = 0;
  for (const f of r.findings) {
    if (!f) continue;
    const sign = f.side === side ? 1 : -1;
    const cp = f.actual.cp * sign;
    worst = Math.min(worst, cp);
    if ((f.actual.mate ?? 0) * sign < 0) threatened = true;
    if (Math.abs(cp) < 150) continue;
    if (lead && lead !== Math.sign(cp)) changes++;
    lead = Math.sign(cp);
  }
  const earned: Record<MedalId, boolean> = {
    "cg-01": genius >= 1,
    "cg-02": genius >= 2,
    "cg-03": genius >= 3,
    "cg-04": totals.genius >= 25,
    "cg-05": spectacular >= 1,
    "cg-06": spectacular >= 3,
    "cg-07": count("Best") >= 15,
    "cg-08": streak >= 10,
    "cg-09": streak >= 20,
    "cg-11": score >= 85,
    "cg-12": score >= 90,
    "cg-13": score >= 95,
    "cg-15": won && !grades.some((x) => categories.includes(x)),
    "cg-16": phase[0] >= 90,
    "cg-17": phase[1] >= 90,
    "cg-18": phase[2] >= 90,
    "cg-19": phase.every((x) => x >= 85),
    "cg-20": totals.accurate >= 5,
    "cg-21": mate,
    "cg-22": mate && piece === "q",
    "cg-23": mate && piece === "r",
    "cg-24": mate && piece === "n",
    "cg-25": mate && piece === "b",
    "cg-26": mate && piece === "p",
    "cg-27": mate && piece === "n" && smothered(m),
    "cg-28": mate && last.no <= 10,
    "cg-29": longest(moves.map((x) => /[+#]$/.test(x.san))) >= 5,
    "cg-30": mate && deficit(m) >= 5,
    "cg-31": moves.some((x) => x.isEnPassant()),
    "cg-32": mate && m.isEnPassant(),
    "cg-33": moves.some((x) => x.promotion === "q"),
    "cg-34": moves.some((x) => !!x.promotion && x.promotion !== "q"),
    "cg-35": mate && m.promotion === "n",
    "cg-36": moves.some((x) => x.after.split(" ")[0].split(queen).length >= 4),
    "cg-37": moves.some((x) => x.isQueensideCastle()),
    "cg-38": mate && (m.isQueensideCastle() || m.isKingsideCastle()),
    "cg-39":
      won &&
      g.turns.some((t) => t.move.color !== side && t.move.captured === "q") &&
      !moves.some((x) => x.captured === "q"),
    "cg-40": g.turns.length >= 200,
    "cg-41": won && worst <= -500,
    "cg-42": won && threatened,
    "cg-43": g.headers.Result === "1/2-1/2" && worst <= -800,
    "cg-44": won && count("Idiotic") >= 3,
    "cg-45": won && changes >= 5,
    "cg-46":
      grades.includes("Idiotic") &&
      grades.lastIndexOf("Genius") > grades.indexOf("Idiotic"),
    "cg-47": won && diff >= 300,
    "cg-48": won && diff >= 500,
    "cg-49": won && /^0+:00:00(?:\.\d+)?$/.test(lastClock),
    "cg-50": won && score >= 90 && genius > 0,
  };
  return { earned, totals };
}
