import {
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type ReactNode,
} from "react";
import type { Color } from "chess.js";
import {
  Check,
  Download,
  RotateCcw,
  Trophy,
  Upload,
  UserRound,
  X,
} from "lucide-react";
import type { Game } from "./game.ts";
import type { Report } from "./review.ts";
import { complete } from "./achievementRules.ts";
import {
  blank,
  candidates,
  credit,
  identity,
  parseBackup,
  read,
  seen,
  storageKey,
  validNames,
  write,
  type Collection,
  type Names,
} from "./collection.ts";
import { medals, type Medal } from "./medals.ts";
import "./achievements.css";

function Modal({
  title,
  close,
  children,
  style = "",
  dismissOutside = false,
}: {
  title: string;
  close: () => void;
  children: ReactNode;
  style?: string;
  dismissOutside?: boolean;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useLayoutEffect(() => {
    const dialog = ref.current!;
    dialog.showModal();
    return () => dialog.close();
  }, []);
  return (
    <dialog
      ref={ref}
      aria-label={title}
      className={"awards " + style}
      onClick={(e) => {
        if (!dismissOutside || e.target !== e.currentTarget) return;
        const box = e.currentTarget.getBoundingClientRect();
        if (
          e.clientX < box.left ||
          e.clientX >= box.right ||
          e.clientY < box.top ||
          e.clientY >= box.bottom
        )
          close();
      }}
      onCancel={(e) => {
        e.preventDefault();
        close();
      }}
    >
      {children}
      <button
        className="awardClose"
        aria-label={"Close " + title}
        onClick={close}
      >
        <X />
      </button>
    </dialog>
  );
}

function Meter({
  value,
  max,
  label,
}: {
  value: number;
  max: number;
  label: string;
}) {
  return (
    <span className="awardMeter">
      <span>
        {value} of {max} {label}
      </span>
      <progress aria-label={label} max={max} value={Math.min(max, value)} />
    </span>
  );
}
function Art({ medal, show }: { medal: Medal; show: boolean }) {
  return (
    <img
      src={"./achievements/" + (show ? medal.id : "cg-locked") + ".svg"}
      width={80}
      height={80}
      alt={show ? "Unlocked" : "Locked"}
    />
  );
}
// Keyed by medal so each announcement starts fresh. Navigation and saving
// never depend on animation events.
function UnlockReveal({ medal }: { medal: Medal }) {
  const [finished, finish] = useState(false);
  const skip = useRef<HTMLButtonElement>(null);
  function reveal() {
    if (skip.current && document.activeElement === skip.current)
      skip.current
        .closest("dialog")
        ?.querySelector<HTMLButtonElement>(".primary")
        ?.focus({ preventScroll: true });
    finish(true);
  }
  return (
    <div className={finished ? "" : "revealing"}>
      <div className="unlockArt" aria-hidden="true">
        {!finished && (
          <>
            <div className="unlockLock">
              <Art medal={medal} show={false} />
            </div>
            <div className="unlockBurst">
              {[
                36, 54, 72, 90, 108, 126, 144, 216, 234, 252, 270, 288, 306,
                324,
              ].map((angle) => (
                <i key={angle} style={{ transform: `rotate(${angle}deg)` }} />
              ))}
            </div>
          </>
        )}
        <Art medal={medal} show />
      </div>
      <div className="unlockCopy" onAnimationEnd={reveal}>
        <h2>New Achievement: {medal.name}</h2>
        <p>{medal.description}</p>
      </div>
      {!finished && (
        <button ref={skip} className="unlockSkip link" onClick={reveal}>
          Skip animation
        </button>
      )}
    </div>
  );
}

function Goal({ medal, c }: { medal: Medal; c: Collection }) {
  if (c.earned[medal.id]) return null;
  if (medal.id === "cg-04")
    return <Meter value={c.totals.genius} max={25} label="Genius moves" />;
  if (medal.id === "cg-20")
    return <Meter value={c.totals.accurate} max={5} label="games" />;
  return null;
}
function Grid({
  c,
  manage,
  close,
}: {
  c: Collection;
  manage: () => void;
  close: () => void;
}) {
  const [detail, select] = useState<Medal>();
  const date = detail && c.earned[detail.id];
  return (
    <>
      <Modal title="Achievements" style="awardPage" close={close}>
        <div className="album">
          <div className="albumHead">
            <div>
              <h1>
                <Trophy />
                Achievements
              </h1>
              <Meter
                value={Object.keys(c.earned).length}
                max={medals.length}
                label="unlocked"
              />
            </div>
            <button className="secondary" onClick={manage}>
              <UserRound />
              Manage profile
            </button>
          </div>
          <div className="albumGrid">
            {medals.map((m) => {
              const unlocked = !!c.earned[m.id];
              return (
                <button
                  key={m.id}
                  className="medal"
                  data-earned={unlocked}
                  onClick={() => select(m)}
                >
                  <Art medal={m} show={unlocked} />
                  <strong>{m.name}</strong>
                  <Goal medal={m} c={c} />
                </button>
              );
            })}
          </div>
        </div>
      </Modal>
      {detail && (
        <Modal
          title={detail.name}
          dismissOutside
          close={() => select(undefined)}
          style="medalDetail"
        >
          <Art medal={detail} show={!!date} />
          <h2>{detail.name}</h2>
          <p>{detail.description}</p>
          {date ? (
            <strong>
              <Check /> Earned{" "}
              {new Date(date).toLocaleDateString(undefined, {
                dateStyle: "long",
              })}
            </strong>
          ) : (
            <Goal medal={detail} c={c} />
          )}
        </Modal>
      )}
    </>
  );
}

function backup(c: Collection) {
  const a = document.createElement("a");
  a.href = URL.createObjectURL(
    new Blob([JSON.stringify(c, null, 2)], { type: "application/json" }),
  );
  a.download = "ChessGenius-achievements.json";
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 3000);
}
function Profile({
  c,
  close,
  save,
  replace,
  warning,
}: {
  c: Collection;
  close: () => void;
  save: (names: Names) => void;
  replace: (next: Collection) => void;
  warning: string;
}) {
  const [names, edit] = useState(c.names);
  const [confirm, ask] = useState<Collection | "reset">();
  const [problem, error] = useState("");
  const file = useRef<HTMLInputElement>(null);
  return (
    <>
      <Modal title="Manage profile" close={close} style="awardProfile">
        <h2>Manage profile</h2>
        <p>
          Save one or both usernames to earn achievements from your imported
          games. Changing a name keeps your collection.
        </p>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            const next = {
              chess: names.chess.trim(),
              lichess: names.lichess.trim(),
            };
            if (
              !validNames(next) ||
              !(next.chess || next.lichess || c.names.chess || c.names.lichess)
            ) {
              error(
                "Enter a username using letters, numbers, hyphens or underscores.",
              );
              return;
            }
            error("");
            save(next);
          }}
        >
          {(["chess", "lichess"] as const).map((k) => (
            <label key={k}>
              {k === "chess" ? "Chess.com" : "Lichess"} username
              <input
                autoComplete="off"
                maxLength={50}
                value={names[k]}
                onChange={(e) => edit({ ...names, [k]: e.target.value })}
              />
            </label>
          ))}
          <button className="primary wide">Save profile</button>
        </form>
        <p>
          Progress stays in this browser. Export a backup before clearing site
          data or switching devices.
        </p>
        <div className="backupActions">
          <button className="secondary" onClick={() => backup(c)}>
            <Download />
            Export JSON
          </button>
          <button className="secondary" onClick={() => file.current?.click()}>
            <Upload />
            Import JSON
          </button>
        </div>
        <input
          hidden
          ref={file}
          type="file"
          accept=".json,application/json"
          aria-label="Achievement backup"
          onChange={async (e) => {
            const f = e.target.files?.[0];
            e.target.value = "";
            if (!f) return;
            try {
              if (f.size > 10_000_000) throw Error();
              ask(parseBackup(await f.text()));
              error("");
            } catch {
              error(
                "Invalid achievement backup. Your collection is unchanged.",
              );
            }
          }}
        />
        <button className="link wide" onClick={() => ask("reset")}>
          <RotateCcw />
          Reset achievements
        </button>
        {(problem || warning) && <p role="alert">{problem || warning}</p>}
      </Modal>
      {confirm && (
        <Modal
          title="Confirm changes"
          close={() => ask(undefined)}
          style="awardProfile"
        >
          {confirm === "reset" ? (
            <>
              <h2>Reset achievements?</h2>
              <p>
                Erase all medals, counts and game identifiers in this browser?
                Your usernames and board settings will stay.
              </p>
            </>
          ) : (
            <>
              <h2>Replace collection?</h2>
              <p>Replace your local profile and progress with this backup?</p>
              <p>
                Chess.com · {confirm.names.chess || "None"}
                <br />
                Lichess · {confirm.names.lichess || "None"}
              </p>
              <strong>
                {Object.keys(confirm.earned).length} medals ·{" "}
                {confirm.games.length} games
              </strong>
              <p>
                {confirm.totals.genius} Genius moves · {confirm.totals.accurate}{" "}
                games at 85% or higher
              </p>
            </>
          )}
          <button
            className="primary wide"
            onClick={() => {
              replace(confirm === "reset" ? blank(c.names) : confirm);
              ask(undefined);
            }}
          >
            {confirm === "reset" ? "Confirm reset" : "Replace collection"}
          </button>
          <button className="link wide" onClick={() => ask(undefined)}>
            Cancel
          </button>
        </Modal>
      )}
    </>
  );
}

function load() {
  try {
    return read();
  } catch {
    return undefined;
  }
}
const failure =
  "Couldn’t save achievements in this browser. Check site storage or restore a backup.";
type Pending = { game: Game; items: Medal[]; index: number };
export function useAchievements(
  g: Game,
  r: Report,
  source: string | undefined,
  summary: boolean,
  start: () => void,
) {
  const [stored, update] = useState(load);
  const c = stored ?? blank();
  const [grid, show] = useState(false),
    [profile, manage] = useState(false);
  const [warning, warn] = useState(stored ? "" : failure);
  const [pending, announce] = useState<Pending>();
  const [ambiguous, ask] = useState<Game>();
  const [choice, choose] = useState<{ game: Game; side: Color }>();
  const processed = useRef<Game | undefined>(undefined);
  useEffect(() => {
    function sync(e: StorageEvent) {
      if (e.key !== null && e.key !== storageKey) return;
      const next = load();
      update(next);
      warn(next ? "" : failure);
      announce(undefined);
      ask(undefined);
      choose(undefined);
    }
    window.addEventListener("storage", sync);
    return () => window.removeEventListener("storage", sync);
  }, []);
  useEffect(() => {
    announce(undefined);
    ask(undefined);
    choose(undefined);
  }, [g]);

  // Only the importer supplies a source (the empty string identifies a PGN).
  // A late final report can save progress without interrupting a drill.
  useEffect(() => {
    if (
      source === undefined ||
      processed.current === g ||
      !stored ||
      !complete(g, r) ||
      !candidates(g, stored.names).length
    )
      return;
    let active = true;
    async function apply() {
      const key = await identity(g, source!);
      function commit() {
        if (!active || processed.current === g) return;
        const current = read();
        const sides = candidates(g, current.names);
        if (!sides.length) return;
        if (seen(current, key)) {
          processed.current = g;
          ask(undefined);
          return;
        }
        const side =
          sides.length === 1
            ? sides[0]
            : choice?.game === g
              ? choice.side
              : undefined;
        if (!side) {
          ask(g);
          return;
        }
        const result = credit(current, g, r, side, key);
        if (!result) return;
        write(result.collection);
        processed.current = g;
        update(result.collection);
        warn("");
        ask(undefined);
        if (result.fresh.length)
          announce({ game: g, items: result.fresh, index: 0 });
      }
      if (navigator.locks) await navigator.locks.request(storageKey, commit);
      else commit();
    }
    apply().catch(() => {
      if (active) {
        warn(failure);
        ask(undefined);
      }
    });
    return () => {
      active = false;
    };
  }, [g, r, source, stored, choice]);

  function change(next: Collection, replace = false) {
    try {
      write(next);
      if (replace) {
        processed.current = g;
        announce(undefined);
      }
      update(next);
      warn("");
      manage(false);
      ask(undefined);
      choose(undefined);
    } catch {
      warn(failure);
    }
  }
  const ready = summary && !profile && !grid;
  const queue = ready && pending?.game === g ? pending : undefined;
  const medal = queue?.items[queue.index];
  const more = queue && queue.index + 1 < queue.items.length;
  return {
    pendingImport: processed.current === g ? undefined : source,
    open: () => show(true),
    hasProfile: !!(c.names.chess || c.names.lichess),
    openProfile: () => {
      show(true);
      manage(true);
    },
    setup:
      source !== undefined && r.done && !c.names.chess && !c.names.lichess
        ? () => manage(true)
        : undefined,
    warning,
    dialogs: (
      <>
        {grid && (
          <Grid c={c} close={() => show(false)} manage={() => manage(true)} />
        )}
        {profile && (
          <Profile
            c={c}
            warning={warning}
            close={() => manage(false)}
            save={(names) => {
              try {
                change({ ...read(), names });
              } catch {
                warn(failure);
              }
            }}
            replace={(next) => change(next, true)}
          />
        )}
        {ready && ambiguous === g && (
          <Modal
            title="Choose your side"
            style="awardProfile"
            close={() => {
              processed.current = g;
              ask(undefined);
            }}
          >
            <h2>Which side did you play?</h2>
            <p>Both players match your profile. Only your moves will count.</p>
            {(["w", "b"] as const).map((side) => (
              <button
                className="secondary wide"
                key={side}
                onClick={() => {
                  choose({ game: g, side });
                  ask(undefined);
                }}
              >
                {side === "w"
                  ? "White · " + g.headers.White
                  : "Black · " + g.headers.Black}
              </button>
            ))}
          </Modal>
        )}
        {queue && medal && (
          <Modal
            title="New achievement"
            style="medalDetail unlockDialog"
            close={() => announce(undefined)}
          >
            <div aria-live="polite" aria-atomic="true">
              {queue.items.length > 1 && (
                <small>
                  {queue.index + 1} of {queue.items.length}
                </small>
              )}
              <UnlockReveal key={medal.id} medal={medal} />
            </div>
            <button
              className="primary wide"
              onClick={() => {
                if (more) announce({ ...queue, index: queue.index + 1 });
                else {
                  announce(undefined);
                  start();
                }
              }}
            >
              {more ? "Next achievement" : "Continue to review"}
            </button>
          </Modal>
        )}
      </>
    ),
  };
}
