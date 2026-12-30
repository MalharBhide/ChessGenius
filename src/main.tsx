import { guides, intro } from "./seo.ts";
import { usePages } from "./pages.ts";
import { SettingsPage } from "./Settings.tsx";
import { useRecordAnalysis } from "./analyzed.ts";
import { useNavigation } from "./useNavigation.ts";
import { useState, useEffect, useRef, useLayoutEffect, useMemo } from "react";
import { createRoot } from "react-dom/client";
import { Chess, DEFAULT_POSITION, type Move } from "chess.js";
import {
  Settings,
  Trophy,
  Share2,
  Download,
  Plus,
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
  GitBranch,
  ChartNoAxesCombined,
  RotateCcw,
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
import { useAchievements } from "./Achievements.tsx";
import { opera, openingIndex, parse, play, type Game } from "./game.ts";
import { opposite } from "./game.ts";
import { useAnalysis, useAttempt } from "./useAnalysis.ts";
import {
  categories,
  type Variation,
  type Retry,
  type PracticeSide,
} from "./practice.ts";
import { addLine, prefixOf } from "./branches.ts";
import { Branches } from "./Branches.tsx";
import { replay } from "./practice.ts";
import { PracticePanel } from "./PracticePanel.tsx";
import { useReview } from "./useReview.ts";
import { drawState } from "./game.ts";
import { important, passesRetry } from "./scoring.ts";
import { useSession } from "./useSession.ts";
import {
  type Session,
  restoreSession,
  encodePosition,
  readPosition,
} from "./position.ts";
import { download } from "./export.ts";
import { Importer } from "./Importer.tsx";
import { Board, Player, themes } from "./Board.tsx";
import { Badge } from "./Badge.tsx";
import { Alternatives, fmt, Graph, MoveList, Summary } from "./report.tsx";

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

function shared(): Session | null | undefined {
  try {
    if (location.hash) {
      const link = readPosition(location.hash, book);
      history.replaceState(null, "", location.pathname + location.search);
      return {
        ...link,
        paths: link.variation ? [link.variation] : [],
        keys: false,
        flip: false,
        side: "both",
      };
    }
    if (
      (
        performance.getEntriesByType(
          "navigation",
        )[0] as PerformanceNavigationTiming
      )?.type === "reload"
    )
      return restoreSession(book);
  } catch {
    return null;
  }
  return undefined;
}

type Mode = "home" | "import" | "summary" | "review";
let ctx: AudioContext | undefined;
function sound(volume: number, genius = false) {
  if (!volume) return;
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
      v.gain.setValueAtTime((0.07 * volume) / 100, t);
      v.gain.exponentialRampToValueAtTime(0.0001, t + (genius ? 0.42 : 0.1));
      o.start(t);
      o.stop(t + 0.5);
    });
  } catch {}
}
function App({ initial }: { initial: Session | null | undefined }) {
  const [g, setGame] = useState<Game>(initial?.game || start),
    { r, resetReport, restart, cancel } = useReview(g);
  const [mode, setMode] = useState<Mode>(
    initial ? (initial.summary ? "summary" : "review") : "home",
  );
  const [ply, setPly] = useState(initial?.ply ?? 0),
    [flip, setFlip] = useState(initial?.flip ?? false),
    [theme, style] = useState<keyof typeof themes>(() => {
      const name = preference("board");
      return Object.hasOwn(themes, name)
        ? (name as keyof typeof themes)
        : "Forest";
    }),
    [light, setLight] = useState(
      document.documentElement.dataset.mode === "light",
    );
  const [keys, keyMode] = useState(initial?.keys ?? false),
    [auto, run] = useState(false),
    [audio, mute] = useState(() => preference("audio") !== "off"),
    [volume, setVolume] = useState(() => {
      const saved = preference("volume");
      return /^(100|[0-9]{1,2})$/.test(saved) ? +saved : 100;
    }),
    [arrows, toggle] = useState(true);
  const { page, go } = usePages(() => run(false));
  const [retry, setRetry] = useState<Retry>(),
    [variation, branchTo] = useState<Variation | undefined>(initial?.variation),
    [paths, setPaths] = useState<Variation[]>(initial?.paths ?? []),
    [hover, focus] = useState("");
  const [selected, selectCategories] = useState(categories);
  const [practiceSide, chooseSide] = useState<PracticeSide>(
      initial?.side ?? "both",
    ),
    [notice, toast] = useState(
      initial === null ? "Invalid shared game. Open a PGN instead." : "",
    );
  const modal = useRef<HTMLDialogElement>(null);
  const [link, setLink] = useState("");
  useLayoutEffect(() => {
    if (page) modal.current?.close();
  }, [page]);
  const panel = useRef<HTMLElement>(null);
  const previousMode = useRef<Mode>("review");
  const importScroll = useRef<
    { top: number; list: number; window: number } | undefined
  >(undefined);
  useLayoutEffect(() => {
    if (mode === "import" || !importScroll.current) return;
    const saved = importScroll.current;
    importScroll.current = undefined;
    const list = panel.current?.querySelector(".moveList");
    if (list) list.scrollTop = saved.list;
    if (panel.current) panel.current.scrollTop = saved.top;
    window.scrollTo(0, saved.window);
  }, [mode]);
  const bookmark = useRef<Bookmark | undefined>(
    initial?.variation
      ? {
          panel: 0,
          list: 0,
          window: 0,
          ply: initial.ply,
          keys: initial.keys,
          flip: initial.flip,
        }
      : undefined,
  );
  const restoring = useRef(false);
  const [started, markStarted] = useState(!!initial && !initial.summary);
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
    setRetry({ queue, drill, index: 0 });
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
  // Retain the graded attempt while exploring a temporary line based on it.
  const exercise = variation ? undefined : retry;
  const shownAttempt = answer ? undefined : exercise?.move;
  const canContinue = !!(shownAttempt && attemptResult?.grade);
  const fen = shownAttempt?.after || branch.at(-1)?.after || g.frames[base];
  const prefix = g.history
    .slice(0, base)
    .concat(branch.map((m) => m.lan))
    .join(" ");
  const side = retryFlip ? "b" : "w";
  const free =
    mode === "review" && !exercise && (!!variation || g.analysis || ply === 0);
  const board = new Chess(fen);
  const { draw, claimable, repeated } = drawState(board, [
    ...g.frames.slice(0, base + 1),
    ...branch.map((m) => m.after),
    ...(shownAttempt ? [shownAttempt.after] : []),
  ]);
  const gameOver = draw || board.isCheckmate();
  const shareLink = () =>
    location.href.split("#")[0] +
    encodePosition(
      g,
      mode === "summary" ? undefined : retry ? idx : ply,
      variation,
    );

  // For unfinished PGNs, evaluate the selected recorded move at its own
  // starting position, without creating a duplicate variation.
  const activeLine = useMemo(() => {
    if (variation || !g.analysis || !ply) return variation;
    return { base: ply - 1, path: [g.turns[ply - 1].move], cursor: 1 };
  }, [variation, g, ply]);
  const analysis = useAnalysis(
    g,
    book,
    activeLine,
    free,
    fen,
    prefix,
    gameOver,
    r.findings[base - 1]?.loss ?? 0,
    r.findings[base],
  );
  const live = analysis.lines,
    problem = free ? analysis.error : "";
  const latest = activeLine && activeLine.path[activeLine.cursor - 1];
  function lineGrade(move: Move) {
    return move === retry?.move
      ? attemptResult?.grade
      : analysis.cache.get(move)?.grade;
  }
  const liveGrade = latest ? lineGrade(latest) : undefined;
  const lines = free ? live : current?.lines || [];
  useEffect(() => {
    if (audio && attemptResult && !attemptResult.error) sound(volume, passed);
  }, [attemptResult]);

  const position = free ? fen : turn?.move.before || fen;
  const guide =
    arrows && mode === "review" && !exercise && !gameOver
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
    if (audio) sound(volume, r.findings[n - 1]?.grade === "Genius");
  }
  function seek(cursor: number) {
    if (!variation) return;
    branchTo({
      ...variation,
      cursor: Math.max(retry ? 1 : 0, Math.min(variation.path.length, cursor)),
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
  function flipBoard() {
    if (retry) setRetry({ ...retry, flipped: !retryFlip });
    else setFlip(!flip);
  }
  const canRetry =
    !!current &&
    !!turn &&
    turn.legal > 1 &&
    (current.loss > 0.02 ||
      current.grade === "Fumble" ||
      current.grade === "Deadly");
  useNavigation({
    disabled: !!page || importing || intervention,
    flip: flipBoard,
    retry: () => {
      if (variation) return;
      if (retry?.move && attemptResult && (retry.drill || !passed))
        setRetry(replay(retry, passed));
      else if (!retry && !variation && mode === "review" && canRetry)
        beginRetry([idx]);
    },
    move: exercise ? undefined : step,
    undo: variation ? (delta) => seek(variation.cursor + delta) : undefined,
    back:
      retry && variation
        ? returnToExercise
        : variation || retry
          ? leave
          : reset,
    auto,
  });
  const [source, setSource] = useState(initial?.pendingImport);
  useRecordAnalysis(g, r, source);
  const awards = useAchievements(
    g,
    r,
    source,
    !page && mode === "summary",
    page === "Achievements",
    () => {
      if (started && bookmark.current) leave();
      else jump(1);
    },
  );
  function loadGame(game: Game, black = false, home = false) {
    importScroll.current = undefined;
    setSource(undefined);
    bookmark.current = undefined;
    restoring.current = false;
    markStarted(false);
    chooseSide("both");
    selectCategories(categories);
    reset();
    setDeleted(undefined);
    setPaths([]);
    setFlip(black);
    resetReport();
    setGame(game);
    setPly(game.turns.length);
    keyMode(false);
    setMode(home ? "home" : game.analysis ? "review" : "summary");
    window.scrollTo(0, 0);
  }
  function home() {
    go();
    loadGame(start, false, true);
  }
  function open(
    raw: string,
    fenOnly = false,
    black = false,
    speed = "",
    platform = "",
    gameId = "",
  ) {
    loadGame(parse(raw, book, fenOnly, speed, platform), black);
    if (!fenOnly) setSource(gameId);
    if (speed && platform) chooseSide(black ? "b" : "w");
  }
  function startLine(origin: number, path: Move[]) {
    remember();
    const next = { base: origin, path, cursor: path.length };
    branchTo(next);
    if (!retry || importing) setPaths((old) => addLine(old, next));
    run(false);
    focus("");
    setMode("review");
  }
  function returnToExercise() {
    focus("");
    branchTo(undefined);
  }
  function attempt(m: Move) {
    if (intervention || gameOver) return;
    if (exercise) {
      if (canContinue && shownAttempt) return startLine(idx, [shownAttempt, m]);
      if (!current || exercise.move) return;

      setRetry({ ...exercise, move: m, reveal: false });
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
  const grade = exercise
    ? passed && !answer
      ? attemptResult?.grade
      : undefined
    : activeLine
      ? liveGrade
      : current?.grade;
  const [deleted, setDeleted] = useState<Variation>();
  function selectLine(v: Variation) {
    remember();
    focus("");
    run(false);
    branchTo(v);
  }
  function removeLine(v: Variation) {
    setDeleted(v);
    setPaths((list) => list.filter((other) => other !== v));
    if (variation && prefixOf(variation, v)) leave();
  }
  const tree = { paths, active: variation, selectLine, removeLine };
  const session = useSession(
    mode === "home"
      ? undefined
      : {
          game: g,
          pendingImport: awards.pendingImport,
          summary:
            mode === "summary" ||
            (mode === "import" && previousMode.current === "summary"),
          ply: retry ? idx : ply,
          variation: retry ? undefined : variation,
          paths,
          flip: retryFlip,
          keys,
          side: practiceSide,
        },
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
            {mode !== "home" && !page && (
              <button onClick={home} title="Home">
                <House />
                <span className="homeText">Home</span>
              </button>
            )}
            <button
              title="Achievements"
              aria-label="Achievements"
              aria-current={page === "Achievements" ? "page" : undefined}
              onClick={() => go("Achievements")}
            >
              <Trophy />
              <span className="achievementsText">Achievements</span>
            </button>
            <button
              title="Settings"
              aria-label="Settings"
              aria-current={page === "Settings" ? "page" : undefined}
              onClick={() => go("Settings")}
            >
              <Settings />
              <span className="settingsText">Settings</span>
            </button>
            {!page && !importing && (
              <button
                className="smallPrimary"
                onClick={() => {
                  run(false);
                  focus("");
                  importScroll.current = {
                    top: panel.current?.scrollTop || 0,
                    list:
                      panel.current?.querySelector(".moveList")?.scrollTop || 0,
                    window: window.scrollY,
                  };
                  previousMode.current = mode;
                  setMode("import");
                }}
              >
                <Plus />
                New game
              </button>
            )}
          </div>
        </div>
      </nav>
      {page && (
        <div className="pageNav">
          <button className="link" onClick={() => go()}>
            <ArrowLeft />{" "}
            {mode === "home"
              ? "Back to home"
              : mode === "summary"
                ? "Back to report"
                : mode === "import"
                  ? "Back to import"
                  : retry
                    ? "Back to practice"
                    : g.analysis
                      ? "Back to analysis"
                      : "Back to review"}
          </button>
        </div>
      )}
      {page === "Settings" && (
        <SettingsPage
          {...{ light, audio, volume, theme }}
          setLight={(next) => {
            const value = next ? "light" : "dark";
            setAppearance(value);
            save("mode", value);
            setLight(next);
          }}
          setAudio={(enabled) => {
            mute(enabled);
            save("audio", enabled ? "on" : "off");
            if (enabled) sound(volume);
          }}
          setVolume={(next) => {
            setVolume(next);
            save("volume", String(next));
          }}
          setTheme={(name) => {
            style(name);
            save("board", name);
          }}
        />
      )}
      {awards.dialogs}
      {awards.warning && (
        <p role="alert" className="awardWarning">
          {awards.warning}
        </p>
      )}
      <div hidden={!!page}>
        {session.update && (
          <button
            className="link wide"
            onClick={() => {
              if (session.save()) location.reload();
              else
                toast(
                  "Unable to save this session. Update after finishing your review.",
                );
            }}
          >
            Update available · Reload
          </button>
        )}
        {mode === "home" && (
          <div className="intro">
            <h1>
              Free chess <em>game analyzer</em>
            </h1>
            <p>{intro}</p>
            {!awards.hasProfile && (
              <button
                className="link"
                onClick={() => {
                  go("Achievements");
                  awards.openProfile();
                }}
              >
                <Trophy /> Save your progress
              </button>
            )}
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
                  <div style={{ height: (exercise ? 50 : progress) + "%" }} />
                  <b className={cp >= 0 ? "positive" : ""}>
                    {exercise ? "?" : fmt(score, white).replace(/[+−]/, "")}
                  </b>
                </div>
                <Board
                  key={fen + String(!!retry)}
                  wrong={
                    !!exercise && !answer && !!attemptResult?.grade && !passed
                  }
                  locked={
                    intervention ||
                    gameOver ||
                    (!!exercise?.move && !canContinue)
                  }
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
                <button title="Flip board" onClick={flipBoard}>
                  <ArrowUpDown />
                </button>
                {variation && (
                  <>
                    <button
                      title="Undo move"
                      disabled={variation.cursor <= (retry ? 1 : 0)}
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
                {!exercise && !intervention && (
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
                demo={() => loadGame(parse(opera, book))}
                back={
                  mode === "import"
                    ? () => setMode(previousMode.current)
                    : undefined
                }
              />
            ) : (
              <>
                <div className="toolbar">
                  {mode === "review" && !g.analysis ? (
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
                    <span>{g.analysis ? "Position" : "Overview"}</span>
                  )}
                  <div>
                    <button
                      title="Share game"
                      onClick={() => {
                        setLink(shareLink());
                        modal.current?.showModal();
                      }}
                    >
                      <Share2 />
                    </button>
                    {!g.analysis && (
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
                      onClick={() => (problem ? analysis.retry() : restart())}
                    >
                      Retry analysis
                    </button>
                  </p>
                )}
                {!g.analysis && !r.done && !r.error && (
                  <div
                    className={"panel progress " + (intervention ? "big" : "")}
                  >
                    <header>
                      <LoaderCircle className="spin" />
                      <b>
                        {r.slow
                          ? "Provisional review"
                          : r.progress >= 70
                            ? "Estimating ratings"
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
                    <button
                      className="link"
                      onClick={() => {
                        cancel();
                        run(false);
                      }}
                    >
                      Cancel analysis
                    </button>
                  </div>
                )}
                {!intervention &&
                  (mode === "summary" ? (
                    <Summary
                      {...{ g, r, jump }}
                      setup={awards.setup}
                      side={practiceSide}
                      selected={selected}
                      selectCategories={selectCategories}
                      choose={chooseSide}
                      practice={(q) => beginRetry(q, true)}
                      resume={started && bookmark.current ? leave : undefined}
                    />
                  ) : (
                    <section className="panel review">
                      <div className="eyebrow">
                        {variation
                          ? retry
                            ? "Practice variation"
                            : "Variation"
                          : retry
                            ? retry.drill
                              ? "Retry your mistakes"
                              : "Retry"
                            : g.analysis
                              ? "Analysis board"
                              : [
                                  g.headers.GameSpeed,
                                  g.opening || "Standard chess",
                                ]
                                  .filter(Boolean)
                                  .join(" · ")}
                      </div>
                      {exercise ? (
                        <PracticePanel
                          retry={exercise}
                          continueLine={
                            shownAttempt && canContinue && !gameOver
                              ? () => startLine(idx, [shownAttempt])
                              : undefined
                          }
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
                              {canRetry && (
                                <button
                                  className="link"
                                  onClick={() => beginRetry([idx])}
                                >
                                  <RotateCcw /> Retry
                                </button>
                              )}
                            </header>
                          )}
                          {claimable && (
                            <small>
                              Draw available by{" "}
                              {repeated ? "repetition" : "the 50-move rule"}
                            </small>
                          )}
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
                          {variation && (
                            <>
                              <div className="path">
                                <button
                                  onClick={() =>
                                    retry ? returnToExercise() : seek(0)
                                  }
                                  aria-current={!variation.cursor}
                                >
                                  {retry ? "Exercise" : "Start"}
                                </button>
                                {variation.path.map((m, i) => (
                                  <button
                                    key={i}
                                    aria-current={variation.cursor === i + 1}
                                    onClick={() => seek(i + 1)}
                                  >
                                    {m.before.split(" ")[5]}
                                    {m.color === "w" ? "." : "…"} {m.san}
                                    {lineGrade(m) && (
                                      <Badge grade={lineGrade(m)!} />
                                    )}
                                  </button>
                                ))}
                              </div>
                              <button
                                className="link"
                                onClick={retry ? returnToExercise : leave}
                              >
                                <ArrowLeft />
                                Return to{" "}
                                {retry
                                  ? "exercise"
                                  : g.fenOnly
                                    ? "position"
                                    : "game"}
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
                          {!retry && deleted && (
                            <button
                              className="link"
                              onClick={() => {
                                setPaths((old) => addLine(old, deleted));
                                setDeleted(undefined);
                              }}
                            >
                              <Undo2 /> Undo delete
                            </button>
                          )}
                          {g.fenOnly && paths.length > 0 && (
                            <div className="boardLines">
                              <small>Variations</small>
                              <Branches {...tree} />
                            </div>
                          )}
                          {!g.analysis && !variation && (
                            <Graph {...{ g, r, ply, jump }} />
                          )}
                          {!free && r.error && !lines.length ? (
                            <small>
                              Top moves unavailable. Retry analysis to finish
                              this position.
                            </small>
                          ) : (
                            (!free || !gameOver) &&
                            !problem && (
                              <Alternatives
                                fen={position}
                                lines={lines}
                                tryMove={tryLine}
                                hover={focus}
                              />
                            )
                          )}
                          {!retry && !g.fenOnly && (
                            <>
                              {!g.analysis && !variation && (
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
                              )}
                              <MoveList
                                {...{ g, r, ply, jump, tree }}
                                live={g.analysis ? analysis.cache : undefined}
                                keys={keys && !variation}
                              />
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
              <a href={`./${guides[0].slug}/`}>
                {guides[0].link} <span aria-hidden="true">→</span>
              </a>
            </article>
            <article>
              <Badge grade="Genius" />
              <h2>Spot a sacrifice</h2>
              <p>
                Genius marks a sound sacrifice. Spectacular highlights a
                critical move that saves or wins the position.
              </p>
              <a href={`./${guides[1].slug}/`}>
                {guides[1].link} <span aria-hidden="true">→</span>
              </a>
            </article>
            <article>
              <RotateCcw />
              <h2>Play it again</h2>
              <p>
                Retry mistakes, check the best move, then explore another line.
                Your original game stays intact.
              </p>
              <a href={`./${guides[2].slug}/`}>
                {guides[2].link} <span aria-hidden="true">→</span>
              </a>
            </article>
          </section>
        )}
      </div>
      <footer>
        {mode === "home" && !page && (
          <a href={`./${guides[3].slug}/`}>{guides[3].link}</a>
        )}
        <span>Independent of Chess.com and Lichess.</span>
        <a href="https://github.com/MalharBhide/ChessGenius">
          Source & licenses
        </a>
        <a href="./engine/COPYING.txt">GPLv3</a>
      </footer>
      <dialog ref={modal} onClose={() => setLink("")}>
        <header>
          <h2>Share analysis</h2>
          <button title="Close" onClick={() => modal.current?.close()}>
            <X />
          </button>
        </header>

        <p>
          This link includes player names and moves. Anyone with the link can
          read them and rerun the review.
        </p>
        <input
          readOnly
          aria-label="Game link"
          value={link}
          onFocus={(e) => e.target.select()}
        />
        <button
          className="primary wide"
          onClick={async () => {
            try {
              await navigator.clipboard.writeText(link);
              modal.current?.close();
              toast("Link copied");
            } catch {
              modal.current?.querySelector("input")?.focus();
            }
          }}
        >
          Copy link
        </button>
      </dialog>
      {notice && (
        <div role="status" className="toast">
          {notice}
        </div>
      )}
    </>
  );
}
const root = createRoot(document.getElementById("root")!);
let sessionKey = 0;
root.render(<App initial={shared()} key={sessionKey} />);
// Navigating to a share link in the same document fires only hashchange.
// Start a fresh session just as a new tab would, terminating the old workers.
window.addEventListener("hashchange", () => {
  if (!location.hash) return;
  const next = shared();
  if (next) root.render(<App initial={next} key={++sessionKey} />);
});
