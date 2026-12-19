import { useState, useEffect, useRef } from "react";
import { createRoot } from "react-dom/client";
import { Chess, type Move } from "chess.js";
import {
  Settings2,
  Share2,
  Download,
  Plus,
  Volume2,
  VolumeX,
  ChevronFirst,
  ChevronLast,
  ChevronLeft,
  ChevronRight,
  Play,
  Pause,
  ArrowUpDown,
  Undo2,
  RotateCcw,
  Check,
  Cpu,
  X,
  ArrowRight,
  LoaderCircle,
  ArrowLeft,
  Eye,
  EyeOff,
} from "lucide-react";
import "@fontsource-variable/outfit/index.css";
import "@fontsource-variable/nunito-sans/index.css";
import "./app.css";
import { opera, openingIndex, parse, play, type Game } from "./game.ts";
import { opposite } from "./game.ts";
import { Engine, explore, type Line } from "./engine.ts";
import { empty, review } from "./review.ts";
import { important } from "./scoring.ts";
import { download, share } from "./export.ts";
import { Importer } from "./Importer.tsx";
import { Board, Player, themes } from "./Board.tsx";
import {
  Alternatives,
  Badge,
  fmt,
  Graph,
  MoveList,
  Summary,
} from "./report.tsx";

const book = openingIndex(
  Object.values(
    import.meta.glob<string>("../openings/*.tsv", {
      query: "?raw",
      import: "default",
      eager: true,
    }),
  ).join("\n"),
);
const demo = parse(opera, book);
function shared() {
  try {
    const [k, v] = location.hash.slice(1).split("=");
    if (v && (k === "fen" || k === "pgn"))
      return parse(decodeURIComponent(v), book, k === "fen");
  } catch {
    return null;
  }
  return undefined;
}
const initial = shared();
type Mode = "home" | "import" | "summary" | "review";
let ctx: AudioContext | undefined;
function sound(genius = false) {
  try {
    ctx ??= new AudioContext();
    const audio = ctx;
    (genius ? [523, 659, 784, 1047] : [330]).forEach((hz, i) => {
      const o = audio.createOscillator(),
        v = audio.createGain(),
        t = audio.currentTime + i * 0.075;
      o.frequency.value = hz;
      o.connect(v);
      v.connect(audio.destination);
      v.gain.setValueAtTime(0.07, t);
      v.gain.exponentialRampToValueAtTime(0.0001, t + (genius ? 0.42 : 0.1));
      o.start(t);
      o.stop(t + 0.5);
    });
  } catch {}
}
function App() {
  const [g, setGame] = useState<Game>(initial || demo),
    [r, report] = useState(empty),
    [seed, rerun] = useState(0);
  const [mode, setMode] = useState<Mode>(
    initial ? (initial.fenOnly ? "review" : "summary") : "home",
  );
  const [ply, setPly] = useState(initial ? 0 : 31),
    [flip, setFlip] = useState(false),
    [theme, style] = useState<keyof typeof themes>("Forest");
  const [keys, keyMode] = useState(false),
    [auto, run] = useState(false),
    [audio, mute] = useState(false),
    [arrows, toggle] = useState(true);
  const [retry, setRetry] = useState(""),
    [branch, branchTo] = useState<Move[]>([]),
    [hover, focus] = useState("");
  const [live, setLive] = useState<Line[]>([]),
    [problem, fail] = useState(""),
    [notice, toast] = useState(
      initial === null ? "Invalid shared game. Open a PGN instead." : "",
    );
  const modal = useRef<HTMLDialogElement>(null),
    [sharing, setSharing] = useState(false);
  const importing = mode === "home" || mode === "import";
  const variation = branch.length > 0,
    idx = ply - 1,
    total = g.turns.length;
  const turn = g.turns[idx],
    current = r.findings[idx];
  // Keep the reviewed ply selected while exploring either side of that move.
  const replacesMove = variation && branch[0].before === g.frames[idx];
  const base = retry || replacesMove ? idx : ply;
  const fen = branch.at(-1)?.after || g.frames[base];
  const side = flip ? "b" : "w";
  const free = variation || g.fenOnly || (ply === 0 && !retry);
  const gameOver = new Chess(fen).isGameOver();
  const lines = free ? live : current?.lines || [];
  const position = free ? fen : turn?.move.before || fen;
  const guide =
    arrows && mode === "review" && !retry && !gameOver
      ? hover || lines[0]?.pv[0]
      : undefined;
  const score = free ? live[0] : current?.actual;
  const white = free ? fen.includes(" w ") : turn?.move.color === "w";
  const cp = (score?.cp || 0) * (white ? 1 : -1);
  const progress = Math.min(100, Math.max(0, 50 + 50 * Math.tanh(cp / 420)));
  useEffect(() => {
    report(empty());
    if (!g.fenOnly) return review(g, report);
  }, [g, seed]);
  useEffect(() => {
    setLive([]);
    fail("");
    focus("");
    if (!free || gameOver) return;
    const e = new Engine();
    let active = true;
    const clock = setTimeout(
      () =>
        e
          .init()
          .then(() =>
            explore(
              e,
              g.start,
              g.history
                .slice(0, base)
                .concat(branch.map((m) => m.lan))
                .join(" "),
              fen,
            ),
          )
          .then((x) => {
            if (active) setLive(x);
          })
          .catch((err) => {
            if (active) fail(err.message);
          })
          .finally(() => e.close()),
      70,
    );
    return () => {
      clearTimeout(clock);
      active = false;
      e.close();
    };
  }, [g, fen, free, seed]);
  useEffect(() => {
    if (notice) {
      const id = setTimeout(() => toast(""), 3500);
      return () => clearTimeout(id);
    }
  }, [notice]);
  function reset() {
    setRetry("");
    branchTo([]);
    focus("");
    run(false);
  }
  function jump(n: number) {
    reset();
    setMode("review");
    setPly(n);
    if (audio) sound(r.findings[n - 1]?.grade === "Genius");
  }
  function step(dir: number, again = false) {
    let next = ply + dir;
    if (keys && mode === "review")
      while (
        next > 0 &&
        next < total &&
        (!r.findings[next - 1] || !important(r.findings[next - 1]!.grade))
      )
        next += dir;
    jump(Math.min(total, Math.max(0, next)));
    run(again && next < total);
  }
  useEffect(() => {
    function key(e: KeyboardEvent) {
      if (
        modal.current?.open ||
        (e.target as HTMLElement)?.closest(
          "input,textarea,select,[contenteditable=true]",
        )
      )
        return;
      if (e.key === "ArrowLeft" || e.key === "ArrowRight") {
        e.preventDefault();
        step(e.key === "ArrowRight" ? 1 : -1);
      }
      if (e.key === "Escape") reset();
    }
    addEventListener("keydown", key);
    const clock = auto ? setTimeout(() => step(1, true), 1300) : undefined;
    return () => {
      removeEventListener("keydown", key);
      clearTimeout(clock);
    };
  });
  function open(raw: string, fenOnly = false, black = false) {
    const game = parse(raw, book, fenOnly);
    history.replaceState(null, "", location.pathname + location.search);
    reset();
    setFlip(black);
    setGame(game);
    setPly(fenOnly ? 0 : game.turns.length);
    keyMode(false);
    setMode(fenOnly ? "review" : "summary");
  }
  function attempt(m: Move) {
    if (retry) {
      if (m.lan === current?.lines[0].pv[0]) {
        setRetry("");
        toast("You found the top move!");
        if (audio) sound(true);
      } else {
        setRetry("Try again. Find the top move.");
        return;
      }
    }
    run(false);
    branchTo([...branch, m]);
    focus("");
    setMode("review");
  }
  function tryLine(uci: string) {
    const m = play(new Chess(position), uci);
    if (!free) {
      branchTo([m]);
      run(false);
      focus("");
    } else attempt(m);
  }
  const intervention = mode === "summary" && !r.done && !r.slow && !r.error;
  const last = branch.at(-1) || g.turns[base - 1]?.move;
  const grade = !retry && !variation && current?.grade;
  return (
    <>
      <nav>
        <div className="navInner">
          <button
            className="logo"
            onClick={() => {
              reset();
              setMode("home");
              setGame(demo);
              setPly(31);
              setFlip(false);
              history.replaceState(null, "", location.pathname);
            }}
          >
            <img src="./logo.svg" alt="" />
            <span>
              Chess<em>Genius</em>
            </span>
          </button>
          <div className="navRight">
            <span className="engine">
              <i /> Stockfish 19
            </span>
            {!importing && (
              <button
                className="smallPrimary"
                onClick={() => {
                  reset();
                  setMode("import");
                }}
              >
                <Plus />
                New game
              </button>
            )}
            <button
              title={audio ? "Mute" : "Enable sounds"}
              onClick={() => {
                mute(!audio);
                if (!audio) sound();
              }}
            >
              {audio ? <Volume2 /> : <VolumeX />}
            </button>
            <button
              title="Board settings"
              onClick={() => {
                setSharing(false);
                modal.current?.showModal();
              }}
            >
              <Settings2 />
            </button>
          </div>
        </div>
      </nav>
      <main>
        <div className="left">
          <Player g={g} side={opposite(side)} ply={base} variation={branch} />
          <div className="stage">
            <div
              className={"bar " + (flip ? "flipped" : "")}
              title="White evaluation"
            >
              <div style={{ height: (retry ? 50 : progress) + "%" }} />
              <b className={cp >= 0 ? "positive" : ""}>
                {retry ? "?" : fmt(score, white).replace(/[+−]/, "")}
              </b>
            </div>
            <Board
              key={fen + retry}
              {...{ fen, flip, theme, last, move: attempt }}
              arrow={guide}
              grade={grade || undefined}
            />
          </div>
          <Player g={g} side={side} ply={base} variation={branch} />
          <div className="controls">
            <button title="Flip board" onClick={() => setFlip(!flip)}>
              <ArrowUpDown />
            </button>
            {!g.fenOnly && (
              <>
                <button
                  title="First position"
                  onClick={() => jump(0)}
                  disabled={!ply}
                >
                  <ChevronFirst />
                </button>
                <button
                  title="Previous move"
                  onClick={() => step(-1)}
                  disabled={!ply}
                >
                  <ChevronLeft />
                </button>
                <button
                  title={auto ? "Pause" : "Play moves"}
                  onClick={() => {
                    if (ply === total) setPly(0);
                    setMode("review");
                    reset();
                    run(!auto);
                  }}
                >
                  {auto ? <Pause /> : <Play />}
                </button>
                <button
                  title="Next move"
                  onClick={() => step(1)}
                  disabled={ply === total}
                >
                  <ChevronRight />
                </button>
                <button
                  title="Last position"
                  onClick={() => jump(total)}
                  disabled={ply === total}
                >
                  <ChevronLast />
                </button>
              </>
            )}
            <button
              title={arrows ? "Hide arrow" : "Show arrow"}
              onClick={() => toggle(!arrows)}
            >
              {arrows ? <Eye /> : <EyeOff />}
            </button>
          </div>
        </div>
        <aside key={mode}>
          {importing ? (
            <Importer
              open={open}
              demo={() => {
                reset();
                setGame(demo);
                setFlip(false);
                keyMode(false);
                setMode("summary");
                setPly(31);
                history.replaceState(null, "", location.pathname);
              }}
              back={mode === "import" ? () => setMode("review") : undefined}
            />
          ) : (
            <>
              <div className="toolbar">
                <button
                  disabled={g.fenOnly}
                  onClick={() => {
                    reset();
                    setMode("summary");
                  }}
                  className="link"
                >
                  {mode === "review" && !g.fenOnly ? (
                    <>
                      <ArrowLeft />
                      Report
                    </>
                  ) : g.fenOnly ? (
                    "Position"
                  ) : (
                    "Overview"
                  )}
                </button>
                <div>
                  <button
                    title="Share game"
                    onClick={() => {
                      setSharing(true);
                      modal.current?.showModal();
                    }}
                  >
                    <Share2 />
                  </button>
                  {!g.fenOnly && (
                    <button
                      title="Download annotated PGN"
                      disabled={!r.done}
                      onClick={() => download(g, r)}
                    >
                      <Download />
                    </button>
                  )}
                </div>
              </div>
              {(r.error || problem) && (
                <p role="alert">
                  {r.error || problem}{" "}
                  <button onClick={() => rerun((x) => x + 1)}>
                    Retry analysis
                  </button>
                </p>
              )}
              {!g.fenOnly && !r.done && !r.error && (
                <div
                  className={"panel progress " + (intervention ? "big" : "")}
                >
                  <header>
                    <LoaderCircle className="spin" />
                    <b>
                      {r.slow
                        ? "Provisional review"
                        : r.progress >= 70
                          ? "Scoring accuracy"
                          : r.progress >= 48
                            ? "Checking key moves"
                            : "Analyzing game"}
                    </b>
                    <strong>{r.progress}%</strong>
                  </header>
                  <progress value={r.progress} max={100} />
                  {intervention && (
                    <>
                      <p>Stockfish is checking {total} moves on this device.</p>
                      <button
                        className="secondary wide"
                        onClick={() => jump(1)}
                      >
                        Explore while you wait
                      </button>
                    </>
                  )}
                </div>
              )}
              {!intervention &&
                (mode === "summary" ? (
                  <Summary {...{ g, r, jump }} />
                ) : (
                  <section className="panel review">
                    <div className="eyebrow">
                      {variation
                        ? "Variation"
                        : retry
                          ? "Try again"
                          : g.fenOnly
                            ? "Analysis board"
                            : g.opening || "Standard chess"}
                    </div>
                    {retry ? (
                      <>
                        <h2>{retry}</h2>
                        <p>{fen.includes(" w ") ? "White" : "Black"} to move</p>
                        <button className="secondary" onClick={reset}>
                          Reveal answer
                        </button>
                      </>
                    ) : (
                      <>
                        {free ? (
                          <header>
                            <h2>
                              {gameOver
                                ? "Game over"
                                : fen.includes(" w ")
                                  ? "White to move"
                                  : "Black to move"}
                            </h2>
                            {variation && (
                              <button
                                title="Undo move"
                                onClick={() => branchTo(branch.slice(0, -1))}
                              >
                                <Undo2 />
                              </button>
                            )}
                          </header>
                        ) : (
                          <header className="decision">
                            <h2>
                              {turn.no}
                              {turn.move.color === "w" ? "." : "…"}{" "}
                              {turn.move.san}
                            </h2>
                            {current && (
                              <strong>
                                <Badge grade={current.grade} />
                                {current.grade}
                              </strong>
                            )}
                            {current && current.loss > 0.02 && (
                              <button
                                className="link"
                                onClick={() => {
                                  run(false);
                                  setRetry("Find the best move");
                                }}
                              >
                                <RotateCcw /> Retry
                              </button>
                            )}
                          </header>
                        )}
                        {variation && (
                          <>
                            <p>{branch.map((m) => m.san).join(" ")}</p>
                            <button className="link" onClick={reset}>
                              <ArrowLeft />
                              Return to {g.fenOnly ? "position" : "game"}
                            </button>
                          </>
                        )}
                        {!g.fenOnly && !variation && (
                          <Graph {...{ g, r, ply, jump }} />
                        )}
                        {(!free || !gameOver) && !problem && (
                          <Alternatives
                            fen={position}
                            lines={lines}
                            tryMove={tryLine}
                            hover={focus}
                          />
                        )}
                        {!g.fenOnly && !variation && (
                          <>
                            <div className="switch">
                              {["All moves", "Key moments"].map((s, i) => (
                                <button
                                  key={s}
                                  aria-pressed={keys === !!i}
                                  onClick={() => keyMode(!!i)}
                                >
                                  {s}
                                </button>
                              ))}
                            </div>
                            <MoveList {...{ g, r, ply, jump, keys }} />
                          </>
                        )}
                      </>
                    )}
                  </section>
                ))}
            </>
          )}
        </aside>
      </main>
      <footer>
        <span>Independent of Chess.com and Lichess.</span>
        <a href="https://github.com/MalharBhide/ChessGenius">
          Source & licenses
        </a>
        <a href="./engine/COPYING.txt">GPLv3</a>
      </footer>
      <dialog ref={modal}>
        <header>
          <h2>{sharing ? "Share analysis" : "Board settings"}</h2>
          <button title="Close" onClick={() => modal.current?.close()}>
            <X />
          </button>
        </header>
        {sharing ? (
          <>
            <p>
              This link includes player names and moves. Anyone with the link
              can read them and rerun the review.
            </p>
            <input
              readOnly
              aria-label="Game link"
              value={share(g)}
              onFocus={(e) => e.target.select()}
            />
            <button
              className="primary wide"
              onClick={async () => {
                try {
                  await navigator.clipboard.writeText(share(g));
                  modal.current?.close();
                  toast("Link copied");
                } catch {
                  modal.current?.querySelector("input")?.focus();
                }
              }}
            >
              Copy link
            </button>
          </>
        ) : (
          <>
            <p>Board colors</p>
            <div className="themes">
              {Object.entries(themes).map(([k, v]) => (
                <button
                  aria-pressed={theme === k}
                  key={k}
                  onClick={() => style(k as keyof typeof themes)}
                >
                  <span
                    style={{
                      background:
                        "linear-gradient(135deg," +
                        v[0] +
                        " 50%," +
                        v[1] +
                        " 50%)",
                    }}
                  />
                  {k}
                  {theme === k && <Check />}
                </button>
              ))}
            </div>
            <p>Stockfish 19 Lite · Automatic depth</p>
            <a href="https://github.com/nmrugg/stockfish.js/tree/v19.0.2">
              Stockfish source and build files
            </a>
          </>
        )}
      </dialog>
      {notice && (
        <div role="status" className="toast">
          {notice}
        </div>
      )}
    </>
  );
}
createRoot(document.getElementById("root")!).render(<App />);
