export const medals = [
  { id: "cg-01", name: "Eureka!", description: "Play a Genius move." },
  {
    id: "cg-02",
    name: "Double Take",
    description: "Play 2 Genius moves in one game.",
  },
  {
    id: "cg-03",
    name: "Beautiful Mind",
    description: "Play 3 Genius moves in one game.",
  },
  {
    id: "cg-04",
    name: "Certified Genius",
    description: "Play 25 Genius moves across distinct games.",
  },
  {
    id: "cg-05",
    name: "Spectacular Start",
    description: "Play a Spectacular move.",
  },
  {
    id: "cg-06",
    name: "Showstopper",
    description: "Play 3 Spectacular moves in one game.",
  },
  {
    id: "cg-07",
    name: "Engine’s Favorite",
    description: "Play 15 Best moves in one game.",
  },
  {
    id: "cg-08",
    name: "On Fire",
    description: "Play 10 Smart or better moves in a row.",
  },
  {
    id: "cg-09",
    name: "Unstoppable",
    description: "Play 20 Smart or better moves in a row.",
  },
  {
    id: "cg-11",
    name: "Getting Sharp",
    description: "Reach 85% game accuracy.",
  },
  {
    id: "cg-12",
    name: "Sharpshooter",
    description: "Reach 90% game accuracy.",
  },
  {
    id: "cg-13",
    name: "Are You Human?",
    description: "Reach 95% game accuracy.",
  },
  {
    id: "cg-15",
    name: "Flawless Victory",
    description:
      "Win without an Inaccurate, Foolish, Idiotic, Deadly, Miss or Fumble move.",
  },
  {
    id: "cg-16",
    name: "Opening Specialist",
    description: "Reach 90% opening accuracy.",
  },
  {
    id: "cg-17",
    name: "Mastermind",
    description: "Reach 90% middlegame accuracy.",
  },
  {
    id: "cg-18",
    name: "Endgame Artist",
    description: "Reach 90% endgame accuracy.",
  },
  {
    id: "cg-19",
    name: "Complete Player",
    description: "Reach 85% accuracy in each of the three phases in one game.",
  },
  {
    id: "cg-20",
    name: "Consistency Is Key",
    description: "Reach 85% accuracy in 5 different games.",
  },
  { id: "cg-21", name: "Checkmate!", description: "Deliver checkmate." },
  {
    id: "cg-22",
    name: "Royal Execution",
    description: "Deliver mate by moving a queen.",
  },
  {
    id: "cg-23",
    name: "The Tower",
    description: "Deliver mate by moving a rook.",
  },
  {
    id: "cg-24",
    name: "Nightmare",
    description: "Deliver mate by moving a knight.",
  },
  {
    id: "cg-25",
    name: "Divine Intervention",
    description: "Deliver mate by moving a bishop.",
  },
  {
    id: "cg-26",
    name: "The People’s Champion",
    description: "Deliver mate by moving a pawn without promoting.",
  },
  {
    id: "cg-27",
    name: "Smothered",
    description:
      "Mate with a knight while the opposing king is boxed in by its own pieces.",
  },
  {
    id: "cg-28",
    name: "Speedrunner",
    description: "Deliver checkmate by move 10.",
  },
  {
    id: "cg-29",
    name: "No Escape",
    description: "Give check on 5 consecutive turns.",
  },
  {
    id: "cg-30",
    name: "Against All Odds",
    description:
      "Deliver mate while at least 5 material points behind just before the move.",
  },
  {
    id: "cg-31",
    name: "Google En Passant",
    description: "Capture a pawn en passant.",
  },
  {
    id: "cg-32",
    name: "Holy Hell!",
    description: "Deliver mate with an en passant capture.",
  },
  {
    id: "cg-33",
    name: "A New Queen",
    description: "Promote a pawn to a queen.",
  },
  {
    id: "cg-34",
    name: "Thinking Differently",
    description: "Promote a pawn to a rook, bishop or knight.",
  },
  {
    id: "cg-35",
    name: "Knightfall",
    description: "Deliver mate by promoting to a knight.",
  },
  {
    id: "cg-36",
    name: "Royal Family",
    description: "Have 3 queens of your color on the board at once.",
  },
  { id: "cg-37", name: "Long Live the King", description: "Castle queenside." },
  {
    id: "cg-38",
    name: "Castle Crashers",
    description: "Deliver mate by castling.",
  },
  {
    id: "cg-39",
    name: "Queenless Victory",
    description:
      "Win after losing your queen without capturing an opposing queen.",
  },
  {
    id: "cg-40",
    name: "The Long Game",
    description: "Finish a game lasting at least 100 full moves.",
  },
  {
    id: "cg-41",
    name: "Never Give Up",
    description: "Win after your evaluation falls to −5.00 or lower.",
  },
  {
    id: "cg-42",
    name: "Back From the Dead",
    description: "Win after the engine finds a forced mate against you.",
  },
  {
    id: "cg-43",
    name: "The Great Escape",
    description: "Draw after your evaluation falls to −8.00 or lower.",
  },
  {
    id: "cg-44",
    name: "Plot Armor",
    description: "Win despite playing at least 3 Idiotic moves.",
  },
  {
    id: "cg-45",
    name: "The Rollercoaster",
    description:
      "Win a game with at least 5 lead changes between +1.50 and −1.50.",
  },
  {
    id: "cg-46",
    name: "Redemption Arc",
    description:
      "Play a Genius move any time after an Idiotic move in the same game.",
  },
  {
    id: "cg-47",
    name: "David and Goliath",
    description: "Beat a player rated at least 300 points above you.",
  },
  {
    id: "cg-48",
    name: "Giant Slayer",
    description: "Beat a player rated at least 500 points above you.",
  },
  {
    id: "cg-49",
    name: "Living on the Edge",
    description: "Win with less than 1 second left on your recorded clock.",
  },
  {
    id: "cg-50",
    name: "The Perfect Storm",
    description: "Win with at least 90% accuracy and a Genius move.",
  },
] as const;
export type Medal = (typeof medals)[number];
export type MedalId = Medal["id"];
