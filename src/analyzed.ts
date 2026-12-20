import { useEffect, useState } from "react";
import { complete } from "./achievementRules.ts";
import { providerHash, providerLink } from "./collection.ts";
import type { Game } from "./game.ts";
import type { Report } from "./review.ts";
import type { Provider } from "./imports.ts";

// A separate flag per game lets concurrent tabs record reviews independently.
// Never persist opponent names, PGNs, evaluations or the source URLs here.
const prefix = "cg.analyzed.v1.";
export function useRecordAnalysis(game: Game, report: Report, source?: string) {
  useEffect(() => {
    if (source === undefined || !complete(game, report)) return;
    const remote = providerLink(game);
    const provider = game.headers.GamePlatform || remote?.provider;
    const id = source || (remote?.provider === provider && remote?.id);
    if (!provider || !id) return;
    void providerHash(provider, id)
      .then((hash) => {
        localStorage.setItem(prefix + hash, "1");
        window.dispatchEvent(new Event(prefix));
      })
      .catch(() => {
        // A private browser or full storage must never interrupt a review.
      });
  }, [game, report, source]);
}

export function useAnalyzed(provider: Provider, ids: string[]) {
  const [marked, setMarked] = useState(new Set<string>());
  const key = ids.join(",");
  useEffect(() => {
    if (!key) return;
    let active = true;
    const hashes = Promise.all(
      key.split(",").map(async (id) => ({
        id: provider + "/" + id,
        hash: await providerHash(provider, id),
      })),
    );
    function refresh() {
      void hashes
        .then((rows) => {
          if (!active) return;
          setMarked(
            new Set(
              rows
                .filter(
                  (row) => localStorage.getItem(prefix + row.hash) === "1",
                )
                .map((row) => row.id),
            ),
          );
        })
        .catch(() => {
          if (active) setMarked(new Set());
        });
    }
    function sync(e: StorageEvent) {
      if (e.key === null || e.key.startsWith(prefix)) refresh();
    }
    refresh();
    window.addEventListener(prefix, refresh);
    window.addEventListener("storage", sync);
    return () => {
      active = false;
      window.removeEventListener(prefix, refresh);
      window.removeEventListener("storage", sync);
    };
  }, [provider, key]);
  return (id: string) => marked.has(provider + "/" + id);
}
