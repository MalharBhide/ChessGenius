// Execute the browser analysis pipeline against the real engine CLI.
import { spawn } from "node:child_process";
import { createInterface } from "node:readline";
import assert from "node:assert/strict";
import { opera, parse } from "../src/game.ts";
import { review } from "../src/review.ts";
globalThis.document = { baseURI: "http://localhost/" };
globalThis.Worker = class {
  constructor() {
    this.engine = spawn(process.execPath, [
      "node_modules/stockfish/bin/stockfish-19-lite-single.js",
    ]);
    createInterface({ input: this.engine.stdout }).on("line", (data) =>
      this.onmessage?.({ data }),
    );
    this.engine.stderr.pipe(process.stderr);
  }
  postMessage(cmd) {
    this.engine.stdin.write(cmd + "\n");
  }
  terminate() {
    this.engine.kill();
  }
};
import { quality, accuracy } from "../src/scoring.ts";
const game = parse(opera);
const start = Date.now();
const stop = review(game, (r) => {
  if (r.error) throw Error(r.error);
  if (r.done) {
    clearTimeout(timeout);
    console.log(Date.now() - start, "ms", r.ratings);
    console.log(
      r.findings
        .map((f, i) => game.turns[i].move.san + " " + f.grade)
        .join(", "),
    );
    assert.equal(r.findings.length, 33);
    console.log(
      "Accuracy",
      accuracy(r.findings, "w"),
      accuracy(r.findings, "b"),
    );
    for (const [i, f] of r.findings.entries()) {
      assert.equal(
        f.accuracy,
        quality(f.lines[0], f.actual, game.turns[i].legal === 1),
        game.turns[i].move.san,
      );
      if (i === 19 || i === 27)
        console.log(game.turns[i].move.san, f.grade, f.accuracy);
    }
    assert(
      r.findings.every(
        (f, i) =>
          f.actual.pv[0] === game.history[i] &&
          f.lines.length === Math.min(3, game.turns[i].legal),
      ),
    );
    assert(r.ratings.w && r.ratings.b);
  }
});
const timeout = setTimeout(() => {
  stop();
  throw Error("Timeout");
}, 90000);
