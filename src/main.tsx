import { useState, useEffect, useRef, useLayoutEffect } from "react";
import { createRoot } from "react-dom/client";
import { Chess, DEFAULT_POSITION, type Move } from "chess.js";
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
  Redo2,
  House,
  Sun,
  Moon,
  GitBranch,
  ChartNoAxesCombined,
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
import { useAnalysis, useAttempt } from "./useAnalysis.ts";
import { type Variation, type Retry, type PracticeSide } from "./practice.ts";
import { PracticePanel } from "./PracticePanel.tsx";
import { empty, review } from "./review.ts";
import { important, passesRetry } from "./scoring.ts";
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
const start = parse(DEFAULT_POSITION, book, true);
type Bookmark = {
  panel: number;
  list: number;
  window: number;
  ply: number;
  flip: boolean;
  keys: boolean;
};
function preference(key: string) {
  try {
    return localStorage.getItem("cg." + key) || "";
  } catch {
    return "";
  }
}
function save(key: string, value: string) {
  try {
    localStorage.setItem("cg." + key, value);
  } catch {}
}
function setAppearance(value: string) {
  document.documentElement.dataset.mode = value;
  document
    .querySelector('meta[name="theme-color"]')
    ?.setAttribute("content", value === "light" ? "#ffffff" : "#171822");
}
setAppearance(preference("mode") === "light" ? "light" : "dark");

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
  const [g, setGame] = useState<Game>(initial || start),
    [r, report] = useState(empty),
    [seed, rerun] = useState(0);
  const [mode, setMode] = useState<Mode>(
    initial ? (initial.fenOnly ? "review" : "summary") : "home",
  );
  const [ply, setPly] = useState(initial?.turns.length || 0),
    [flip, setFlip] = useState(false),
    [theme, style] = useState<keyof typeof themes>(() => {
      const name = preference("board");
      return Object.hasOwn(themes, name)
        ? (name as keyof typeof themes)
        : "Forest";
    }),
    [light, setLight] = useState(
      document.documentElement.dataset.mode === "light",
    );
  const [keys, keyMode] = useState(false),
    [auto, run] = useState(false),
    [audio, mute] = useState(false),
    [arrows, toggle] = useState(true);
  const [retry, setRetry] = useState<Retry>(),
    [variation, branchTo] = useState<Variation>(),
    [paths, setPaths] = useState<Variation[]>([]),
    [hover, focus] = useState("");
  const [practiceSide, chooseSide] = useState<PracticeSide>("both"),
    [notice, toast] = useState(
      initial === null ? "Invalid shared game. Open a PGN instead." : "",
    );
  const modal = useRef<HTMLDialogElement>(null),
    [sharing, setSharing] = useState(false);
  const previousMode = useRef<Mode>("review");
  const panel = useRef<HTMLElement>(null);
  const bookmark = useRef<Bookmark | undefined>(undefined);
  const restoring = useRef(false);
  const [started, markStarted] = useState(false);
  function remember() {
    if (mode !== "review" || variation || retry) return;
    bookmark.current = {
      ply,
      flip,
      keys,
      panel: panel.current?.scrollTop || 0,
      list: panel.current?.querySelector(".moveList")?.scrollTop || 0,
      window: window.scrollY,
    };
  }
  function leave() {
    const saved = bookmark.current;
    restoring.current = !!saved;
    setPly(saved?.ply ?? retry?.queue[0] ?? variation?.base ?? ply);
    if (saved) {
      setFlip(saved.flip);
      keyMode(saved.keys);
    }
    reset();
    setMode("review");
    markStarted(true);
  }
  useLayoutEffect(() => {
    if (!restoring.current || mode !== "review" || variation || retry) return;
    restoring.current = false;
    const pos = bookmark.current;
    if (!pos) return;
    // MoveList first centers the selected row on mount, then this restores
    // the actual offset, including any manual scrolling.
    const frame = requestAnimationFrame(() => {
      const list = panel.current?.querySelector<HTMLElement>(".moveList");
      if (list) list.scrollTop = pos.list;
      if (panel.current) panel.current.scrollTop = pos.panel;
      window.scrollTo(0, pos.window);
    });
    return () => cancelAnimationFrame(frame);
  }, [mode, variation, retry, ply]);
  function beginRetry(queue: number[], drill = false) {
    if (!queue.length) return;
    remember();
    run(false);
    focus("");
    setMode("review");
    setRetry({ queue, drill, index: 0, skipped: 0 });
  }
  const importing = mode === "home" || mode === "import";
  const idx = retry ? retry.queue[retry.index] : ply - 1,
    total = g.turns.length;
  const turn = g.turns[idx],
    current = r.findings[idx];
  const intervention = mode === "summary" && !r.done && !r.slow && !r.error;
  const base = retry ? idx : (variation?.base ?? ply);
  const branch = variation?.path.slice(0, variation.cursor) || [];
  const attemptResult = useAttempt(
    g,
    book,
    idx,
    current,
    retry?.move,
    r.findings[idx - 1]?.loss,
  );
  const passed = passesRetry(attemptResult?.grade);
  const retryFlip =
    retry?.flipped ?? (retry?.drill ? turn.move.color === "b" : flip);
  // Preview the best move from the exercise position without changing the attempt.
  const answer =
    retry?.reveal && current?.lines[0]
      ? play(new Chess(turn.move.before), current.lines[0].pv[0])
      : undefined;
  const shownAttempt = answer ? undefined : retry?.move;
  const fen = shownAttempt?.after || branch.at(-1)?.after || g.frames[base];
  const prefix = g.history
    .slice(0, base)
    .concat(branch.map((m) => m.lan))
    .join(" ");
  const side = retryFlip ? "b" : "w";
  const free =
    mode === "review" && !retry && (!!variation || g.fenOnly || ply === 0);
  const gameOver = new Chess(fen).isGameOver();
  const analysis = useAnalysis(
    g,
    book,
    variation,
    free,
    fen,
    prefix,
    gameOver,
    r.findings[base - 1]?.loss ?? 0,
  );
  const live = analysis.lines,
    problem = free ? analysis.error : "";
  const latest = branch.at(-1);
  const liveGrade = latest ? analysis.cache.get(latest)?.grade : undefined;
  const lines = free ? live : current?.lines || [];
  useEffect(() => {
    if (audio && attemptResult && !attemptResult.error) sound(passed);
  }, [attemptResult]);

  const position = free ? fen : turn?.move.before || fen;
  const guide =
    arrows && mode === "review" && !retry && !gameOver
      ? hover || lines[0]?.pv[0]
      : undefined;
  const terminal =
    free && gameOver && latest ? analysis.cache.get(latest) : undefined;
  const score = free ? (terminal?.actual ?? live[0]) : current?.actual;
  const white = free
    ? terminal
      ? terminal.side === "w"
      : fen.includes(" w ")
    : turn?.move.color === "w";
  const cp = (score?.cp || 0) * (white ? 1 : -1);
  const progress = Math.min(100, Math.max(0, 50 + 50 * Math.tanh(cp / 420)));
  useEffect(() => {
    report(empty());
    if (!g.fenOnly) return review(g, report);
  }, [g, seed]);
  useEffect(() => {
    if (notice) {
      const id = setTimeout(() => toast(""), 3500);
      return () => clearTimeout(id);
    }
  }, [notice]);
  function reset() {
    setRetry(undefined);
    branchTo(undefined);
    focus("");
    run(false);
  }
  function jump(n: number) {
    reset();
    markStarted(true);
    setMode("review");
    setPly(n);
    if (audio) sound(r.findings[n - 1]?.grade === "Genius");
  }
  function seek(cursor: number) {
    if (!variation) return;
    branchTo({
      ...variation,
      cursor: Math.max(0, Math.min(variation.path.length, cursor)),
    });
  }
  function step(dir: number, again = false) {
    if (variation) return seek(variation.cursor + dir);
    if (retry || g.fenOnly || intervention || importing) return;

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
        importing ||
        intervention ||
        modal.current?.open ||
        (e.target as HTMLElement)?.closest(
          "input,textarea,select,[contenteditable=true]",
        )
      )
        return;
      if (!retry && (e.key === "ArrowLeft" || e.key === "ArrowRight")) {
        e.preventDefault();
        step(e.key === "ArrowRight" ? 1 : -1);
      }
      if (e.key === "Escape") {
        if (variation || retry) leave();
        else reset();
      }
    }
    addEventListener("keydown", key);
    const clock = auto ? setTimeout(() => step(1, true), 1300) : undefined;
    return () => {
      removeEventListener("keydown", key);
      clearTimeout(clock);
    };
  });
  function loadGame(game: Game, black = false, home = false) {
    bookmark.current = undefined;
    restoring.current = false;
    markStarted(false);
    chooseSide("both");
    history.replaceState(null, "", location.pathname + location.search);
    reset();
    setPaths([]);
    setFlip(black);
    report(empty());
    setGame(game);
    setPly(game.turns.length);
    keyMode(false);
    setMode(home ? "home" : game.fenOnly ? "review" : "summary");
    window.scrollTo(0, 0);
  }
  function home() {
    loadGame(start, false, true);
  }
  function open(
    raw: string,
    fenOnly = false,
    black = false,
    speed = "",
    platform = "",
  ) {
    loadGame(parse(raw, book, fenOnly, speed, platform), black);
    if (speed && platform) chooseSide(black ? "b" : "w");
  }
  function startLine(origin: number, path: Move[]) {
    remember();
    const next = { base: origin, path, cursor: path.length };
    branchTo(next);
    const sameStart = (v: Variation) =>
      v.base === origin &&
      v.path.slice(0, path.length).every((m, i) => m.lan === path[i].lan);
    setPaths((old) =>
      old.some((v) => sameStart(v) && v.path.length >= path.length)
        ? old
        : [...old.filter((v) => !sameStart(v)), next],
    );
    run(false);
    focus("");
    setMode("review");
  }
  function attempt(m: Move) {
    if (intervention) return;
    if (retry) {
      if (!current || retry.move) return;
      if (retry.finished) return;
      setRetry({ ...retry, move: m, reveal: false });
      return;
    }
    if (!variation && g.history[ply] === m.lan) return jump(ply + 1);
    startLine(base, [...branch, m]);
  }
  function tryLine(uci: string) {
    const m = play(new Chess(position), uci);
    if (free) attempt(m);
    else startLine(idx, [m]);
  }
  const last = shownAttempt || branch.at(-1) || g.turns[base - 1]?.move;
  const grade = retry
    ? passed && !answer
      ? attemptResult?.grade
      : undefined
    : variation
      ? liveGrade
      : current?.grade;
  const alternatives = paths.filter(
    (v) =>
      v.base === base &&
      v.path.length > branch.length &&
      branch.every((m, i) => v.path[i].lan === m.lan),
  );
  return (
    <>
      <nav>
        <div className="navInner">
          <button className="logo" aria-label="ChessGenius home" onClick={home}>
            <img src="./logo.svg" alt="" />
            <span>
              Chess<em>Genius</em>
            </span>
          </button>
          <div className="navRight">
            <span className="engine">
              <i /> Stockfish 19
            </span>
            {mode !== "home" && (
              <button onClick={home} title="Home">
                <House />
                <span className="homeText">Home</span>
              </button>
            )}
            <button
              title={light ? "Dark mode" : "Light mode"}
              onClick={() => {
                const value = light ? "dark" : "light";
                setAppearance(value);
                save("mode", value);
                setLight(!light);
              }}
            >
              {light ? <Moon /> : <Sun />}
            </button>
            {!importing && (
              <button
                className="smallPrimary"
                onClick={() => {
                  reset();
                  previousMode.current = mode;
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
      {mode === "home" && (
        <div className="intro">
          <h1>
            Find your <em>best moves.</em>
          </h1>
          <p>
            Review Chess.com and Lichess games with Stockfish 19. Compare three
            lines and replay the moments that changed the game.
          </p>
        </div>
      )}
      <main className={importing ? "landing" : ""}>
        {importing ? (
          <div className="left">
            <div className="stage">
              <Board
                fen={DEFAULT_POSITION}
                flip={false}
                theme={theme}
                move={(m) => {
                  loadGame(start);
                  startLine(0, [m]);
                }}
              />
            </div>
            <button className="link launch" onClick={() => loadGame(start)}>
              <GitBranch /> Open analysis board <ArrowRight />
            </button>
          </div>
        ) : (
          <div className="left">
            <Player
              g={g}
              side={opposite(side)}
              ply={base}
              variation={shownAttempt ? [shownAttempt] : branch}
            />
            <div className="stage">
              <div
                className={"bar " + (retryFlip ? "flipped" : "")}
                title="White evaluation"
              >
                <div style={{ height: (retry ? 50 : progress) + "%" }} />
                <b className={cp >= 0 ? "positive" : ""}>
                  {retry ? "?" : fmt(score, white).replace(/[+−]/, "")}
                </b>
              </div>
              <Board
                key={fen + String(!!retry)}
                wrong={!answer && !!attemptResult?.grade && !passed}
                locked={intervention || !!retry?.move || retry?.finished}
                {...{ fen, flip: retryFlip, theme, last, move: attempt }}
                arrow={answer?.lan ?? guide}
                grade={grade}
              />
            </div>
            <Player
              g={g}
              side={side}
              ply={base}
              variation={shownAttempt ? [shownAttempt] : branch}
            />
            <div className="controls">
              <button
                title="Flip board"
                onClick={() =>
                  retry
                    ? setRetry({ ...retry, flipped: !retryFlip })
                    : setFlip(!flip)
                }
              >
                <ArrowUpDown />
              </button>
              {variation && (
                <>
                  <button
                    title="Undo move"
                    disabled={!variation.cursor}
                    onClick={() => seek(variation.cursor - 1)}
                  >
                    <Undo2 />
                  </button>
                  <button
                    title="Redo move"
                    disabled={variation.cursor === variation.path.length}
                    onClick={() => seek(variation.cursor + 1)}
                  >
                    <Redo2 />
                  </button>
                </>
              )}
              {!retry && !variation && !intervention && !g.fenOnly && (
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
                      markStarted(true);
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
              {!retry && !intervention && (
                <button
                  title={arrows ? "Hide arrow" : "Show arrow"}
                  onClick={() => toggle(!arrows)}
                >
                  {arrows ? <Eye /> : <EyeOff />}
                </button>
              )}
            </div>
          </div>
        )}
        <aside ref={panel} key={mode}>
          {importing ? (
            <Importer
              open={open}
              demo={() => open(opera)}
              back={
                mode === "import"
                  ? () => setMode(previousMode.current)
                  : undefined
              }
            />
          ) : (
            <>
              <div className="toolbar">
                {mode === "review" && !g.fenOnly ? (
                  <button
                    className="link"
                    onClick={() => {
                      remember();
                      reset();
                      setMode("summary");
                    }}
                  >
                    <ArrowLeft />
                    Report
                  </button>
                ) : (
                  <span>{g.fenOnly ? "Position" : "Overview"}</span>
                )}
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
                  <button
                    onClick={() =>
                      problem ? analysis.retry() : rerun((x) => x + 1)
                    }
                  >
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
                    <p>Stockfish is checking {total} moves on this device.</p>
                  )}
                </div>
              )}
              {!intervention &&
                (mode === "summary" ? (
                  <Summary
                    {...{ g, r, jump }}
                    side={practiceSide}
                    choose={chooseSide}
                    practice={(q) => beginRetry(q, true)}
                    resume={started && bookmark.current ? leave : undefined}
                  />
                ) : (
                  <section className="panel review">
                    <div className="eyebrow">
                      {variation
                        ? "Variation"
                        : retry
                          ? retry.drill
                            ? "Retry your mistakes"
                            : "Retry"
                          : g.fenOnly
                            ? "Analysis board"
                            : [
                                g.headers.GameSpeed,
                                g.opening || "Standard chess",
                              ]
                                .filter(Boolean)
                                .join(" · ")}
                    </div>
                    {retry ? (
                      <PracticePanel
                        retry={retry}
                        turn={turn}
                        answer={answer}
                        result={attemptResult}
                        update={setRetry}
                        leave={leave}
                      />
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
                            {current &&
                              turn.legal > 1 &&
                              (current.loss > 0.02 ||
                                current.grade === "Fumble" ||
                                current.grade === "Deadly") && (
                                <button
                                  className="link"
                                  onClick={() => beginRetry([idx])}
                                >
                                  <RotateCcw /> Retry
                                </button>
                              )}
                          </header>
                        )}
                        {variation && (
                          <>
                            {latest && (
                              <header
                                className="decision liveGrade"
                                aria-live="polite"
                              >
                                <b>{latest.san}</b>
                                {liveGrade ? (
                                  <strong>
                                    <Badge grade={liveGrade} />
                                    {liveGrade}
                                  </strong>
                                ) : (
                                  !problem && (
                                    <small>
                                      <LoaderCircle className="spin" />
                                      Evaluating…
                                    </small>
                                  )
                                )}
                              </header>
                            )}
                            <div className="path">
                              <button
                                onClick={() => seek(0)}
                                aria-current={!variation.cursor}
                              >
                                Start
                              </button>
                              {variation.path.map((m, i) => (
                                <button
                                  key={i}
                                  aria-current={variation.cursor === i + 1}
                                  onClick={() => seek(i + 1)}
                                >
                                  {m.before.split(" ")[5]}
                                  {m.color === "w" ? "." : "…"} {m.san}
                                  {analysis.cache.get(m) && (
                                    <Badge
                                      grade={analysis.cache.get(m)!.grade}
                                    />
                                  )}
                                </button>
                              ))}
                            </div>
                            <button className="link" onClick={leave}>
                              <ArrowLeft />
                              Return to {g.fenOnly ? "position" : "game"}
                            </button>
                          </>
                        )}
                        {!variation && !gameOver && !g.fenOnly && (
                          <button
                            className="link"
                            onClick={() => startLine(ply, [])}
                          >
                            <GitBranch />
                            Explore from here
                          </button>
                        )}
                        {alternatives.length > 0 && (
                          <div className="path">
                            <small>Variations</small>
                            {alternatives.map((v, i) => (
                              <button
                                key={i}
                                onClick={() => {
                                  remember();
                                  run(false);
                                  branchTo({ ...v, cursor: branch.length + 1 });
                                }}
                              >
                                {v.path
                                  .slice(branch.length)
                                  .map((m) => m.san)
                                  .join(" ")}
                              </button>
                            ))}
                          </div>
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
      {mode === "home" && (
        <section className="features" aria-label="Review features">
          <article>
            <ChartNoAxesCombined />
            <h2>See where it turned</h2>
            <p>
              Jump to a swing on the graph and compare accuracy across the
              opening, middlegame and endgame.
            </p>
          </article>
          <article>
            <Badge grade="Genius" />
            <h2>Spot a sacrifice</h2>
            <p>
              Genius marks a sound sacrifice. Spectacular highlights a critical
              move that saves or wins the position.
            </p>
          </article>
          <article>
            <RotateCcw />
            <h2>Play it again</h2>
            <p>
              Retry mistakes, check the best move, then explore another line.
              Your original game stays intact.
            </p>
          </article>
        </section>
      )}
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
                  onClick={() => {
                    style(k as keyof typeof themes);
                    save("board", k);
                  }}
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
