export const site = "https://malharbhide.github.io/ChessGenius/";
export const pages = ["Achievements", "Settings"] as const;
export type Page = (typeof pages)[number];

export const intro =
  "Review Chess.com and Lichess games for free with Stockfish 19. Check your accuracy, compare up to three moves and retry mistakes.";
export const guides = [
  {
    slug: "analyze-chess-games",
    link: "Review a Chess.com or Lichess game",
    title: "How to Analyze Chess.com and Lichess Games for Free",
    description:
      "Find a finished game by username or link, fix common import problems and practice mistakes from your own games with Stockfish 19.",
  },
  {
    slug: "chess-accuracy",
    link: "How chess accuracy is calculated",
    title: "Chess Accuracy and Move Grades Explained",
    description:
      "See how ChessGenius scores a move, why forced moves are excluded and how one blunder can affect your accuracy. Includes a worked example.",
  },
  {
    slug: "pgn-vs-fen",
    link: "Try a PGN and FEN example",
    title: "PGN vs FEN: How to Analyze a Chess Game or Position",
    description:
      "Open Paul Morphy’s Opera Game as a PGN or jump straight to the mate in two with a FEN. Try both examples on a free Stockfish analysis board.",
  },
  {
    slug: "chess-achievements",
    link: "How to unlock all 48 achievements",
    title: "How to Unlock All 48 Chess Achievements",
    description:
      "Find the exact move, accuracy and checkmate goals for every ChessGenius achievement. Learn which games count and how to back up your progress.",
  },
] as const;

export function metadata(page?: Page) {
  const url = page ? site + page + "/" : site;
  const title = page
    ? page + " | ChessGenius"
    : "Free Chess Game Analyzer for Chess.com & Lichess | ChessGenius";
  const description =
    page === "Achievements"
      ? "Explore 48 chess achievements, from accurate games to creative checkmates. Save your progress in this browser with ChessGenius."
      : page === "Settings"
        ? "Customize your ChessGenius board colors, theme and sound settings."
        : "Get unlimited free game reviews with Stockfish 19. Enter a Chess.com or Lichess username, paste a PGN or try a FEN position. No sign-up required.";
  return { title, url, description };
}

export function structuredData(meta: ReturnType<typeof metadata>) {
  const common = {
    "@context": "https://schema.org",
    url: meta.url,
    description: meta.description,
  };
  if (meta.url !== site)
    return { ...common, "@type": "WebPage", name: meta.title };
  return {
    ...common,
    "@type": "WebApplication",
    name: "ChessGenius",
    applicationCategory: "GameApplication",
    operatingSystem: "Any",
    isAccessibleForFree: true,
    offers: { "@type": "Offer", price: "0", priceCurrency: "USD" },
  };
}
