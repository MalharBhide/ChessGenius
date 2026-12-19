# ChessGenius

[Open ChessGenius](https://malharbhide.github.io/ChessGenius/) · [Scoring and credits](THIRD_PARTY.md)

Review finished standard chess games with Stockfish 19 Lite on your own device. There's no account, analysis quota, backend or tracking script. ChessGenius is an independent prototype, unaffiliated with Chess.com and Lichess.

## Use it

1. Choose a platform and enter your username. Results show ten games at a time. Filter by time control, result or color. Load more to search older games. You can also paste a game link, load one PGN or set up a FEN.
2. Open the report to compare overall and phase accuracy. Select a count to jump to its first example, or start at move one. If computation exceeds 29.5 seconds, a provisional report becomes available while the remaining searches continue. Exact times depend on hardware and browser scheduling.
3. Click the timeline, use the arrow keys or switch to key moments. The top lines are for the position **before** the selected move. Click one to play it, or move any legal piece on the current board to start a separate variation. Retry hides the suggestion until you find the first choice or reveal it.
4. Download annotated PGN once analysis finishes. Sharing embeds player names and game moves in the URL fragment. Recipients recompute the review. Treat links as public and use PGN for games too long to share by URL.

A public Chess.com game link requires the player and UTC archive month unless found in loaded results. Lichess supports direct links. Both services may delay exports or limit access. The importer contacts the selected provider. Only the last username per platform is saved to browser storage. Prefer local PGN for private games. Do not use analysis during play.

## Develop

Use Node 24 with npm. No API keys or environment configuration are required.

```sh
npm ci
npm test
node scripts/engine-check.mjs
npm run dev
```

To check a production build, run `npm run build` then `npm run preview`. With the preview server running in a separate terminal, run `CHROME=/path/to/chrome node scripts/smoke.mjs`. Set PREVIEW if the app is not at http://localhost:4173/. The GitHub Pages workflow builds from main with relative asset URLs.

## Engine design

- The independent importer extracts the moves, clocks and starting position. It ignores any provider grades. Opening IDs use exact move prefixes. Phase boundaries use material and move count.
- Workers evaluate up to three candidates per decision. Moves outside the top three get a separate restricted search. Potential awards, forced mates and substantial swings receive extra nodes. The graph and labels use the multi-line analysis. Numerical accuracy and experimental rating use separate cold single-line searches at 20,000 nodes. Their rankings can differ.
- The accuracy equation and model parameters follow the public Chess Review calibration. Forced moves are excluded. Textbook moves count, and badges never change accuracy. Small dips can reduce the numerical score without earning an error label.
- Estimates are experimental predictions of blitz rating level, not tournament performance ratings. Require at least ten nonforced decisions per player and a standard start. The training distribution may not transfer to Chess.com, other time controls, older games or unusually short games.
- This is a desktop-first prototype. There are no ads or ad-network integrations in this release.

## One label per move

| Label | Interpretation |
| --- | --- |
| Genius | Verified strong sacrifice. Checks for a legal offer using a bounded exchange search, including declined offers. |
| Spectacular | Verified top choice with a substantial gap to the runner-up in a favorable position. |
| Astute | Engine first choice. |
| Smart / Decent | Small estimated loss, at most 2 points or under 5 points respectively. |
| Textbook | Named opening line without a material evaluation drop. |
| Forced | Only legal move. |
| Inaccurate / Foolish / Idiotic | At least 5, 10 or 20 expected points lost per 100 games respectively. |
| Deadly | Allows a forced mate the opponent could not previously force. |
| Miss | Returns a winning chance after the opponent errs. |
| Fumble | Gives up a forced mate for the mover. |

These labels use independent thresholds and heuristics. Sacrifices, positional compensation and long mating lines can be misclassified. No parity with private scoring systems is claimed.

Released under [GPLv3](LICENSE). See [notices](THIRD_PARTY.md).
