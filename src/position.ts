import { Chess } from "chess.js";
import { parse, play, type Game } from "./game.ts";
import type { Variation } from "./practice.ts";
import { providerLink } from "./collection.ts";
import { exportGame } from "./export.ts";

function encodeLine(v: Variation) {
  return [v.base, v.cursor, ...v.path.map((m) => m.lan)].join(".");
}
function decodeLine(g: Game, raw: string): Variation {
  const [baseText, cursorText, ...moves] = raw.split(".");
  const base = Number(baseText),
    cursor = Number(cursorText);
  if (
    !Number.isInteger(base) ||
    !g.frames[base] ||
    !Number.isInteger(cursor) ||
    cursor < 0 ||
    cursor > moves.length ||
    moves.length > 2000
  )
    throw Error("Invalid variation");
  const board = new Chess(g.frames[base]);
  const path = moves.map((m) => {
    if (!/^[a-h][1-8][a-h][1-8][qrbn]?$/.test(m)) throw Error("Invalid move");
    return play(board, m);
  });
  return { base, path, cursor };
}

export function encodePosition(g: Game, ply?: number, variation?: Variation) {
  const game = g.fenOnly
    ? "fen=" + encodeURIComponent(g.start)
    : "pgn=" + encodeURIComponent(exportGame(g));
  return (
    "#" +
    game +
    (ply === undefined ? "" : "&ply=" + ply) +
    (variation ? "&line=" + encodeLine(variation) : "")
  );
}
export function readPosition(hash: string, book: Map<string, string>) {
  if (hash.length > 2500000) throw Error("Game too large");
  const params = new URLSearchParams(hash.slice(1));
  const fen = params.has("fen");
  const game = parse(params.get(fen ? "fen" : "pgn") || "", book, fen);
  const ply = Number(params.get("ply") ?? game.turns.length);
  if (
    !Number.isInteger(ply) ||
    !game.frames[ply] ||
    params.getAll("ply").length > 1
  )
    throw Error("Invalid move number");
  const line = params.get("line");
  const variation = line ? decodeLine(game, line) : undefined;
  return {
    game,
    ply,
    variation,
    summary: !game.analysis && !variation && !params.has("ply"),
  };
}

export type Session = ReturnType<typeof readPosition> & {
  pendingImport?: string;
  paths: Variation[];
  flip: boolean;
  keys: boolean;
  side: "both" | "w" | "b";
};
const slot = "cg.session.v1";
export function storeSession(s: Session) {
  try {
    const hash = encodePosition(
      s.game,
      s.summary ? undefined : s.ply,
      s.variation,
    );
    // Preserve unfinished import matching across a tab reload. This metadata
    // is never added to share links or to the achievement collection.
    const h = s.game.headers;
    const link =
      s.pendingImport === undefined ? undefined : providerLink(s.game);
    const data = JSON.stringify({
      hash,
      pending:
        s.pendingImport === undefined
          ? undefined
          : {
              id:
                s.pendingImport ||
                (link && (!h.GamePlatform || link.provider === h.GamePlatform)
                  ? link.id
                  : ""),
              platform: h.GamePlatform || link?.provider,
              date: h.UTCDate,
              time: h.UTCTime || h.StartTime || h.Time,
            },
      paths: s.paths.map(encodeLine),
      flip: s.flip,
      keys: s.keys,
      side: s.side,
    });
    if (data.length > 2500000 || s.paths.length > 200) throw Error("Too large");
    sessionStorage.setItem(slot, data);
    return true;
  } catch {
    clearSession();
    return false;
  }
}
export function clearSession() {
  try {
    sessionStorage.removeItem(slot);
  } catch {}
}
export function restoreSession(book: Map<string, string>): Session | undefined {
  try {
    const raw = sessionStorage.getItem(slot);
    if (!raw || raw.length > 2500000) return;
    const saved = JSON.parse(raw);
    if (!Array.isArray(saved.paths) || saved.paths.length > 200) throw Error();
    const main = readPosition(saved.hash, book);
    const p = saved.pending;
    const pendingImport =
      typeof p?.id === "string" && /^[a-zA-Z0-9]{0,32}$/.test(p.id)
        ? p.id
        : undefined;
    if (pendingImport !== undefined) {
      const h = main.game.headers;
      if (p.platform === "Chess.com" || p.platform === "Lichess")
        h.GamePlatform = p.platform;
      if (typeof p.date === "string") h.UTCDate = p.date;
      if (typeof p.time === "string") h.UTCTime = p.time;
    }
    return {
      ...main,
      pendingImport,
      paths: saved.paths.map((v: string) => decodeLine(main.game, v)),
      flip: saved.flip === true,
      keys: saved.keys === true,
      side: ["w", "b"].includes(saved.side) ? saved.side : "both",
    };
  } catch {
    clearSession();
  }
}
