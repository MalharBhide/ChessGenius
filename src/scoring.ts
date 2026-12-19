import type { Comparison, Line } from "./engine.ts";
import type { Phase, Turn } from "./game.ts";
import type { Observation } from "./rating.ts";
import type { Color } from "chess.js";
export const labels = [
  "Genius",
  "Spectacular",
  "Astute",
  "Smart",
  "Decent",
  "Textbook",
  "Forced",
  "Inaccurate",
  "Foolish",
  "Idiotic",
  "Deadly",
  "Miss",
  "Fumble",
] as const;
export type Grade = (typeof labels)[number];
export function important(grade: Grade) {
  return (
    grade === "Genius" || grade === "Spectacular" || labels.indexOf(grade) >= 7
  );
}
// T-Julsgaard/Chess-Review, public calibration 2026-10-02, GPL-3.0.
// All scores are for the mover, measured at the same pre-move root.
export function expected(s: Line) {
  return s.mate !== undefined
    ? s.mate > 0
      ? 1
      : 0
    : 1 / (1 + Math.exp((-0.21367705872097242 * s.cp) / 100));
}
export function quality(best: Line, actual: Line, forced: boolean) {
  if (forced) return null;
  return best.pv[0] === actual.pv[0]
    ? 100
    : 100 *
        Math.exp(
          -21.42704255760559 * Math.max(0, expected(best) - expected(actual)),
        );
}
export function analyzeTurn(
  t: Turn,
  c: Comparison,
  investment: boolean,
  previousLoss = 0,
  obs?: Observation,
) {
  const { lines, actual, verified } = c;
  const best = lines[0],
    top = best.pv[0] === t.move.lan;
  const loss = top ? 0 : Math.max(0, expected(best) - expected(actual));
  const gap = lines[1] ? Math.max(0, expected(best) - expected(lines[1])) : 0;
  const forced = t.legal === 1;
  const accuracy = obs
    ? quality(obs.bestLine, obs.playedLine, forced)
    : quality(best, actual, forced);
  const isSac =
    investment &&
    loss <= 0.02 &&
    expected(actual) >= 0.46 &&
    !!lines[1] &&
    expected(lines[1]) < 0.9;
  const only =
    top && gap >= 0.12 && expected(best) > 0.6 && !t.move.san.endsWith("#");
  const lostMate = (best.mate ?? 0) > 0 && (actual.mate ?? 0) <= 0;
  const allowedMate = (actual.mate ?? 0) < 0 && (best.mate ?? 0) >= 0;
  const verify =
    !forced && (lostMate || allowedMate || isSac || only || loss >= 0.04);
  let grade: Grade;
  if (forced) grade = "Forced";
  else if (allowedMate) grade = "Deadly";
  else if (lostMate) grade = "Fumble";
  else if (t.book && loss < 0.05) grade = "Textbook";
  else if (verified && isSac) grade = "Genius";
  else if (verified && only) grade = "Spectacular";
  else if (top) grade = "Astute";
  else if (
    previousLoss >= 0.1 &&
    expected(best) >= 0.65 &&
    expected(actual) <= 0.55
  )
    grade = "Miss";
  else if (loss >= 0.2) grade = "Idiotic";
  else if (loss >= 0.1) grade = "Foolish";
  else if (loss >= 0.05) grade = "Inaccurate";
  else if (loss > 0.02) grade = "Decent";
  else grade = "Smart";
  return {
    ...c,
    grade,
    accuracy,
    loss,
    gap,
    verify,
    side: t.move.color,
    phase: t.phase,
  };
}
export type Finding = ReturnType<typeof analyzeTurn>;
export function accuracy(
  findings: (Finding | undefined)[],
  side: Color,
  phase?: Phase,
) {
  const values = findings.flatMap((f) =>
    f && f.side === side && (!phase || f.phase === phase) && f.accuracy !== null
      ? [f.accuracy]
      : [],
  );
  return values.length
    ? values.reduce((s, v) => s + v, 0) / values.length
    : null;
}
