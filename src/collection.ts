import type { Color } from "chess.js";
import type { Game } from "./game.ts";
import type { Report } from "./review.ts";
import { gameLink } from "./imports.ts";
import { medals, type MedalId } from "./medals.ts";
import { evaluate, type Totals } from "./achievementRules.ts";

export const storageKey = "cg.achievements.local.v1";
export type Names = { chess: string; lichess: string };
type Identity = [moves: string, time: string, provider: string];
export type Collection = {
  version: 1;
  names: Names;
  earned: Partial<Record<MedalId, string>>;
  totals: Totals;
  games: Identity[];
};
export function blank(names: Names = { chess: "", lichess: "" }): Collection {
  return {
    version: 1,
    names,
    earned: {},
    totals: { genius: 0, accurate: 0 },
    games: [],
  };
}

export function validNames({ chess, lichess }: Names) {
  return [chess, lichess].every(
    (x) => typeof x === "string" && /^[a-zA-Z0-9_-]{0,50}$/.test(x),
  );
}
const clean = (s?: string) => s?.trim().toLowerCase() || "";
export function providerLink(g: Game) {
  for (const url of [g.headers.Link, g.headers.Site]) {
    if (!url) continue;
    try {
      return gameLink(url);
    } catch {
      /* Many PGNs list a venue instead. */
    }
  }
}
export function candidates(g: Game, names: Names) {
  const source = g.headers.GamePlatform || providerLink(g)?.provider;
  const allowed = (
    source === "Chess.com"
      ? [names.chess]
      : source === "Lichess"
        ? [names.lichess]
        : [names.chess, names.lichess]
  )
    .map(clean)
    .filter(Boolean);
  return (["w", "b"] as const).filter((side) =>
    allowed.includes(clean(side === "w" ? g.headers.White : g.headers.Black)),
  );
}
async function digest(input: string) {
  const data = await crypto.subtle.digest(
    "SHA-256",
    new TextEncoder().encode(input),
  );
  return Array.from(new Uint8Array(data), (v) =>
    v.toString(16).padStart(2, "0"),
  ).join("");
}
export const providerHash = (provider: string, id: string) =>
  digest(provider + "/" + id);
export async function identity(g: Game, id: string): Promise<Identity> {
  const h = g.headers,
    remote = providerLink(g);
  const provider = h.GamePlatform || remote?.provider;
  const gameId = id || (remote?.provider === provider ? remote?.id : "");
  const date = (h.UTCDate || h.Date || "").replace(/[-/]/g, ".");
  const time = h.UTCTime || h.StartTime || h.Time || "";
  const moves = JSON.stringify([
    clean(h.White),
    clean(h.Black),
    date,
    g.start,
    g.history,
  ]);
  return Promise.all([
    digest(moves),
    time ? digest(moves + "@" + time) : "",
    provider && gameId ? providerHash(provider, gameId) : "",
  ]);
}
export function seen(c: Collection, [moves, time, id]: Identity) {
  // Two known provider IDs are definitive. Use moves and timestamps only
  // when at least one copy lacks an ID (e.g. an annotated PGN export).
  return c.games.some(([m, t, p]) =>
    id && p ? p === id : m === moves && (!t || !time || t === time),
  );
}

export function credit(
  c: Collection,
  g: Game,
  r: Report,
  side: Color,
  key: Identity,
) {
  if (!candidates(g, c.names).includes(side) || seen(c, key)) return;
  const result = evaluate(g, r, side, c.totals);
  if (!result) return;
  const fresh = medals.filter((m) => result.earned[m.id] && !c.earned[m.id]);
  const earned = { ...c.earned },
    now = new Date().toISOString();
  for (const m of fresh) earned[m.id] = now;
  return {
    fresh,
    collection: {
      ...c,
      earned,
      totals: result.totals,
      games: [...c.games, key],
    },
  };
}

const hash = /^[a-f0-9]{64}$/;
function object(x: unknown, keys: string[]): x is Record<string, unknown> {
  return (
    !!x &&
    typeof x === "object" &&
    !Array.isArray(x) &&
    Object.keys(x).every((k) => keys.includes(k))
  );
}
function natural(x: unknown): x is number {
  return typeof x === "number" && Number.isSafeInteger(x) && x >= 0;
}
export function parseBackup(raw: string): Collection {
  const v = JSON.parse(raw);
  if (
    !object(v, ["version", "names", "earned", "totals", "games"]) ||
    v.version !== 1 ||
    !object(v.names, ["chess", "lichess"]) ||
    !validNames(v.names as Names) ||
    !object(v.totals, ["genius", "accurate"]) ||
    !natural(v.totals.genius) ||
    !natural(v.totals.accurate) ||
    !object(
      v.earned,
      medals.map((m) => m.id),
    ) ||
    !Object.values(v.earned).every(
      (x) =>
        typeof x === "string" &&
        Number.isFinite(Date.parse(x)) &&
        new Date(x).toISOString() === x,
    ) ||
    !Array.isArray(v.games) ||
    !v.games.every(
      (k) =>
        Array.isArray(k) &&
        k.length === 3 &&
        k.every(
          (x, i) =>
            typeof x === "string" && ((i > 0 && x === "") || hash.test(x)),
        ),
    ) ||
    v.totals.accurate > v.games.length ||
    new Set(v.games.map((k) => k.join(":"))).size !== v.games.length
  )
    throw Error("Invalid ChessGenius backup");
  return v as Collection;
}
export function read(): Collection {
  const raw = localStorage.getItem(storageKey);
  return raw === null ? blank() : parseBackup(raw);
}
export function write(c: Collection) {
  localStorage.setItem(storageKey, JSON.stringify(c));
}
