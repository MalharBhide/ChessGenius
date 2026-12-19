import { useEffect, useRef, useState } from "react";
import type { Game } from "./game.ts";
import { empty, review } from "./review.ts";

export function useReview(g: Game) {
  const [r, report] = useState(empty);
  const [seed, rerun] = useState(0);
  const stop = useRef<(() => void) | undefined>(undefined);
  useEffect(() => {
    report(empty());
    if (!g.analysis) {
      try {
        const cancel = review(g, report);
        stop.current = cancel;
        return () => {
          cancel();
          stop.current = undefined;
        };
      } catch {
        report({
          ...empty(),
          error: "Unable to start Stockfish. Retry analysis.",
        });
      }
    }
  }, [g, seed]);

  return {
    r,
    resetReport: () => report(empty()),
    restart: () => rerun((x) => x + 1),
    cancel: () => {
      stop.current?.();
      report((prev) => ({ ...prev, error: "Analysis cancelled.", slow: true }));
    },
  };
}
