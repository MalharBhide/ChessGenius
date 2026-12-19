import type { Comparison, Line } from "./engine.ts";
import { offered, type Phase, type Turn } from "./game.ts";
import type { Observation } from "./rating.ts";
import type { Color, Move } from "chess.js";
export const labels = [
  "Genius",
  "Spectacular",
  "Best",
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
  // The thresholds below are independent approximations. Check the
  // strongest *other* move even when a sacrifice ranks second.
  const rival = lines.find((l) => l.pv[0] !== t.move.lan);
  const isSac =
    investment &&
    loss <= 0.02 &&
    expected(actual) >= 0.46 &&
    !!rival &&
    expected(rival) < 0.8 &&
    !t.draw;
  const decisive = (choices: Line[]) => {
    if (choices.length < 2) return false;
    const first = expected(choices[0]),
      second = expected(choices[1]);
    return (
      first - second >= 0.12 &&
      ((first >= 0.65 && second < 0.6) || (first >= 0.46 && second < 0.36))
    );
  };
  const only = top && !t.move.san.endsWith("#") && decisive(lines);
  const stableOnly = !c.prior || decisive(c.prior);
  const stableOffer =
    !c.prior ||
    (c.prior.some(
      (l) =>
        l.pv[0] === t.move.lan &&
        expected(l) >= 0.46 &&
        expected(c.prior![0]) - expected(l) <= 0.03,
    ) &&
      c.prior.every((l) => l.pv[0] === t.move.lan || expected(l) < 0.8));
  const lostMate = (best.mate ?? 0) > 0 && (actual.mate ?? 0) <= 0;
  const allowedMate = (actual.mate ?? 0) < 0 && (best.mate ?? 0) >= 0;
  const verify =
    !forced && (lostMate || allowedMate || isSac || only || loss > 0.02);
  let grade: Grade;
  if (forced) grade = "Forced";
  else if (allowedMate) grade = "Deadly";
  else if (lostMate) grade = "Fumble";
  else if (t.move.san.endsWith("#")) grade = "Best";
  else if (t.book && loss < 0.05) grade = "Textbook";
  else if (verified && isSac && stableOffer) grade = "Genius";
  else if (verified && only && stableOnly) grade = "Spectacular";
  else if (top) grade = "Best";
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
export function retryResult(
  t: Turn,
  comparison: Comparison,
  move: Move,
  extra?: Line,
  draw = false,
  previousLoss = 0,
) {
  const actual = [...comparison.lines, comparison.actual, extra].find(
    (l) => l?.pv[0] === move.lan,
  );
  if (!actual) return;
  const { grade } = analyzeTurn(
    { ...t, move, book: false, draw },
    {
      ...comparison,
      actual: draw
        ? { ...actual, cp: 0, mate: undefined, expected: 0.5 }
        : actual,
    },
    offered(move),
    previousLoss,
  );
  return grade;
}
export function passesRetry(grade?: Grade) {
  return (
    grade === "Genius" ||
    grade === "Spectacular" ||
    grade === "Best" ||
    grade === "Smart"
  );
}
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
