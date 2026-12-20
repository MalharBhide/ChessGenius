import type { Finding } from "./scoring.ts";

export function graphHeight(f: Finding) {
  return 50 - 46 * Math.tanh((f.actual.cp * (f.side === "w" ? 1 : -1)) / 350);
}

// Keep markers over their move's x coordinate. In crowded stretches, stack
// them vertically in the nearest available lane instead of hiding a move.
export function graphMarkers(
  findings: (Finding | undefined)[],
  total: number,
  grades: ReadonlySet<Finding["grade"]>,
  width: number,
) {
  const markers = [];
  const lastX: number[] = [];
  const size = 20;
  if (!total || width < size) return { markers: [], height: 80 };
  for (let index = 0; index < total; index++) {
    const f = findings[index];
    if (!f) break;
    if (!grades.has(f.grade)) continue;
    const ply = index + 1;
    const x = Math.max(
      size / 2,
      Math.min(width - size / 2, (ply * width) / total),
    );
    const y = graphHeight(f);
    const desired = Math.min(3, Math.max(0, Math.floor(y / 25)));
    const available = (lane: number) =>
      lastX[lane] === undefined || x - lastX[lane] >= size;
    let lane = desired;
    for (let gap = 1; !available(lane); gap++) {
      if (desired >= gap && available(desired - gap)) {
        lane = desired - gap;
        break;
      }
      lane = desired + gap;
    }
    lastX[lane] = x;
    markers.push({ ply, grade: f.grade, x, lane });
  }
  return { markers, height: Math.max(4, lastX.length) * size };
}
