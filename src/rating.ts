// SF19 moves-only Huber model, T-Julsgaard/Chess-Review (GPL-3.0).
// data/calibration.json, release 2026-10-02. See THIRD_PARTY.md.
import type { ratingEvidence } from "./engine.ts";
export type Observation = Awaited<ReturnType<typeof ratingEvidence>>;
const model = {
  featureNames: [
    "logRmsLoss",
    "topRate",
    "earlyRmsLoss",
    "contestedRmsLoss",
    "contestedFraction",
    "earlyTopRate",
    "middleTopRate",
    "decisionsLog",
    "legalChoicesLog",
  ],
  center: [
    2.607855126865908, 0.38096766640365937, 0.10215181602993245,
    0.14548381611434055, 0.5288255936527458, 0.3663773920783263,
    0.389295815002757, 3.482502786017449, 3.3574237116496297,
  ],
  scale: [
    0.614259130251152, 0.11484125784553376, 0.07962737005604277,
    0.07732818251062765, 0.22697124668388716, 0.17721409315389783,
    0.16708552957493222, 0.4278978509109332, 0.2453042107774485,
  ],
  lambda: 10,
  coefficients: [
    1609.182594790628, -83.96177390322276, 112.14213361578874,
    -134.39112091337094, 13.876605924955921, 171.39022752886362,
    -2.0301878604620365, 20.911292111673276, 173.79514017872086,
    76.1223627839399,
  ],
  objective: "huber",
  delta: 250,
  iterations: 7,
  converged: true,
};
const mean = (x: number[]) =>
  x.length ? x.reduce((a, b) => a + b, 0) / x.length : 0;
const rms = (rows: Observation[]) =>
  Math.sqrt(mean(rows.map((x) => x.loss ** 2)));
const top = (rows: Observation[]) => mean(rows.map((x) => +x.top));
export function estimate(rows: Observation[]) {
  if (rows.length < 10) return null;
  const opening = rows.filter((x) => x.ply <= 20);
  const contested = rows.filter((x) => x.best > 0.05 && x.best < 0.95);
  const features = [
    Math.log1p(100 * rms(rows)),
    top(rows),
    rms(opening),
    rms(contested),
    contested.length / rows.length,
    top(opening),
    top(rows.filter((x) => x.ply > 20 && x.ply <= 80)),
    Math.log1p(rows.length),
    mean(rows.map((x) => Math.log1p(x.choices))),
  ];
  const raw = features.reduce(
    (sum, f, i) =>
      sum +
      (model.coefficients[i + 1] * (f - model.center[i])) / model.scale[i],
    model.coefficients[0],
  );
  return Math.round(raw / 10) * 10;
}
