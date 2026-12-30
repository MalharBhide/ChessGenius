# ChessGenius | Free chess game review for Chess.com and Lichess

[Analyze a chess game with Stockfish 19](https://malharbhide.github.io/ChessGenius/) · [Scoring and credits](THIRD_PARTY.md)

ChessGenius runs Stockfish 19 Lite in your browser. Review unlimited standard chess games, compare the top three moves and retry mistakes without creating an account. ChessGenius is independent of Chess.com and Lichess. It has no analysis backend or tracking script.

[Import a Chess.com or Lichess game](https://malharbhide.github.io/ChessGenius/analyze-chess-games/) · [How accuracy is calculated](https://malharbhide.github.io/ChessGenius/chess-accuracy/) · [PGN vs FEN with a playable example](https://malharbhide.github.io/ChessGenius/pgn-vs-fen/)

## How to review a Chess.com or Lichess game for free

Open the [game analyzer](https://malharbhide.github.io/ChessGenius/) and choose the input that matches what you have.

| Input | How to start |
| --- | --- |
| Chess.com username | Select **Player** and **Chess.com**, enter your username and click **Find games**. Pick a finished game. |
| Lichess game link | Select **Game link**, paste the URL of a completed game and click **Analyze game**. |
| Chess.com game link | Paste the URL under **Game link**. If prompted, enter a player's username and the month the game ended. |
| PGN file or text | Select **PGN** and upload or paste one game. Use this option if a provider limits access. |
| FEN position | Select **FEN** and paste the position to explore moves for either side. |

## How to practice mistakes from your own games

In the report, select **Retry your mistakes** and choose White, Black or both. Try a move before revealing the best answer. A grade of Smart or better counts as correct. Keep playing the position to see how the opponent could respond, then return to the exercise.

Want to try a position first? [Explore a pawn ending with White to move](https://malharbhide.github.io/ChessGenius/#fen=8%2F8%2F8%2F4k3%2F8%2F8%2F2P5%2F2K5%20w%20-%20-%200%201). Can you find the only winning move?

<details>
<summary>Show the winning move</summary>

Play **1. Kb2!**. Both immediate pawn pushes allow Black to draw. Try each continuation on the analysis board and compare the evaluations.

</details>

## Review controls and analysis details

1. Choose a platform and enter your username. Results show ten games at a time. Filter by time control, result or color. Filters search up to two additional batches when there are fewer than ten matches. Use Load more for older games. You can also paste a game link, load one PGN or set up a FEN. PGNs with an unfinished result (`*`) open in analysis with move history. Selecting a recorded move shows its live grade. Imports reject impossible en passant targets, results that contradict checkmate or an automatic draw, and moves after an automatic draw.
2. Open the report to compare overall and phase accuracy. Select a count to jump to its first example, or start at move one. If computation exceeds 29.5 seconds, a provisional report becomes available while the remaining searches continue. Exact times depend on hardware and browser scheduling. Cancel analysis stops game evaluation and preserves partial results until you retry. A silent engine times out after 90 seconds without a message.
3. Drag the timeline slider, use the arrow keys or switch to key moments. Select a Genius, Spectacular, Foolish, Idiotic or Deadly icon on the graph to jump to its move. Each connector ends at the exact evaluation point. The top lines are for the position **before** the selected move. Click one to play it, or move any legal piece on the current board to start a separate variation. Use **Explore from here** to work from the displayed position. Undo and redo follow that line. Playing another move after undo keeps both continuations. Select a nested line from the move list. The trash icon deletes one line and Undo delete restores it. Right-click a square to highlight it or right-drag for an arrow. Left-click to clear. Use F to flip, R to retry, Z and Y for undo and redo, and Escape to return. Return to game restores the selected move.
   - In the completed game report, choose White, Black or Both and select **Retry your mistakes**. Player imports select that player’s side. Other games default to both colors. Use All mistake types to filter the queue. By default it follows the game in order and includes Inaccurate, Foolish, Idiotic, Deadly, Miss and Fumble.
   - In Both mode the board puts the player who made each mistake at the bottom. Manual flips apply to the current exercise. **Show best answer** displays Stockfish’s top move and an arrow on the starting position of the exercise. Hiding the answer restores your attempted move. Revealing alone never solves or skips a position.
   - Both single retries and practice rounds grade each attempt. Smart, Best, Spectacular and Genius count as correct. Wrong attempts stay visible until you press **Try again**. In **Retry your mistakes**, you can also select **Try again** after a correct answer to test another move. Use **Previous mistake** to go back, **Next mistake** after success, or **Skip** to move on. Finishing returns directly to review. No score is recorded.
   - After a graded attempt, choose **Continue playing** or make the next legal move. Play either side with live grades and up to three replies. **Return to exercise** or Escape discards this temporary line and restores your graded attempt.
   - **Return to review** restores the selected move, view filter, orientation and scroll position. Opening practice before review returns to the position before the first exercise. A new variation without a previous review selection returns to its branch point. Opening **New game** and choosing **Back to analysis** preserves the active practice attempt or variation.
   - Variations and the analysis board show each new move’s grade, followed by up to three replies. The original report and exported game stay unchanged.
   - The homepage board starts from the normal initial position. Move a piece to start a new line or use FEN to set a different position.
4. Download annotated PGN once analysis finishes. Sharing embeds player names, game moves, the selected position and only the active variation (including its redo moves) in the URL fragment. Recipients recompute the review. Treat links as public and use PGN for games too long to share by URL.

A public Chess.com game link requires the player and UTC archive month unless found in loaded results. Lichess supports direct links. Both services may delay exports or limit access. The importer contacts the selected provider. Browser storage remembers the last username per platform. **Analyzed** marks games reviewed in this browser since the feature was added. A completed import or PGN with a matching provider link stores a hashed game identifier independently of your achievement profile. Demos and shared reviews do not count.

[Settings](https://malharbhide.github.io/ChessGenius/Settings/) saves your board colors, appearance, sound preference and volume in this browser. Sounds are on by default. Reloading the same tab uses sessionStorage to recover the game, position, orientation and variations when storage permits. Evaluations are recomputed. Reloading in practice returns to the exercise position in review. Returning home clears the saved game. The update button lets you reload when a new build is detected. Prefer local PGN for private games. Do not use analysis during play.

## Achievements

Open [Achievements](https://malharbhide.github.io/ChessGenius/Achievements/) and select **Manage profile** and save your Chess.com or Lichess username, or both. You can also set up your profile on the report for an imported game. A player search alone never changes your profile. Open a locked medal to see its goal. New medals appear when analysis finishes. Closing the announcement keeps all the medals you earned.

Only finished provider games and imported PGNs matching your profile count. If both names match, choose your side. Demos, shared links, retries and variations never earn medals. Game accuracy uses the original unrounded report. Medals needing a phase, rating or clock require that information in the game.

One browser profile keeps usernames, earned dates, cumulative counts and hashed game identifiers under `cg.achievements.local.v1`. Reopening the same game does not increase counts. Distinct provider game IDs count separately. If either copy lacks an ID and a timestamp is missing, identical moves by the same players on the same date may count as one game. Changing usernames or updating the site at the same address preserves progress. Export JSON before clearing browser data or changing devices. Import replaces the collection after confirmation. Reset keeps usernames and unrelated settings.

## Develop

Use Node 24 with npm. No API keys or environment configuration are required.

```sh
npm ci
npm test
node scripts/engine-check.mjs
npm run dev
```

Run `npm run build` and `CHROME=/path/to/chrome node scripts/browser-check.mjs` to run both browser suites with a temporary preview. To run only the smoke suite manually, run `npm run build` then `npm run preview`. With the preview server running in a separate terminal, run `CHROME=/path/to/chrome node scripts/smoke.mjs`. Set PREVIEW if the app is not at http://localhost:4173/. The GitHub Pages workflow builds from main with relative asset URLs.

## Engine design

- The independent importer extracts the moves, clocks and starting position. It ignores any provider grades. Opening IDs use exact move prefixes. Phase boundaries use material and move count.
- Workers evaluate up to three candidates per decision. Moves outside the top three get a separate restricted search. Potential awards, forced mates and substantial swings receive extra nodes. Retry attempts reuse the evaluated lines at the original position. A move outside the evaluated set gets its own restricted search. Live variations use pre-move evidence for grades and a separate reply search afterward. The graph, numerical accuracy and grade use the same pre-move comparison. Retries and first moves of variations reuse report evidence where available and match the search budget for new candidates. Only the experimental rating uses separate cold single-line searches at 20,000 nodes.
- The accuracy equation and model parameters follow the public Chess Review calibration. Forced moves are excluded. Textbook moves count, and badges never change accuracy. Small dips can reduce the numerical score without earning an error label.
- A standard start and ten nonforced decisions per side are required for a rating estimate. The underlying model predicts Lichess blitz strength. Supported bullet, blitz, rapid and Lichess classical pools use piecewise linear interpolation of selected [ChessGoals reference points](https://chessgoals.com/rating-comparison/). Other pools and out-of-range inputs show the baseline value. The conversion approximates how player ratings relate across pools. It cannot account for the extra thinking time in a particular game. No time-specific retraining has been performed.
- Game type comes from the provider, saved PGN metadata, event title or estimated duration using 40 increments. Shared PGNs retain the platform and game type. Games without time information have no speed label.
- This is a desktop-first prototype. There are no ads or ad-network integrations in this release.

## One label per move

| Label | Interpretation |
| --- | --- |
| Genius | Best or near-best new piece offer in a playable position with no overwhelming alternative. Checks legal captures up to five plies, promotion gains and prior exposure. |
| Spectacular | A verified top move that preserves a playable or winning position when the runner-up falls well short. Both searches must show the critical gap. |
| Best | Engine first choice. |
| Smart / Decent | Small estimated loss, at most 2 points or under 5 points respectively. |
| Textbook | Named opening line without a material evaluation drop. |
| Forced | Only legal move. |
| Inaccurate / Foolish / Idiotic | At least 5, 10 or 20 expected points lost per 100 games respectively. |
| Deadly | Allows a forced mate the opponent could not previously force. |
| Miss | Returns a winning chance after the opponent errs. |
| Fumble | Gives up a forced mate for the mover. |

These labels use the public [Chess.com expected-points bands and descriptions](https://support.chess.com/en/articles/8572705-how-are-moves-classified-what-is-a-blunder-or-brilliant-etc) with independent, rating-neutral heuristics for special moves. Sacrifices, positional compensation and long mating lines can be misclassified. No parity with private scoring systems is claimed.

Released under [GPLv3](LICENSE). See [notices](THIRD_PARTY.md).
