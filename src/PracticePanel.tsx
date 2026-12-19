import {
  ArrowLeft,
  ArrowRight,
  Check,
  LoaderCircle,
  Eye,
  EyeOff,
  RotateCcw,
  SkipForward,
} from "lucide-react";
import { type Turn } from "./game.ts";
import { type Grade, passesRetry } from "./scoring.ts";
import { type Retry, advance, replay } from "./practice.ts";
import { Badge } from "./report.tsx";

export function PracticePanel({
  retry,
  turn,
  answer,
  result,
  update,
  leave,
}: {
  retry: Retry;
  turn: Turn;
  answer?: Turn["move"];
  result?: { grade?: Grade; error?: string };
  update: (state: Retry) => void;
  leave: () => void;
}) {
  const { index, queue, skipped, move, drill, finished } = retry;
  const correct = passesRetry(result?.grade);
  const solved = correct || !!retry.solved;
  const checking = move && !result;
  const last = index === queue.length - 1;
  return (
    <div className="retry" aria-live="polite">
      {finished ? (
        <>
          <h2>Practice complete</h2>
          <p>
            {queue.length - skipped} solved · {skipped} skipped
          </p>
        </>
      ) : (
        <>
          {drill && (
            <>
              <header>
                <b>
                  Mistake {index + 1} of {queue.length}
                </b>
                <small>
                  {index - skipped + Number(solved)} solved · {skipped} skipped
                </small>
              </header>
              <progress
                value={index + Number(solved)}
                max={queue.length}
                aria-label="Mistakes completed"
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
          {move && !checking && (drill || !correct) && (
            <button
              className={solved ? "secondary wide" : "primary wide"}
              onClick={() => update(replay(retry, correct))}
            >
              <RotateCcw />
              Try again
            </button>
          )}
          {drill && solved && (
            <button
              className="primary wide"
              disabled={!!checking}
              onClick={() => update(advance(retry, false))}
            >
              {last ? (
                <>
                  <Check />
                  Finish practice
                </>
              ) : (
                <>
                  Next mistake
                  <ArrowRight />
                </>
              )}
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
          {drill && !solved && (
            <button
              className="secondary wide"
              disabled={!!checking}
              onClick={() => update(advance(retry, true))}
            >
              <SkipForward />
              Skip
            </button>
          )}
        </>
      )}
      <button
        className={
          finished || (correct && !drill) ? "primary wide" : "link wide"
        }
        onClick={leave}
      >
        <ArrowLeft />
        Return to review
      </button>
    </div>
  );
}
