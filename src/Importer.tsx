import { useAnalyzed } from "./analyzed.ts";
import { useEffect, useRef, useState, type FormEvent } from "react";
import {
  Search,
  CircleCheck,
  UserRound,
  Link2,
  FileText,
  Grid2x2,
  Upload,
  ArrowRight,
  ChevronLeft,
  ArrowUpRight,
  LoaderCircle,
  Infinity as Unlimited,
} from "lucide-react";
import {
  chessMonth,
  gameLink,
  lichessGame,
  recent,
  type Provider,
  type Row,
} from "./imports.ts";

const tabs = ["Player", "Game link", "PGN", "FEN"] as const;
const icons = [UserRound, Link2, FileText, Grid2x2];
function saved(p: Provider) {
  try {
    return localStorage.getItem("cg.username." + p) || "";
  } catch {
    return "";
  }
}
export function Importer({
  open,
  demo,
  back,
}: {
  open: (
    raw: string,
    fen?: boolean,
    flipped?: boolean,
    speed?: string,
    platform?: Provider,
    gameId?: string,
  ) => void;
  demo: () => void;
  back?: () => void;
}) {
  const active = useRef(true);
  useEffect(() => {
    active.current = true;
    return () => {
      active.current = false;
    };
  }, []);
  const [tab, setTab] = useState(0),
    [provider, setProvider] = useState<Provider>("Chess.com");
  const [user, setUser] = useState(() => saved("Chess.com")),
    [text, setText] = useState(""),
    [month, setMonth] = useState(() => new Date().toISOString().slice(0, 7));
  const [loading, setLoading] = useState(false),
    [err, error] = useState(""),
    [rows, setRows] = useState<Row[]>([]),
    [listing, setListing] = useState(false),
    [done, setDone] = useState(false),
    [limit, setLimit] = useState(10);
  const [speed, setSpeed] = useState(""),
    [side, setSide] = useState(""),
    [result, setResult] = useState("");
  const page = useRef<ReturnType<typeof recent> | null>(null);
  const matches = (r: Row) =>
    (!side || r.side === side) &&
    (!speed || r.speed === speed) &&
    (!result || r.outcome === result);
  const filtered = rows.filter(matches);
  const visible = filtered.slice(0, limit);
  const analyzed = useAnalyzed(
    provider,
    listing ? visible.map((row) => row.id) : [],
  );
  const link = (() => {
    try {
      return gameLink(text);
    } catch {
      return undefined;
    }
  })();
  const chessLink = tab === 1 && link?.provider === "Chess.com";
  async function safe(task: () => Promise<void>) {
    setLoading(true);
    error("");
    try {
      await task();
    } catch (e) {
      error(
        e instanceof Error ? e.message : "Could not import game. Try a PGN.",
      );
    } finally {
      setLoading(false);
    }
  }
  async function load(target = 0, initial = false) {
    const source = page.current;
    if (!source) return;
    const items = new Map((initial ? [] : rows).map((r) => [r.id, r]));
    // Never fetch an entire history. Stop as soon as one page can be shown.
    for (let batch = 0; batch < (target ? 2 : 1); batch++) {
      const next = await source();
      if (!active.current || source !== page.current) return;
      for (const row of next.rows) items.set(row.id, row);
      const all = [...items.values()].sort((a, b) => b.time - a.time);
      setRows(all);
      setDone(next.done);
      setListing(true);
      if (next.done || !target || all.filter(matches).length >= target) break;
    }
  }
  useEffect(() => {
    if (
      !listing ||
      done ||
      loading ||
      (!speed && !result && !side) ||
      filtered.length >= 10
    )
      return;
    const timeout = setTimeout(() => void safe(() => load(10)), 350);
    return () => clearTimeout(timeout);
    // A filter change gets one bounded search. New rows must not restart it.
  }, [speed, result, side, listing]);
  function submit(e: FormEvent) {
    e.preventDefault();
    safe(async () => {
      if (tab === 0) {
        page.current = recent(provider, user.trim());
        setRows([]);
        setLimit(10);
        setSpeed("");
        setSide("");
        setResult("");
        await load(0, true);
        try {
          localStorage.setItem("cg.username." + provider, user.trim());
        } catch {}
      } else if (tab === 1) {
        const link = gameLink(text);
        const { id, provider: p } = link;
        if (p === "Lichess") {
          const pgn = await lichessGame(id);
          if (active.current) open(pgn, false, link.black, "", p, id);
          return;
        }
        const found =
          (provider === "Chess.com" && rows.find((r) => r.id === id)) ||
          (await chessMonth(user.trim(), month)).find((r) => r.id === id);
        if (!found)
          throw Error(
            "Game not found. Check the player and month or paste the PGN.",
          );
        if (active.current)
          open(found.pgn, false, found.side === "b", found.speed, p, id);
      } else open(text, tab === 3);
    });
  }
  const username = (
    <label>
      Username
      <input
        required
        autoComplete="off"
        value={user}
        onChange={(e) => setUser(e.target.value)}
        placeholder="Enter a username"
      />
    </label>
  );
  if (listing)
    return (
      <div className="panel">
        <button
          className="link"
          disabled={loading}
          onClick={() => {
            page.current = null;
            setListing(false);
            error("");
          }}
        >
          <ChevronLeft /> New search
        </button>
        <h2>{user}</h2>
        <p>{provider} · Latest games first</p>
        <div className="filters">
          {[
            [
              speed,
              setSpeed,
              [
                "Time",
                "bullet",
                "blitz",
                "rapid",
                "classical",
                "daily",
                "correspondence",
                "ultraBullet",
              ],
            ],
            [result, setResult, ["Result", "Win", "Draw", "Loss"]],
            [side, setSide, ["Side", "w", "b"]],
          ].map(([v, s, options]: any) => (
            <select
              key={options[0]}
              disabled={loading}
              aria-label={options[0]}
              value={v}
              onChange={(e) => {
                s(e.target.value);
                setLimit(10);
              }}
            >
              {options.map((o: string, i: number) => (
                <option key={o} value={i ? o : ""}>
                  {o === "b" ? "Black" : o === "w" ? "White" : o}
                </option>
              ))}
            </select>
          ))}
        </div>
        {visible.map((r) => (
          <button
            key={r.id}
            className="row game"
            onClick={() =>
              safe(async () =>
                open(r.pgn, false, r.side === "b", r.speed, provider, r.id),
              )
            }
          >
            <span className={"side " + r.side} />
            <span>
              <b>{r.side === "w" ? r.black : r.white}</b>
              <small>
                {r.speed} · {new Date(r.time).toLocaleDateString()}
              </small>
            </span>
            {analyzed(r.id) && (
              <span className="analyzed" title="Analyzed on this device">
                <CircleCheck /> Analyzed
              </span>
            )}
            <strong className={r.outcome}>{r.outcome}</strong>
            <ArrowUpRight />
          </button>
        ))}
        {!filtered.length && <p>No matching games in this batch.</p>}
        {err && <p role="alert">{err}</p>}
        {(!done || filtered.length > limit) && (
          <button
            disabled={loading}
            className="secondary wide"
            onClick={() =>
              safe(async () => {
                if (limit + 10 > filtered.length && !done)
                  await load(speed || side || result ? limit + 10 : 0);
                setLimit((x) => x + 10);
              })
            }
          >
            {loading ? "Loading…" : "Load more"}
          </button>
        )}
      </div>
    );
  return (
    <>
      <form onSubmit={submit} className="panel import">
        {back && (
          <button type="button" className="link" onClick={back}>
            <ChevronLeft /> Back to analysis
          </button>
        )}
        <div className="eyebrow">
          <Unlimited /> FREE & UNLIMITED
        </div>
        <h2>Analyze a game</h2>

        <div className="tabs">
          {tabs.map((name, i) => {
            const Icon = icons[i];
            return (
              <button
                type="button"
                disabled={loading}
                key={name}
                aria-pressed={tab === i}
                onClick={() => {
                  setTab(i);
                  setText("");
                  error("");
                  if (i === 1 && provider !== "Chess.com")
                    setUser(saved("Chess.com"));
                  if (i === 0 && provider === "Lichess")
                    setUser(saved(provider));
                }}
              >
                <Icon />
                {name}
              </button>
            );
          })}
        </div>
        {tab === 0 && (
          <>
            <label>Platform</label>
            <div className="platforms">
              {(["Chess.com", "Lichess"] as const).map((p) => (
                <button
                  type="button"
                  key={p}
                  disabled={loading}
                  aria-pressed={p === provider}
                  onClick={() => {
                    if (provider !== p) {
                      page.current = null;
                      setRows([]);
                    }
                    setProvider(p);
                    setUser(saved(p));
                    error("");
                  }}
                >
                  <img
                    alt=""
                    src={p === "Chess.com" ? "./pawn.svg" : "./horse.svg"}
                  />
                  {p}
                </button>
              ))}
            </div>
            {username}
          </>
        )}
        {tab === 1 && (
          <>
            <label>
              Game link
              <input
                required
                inputMode="url"
                autoCapitalize="none"
                spellCheck={false}
                placeholder="https://…"
                value={text}
                onChange={(e) => setText(e.target.value)}
              />
            </label>
            {chessLink &&
              !rows.find(
                (r) => provider === "Chess.com" && r.id === link.id,
              ) && (
                <>
                  <small>
                    Chess.com archive lookup needs a player and the month the
                    game ended.
                  </small>
                  {username}
                  <label>
                    Month
                    <input
                      type="month"
                      value={month}
                      onChange={(e) => setMonth(e.target.value)}
                    />
                  </label>
                </>
              )}
          </>
        )}
        {tab >= 2 && (
          <label>
            {tab === 2 ? "Game in PGN format" : "Position in FEN format"}
            <textarea
              rows={4}
              required
              value={text}
              onChange={(e) => setText(e.target.value)}
              placeholder={
                tab === 2
                  ? "1. e4 e5 2. Nf3 Nc6 …"
                  : "Paste the full board position"
              }
            />
          </label>
        )}
        {tab === 2 && (
          <label className="upload">
            <Upload /> Upload PGN
            <input
              type="file"
              accept=".pgn,.txt"
              onChange={(e) => {
                const f = e.target.files?.[0];
                if (f)
                  safe(async () => {
                    if (f.size > 200000)
                      throw Error("Choose a single PGN under 200 KB.");
                    setText(await f.text());
                  });
              }}
            />
          </label>
        )}
        {err && <p role="alert">{err}</p>}
        <button className="primary wide" disabled={loading}>
          {loading ? (
            <>
              <LoaderCircle className="spin" />
              Loading…
            </>
          ) : tab === 0 ? (
            <>
              <Search />
              Find games
            </>
          ) : (
            <>
              Analyze {tab === 3 ? "position" : "game"}
              <ArrowRight />
            </>
          )}
        </button>
      </form>
      <button className="feature" onClick={demo}>
        <span className="eyebrow">FEATURED GAME</span>
        <strong>
          The Opera Game <ArrowUpRight />
        </strong>
        <span>Paul Morphy · Paris, 1858</span>
        <img src="./horse.svg" alt="" />
      </button>
    </>
  );
}
