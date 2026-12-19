import { useEffect, useMemo, useState } from "react";
import type { Move } from "chess.js";
import { Engine, explore, compare, type Line } from "./engine.ts";
import type { Game } from "./game.ts";
import { retryResult, type Finding } from "./scoring.ts";
import { variationTurns, liveFinding, type Variation } from "./practice.ts";

// A branch retains its Move objects across undo, redo and forks. A per-game
// cache keeps shared prefixes, without retaining abandoned games.
export function useAnalysis(
  g: Game,
  book: Map<string, string>,
  line: Variation | undefined,
  enabled: boolean,
  fen: string,
  prefix: string,
  gameOver: boolean,
  previousLoss: number,
  reference?: Finding,
) {
  const [cache, save] = useState(() => new Map<Move, Finding>());
  const [replies, setReplies] = useState<{
    game: Game;
    prefix: string;
    lines: Line[];
  }>();
  const [error, fail] = useState("");
  const [revision, bump] = useState(0);
  const path = useMemo(() => line?.path.slice(0, line.cursor) ?? [], [line]);
  useEffect(() => {
    save(new Map());
    setReplies(undefined);
  }, [g]);
  useEffect(() => {
    fail("");
    setReplies(undefined);
    if (!enabled) return;
    let active = true;
    let engine: Engine | undefined;
    async function run() {
      try {
        const worker = (engine = new Engine());
        await worker.init();
        if (!active) return;
        if (line && path.some((move) => !cache.has(move))) {
          const turns = variationTurns(g, line.base, path, book);
          let loss = previousLoss;
          for (const t of turns) {
            let result = cache.get(t.move);
            if (!result) {
              result = await liveFinding(
                worker,
                g.start,
                t,
                loss,
                t === turns[0] ? reference : undefined,
              );
              if (!active) return;
              const finding = result;
              save((old) => new Map(old).set(t.move, finding));
            }
            loss = result.loss;
          }
        }
        if (!gameOver && active) {
          const lines = await explore(worker, g.start, prefix, fen);
          if (active) setReplies({ game: g, prefix, lines });
        }
      } catch (err) {
        if (active)
          fail(
            err instanceof Error
              ? err.message
              : "Could not evaluate this position.",
          );
      } finally {
        engine?.close();
      }
    }
    const timer = setTimeout(run, 50);
    return () => {
      active = false;
      clearTimeout(timer);
      engine?.close();
    };
    // A result added to the cache must not restart work on this same line.
  }, [
    g,
    line,
    path,
    enabled,
    prefix,
    fen,
    gameOver,
    revision,
    previousLoss,
    reference,
    book,
  ]);
  return {
    cache,
    error,
    retry: () => bump((n) => n + 1),
    lines:
      replies?.game === g && replies.prefix === prefix ? replies.lines : [],
  };
}

export function useAttempt(
  g: Game,
  book: Map<string, string>,
  idx: number,
  finding: Finding | undefined,
  move?: Move,
  previousLoss = 0,
) {
  const [result, setResult] = useState<{
    move: Move;
    grade?: ReturnType<typeof retryResult>;
    error?: string;
  }>();
  useEffect(() => {
    if (!move || !finding) return;
    let active = true;
    let engine: Engine | undefined;
    const attempt = move;
    async function check(f: Finding) {
      try {
        const t = g.turns[idx];
        const [played] = variationTurns(g, idx, [attempt], book);
        let extra: Line | undefined;
        if (![...f.lines, f.actual].some((l) => l.pv[0] === attempt.lan)) {
          const worker = (engine = new Engine());
          await worker.init();
          if (!active) return;
          extra = (await compare(worker, g.start, played, f.nodes ?? 26000))
            .actual;
          if (extra?.pv[0] !== attempt.lan)
            throw Error("No evaluation for this move.");
        }
        if (active)
          setResult({
            move: attempt,
            grade: retryResult(t, f, attempt, extra, played.draw, previousLoss),
          });
      } catch {
        if (active)
          setResult({
            move: attempt,
            error: "Could not check this move. Please try again.",
          });
      } finally {
        engine?.close();
      }
    }
    void check(finding);
    return () => {
      active = false;
      engine?.close();
    };
  }, [g, idx, finding, move, book, previousLoss]);
  return move && result?.move === move ? result : undefined;
}
