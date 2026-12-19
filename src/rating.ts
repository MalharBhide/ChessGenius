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

// Sparse reference points from https://chessgoals.com/rating-comparison/.
// Player pool comparisons are a display transform, not a new trained model.
const pools = [
  "Lichess Blitz",
  "Lichess Bullet",
  "Lichess Rapid",
  "Lichess Classical",
  "Chess.com Blitz",
  "Chess.com Bullet",
  "Chess.com Rapid",
];
const anchors = [
  [1090, 1060, 1290, 1505, 500, 550, 815],
  [1290, 1240, 1490, 1610, 800, 760, 1085],
  [1490, 1445, 1680, 1730, 1100, 1010, 1340],
  [1685, 1660, 1850, 1860, 1400, 1290, 1580],
  [1885, 1890, 2015, 1990, 1700, 1590, 1800],
  [2080, 2135, 2165, 2120, 2000, 1900, 1995],
  [2275, 2380, 2310, 2245, 2300, 2215, 2165],
  [2475, 2635, 2445, 2350, 2600, 2530, 2300],
  [2745, 2970, 2615, 2465, 3000, 2915, 2430],
];
export function ratingPool(
  base: number | null,
  platform: string,
  speed: string,
) {
  const col = pools.indexOf(platform + " " + speed);
  if (base === null || col === 0) return { value: base, baseline: false };
  const i = anchors.findIndex((row) => row[0] >= base);
  if (col < 0 || i < 0 || base < anchors[0][0])
    return { value: base, baseline: true };
  const hi = anchors[Math.max(1, i)],
    lo = anchors[Math.max(1, i) - 1];
  const t = (base - lo[0]) / (hi[0] - lo[0]);
  return {
    value: Math.round((lo[col] + t * (hi[col] - lo[col])) / 10) * 10,
    baseline: false,
  };
}
