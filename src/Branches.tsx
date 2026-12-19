import { Trash2 } from "lucide-react";
import type { Variation } from "./practice.ts";
import { branches, prefixOf } from "./branches.ts";
export type BranchProps = {
  paths: Variation[];
  active?: Variation;
  selectLine: (line: Variation) => void;
  removeLine: (line: Variation) => void;
};
export function Branches({
  paths,
  active,
  selectLine,
  removeLine,
  start = 0,
}: BranchProps & { start?: number }) {
  return branches(paths, start).map(({ first, group, end }) => {
    const moves = first.path.slice(start, end);
    return (
      <section key={first.path[start].lan} className="branchGroup">
        <div>
          {moves.map((m, i) => {
            const cursor = start + i + 1;
            return (
              <button
                key={cursor}
                onClick={() => selectLine({ ...first, cursor })}
                aria-current={
                  !!active &&
                  active.cursor === cursor &&
                  prefixOf(
                    { ...first, path: first.path.slice(0, cursor) },
                    active,
                  )
                }
              >
                {m.before.split(" ")[5]}
                {m.color === "w" ? "." : "…"} {m.san}
              </button>
            );
          })}
          {group.length === 1 && (
            <button
              className="deleteBranch"
              title={"Delete variation ending in " + moves.at(-1)!.san}
              onClick={() => removeLine(first)}
            >
              <Trash2 />
            </button>
          )}
        </div>
        {group.length > 1 && (
          <Branches
            paths={group}
            {...{ active, selectLine, removeLine }}
            start={end}
          />
        )}
      </section>
    );
  });
}
