import { Chess } from "chess.js";
import { drawingMoves } from "./engine/endgames.ts";
import { type Game, type Turn } from "./game.ts";

export type Line = {
  pv: string[];
  depth: number;
  cp: number;
  mate?: number;
  expected: number;
};
export function parseLine(s: string) {
  if (!s.startsWith("info ") || /upperbound|lowerbound/.test(s)) return;
  const match = s.match(/\bscore (cp|mate) (-?\d+)/);
  const pv = s.split(" pv ")[1]?.trim().split(" ");
  const depth = Number(s.match(/\bdepth (\d+)/)?.[1]);
  if (!match || !depth || !pv?.length) return;
  const mate = match[1] === "mate" ? +match[2] : undefined;
  const cp = mate === undefined ? +match[2] : Math.sign(mate) * 10000;
  const w = s.match(/\bwdl (\d+) (\d+) (\d+)/);
  if (!w) return;
  return { depth, pv, mate, cp, expected: (+w[1] + +w[2] / 2) / 1000 };
}
export class Engine {
  worker: Worker;
  private reject?: (e: Error) => void;
  private closed = false;
  private timer?: ReturnType<typeof setTimeout>;
  constructor(worker?: Worker) {
    this.worker =
      worker ??
      new Worker(
        new URL("./engine/stockfish-19-lite-single.js", document.baseURI),
      );
  }
  send(s: string) {
    this.worker.postMessage(s);
  }
  private listen(on: (s: string) => void, fail: (e: Error) => void) {
    if (this.closed) throw Error("Engine closed");
    this.reject = fail;
    const arm = () => {
      clearTimeout(this.timer);
      this.timer = setTimeout(() => {
        fail(Error("Stockfish stopped responding. Retry analysis."));
        this.close();
      }, 90000);
    };
    arm();
    this.worker.onmessage = (e) => {
      if (typeof e.data === "string") {
        arm();
        on(e.data);
      }
    };
    this.worker.onerror = () =>
      fail(
        Error("Stockfish failed to load. Check your connection and reload."),
      );
  }
  private async wait<T>(
    start: (ok: (value: T) => void, fail: (err: Error) => void) => void,
  ) {
    try {
      return await new Promise<T>(start);
    } finally {
      clearTimeout(this.timer);
      this.reject = undefined;
      this.worker.onmessage = null;
      this.worker.onerror = null;
    }
  }
  async init() {
    return this.wait<void>((ok, fail) => {
      this.listen((s) => {
        if (s === "uciok") {
          this.send("setoption name Hash value 32");
          this.send("setoption name UCI_ShowWDL value true");
          this.send("isready");
        }
        if (s === "readyok") ok();
      }, fail);
      this.send("uci");
    });
  }
  async search(
    position: string,
    count: number,
    nodes: number,
    restrict = "",
    cold = false,
  ): Promise<Line[]> {
    return this.wait<Line[]>((ok, fail) => {
      const groups = new Map<number, Map<number, Line>>();
      this.listen((s) => {
        if (s.startsWith("bestmove")) {
          const depths = [...groups.keys()].sort((a, b) => b - a);
          for (const dep of depths) {
            const bucket = groups.get(dep)!;
            if (bucket.size === count) {
              const lines = Array.from({ length: count }, (_, i) =>
                bucket.get(i + 1)!,
              );
              if (
                lines.every(Boolean) &&
                new Set(lines.map((l) => l.pv[0])).size === count
              ) {
                ok(lines);
                return;
              }
            }
          }
          fail(Error("No complete Stockfish lines. Run analysis again."));
        } else if (s === "readyok") {
          this.send(position);
          this.send(
            "go nodes " + nodes + (restrict ? " searchmoves " + restrict : ""),
          );
        } else {
          const line = parseLine(s);
          if (!line) return;
          if (!groups.has(line.depth)) groups.set(line.depth, new Map());
          groups
            .get(line.depth)!
            .set(Number(s.match(/\bmultipv (\d+)/)?.[1] || 1), line);
        }
      }, fail);
      if (cold) {
        this.send("ucinewgame");
        this.send("setoption name Clear Hash");
      }
      this.send("setoption name MultiPV value " + count);
      this.send("isready");
    });
  }
  close() {
    if (this.closed) return;
    clearTimeout(this.timer);
    this.closed = true;
    this.worker.terminate();
    this.reject?.(Error("Cancelled"));
  }
}
export function position(start: string, prefix: string) {
  return "position fen " + start + (prefix ? " moves " + prefix : "");
}
export type Comparison = {
  lines: Line[];
  actual: Line;
  verified: boolean;
  prior?: Line[];
  nodes?: number;
};
function drawnLine(line: Line): Line {
  return { ...line, mate: undefined, cp: 0, expected: 0.5 };
}

function correctDraws(lines: Line[], draws?: Set<string>) {
  return draws?.size
    ? lines.map((l) => (draws.has(l.pv[0]) ? drawnLine(l) : l))
    : lines;
}

export async function compare(
  e: Engine,
  start: string,
  t: Turn,
  nodes: number,
  previous?: Comparison,
): Promise<Comparison> {
  const cmd = position(start, t.prefix);
  // Each worker sees a different move order. Reset search history per root so
  // scheduling cannot change the grade. Keep the restricted search warm.
  const roots = await e.search(cmd, Math.min(t.legal, 3), nodes, "", true);
  const played = t.move.lan;
  let actual = roots.find((l) => l.pv[0] === played);
  if (!actual)
    actual = (await e.search(cmd, 1, Math.ceil(nodes * 0.6), played))[0];
  if (actual.pv[0] !== played) throw Error("Could not identify played move");
  const draws = drawingMoves(t.move.before, [
    ...roots.map((l) => l.pv[0]),
    played,
  ]);
  const lines = correctDraws(roots, draws);
  if (t.draw || draws?.has(played)) actual = drawnLine(actual);
  return {
    lines,
    actual,
    nodes,
    prior: previous?.lines,
    verified: !!previous && previous.lines[0].pv[0] === lines[0].pv[0],
  };
}
export async function ratingEvidence(e: Engine, g: Game, i: number) {
  const t = g.turns[i];
  const cmd = position(g.start, t.prefix);
  const best = (await e.search(cmd, 1, 20000, "", true))[0];
  const top = best.pv[0] === t.move.lan;
  const played = top
    ? best
    : (await e.search(cmd, 1, 20000, t.move.lan, true))[0];
  return {
    bestLine: best,
    playedLine: played,
    ply: i + 1,
    choices: t.legal,
    top,
    best: best.expected,
    loss: Math.max(0, best.expected - played.expected),
  };
}
export async function explore(
  e: Engine,
  start: string,
  prefix: string,
  fen: string,
) {
  const g = new Chess(fen);
  if (
    !g.moves().length ||
    g.isInsufficientMaterial() ||
    Number(fen.split(" ")[4]) >= 150
  )
    return [];
  const lines = await e.search(
    position(start, prefix),
    Math.min(g.moves().length, 3),
    55000,
  );
  return correctDraws(
    lines,
    drawingMoves(
      fen,
      lines.map((l) => l.pv[0]),
    ),
  );
}
