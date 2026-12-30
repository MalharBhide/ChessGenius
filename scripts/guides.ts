// Build-time content only. Example links use the same parser and URL format as Share.
import { Chess } from "chess.js";
import { opera, parse } from "../src/game.ts";
import { encodePosition } from "../src/position.ts";
import { medals } from "../src/medals.ts";
import { guides } from "../src/seo.ts";

type Guide = (typeof guides)[number];
const game = parse(opera);
const position = parse(game.frames[30], new Map(), true);
const example = "../" + encodePosition(game);
const puzzle = "../" + encodePosition(position);

function diagram() {
  const pieces = { k: "♚", q: "♛", r: "♜", b: "♝", n: "♞", p: "♟︎" };
  return new Chess(position.start)
    .board()
    .flat()
    .map((piece, i) => {
      const shade = (Math.floor(i / 8) + i) % 2 ? "dark" : "light";
      return `<span class="${shade} ${piece?.color ?? ""}">${piece ? pieces[piece.type] : ""}</span>`;
    })
    .join("");
}

// Group the public goals without including profile information or locked artwork.
const groups = [
  [1, "Move quality and streaks"],
  [11, "Game and phase accuracy"],
  [21, "Checks and checkmates"],
  [31, "En passant, promotions and castling"],
  [39, "Comebacks, upsets and game results"],
] as const;
const goals = groups
  .map(([start, heading], i) => {
    const until = groups[i + 1]?.[0] ?? Infinity;
    const rows = medals
      .filter(({ id }) => {
        const number = Number(id.slice(3));
        return number >= start && number < until;
      })
      .map(({ name, description }) => `<dt>${name}</dt><dd>${description}</dd>`)
      .join("");
    return `<h2 id="goals-${start}">${heading}</h2><dl>${rows}</dl>`;
  })
  .join("");

const articles: Record<Guide["slug"], string> = {
  "chess-achievements": `
    <p>One game can unlock several goals. For example, delivering checkmate with a knight by move 10 earns Checkmate!, Nightmare and Speedrunner if you haven’t earned them already.</p>
    <a class="action" href="../Achievements/">Open my achievements</a>
    <h2>Which games count?</h2>
    <p>Open <strong>Manage profile</strong> and save your Chess.com or Lichess username. Searching for a player on the homepage alone won’t set up your profile. <a href="../analyze-chess-games/">Import a finished game</a> or paste a PGN that names you as a player, then let analysis finish. If both players match, choose your side.</p>
    <p>Each distinct game counts once. Shared reviews, demos and practice attempts don’t earn medals. Accuracy goals use the <a href="../chess-accuracy/">unrounded score</a>, so a displayed 90.0% can fall just short of 90%. Clock and rating goals need those details in the game record.</p>
    <h2>Find a goal</h2>
    <ul>${groups.map(([start, heading]) => `<li><a href="#goals-${start}">${heading}</a></li>`).join("")}</ul>
    ${goals}
    <h2>How do I keep my achievements when switching devices?</h2>
    <p>Progress lives in this browser. Before changing devices or clearing site data, go to <strong>Manage profile</strong> and choose <strong>Export JSON</strong>. On the new device, open the same menu and choose <strong>Import JSON</strong>. Importing replaces the current collection, so save a backup first if you already have medals there.</p>`,
  "analyze-chess-games": `
    <p>For a recent game, start with your username. For an older game, use the game link or a PGN file. ChessGenius reviews finished standard chess games in your browser with no daily limit or sign-up.</p>
    <a class="action" href="../">Analyze a game</a>
    <h2>Find a game by username</h2>
    <ol>
      <li>Under <strong>Player</strong>, choose Chess.com or Lichess. Enter the player’s username and select <strong>Find games</strong>.</li>
      <li>Games appear newest first. If you remember losing a rapid game as Black, choose rapid under Time, Loss under Result and Black under Side. Use <strong>Load more</strong> to look further back.</li>
      <li>Select a game to start the review. Stockfish compares your moves with the alternatives. If you see “Preliminary”, some moves are still being scored.</li>
    </ol>
    <h2>Why does a Chess.com link ask for a month?</h2>
    <p>ChessGenius looks up the game in a player’s monthly archive. Under <strong>Game link</strong>, paste the finished game URL. If prompted, enter either player’s username and the month the game <em>ended</em> in UTC. A game you finished late on January 31 in Chicago might appear in February’s archive.</p>
    <p>For a <strong>Lichess</strong> game, paste the finished game’s share link and select <strong>Analyze game</strong>. The game ID is enough. If either service limits requests, you can still <a href="../pgn-vs-fen/">review a saved PGN</a>.</p>
    <h2>Practice a mistake before checking the answer</h2>
    <p>When the report finishes, choose your side and select <strong>Retry your mistakes</strong> if there are moves to practice. Before moving, ask what your opponent threatened. Play your candidate and check the grade. Smart, Best, Spectacular and Genius all count as correct.</p>
    <p>Choose <strong>Continue playing</strong> to test your idea against a reply. Then use <strong>Return to exercise</strong> to try another move. You can reveal the best answer at any point without changing the original report.</p>
    <h2>What gets saved?</h2>
    <p>Player searches contact the selected chess platform. For a private game, paste your PGN and let Stockfish run locally. Share links include names and moves, so only send them to people you want to see the game.</p>
    <p>To track milestones, save your username under <a href="../Achievements/">Achievements</a> before importing your games. Your progress stays in this browser.</p>`,
  "chess-accuracy": `
    <p>A 90% accuracy score does not mean you played the engine’s first choice nine times out of ten. ChessGenius gives partial credit for alternatives that keep most of the position’s value.</p>
    <a class="action" href="${example}">See an example game report</a>
    <h2>How a move gets its score</h2>
    <p>For each decision, ChessGenius compares Stockfish’s best move with the move you played from the same position. It converts each evaluation to an estimated score between 0 and 1 for the player moving. A draw is worth 0.5. These are model estimates, not predictions of your personal win rate.</p>
    <p>The top move scores 100. For alternatives, the score is <strong>100 × exp(−21.427 × loss)</strong>, with the coefficient rounded here. Loss is the drop in estimated score, floored at zero. A change from 0.60 to 0.59 costs one percentage point and earns about 80.7. The same change in raw engine evaluation can matter less in a position that is already won.</p>
    <h2>How much does one mistake matter?</h2>
    <p>Suppose you play nine top moves and one move that drops your estimated score from 0.60 to 0.50. That move earns about 11.7. Your average is <strong>(900 + 11.7) ÷ 10 = 91.2%</strong> after rounding. If you also had to make a forced recapture because it was the only legal move, your average stays the same.</p>
    <p>The report averages scored decisions separately for White and Black. It also breaks them down by opening, middlegame and endgame. A short endgame with just two choices can swing much more sharply than a long opening.</p>
    <h2>What do the move grades mean?</h2>
    <dl>
      <dt>Genius and Spectacular</dt><dd>Genius rewards a verified sacrifice that keeps the position sound. Spectacular highlights a critical top move when the next choice is substantially worse. Neither adds bonus points.</dd>
      <dt>Best, Smart and Decent</dt><dd>Best usually identifies the engine’s top choice. Smart gives up at most two percentage points of expected score. Decent loses more than two but less than five.</dd>
      <dt>Textbook and Forced</dt><dd>Textbook identifies a known opening move with little loss. Forced means there was only one legal move.</dd>
      <dt>Inaccurate, Foolish and Idiotic</dt><dd>The usual loss thresholds are 5, 10 and 20 percentage points respectively. A more specific grade can take priority.</dd>
      <dt>Miss, Fumble and Deadly</dt><dd>Miss means you failed to capitalize on a major error. Fumble means you had a forced mate and let it slip. Deadly means you allowed your opponent a forced mate you could have avoided.</dd>
    </dl>
    <h2>Why does my score differ from Chess.com or Lichess?</h2>
    <p>ChessGenius uses its own grades and a scoring model adapted from Chess Review. Search depth and the way a site combines move scores can change the result. To understand a particular loss, select the move on the graph and play the engine’s suggested line. Look for the first reply you missed.</p>
    <p><a href="https://github.com/MalharBhide/ChessGenius/blob/main/src/scoring.ts">Read the scoring formula and grade rules</a></p>`,
  "pgn-vs-fen": `
    <p>Use <strong>PGN</strong> to review the moves of a game. Use <strong>FEN</strong> to analyze a single position. Try both with Paul Morphy’s 1858 Opera Game, where White has a mate in two on move 16.</p>
    <figure>
      <div class="diagram" role="img" aria-label="Opera Game after 15…Nxd7. White to move with the queen on b3, rook on d1 and bishop on g5. Black’s knight on d7 blocks the rook.">${diagram()}</div>
      <figcaption>White to move after 15…Nxd7. Can you clear the d-file?</figcaption>
    </figure>
    <a class="action" href="${puzzle}">Play this position</a>
    <details>
      <summary>Show the mate in two</summary>
      <p><strong>16. Qb8+!</strong> forces the knight to leave d7. Black’s only legal reply is <strong>16…Nxb8</strong>. Now the rook has a clear path from d1 to d8. After <strong>17. Rd8#</strong>, the bishop on g5 protects the rook and covers e7, so the king cannot escape.</p>
    </details>
    <h2>Analyze a FEN position</h2>
    <p>Forsyth–Edwards Notation stores a snapshot. Copy this line into <strong>FEN</strong> on the analyzer and choose <strong>Analyze position</strong> to reach the diagram above.</p>
    <pre><code>${position.start}</code></pre>
    <p>The eight groups separated by slashes describe the ranks from 8 to 1. The <strong>w</strong> means White moves next. The <strong>k</strong> records Black’s kingside castling right, even though the bishop on f8 currently blocks castling. The remaining fields record the en passant target, halfmove clock and move number.</p>
    <h2>Analyze the full PGN</h2>
    <p>Portable Game Notation preserves how you reached the position. Choose <strong>PGN</strong> and paste the score below or upload a single game under 200 KB. Choose <strong>Analyze game</strong> for a report with accuracy and move grades.</p>
    <pre><code>${opera.replaceAll("&", "&amp;").replaceAll("<", "&lt;")}</code></pre>
    <a class="action" href="${example}">Review the full Opera Game</a>
    <h2>Why did my PGN open on the analysis board?</h2>
    <p>A result of <strong>*</strong> indicates an unfinished game. You can explore the moves, but a full report needs a finished result. Check the original game export. If White won, for example, both the Result tag and the end of the move list should say <strong>1-0</strong>.</p>`,
};

export function guidePage(guide: Guide, head: string) {
  const more = guides
    .filter((g) => g !== guide)
    .map((g) => `<a href="../${g.slug}/">${g.link} →</a>`)
    .join("");
  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <link rel="icon" href="../logo.svg">
  <link rel="stylesheet" href="../guides.css">
  ${head}
  <script>try { if (localStorage.getItem("cg.mode") === "light") document.documentElement.className = "light-mode" } catch {}</script>
</head>
<body>
  <header><a href="../"><img src="../logo.svg" width="34" height="34" alt="">Chess<span>Genius</span></a><a href="../">Open analyzer →</a></header>
  <main>
    <article><h1>${guide.title}</h1>${articles[guide.slug]}</article>
    <nav aria-label="More chess guides"><h2>More chess guides</h2>${more}</nav>
  </main>
  <footer>ChessGenius is independent of Chess.com and Lichess.</footer>
</body>
</html>`;
}
