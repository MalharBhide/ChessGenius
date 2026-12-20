import { categories, mistakes, type PracticeSide } from "./practice.ts";
import { Branches, type BranchProps } from "./Branches.tsx";
import { ratingPool } from "./rating.ts";
import { graphHeight, graphMarkers } from "./graph.ts";
import { useLayoutEffect, useRef, useState } from "react";
import { type Color, type Move } from "chess.js";
import { ArrowRight, RotateCcw, Trophy } from "lucide-react";
import { Badge } from "./Badge.tsx";
import {
  accuracy,
  important,
  labels,
  type Grade,
  type Finding,
} from "./scoring.ts";
import { phases, type Game, sanLine } from "./game.ts";
import { type Report } from "./review.ts";
import { type Line } from "./engine.ts";
import { player } from "./Board.tsx";
export function fmt(line?: Line, white = true) {
  if (!line) return "…";
  const n = (line.mate ?? line.cp) * (white ? 1 : -1);
  return (
    (n > 0 ? "+" : n < 0 ? "−" : "") +
    (line.mate !== undefined
      ? "M" + Math.abs(n)
      : (Math.abs(n) / 100).toFixed(2))
  );
}
export function Alternatives({
  fen,
  lines,
  tryMove,
  hover,
}: {
  fen: string;
  lines: Line[];
  tryMove: (uci: string) => void;
  hover: (s: string) => void;
}) {
  return (
    <div className="variations" onMouseLeave={() => hover("")}>
      <div className="sectionTitle">
        Top moves{" "}
        <small>{lines.length ? "Depth " + lines[0].depth : "Searching…"}</small>
      </div>
      {lines.map((l, i) => (
        <button
          key={l.pv[0]}
          onMouseEnter={() => hover(l.pv[0])}
          onFocus={() => hover(l.pv[0])}
          onBlur={() => hover("")}
          onClick={() => tryMove(l.pv[0])}
        >
          <small>{i + 1}</small>
          <strong>{fmt(l, fen.includes(" w "))}</strong>
          <span>{sanLine(fen, l.pv).join("  ")}</span>
          <ArrowRight />
        </button>
      ))}
    </div>
  );
}
export function Summary({
  g,
  r,
  jump,
  side,
  selected,
  selectCategories,
  choose,
  practice,
  resume,
  setup,
}: {
  g: Game;
  r: Report;
  jump: (ply: number) => void;
  side: PracticeSide;
  selected: Grade[];
  selectCategories: (grades: Grade[]) => void;
  choose: (value: PracticeSide) => void;
  practice: (queue: number[]) => void;
  resume?: () => void;
  setup?: () => void;
}) {
  const queue = mistakes(r.findings, side, selected);
  const sides: Color[] = ["w", "b"];
  const percent = (v: number | null) => (v === null ? "–" : v.toFixed(1) + "%");
  const ratings = sides.map((c) =>
    ratingPool(r.ratings[c], g.headers.GamePlatform, g.headers.GameSpeed),
  );
  const baseline = ratings.some((v) => v.baseline);
  const pool = [g.headers.GamePlatform, g.headers.GameSpeed]
    .filter(Boolean)
    .join(" ");
  return (
    <section className="panel summary">
      <header>
        <h2>Game report</h2>
        <b className="result">
          {g.headers.Result === "*" ? "" : g.headers.Result}
        </b>
      </header>
      <p>
        {[pool, g.opening || g.headers.Event || "Standard chess"]
          .filter(Boolean)
          .join(" · ")}
      </p>
      {!r.done && (
        <small>
          Preliminary · {r.findings.filter(Boolean).length} of {g.turns.length}{" "}
          moves scored
        </small>
      )}
      <div className="scorecards">
        {sides.map((c) => (
          <div key={c}>
            <b>
              <span className={"side " + c} />
              {player(g, c)}
            </b>
            <strong>{percent(accuracy(r.findings, c))}</strong>
            <small>Accuracy</small>
          </div>
        ))}
      </div>
      <button className="primary wide" onClick={resume ?? (() => jump(1))}>
        {resume ? "Resume review" : "Start review"} <ArrowRight />
      </button>
      {setup && (
        <button className="link wide" onClick={setup}>
          <Trophy />
          Set up achievements
        </button>
      )}
      {r.done && (
        <div className="practiceChoice">
          <div className="switch" role="group" aria-label="Practice side">
            {(["w", "b", "both"] as const).map((value) => (
              <button
                key={value}
                aria-pressed={side === value}
                onClick={() => choose(value)}
              >
                {value === "w" ? "White" : value === "b" ? "Black" : "Both"}
              </button>
            ))}
          </div>
          <details className="categories">
            <summary>
              {selected.length === categories.length
                ? "All mistake types"
                : selected.length + " of 6 mistake types"}
            </summary>
            <div>
              {categories.map((grade) => (
                <label key={grade}>
                  <input
                    type="checkbox"
                    checked={selected.includes(grade)}
                    onChange={(e) =>
                      selectCategories(
                        e.target.checked
                          ? [...selected, grade]
                          : selected.filter((g) => g !== grade),
                      )
                    }
                  />
                  <Badge grade={grade} />
                  {grade}
                </label>
              ))}
            </div>
          </details>
          <button
            className="secondary wide"
            disabled={!queue.length}
            onClick={() => practice(queue)}
          >
            <RotateCcw />
            Retry your mistakes <span>{queue.length}</span>
          </button>
          {!queue.length && (
            <small>No mistakes to retry for this selection.</small>
          )}
        </div>
      )}
      <div className="sectionTitle">Accuracy by phase</div>
      {phases.map((phase) => (
        <div key={phase} className="gridrow">
          <span>{phase}</span>
          {sides.map((c) => (
            <b key={c}>{percent(accuracy(r.findings, c, phase))}</b>
          ))}
        </div>
      ))}
      {r.done && (
        <div className="gridrow estimate">
          <span>
            {ratings.every((v) => v.baseline)
              ? "Baseline estimate"
              : "Rating estimate"}{" "}
            *
          </span>
          {ratings.map(({ value, baseline }, i) => (
            <b key={i}>
              {value ?? "–"}
              {baseline && <small>Base</small>}
            </b>
          ))}
        </div>
      )}
      <small className="modelNote">
        * Experimental{" "}
        {pool && !ratings.every((v) => v.baseline) ? pool + " " : ""}estimate
        from a Lichess blitz model.{" "}
        {baseline && "Base means no pool conversion was available. "}Requires 10
        nonforced decisions and a standard start.
      </small>
      <div className="sectionTitle">Move breakdown</div>
      {labels.map((l) => {
        const counts = sides.map((s) =>
          r.findings.flatMap((f, i) =>
            f?.side === s && f.grade === l ? [i] : [],
          ),
        );
        return (
          <div key={l} className="gridrow grade">
            <span>
              <Badge grade={l} />
              {l}
            </span>
            {counts.map((ids, i) => (
              <button
                key={i}
                disabled={!ids.length}
                title={"Jump to first " + l + " move"}
                onClick={() => jump(ids[0] + 1)}
              >
                {ids.length}
              </button>
            ))}
          </div>
        );
      })}
    </section>
  );
}
export function MoveList({
  live,
  g,
  r,
  ply,
  keys,
  jump,
  tree,
}: {
  tree: BranchProps;
  live?: ReadonlyMap<Move, Finding>;
  g: Game;
  r: Report;
  ply: number;
  keys: boolean;
  jump: (n: number) => void;
}) {
  const el = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const box = el.current,
      node = box?.querySelector<HTMLElement>("[aria-current=true]");
    if (box && node) box.scrollTop = node.offsetTop - box.clientHeight / 2;
  }, [ply, keys, tree.active]);
  const rows = new Map<number, number[]>();
  g.turns.forEach((t, i) => {
    const row = rows.get(t.no) || [];
    row[t.move.color === "w" ? 0 : 1] = i;
    rows.set(t.no, row);
  });
  const key = (i: number) => !!r.findings[i] && important(r.findings[i]!.grade);
  const list = [...rows].filter(([, row]) => !keys || row.some(key));
  return (
    <div className="moveList" ref={el}>
      {!keys && (
        <Branches {...tree} paths={tree.paths.filter((v) => v.base === 0)} />
      )}
      {!list.length && <p>No key moments found.</p>}
      {list.map(([n, row]) => (
        <div key={n}>
          <small>{n}.</small>
          {[0, 1].map((k) => {
            const i = row[k],
              f =
                i === undefined
                  ? undefined
                  : (r.findings[i] ?? live?.get(g.turns[i].move));
            return i === undefined || (keys && !key(i)) ? (
              <span key={k} />
            ) : (
              <button
                key={k}
                aria-current={!tree.active && i + 1 === ply}
                onClick={() => jump(i + 1)}
              >
                {g.turns[i].move.san}
                {f && <Badge grade={f.grade} />}
              </button>
            );
          })}
          {!keys &&
            row.map((i) => (
              <Branches
                key={i}
                {...tree}
                paths={tree.paths.filter((v) => v.base === i + 1)}
              />
            ))}
        </div>
      ))}
    </div>
  );
}
const markedGrades = new Set<Grade>([
  "Genius",
  "Spectacular",
  "Foolish",
  "Idiotic",
  "Deadly",
]);
export function Graph({
  g,
  r,
  ply,
  jump,
}: {
  g: Game;
  r: Report;
  ply: number;
  jump: (n: number) => void;
}) {
  const n = g.turns.length;
  const container = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(0);
  useLayoutEffect(() => {
    const node = container.current;
    if (!node) return;
    const measure = () => setWidth(node.getBoundingClientRect().width);
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(node);
    return () => observer.disconnect();
  }, [n]);
  const { markers, height } = graphMarkers(r.findings, n, markedGrades, width);
  const points = ["0,50"];
  for (let i = 0; i < n; i++) {
    const f = r.findings[i];
    if (!f) break;
    points.push(((i + 1) * 100) / n + "," + graphHeight(f));
  }
  if (!n) return null;
  return (
    <div className="graph" ref={container} style={{ height }}>
      <svg aria-hidden="true" viewBox="0 0 100 100" preserveAspectRatio="none">
        <polygon
          points={
            "0,100 " +
            points.join(" ") +
            " " +
            ((points.length - 1) * 100) / n +
            ",100"
          }
          fill="#dce3ee"
        />
        <path d="M0 50H100" stroke="#8893a9" strokeDasharray="1 1" />
        <polyline
          fill="none"
          stroke="#9c86fa"
          strokeWidth="2"
          vectorEffect="non-scaling-stroke"
          points={points.join(" ")}
        />
        <path
          d={"M" + (ply * 100) / n + " 0v100"}
          stroke="#ffa532"
          strokeWidth="3"
          vectorEffect="non-scaling-stroke"
        />
      </svg>
      <svg className="graphAnchors" aria-hidden="true">
        {markers.map(({ ply: target, x, y, iconY }) => (
          <line key={target} x1={x} x2={x} y1={y} y2={iconY} />
        ))}
        {markers.map(({ ply: target, x, y }) => (
          <circle key={target} cx={x} cy={y} r="3" />
        ))}
      </svg>
      <input
        type="range"
        aria-label="Jump to position"
        min="0"
        max={n}
        value={ply}
        onChange={(e) => jump(+e.target.value)}
      />
      {markers.map(({ ply: target, grade, x, iconY }) => {
        const { no, move } = g.turns[target - 1];
        const label =
          no + (move.color === "w" ? ". " : "… ") + move.san + " · " + grade;
        return (
          <button
            key={target}
            className="graphMarker"
            style={{ left: x - 10, top: iconY - 10 }}
            aria-label={label}
            title={label}
            aria-current={ply === target}
            onClick={() => jump(target)}
          >
            <Badge grade={grade} />
          </button>
        );
      })}
    </div>
  );
}
