import { test } from "node:test";
import assert from "node:assert/strict";
import { graphHeight, graphMarkers } from "../src/graph.ts";
import type { Grade, Finding } from "../src/scoring.ts";

const point = (grade: Grade, cp: number, side: "w" | "b" = "w") =>
  ({ grade, actual: { cp }, side }) as Finding;
const selected = new Set<Grade>(["Genius", "Spectacular", "Deadly", "Idiotic"]);
test("graph keeps the report evaluation from White's perspective", () => {
  assert.equal(
    graphHeight(point("Best", 300, "w")),
    graphHeight(point("Best", -300, "b")),
  );
  assert.equal(graphHeight(point("Best", 0)), 50);
  assert(graphHeight(point("Best", 300)) < 50);
});
test("markers use original plies and stop at missing provisional results", () => {
  const data = [
    point("Best", 0),
    point("Genius", 500),
    undefined,
    point("Deadly", -10000),
  ];
  assert.deepEqual(
    graphMarkers(data, 4, selected, 400).markers.map((m) => [m.ply, m.x]),
    [[2, 200]],
  );
  assert.equal(graphMarkers(data, 4, selected, 0).markers.length, 0);
});
test("clustered markers stay within a narrow graph and have distinct targets", () => {
  const data = Array.from({ length: 120 }, (_, i) =>
    point(i % 2 ? "Spectacular" : "Idiotic", -100),
  );
  const { markers, height } = graphMarkers(data, data.length, selected, 220);
  assert.equal(markers.length, data.length);
  for (const m of markers) {
    assert(
      m.x >= 10 && m.x <= 210 && m.lane >= 0 && (m.lane + 1) * 20 <= height,
    );
    for (const prev of markers.slice(0, m.ply - 1))
      assert(m.lane !== prev.lane || m.x - prev.x >= 20);
  }
});
