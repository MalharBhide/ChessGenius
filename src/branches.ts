import type { Variation } from "./practice.ts";

export function prefixOf(a: Variation, b: Variation) {
  return a.base === b.base && a.path.every((m, i) => m.lan === b.path[i]?.lan);
}
export function addLine(paths: Variation[], next: Variation) {
  if (!next.path.length || paths.some((other) => prefixOf(next, other)))
    return paths;
  return [...paths.filter((other) => !prefixOf(other, next)), next];
}

// Group shared moves once, then render each continuation below the fork.
export function branches(paths: Variation[], start = 0) {
  const groups = new Map<string, Variation[]>();
  for (const line of paths) {
    const key = line.path[start]?.lan;
    if (!key) continue;
    const group = groups.get(key) ?? [];
    group.push(line);
    groups.set(key, group);
  }
  return [...groups.values()].map((group) => {
    const first = group[0];
    let end = start + 1;
    while (
      end < first.path.length &&
      group.every((v) => v.path[end]?.lan === first.path[end].lan)
    )
      end++;
    return { first, group, end };
  });
}
