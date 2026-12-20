import type { Finding } from "./scoring.ts";

export function graphHeight(f: Finding) {
  return 50 - 46 * Math.tanh((f.actual.cp * (f.side === "w" ? 1 : -1)) / 350);
}

// Every dot stays on the polyline. Only the label moves, vertically, so its
// center always has the same time coordinate as the move and the slider.
export function graphMarkers(
  findings: (Finding | undefined)[],
  total: number,
  grades: ReadonlySet<Finding["grade"]>,
  width: number,
) {
  const points: {
    ply: number;
    grade: Finding["grade"];
    x: number;
    percent: number;
  }[] = [];
  const size = 20;
  let first = 0,
    rows = 5;
  for (let index = 0; width >= size && index < total; index++) {
    const f = findings[index];
    if (!f) break;
    if (!grades.has(f.grade)) continue;
    const ply = index + 1;
    const x = (ply * width) / total;
    points.push({ ply, grade: f.grade, x, percent: graphHeight(f) });
    while (x - points[first].x >= size) first++;
    // Reserve two extra rows so even a dense cluster can clear its dots.
    rows = Math.max(rows, points.length - first + 2);
  }
  const height = rows * size;
  const lastX = Array<number>(rows).fill(-Infinity);
  const markers = points.map(({ ply, grade, x, percent }, index) => {
    const y = (height * percent) / 100;
    let lane = 0,
      best = Infinity;
    // Prefer the shortest connector that doesn't cover a nearby dot.
    const blocked = new Set<number>();
    const avoid = (pct: number) => {
      const row = (rows * pct) / 100 - 0.5;
      for (const r of [Math.floor(row), Math.ceil(row)])
        if (Math.abs(r - row) * size < 13) blocked.add(r);
    };
    for (let j = index - 1; j >= 0 && x - points[j].x < 13; j--)
      avoid(points[j].percent);
    for (let j = index + 1; j < points.length && points[j].x - x < 13; j++)
      avoid(points[j].percent);
    for (let r = 0; r < rows; r++) {
      if (x - lastX[r] < size) continue;
      const distance = Math.abs((r + 0.5) * size - y);
      if (distance < 15) continue;
      const cost = distance + (blocked.has(r) ? height : 0);
      if (cost < best) {
        best = cost;
        lane = r;
      }
    }
    lastX[lane] = x;
    return { ply, grade, x, y, lane, iconY: (lane + 0.5) * size };
  });
  return { markers, height };
}
