import type { Color } from "chess.js";
export type Provider = "Chess.com" | "Lichess";
export type Row = {
  pgn: string;
  white: string;
  black: string;
  side: Color;
  time: number;
  speed: string;
  id: string;
  outcome: string;
};
const nextAllowed = { Lichess: 0, "Chess.com": 0 };
async function request(url: string, accept = "application/json") {
  const lichess = url.startsWith("https://lichess.org/");
  const provider = lichess ? "Lichess" : "Chess.com";
  if (Date.now() < nextAllowed[provider])
    throw Error(provider + " rate limit. Please try again later.");
  const response = await fetch(url, {
    headers: { Accept: accept },
    signal: AbortSignal.timeout(15000),
  });
  if (response.status === 429) {
    const retry = response.headers.get("Retry-After");
    const time =
      retry && /^\d+$/.test(retry)
        ? Date.now() + Number(retry) * 1000
        : Date.parse(retry || "");
    nextAllowed[provider] = Math.max(Date.now() + 60000, time || 0);
    throw Error("Rate limited. Please try again later.");
  }
  if (!response.ok)
    throw Error(
      response.status === 404
        ? "Player, game or month not found."
        : "Import failed. Try PGN upload.",
    );
  return response;
}
function validUser(user: string) {
  if (!/^[a-zA-Z0-9_-]{1,50}$/.test(user))
    throw Error("Enter a player username.");
  return encodeURIComponent(user.toLowerCase());
}
export function gameLink(url: string) {
  const raw = url.trim();
  let u: URL;
  try {
    u = new URL(/^https?:\/\//i.test(raw) ? raw : "https://" + raw);
  } catch {
    throw Error("Paste a completed Chess.com or Lichess game link.");
  }
  if (u.username || u.password) throw Error("Invalid game link.");
  if (!["https:", "http:"].includes(u.protocol))
    throw Error("Use a chess game URL.");
  const host = u.hostname.replace(/^www\./, "");
  const path = u.pathname;
  if (host === "lichess.org") {
    const m = path.match(
      /^\/(?:analysis\/(?:game\/)?|game\/(?:export\/)?|embed\/(?:game\/)?)?([a-zA-Z0-9]{8})(?:[a-zA-Z0-9]{4})?(?:\.pgn|\/(?:white|black))?\/?$/,
    );
    if (m)
      return {
        provider: "Lichess" as const,
        id: m[1],
        black: /\/black\/?$/.test(path),
      };
  }
  if (host === "chess.com") {
    const m = path.match(
      /\/(?:game\/(?:live|daily)|live\/game|daily\/game|analysis\/game\/(?:live|daily))\/(\d+)(?:\/|$)/,
    );
    if (m) return { provider: "Chess.com" as const, id: m[1] };
  }
  throw Error("Paste a completed Chess.com or Lichess game link.");
}
export async function lichessGame(id: string) {
  const pg = await (
    await request(
      "https://lichess.org/game/export/" + id + "?clocks=true&evals=false",
      "application/x-chess-pgn",
    )
  ).text();
  if (!pg.includes("[Result"))
    throw Error(
      "Lichess did not return a PGN. Open the finished game and use its Share link or paste the PGN.",
    );
  if (!/\[Result "(?:1-0|0-1|1\/2-1\/2)"\]/.test(pg))
    throw Error("Choose a completed game.");
  return pg;
}
export async function chessMonth(user: string, month: string): Promise<Row[]> {
  const name = validUser(user);
  if (!/^\d{4}-\d{2}$/.test(month))
    throw Error("Choose the month when the game ended.");
  const json = await (
    await request(
      "https://api.chess.com/pub/player/" +
        name +
        "/games/" +
        month.replace("-", "/"),
    )
  ).json();
  const list: Row[] = [];
  for (const g of json.games) {
    if (!g.pgn || g.rules !== "chess" || !g.end_time) continue;
    const side = g.white.username.toLowerCase() === name ? "w" : "b";
    const winner =
      g.white.result === "win" ? "w" : g.black.result === "win" ? "b" : "";
    list.push({
      white: g.white.username,
      black: g.black.username,
      side,
      time: g.end_time * 1000,
      pgn: g.pgn,
      id: g.url.split("/").pop(),
      speed: g.time_class,
      outcome: !winner ? "Draw" : winner === side ? "Win" : "Loss",
    });
  }
  return list.sort((a, b) => b.time - a.time);
}
export function recent(provider: Provider, user: string) {
  const name = validUser(user);
  let months: string[] | undefined,
    until = Date.now(),
    done = false;
  return async () => {
    if (done) return { rows: [] as Row[], done: true };
    if (provider === "Chess.com") {
      if (!months) {
        const response = await request(
          "https://api.chess.com/pub/player/" + name + "/games/archives",
        );
        const archives: string[] = (await response.json()).archives;
        months = archives.map((s) => s.slice(-7).replace("/", "-"));
      }
      const month = months.at(-1);
      const rows = month ? await chessMonth(name, month) : [];
      months.pop();
      done = !months.length;
      return { rows, done };
    }
    const url =
      "https://lichess.org/api/games/user/" +
      name +
      "?max=30&finished=true&ongoing=false&pgnInJson=true&clocks=true&evals=false&until=" +
      until;
    const data = (
      await (await request(url, "application/x-ndjson")).text()
    ).trim();
    const items = data ? data.split("\n").map((s) => JSON.parse(s)) : [];
    const rows: Row[] = [];
    for (const g of items) {
      if (
        g.variant !== "standard" ||
        !g.pgn ||
        ["created", "started", "aborted"].includes(g.status)
      )
        continue;
      const white = g.players.white.user?.name || "White",
        black = g.players.black.user?.name || "Black";
      const side = white.toLowerCase() === name ? "w" : "b";
      rows.push({
        white,
        black,
        side,
        id: g.id,
        time: g.createdAt,
        speed: g.speed,
        pgn: g.pgn,
        outcome: !g.winner ? "Draw" : g.winner[0] === side ? "Win" : "Loss",
      });
    }
    done = items.length < 30;
    if (items.length) until = items.at(-1).createdAt - 1;
    return { rows: rows.sort((a, b) => b.time - a.time), done };
  };
}
