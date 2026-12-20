import {
  ArrowLeft,
  ArrowRight,
  LoaderCircle,
  GitBranch,
  Eye,
  EyeOff,
  RotateCcw,
  SkipForward,
} from "lucide-react";
import { type Turn } from "./game.ts";
import { type Grade, passesRetry } from "./scoring.ts";
import { type Retry, advance, replay } from "./practice.ts";
import { Badge } from "./Badge.tsx";

export function PracticePanel({
  retry,
  turn,
  answer,
  result,
  update,
  leave,
  continueLine,
}: {
  retry: Retry;
  turn: Turn;
  answer?: Turn["move"];
  result?: { grade?: Grade; error?: string };
  update: (state: Retry) => void;
  leave: () => void;
  continueLine?: () => void;
}) {
  const { index, queue, move, drill } = retry;
  const correct = passesRetry(result?.grade);
  const solved = correct || !!retry.solved;
  const checking = move && !result;
  const last = index === queue.length - 1;
  return (
    <div className="retry" aria-live="polite">
      {drill && (
        <>
          <header>
            <b>
              Mistake {index + 1} of {queue.length}
            </b>
          </header>
          <progress
            value={index + 1}
            max={queue.length}
            aria-label="Current mistake"
          />
        </>
      )}
      {!move ? (
        <>
          <h2>{turn.move.color === "w" ? "White" : "Black"} to move</h2>
          <p>Move {turn.no} · Find a Smart move or better.</p>
        </>
      ) : checking ? (
        <h2>
          <LoaderCircle className="spin" /> Checking {move.san}
        </h2>
      ) : result?.error ? (
        <p role="alert">{result.error}</p>
      ) : (
        <>
          <h2>
            {result?.grade && <Badge grade={result.grade} />} {move.san} ·{" "}
            {result?.grade}
          </h2>
          <strong className={correct ? "Win" : "Loss"}>
            {correct ? "Correct" : "Incorrect"}
          </strong>
        </>
      )}
      {continueLine && (
        <button className="secondary wide" onClick={continueLine}>
          <GitBranch />
          Continue playing
        </button>
      )}
      {move && !checking && (drill || !correct) && (
        <button
          className={solved ? "secondary wide" : "primary wide"}
          onClick={() => update(replay(retry, correct))}
        >
          <RotateCcw />
          Try again
        </button>
      )}
      <button
        className="link wide"
        aria-expanded={!!answer}
        onClick={() => update({ ...retry, reveal: !retry.reveal })}
      >
        {answer ? (
          <>
            <EyeOff />
            Hide best answer
          </>
        ) : (
          <>
            <Eye />
            Show best answer
          </>
        )}
      </button>
      {answer && (
        <div className="answerPreview">
          <strong>Best answer</strong>
          <b>
            {turn.no}
            {turn.move.color === "w" ? "." : "…"} {answer.san}
          </b>
          <span>
            {answer.from} → {answer.to}
          </span>
        </div>
      )}
      {drill && (
        <div className="practiceNav">
          <button
            className="secondary"
            disabled={index === 0}
            onClick={() => update(advance(retry, -1))}
          >
            <ArrowLeft />
            Previous mistake
          </button>
          <button
            className={solved ? "primary" : "secondary"}
            disabled={!!checking}
            onClick={() => (last ? leave() : update(advance(retry, 1)))}
          >
            {solved ? (last ? "Finish practice" : "Next mistake") : "Skip"}
            {solved ? <ArrowRight /> : <SkipForward />}
          </button>
        </div>
      )}
      <button
        className={correct && !drill ? "primary wide" : "link wide"}
        onClick={leave}
      >
        <ArrowLeft />
        Return to review
      </button>
    </div>
  );
}
