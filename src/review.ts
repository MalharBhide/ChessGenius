import { DEFAULT_POSITION } from "chess.js";
import { offered, type Game } from "./game.ts";
import { Engine, compare, ratingEvidence, type Comparison } from "./engine.ts";
import { analyzeTurn, type Finding } from "./scoring.ts";
import { type Observation, estimate } from "./rating.ts";

export type Report = {
  findings: (Finding | undefined)[];
  done: boolean;
  progress: number;
  slow: boolean;
  error?: string;
  ratings: { w: number | null; b: number | null };
};
export function empty(): Report {
  return {
    findings: [],
    done: false,
    progress: 0,
    slow: false,
    ratings: { w: null, b: null },
  };
}
export function review(g: Game, update: (r: Report) => void) {
  const total = g.turns.length;
  let closed = false;
  const engines: Engine[] = [];
  const state = empty();
  const obs: Observation[] = [];
  const comps: Comparison[] = [];
  const offers: boolean[] = [];
  const notify = () => {
    if (!closed) update({ ...state, findings: state.findings.slice() });
  };
  const clock = setTimeout(() => {
    state.slow = true;
    notify();
  }, 29500);
  function close() {
    closed = true;
    clearTimeout(clock);
    engines.forEach((e) => e.close());
  }
  async function batch(
    ids: number[],
    job: (e: Engine, i: number) => Promise<void>,
    base: number,
    span: number,
  ) {
    let next = 0,
      finished = 0;
    await Promise.all(
      engines.map(async (e) => {
        while (!closed && next < ids.length) {
          const i = ids[next++];
          await job(e, i);
          state.progress = base + Math.floor((span * ++finished) / ids.length);
          if (finished % 3 === 0 || finished === ids.length) notify();
        }
      }),
    );
  }
  function regrade(i: number) {
    if (comps[i])
      state.findings[i] = analyzeTurn(
        g.turns[i],
        comps[i],
        offers[i],
        state.findings[i - 1]?.loss,
      );
  }
  async function start() {
    const workers = Math.min(
      total,
      4,
      Math.max(1, (navigator.hardwareConcurrency || 3) - 1),
    );
    // Keep partial allocations reachable by close() if worker creation fails.
    for (let i = 0; i < workers; i++) engines.push(new Engine());

    await Promise.all(engines.map((e) => e.init()));
    const ids = g.turns.map((_, i) => i);
    const budget = Math.max(3500, Math.min(26000, Math.floor(1800000 / total)));
    await batch(
      ids,
      async (e, i) => {
        const t = g.turns[i];
        comps[i] = await compare(e, g.start, t, budget);
        offers[i] = t.legal > 1 && offered(t.move);
        regrade(i);
        regrade(i + 1);
      },
      0,
      48,
    );
    const check = ids.filter((i) => state.findings[i]?.verify);
    await batch(
      check,
      async (e, i) => {
        comps[i] = await compare(
          e,
          g.start,
          g.turns[i],
          Math.max(42000, budget * 3),
          comps[i],
        );
        regrade(i);
        regrade(i + 1);
      },
      48,
      22,
    );
    const decisions = ids.filter((i) => g.turns[i].legal > 1);
    await batch(
      decisions,
      async (e, i) => {
        obs[i] = await ratingEvidence(e, g, i);
      },
      70,
      30,
    );
    if (g.start === DEFAULT_POSITION) {
      for (const side of ["w", "b"] as const)
        state.ratings[side] = estimate(
          obs.filter((_, i) => g.turns[i].move.color === side),
        );
    }
    state.done = true;
    state.progress = 100;
    notify();
    close();
  }
  start().catch((err) => {
    state.error = String(err.message);
    notify();
    close();
  });
  return close;
}
