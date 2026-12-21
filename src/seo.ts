export const site = "https://malharbhide.github.io/ChessGenius/";
export const pages = ["Achievements", "Settings"] as const;
export type Page = (typeof pages)[number];

export function metadata(page?: Page) {
  const url = page ? site + page + "/" : site;
  const title = page
    ? page + " | ChessGenius"
    : "Free Chess Game Analysis & Review | ChessGenius";
  const description =
    page === "Achievements"
      ? "Explore 48 chess achievements, from accurate games to creative checkmates. Save your progress in this browser with ChessGenius."
      : page === "Settings"
        ? "Customize your ChessGenius board colors, theme and sound settings."
        : "Analyze unlimited Chess.com and Lichess games for free with Stockfish 19. Check accuracy, compare three moves and retry mistakes. No account required.";
  return { title, url, description };
}
