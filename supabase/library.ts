// Task library and baseline menus. Source of truth for supabase/03-library.sql:
// edit here, then run `deno run tools/gen-library.ts` and `deno run tools/check-menus.ts`.
// Level 5 = pitched for a 1500 Lichess classical player.
import { Chess } from "npm:chess.js@1.4.0";

export type Area = "play" | "tactics" | "endgames" | "strategy" | "openings";

export interface Task {
  id: string;
  area: Area;
  title: string;
  detail: string;
  url: string;
  minutes: number;
  level: number;
}

export interface Menu {
  core: string[];
  extra: string[];
}

const L = "https://lichess.org";
const posUrl = (fen: string) => `${L}/analysis/standard/${fen.replaceAll(" ", "_")}`;

/** Analysis board at a hand-set position; throws if the FEN is not legal. */
export function fen(f: string): string {
  new Chess(f); // validates
  return posUrl(f);
}

/** Analysis board after a move sequence in SAN; throws on an illegal move. */
export function line(moves: string, explorer = false): string {
  const c = new Chess();
  for (const m of moves.trim().split(/\s+/)) c.move(m);
  return posUrl(c.fen()) + (explorer ? "#explorer" : "");
}

const vsComputer = "use Continue from here to play the computer";

export const tasks: Task[] = [
  // ---------------------------------------------------------------- play
  {
    id: "play-slow-1", area: "play", minutes: 55, level: 5,
    title: "Slow game, annotated",
    url: `${L}/`,
    detail: "Play a rated 15+15 game on Lichess, set up with Create a game (30+0 from the quick-pairing grid also counts as classical but runs longer). " +
      "Straight afterwards, before any engine, write what you were thinking at 3 to 5 key moments; then run the computer analysis and note where it disagrees. " +
      "Done when your notes, the engine comparison and one lesson for next time are written down.",
  },
  {
    id: "play-slow-2", area: "play", minutes: 55, level: 5,
    title: "Slow game with a blunder check, annotated",
    url: `${L}/`,
    detail: "Play a rated 15+15 game (or 30+0), and before every move after the opening look for your opponent's checks, captures and threats. " +
      "Afterwards, before any engine, write your thoughts at 3 to 5 key moments, then compare them with the computer analysis. " +
      "Done when the notes are written and you have counted how many moves you played without the blunder check.",
  },
  {
    id: "play-slow-30", area: "play", minutes: 80, level: 5,
    title: "Long game (30+0), annotated",
    url: `${L}/`,
    detail: "Play a rated 30+0 game and use your time: aim to spend at least two minutes on every move that changes the pawn structure or trades pieces. " +
      "Afterwards, write your thoughts at 3 to 5 key moments before checking with the engine. " +
      "Done when the game is annotated and you have noted how much time you had left at move 25.",
  },
  {
    id: "play-review-archive", area: "play", minutes: 40, level: 5,
    title: "Annotate an old loss",
    url: `${L}/@/sleepytubes1/all`,
    detail: "Pick a classical or rapid loss from your Lichess games that you have never looked at again. " +
      "Without an engine, find the move where the game turned and write what you thought then and what you would play now; then check with the computer analysis. " +
      "Done when you have named the turning point and the habit that caused it.",
  },
  {
    id: "play-blunder-hunt", area: "play", minutes: 45, level: 5,
    title: "Sort your mistakes from five games",
    url: `${L}/@/sleepytubes1/all`,
    detail: "Open the computer analysis of your last five slow or rapid games and list every blunder and mistake. " +
      "Sort each one as a missed tactic, a piece left hanging, a wrong plan or a clock problem. " +
      "Done when the list is sorted and you have written which kind came up most.",
  },
  {
    id: "play-rapid-routine", area: "play", minutes: 35, level: 4,
    title: "Rapid game with a thinking routine",
    url: `${L}/`,
    detail: "Play a rated 15+10 rapid game and, on every move after the opening, ask what your opponent's last move threatens before choosing your own. " +
      "Afterwards, mark any move where you skipped the question and check those moves with the engine. " +
      "Done when the game is played and the skipped moves are checked.",
  },
  {
    id: "play-clock-review", area: "play", minutes: 30, level: 4,
    title: "Where did your clock go?",
    url: `${L}/@/sleepytubes1/all`,
    detail: "Open your last three slow games and look at the move times shown in the analysis board. " +
      "Find the move where you spent longest and the quickest move that lost material, and decide whether the time was well spent. " +
      "Done when you have written one rule for using your clock next game.",
  },

  // ------------------------------------------------------------- tactics
  {
    id: "tac-check-storm", area: "tactics", minutes: 20, level: 5,
    title: "Tactics check, part 1: timed",
    url: `${L}/storm`,
    detail: "Play three Puzzle Storm runs of three minutes each, with a short break between, and look through the puzzles you missed after each run. " +
      "Record the score of each run and your best. " +
      "Done when all three scores are written down.",
  },
  {
    id: "tac-check-long", area: "tactics", minutes: 40, level: 6,
    title: "Tactics check, part 2: harder, untimed",
    url: `${L}/training/long`,
    detail: "Set the puzzle difficulty to Harder, then solve 15 long puzzles with no time pressure, calculating each line to the end before you move. " +
      "For each one write solved or failed and roughly how long it took. " +
      "Done when you have your score out of 15 and your total time.",
  },
  {
    id: "tac-fork-1", area: "tactics", minutes: 30, level: 5,
    title: "Forks",
    url: `${L}/training/fork`,
    detail: "Solve 25 fork puzzles, and before each move name the two targets you are hitting. " +
      "Replay the solution of any you fail until you can see why it works. " +
      "Done after 25 puzzles, with your success rate noted.",
  },
  {
    id: "tac-pin-1", area: "tactics", minutes: 30, level: 5,
    title: "Pins",
    url: `${L}/training/pin`,
    detail: "Solve 25 pin puzzles, and in each one say whether the pin is absolute (to the king) or relative before you move. " +
      "Replay the solution of any you fail. " +
      "Done after 25 puzzles, with your success rate noted.",
  },
  {
    id: "tac-hanging-1", area: "tactics", minutes: 20, level: 4,
    title: "Loose pieces, at speed",
    url: `${L}/training/hangingPiece`,
    detail: "Solve 30 hanging-piece puzzles as quickly as you can while staying accurate. " +
      "The aim is to make spotting undefended pieces automatic, for your opponent's pieces and your own. " +
      "Done after 30 puzzles, with your success rate noted.",
  },
  {
    id: "tac-mate3-1", area: "tactics", minutes: 30, level: 6,
    title: "Mate in three",
    url: `${L}/training/mateIn3`,
    detail: "Solve 15 mate-in-three puzzles, working out the full line, including the defender's best replies, before you touch a piece. " +
      "If you move and then find you had not seen the mate, count it as a fail. " +
      "Done after 15 puzzles, with your honest score noted.",
  },
  {
    id: "tac-deflection-1", area: "tactics", minutes: 30, level: 6,
    title: "Deflection",
    url: `${L}/training/deflection`,
    detail: "Solve 20 deflection puzzles, and before moving name the defender you are pulling away and what it was guarding. " +
      "Replay the solution of any you fail. " +
      "Done after 20 puzzles, with your success rate noted.",
  },
  {
    id: "tac-quiet-1", area: "tactics", minutes: 35, level: 7,
    title: "Quiet moves",
    url: `${L}/training/quietMove`,
    detail: "Solve 15 quiet-move puzzles, where the winning move is not a check or capture. " +
      "Give each one at least two minutes of looking before you move. " +
      "Done after 15 puzzles, with a note of which ones surprised you.",
  },
  {
    id: "tac-defence-1", area: "tactics", minutes: 30, level: 6,
    title: "Find the defence",
    url: `${L}/training/defensiveMove`,
    detail: "Solve 20 defensive-move puzzles, where the task is to stop your opponent's threat rather than win material. " +
      "Before moving, say out loud what the threat is. " +
      "Done after 20 puzzles, with your success rate noted.",
  },
  {
    id: "tac-streak-1", area: "tactics", minutes: 15, level: 5,
    title: "Puzzle Streak",
    url: `${L}/streak`,
    detail: "Play Puzzle Streak, where the puzzles get harder until your first mistake. " +
      "Take your time on every puzzle; there is no clock. " +
      "Done after one or two runs, with your best streak written down.",
  },

  // ------------------------------------------------------------ endgames
  {
    id: "end-chk-mates", area: "endgames", minutes: 10, level: 4,
    title: "Endgame check: queen and rook mates",
    url: fen("8/8/8/4k3/8/8/8/3QK3 w - - 0 1"),
    detail: `From this position, ${vsComputer} at level 8 and mate with king and queen. ` +
      "Then edit the board to swap the queen for a rook and mate again. " +
      "Done when you have recorded, for each, whether you mated within 50 moves.",
  },
  {
    id: "end-chk-opposition", area: "endgames", minutes: 10, level: 5,
    title: "Endgame check: king and pawn, the opposition",
    url: fen("8/8/8/4k3/8/4K3/4P3/8 b - - 0 1"),
    detail: `With Black to move this is a win for White: ${vsComputer} at level 8, take White and promote. ` +
      "Then edit the board so White is to move, take Black, and hold the draw. " +
      "Done when you have recorded each result as won, held or not.",
  },
  {
    id: "end-chk-rookpawn", area: "endgames", minutes: 10, level: 5,
    title: "Endgame check: the rook-pawn draw",
    url: fen("7k/8/5K2/7P/8/8/8/8 w - - 0 1"),
    detail: `Take Black and ${vsComputer} at level 8: hold the draw without letting your king be driven from the corner. ` +
      "Then edit the board to give White a light-squared bishop and hold again. " +
      "Done when you have recorded both results as held or not.",
  },
  {
    id: "end-chk-lucena", area: "endgames", minutes: 13, level: 6,
    title: "Endgame check: Lucena position",
    url: fen("1K1k4/1P6/8/8/8/8/r7/2R5 w - - 0 1"),
    detail: `Take White and ${vsComputer} at level 8: promote the pawn or win Black's rook. ` +
      "If it goes wrong, reset and try once more. " +
      "Done when you have recorded whether you won it, and on which attempt.",
  },
  {
    id: "end-chk-philidor", area: "endgames", minutes: 12, level: 6,
    title: "Endgame check: Philidor defence",
    url: fen("4k3/7R/1r6/3KP3/8/8/8/8 b - - 0 1"),
    detail: `Take Black and ${vsComputer} at level 8: hold the draw by keeping your rook on its third rank until the pawn advances, then checking from behind. ` +
      "Play until the draw is clear or the pawn promotes. " +
      "Done when you have recorded the result as held or not.",
  },
  {
    id: "end-kp-puzzles", area: "endgames", minutes: 30, level: 5,
    title: "Pawn endings, puzzles",
    url: `${L}/training/pawnEndgame`,
    detail: "Solve 20 pawn-ending puzzles, counting tempi (who gets there first) before each move. " +
      "Replay the solution of any you fail. " +
      "Done after 20 puzzles, with your success rate noted.",
  },
  {
    id: "end-rook-puzzles", area: "endgames", minutes: 30, level: 6,
    title: "Rook endings, puzzles",
    url: `${L}/training/rookEndgame`,
    detail: "Solve 20 rook-ending puzzles, and before each move check where your rook is most active and where your king belongs. " +
      "Replay the solution of any you fail. " +
      "Done after 20 puzzles, with your success rate noted.",
  },
  {
    id: "end-practice-pawns", area: "endgames", minutes: 40, level: 4,
    title: "Lichess Practice: pawn endgames",
    url: `${L}/practice`,
    detail: "Work through the lessons in the Pawn Endgames section of Lichess Practice, playing each position out until the goal is met. " +
      "Repeat any lesson you needed more than two tries for. " +
      "Done when every lesson in the section shows as complete.",
  },
  {
    id: "end-outside-passer", area: "endgames", minutes: 30, level: 6,
    title: "Winning with an outside passed pawn",
    url: fen("8/8/3k2p1/7p/P2K4/6PP/8/8 w - - 0 1"),
    detail: `Take White and ${vsComputer} at level 8: use the a-pawn to pull Black's king away, then win the kingside pawns. ` +
      "If you fail, reset and work out the race of tempi before trying again. " +
      "Done when you have won it, or after three attempts with a note of where it slipped.",
  },
  {
    id: "end-qvp", area: "endgames", minutes: 25, level: 6,
    title: "Queen against a pawn on the seventh",
    url: fen("7K/8/8/8/8/8/3pk3/7Q w - - 0 1"),
    detail: `Take White and ${vsComputer} at level 8: with checks, force Black's king in front of its pawn, bring your king one step closer, and repeat until you win the pawn. ` +
      "Then edit the board to move the black king and pawn one file left (a c-pawn) and find out why that is a draw while your king is so far away. " +
      "Done when you have won the first position and written one sentence on the second.",
  },

  // ------------------------------------------------------------ strategy
  {
    id: "str-french-bishop", area: "strategy", minutes: 35, level: 5,
    title: "French Advance: Black's plans from a master game",
    url: line("e4 e6 d4 d5 e5 c5 c3 Nc6 Nf3 Qb6", true),
    detail: "In the opening explorer, switch to the Masters database and open one of the top games Black won from this position. " +
      "Play through it from Black's side, pausing every few moves to note how Black attacks d4 and what happens to the light-squared bishop. " +
      "Done when you have written Black's three main ideas in that game.",
  },
  {
    id: "str-iqp", area: "strategy", minutes: 40, level: 6,
    title: "The isolated queen's pawn, from both sides",
    url: line("e4 c6 d4 d5 exd5 cxd5 c4 Nf6 Nc3 e6 Nf3 Be7 cxd5 Nxd5 Bd3 Nc6 O-O O-O Re1"),
    detail: `White has an isolated d-pawn: ${vsComputer} at level 5 as White and aim for active pieces and a kingside attack. ` +
      "Then play it as Black, blockading d5 and trading pieces. " +
      "Done when you have played both sides to move 30 and written one plan for each.",
  },
  {
    id: "str-outpost", area: "strategy", minutes: 30, level: 5,
    title: "Winning the d5 square",
    url: line("e4 c5 Nf3 d6 d4 cxd4 Nxd4 Nf6 Nc3 a6 Be2 e5 Nb3 Be7 O-O O-O Be3 Be6"),
    detail: `Black has a hole on d5: take White and ${vsComputer} at level 5, aiming to control d5 and settle a piece there. ` +
      "Before each move, ask which piece Black could use to contest d5 and whether you can trade it off. " +
      "Done at move 30 or when you have a knight on d5 that cannot be removed.",
  },
  {
    id: "str-own-plans", area: "strategy", minutes: 30, level: 5,
    title: "Plans in your own middlegames",
    url: `${L}/@/sleepytubes1/all`,
    detail: "Take two of your recent slow games and stop each at around move 18. " +
      "Write a plan for your side in two or three lines (which pieces to improve, which pawn break, which side to play on), then check the engine's top line against it. " +
      "Done when both plans are written and compared.",
  },
  {
    id: "str-majority", area: "strategy", minutes: 35, level: 6,
    title: "Making a passed pawn from a majority",
    url: line("e4 e5 Nf3 Nc6 Bb5 a6 Bxc6 dxc6 O-O f6 d4 exd4 Nxd4 c5 Nb3 Qxd1 Rxd1"),
    detail: `White has four pawns against three on the kingside and Black has the bishop pair: take White and ${vsComputer} at level 5. ` +
      "Aim to advance the majority with your king and pieces supporting it until you have a passed pawn. " +
      "Done when you have a passed pawn, or at move 40 with a note on what stopped you.",
  },
  {
    id: "str-minority", area: "strategy", minutes: 40, level: 7,
    title: "The minority attack",
    url: line("d4 d5 c4 e6 Nc3 Nf6 cxd5 exd5 Bg5 Be7 e3 O-O Bd3 Nbd7 Qc2 Re8 Nf3 c6 O-O"),
    detail: `Take White and ${vsComputer} at level 5: advance your b-pawn to b5 to give Black a weak queenside pawn, then attack it with your pieces. ` +
      "Watch for Black's counterplay on the kingside as you go. " +
      "Done when you have created a weak black pawn and won it or tied Black down to defending it, or at move 35.",
  },
  {
    id: "str-open-file", area: "strategy", minutes: 25, level: 5,
    title: "Fighting for the open e-file",
    url: line("e4 e6 d4 d5 exd5 exd5 Nf3 Nf6 Bd3 Bd6 O-O O-O Bg5 Bg4 Nbd2 Nbd7 c3 c6 Qc2"),
    detail: `A French Exchange position with the e-file open: take Black and ${vsComputer} at level 5. ` +
      "Aim to control the e-file, deciding at each step whether to double your rooks or trade them. " +
      "Done at move 30, with a note on who ended up owning the file and why.",
  },
  {
    id: "str-logical-chess", area: "strategy", minutes: 45, level: 5,
    title: "Book: one game from Logical Chess: Move by Move",
    url: `${L}/analysis`,
    detail: "Play through one game from Irving Chernev's Logical Chess: Move by Move on the analysis board, guessing each move for the winning side before reading on. " +
      "Score a point for each move you guess. " +
      "Done when the game is finished and you have written down the idea that surprised you most.",
  },

  // ------------------------------------------------------------ openings
  {
    id: "ope-french-map", area: "openings", minutes: 25, level: 5,
    title: "French: map White's third moves",
    url: line("e4 e6 d4 d5", true),
    detail: "In the opening explorer on the Lichess database, filter to ratings 1400 to 1800 and note how often White plays 3.e5, 3.exd5, 3.Nc3 and 3.Nd2. " +
      "For each, write one line on what you will play and the plan behind it. " +
      "Done when you have a one-page map of the four lines.",
  },
  {
    id: "ope-french-advance", area: "openings", minutes: 30, level: 5,
    title: "French Advance: play it out",
    url: line("e4 e6 d4 d5 e5"),
    detail: `Take Black and ${vsComputer} at level 5 three times, starting with ...c5 and ...Nc6 to pressure d4. ` +
      "After each game, note the first move where you were unsure. " +
      "Done after three games to move 20, with your notes.",
  },
  {
    id: "ope-french-exchange", area: "openings", minutes: 25, level: 5,
    title: "French Exchange: playing for a win as Black",
    url: line("e4 e6 d4 d5 exd5 exd5"),
    detail: `The pawns are symmetrical, so activity decides: take Black and ${vsComputer} at level 5, developing quickly and looking for chances to castle on the opposite side. ` +
      "Play two games. " +
      "Done after two games to move 20, with one setup you would use again.",
  },
  {
    id: "ope-french-nc3", area: "openings", minutes: 35, level: 6,
    title: "French: choose your answer to 3.Nc3",
    url: line("e4 e6 d4 d5 Nc3", true),
    detail: "Compare 3...Bb4 and 3...Nf6 in the opening explorer: look at how each scores and at the first few moves of the main lines. " +
      `Pick one, write its first five moves and its main plan, then ${vsComputer} at level 5 from here once. ` +
      "Done when the choice, the moves and the test game are written down.",
  },
  {
    id: "ope-scandi-qa5", area: "openings", minutes: 30, level: 5,
    title: "Against the Scandinavian: 3...Qa5",
    url: line("e4 d5 exd5 Qxd5 Nc3 Qa5"),
    detail: `Take White and ${vsComputer} at level 5 twice, using a simple setup: d4, Nf3, Bc4 or Bd2, and quick castling. ` +
      "Watch for chances to gain time by hitting the black queen. " +
      "Done after two games to move 20, with a note of the setup that felt best.",
  },
  {
    id: "ope-scandi-nf6", area: "openings", minutes: 25, level: 5,
    title: "Against the Scandinavian: 2...Nf6",
    url: line("e4 d5 exd5 Nf6", true),
    detail: "Use the opening explorer to choose a reply for White here (3.d4 is the simplest) and write down your first five moves. " +
      `Then ${vsComputer} at level 5 once as White. ` +
      "Done when the line and one test game are written down.",
  },
  {
    id: "ope-own-explorer", area: "openings", minutes: 20, level: 4,
    title: "Your openings in the explorer",
    url: `${L}/analysis#explorer`,
    detail: "In the opening explorer, open the Player tab and enter sleepytubes1. " +
      "Step through your main lines as White and as Black, noting your score in each and the move where you usually leave familiar ground. " +
      "Done when you have listed your best and worst-scoring line.",
  },
  {
    id: "ope-opening-puzzles", area: "openings", minutes: 20, level: 4,
    title: "Opening traps and tricks",
    url: `${L}/training/opening`,
    detail: "Solve 20 puzzles taken from the opening phase, looking for early tricks against undeveloped pieces and the uncastled king. " +
      "Note any that come from openings you play. " +
      "Done after 20 puzzles, with your success rate noted.",
  },
  {
    id: "ope-italian", area: "openings", minutes: 30, level: 5,
    title: "A quiet Italian as White",
    url: line("e4 e5 Nf3 Nc6 Bc4 Bc5 c3 Nf6 d3", true),
    detail: "This slow Italian setup suits players who want a solid game against 1...e5. " +
      "Look at the explorer's top replies for Black, write a plan for White's next five moves (castling, Re1, Nbd2 to f1 and g3), and play one test game against the computer from here. " +
      "Done when the plan and the test game are written down.",
  },
];

export const menus: Record<string, Menu> = {
  // Week 1: tactics check plus two baseline games.
  "2026-12-14": {
    core: [
      "play-slow-1", "play-slow-2",
      "tac-check-storm", "tac-check-long",
      "end-kp-puzzles",
      "str-outpost",
      "ope-own-explorer",
    ],
    extra: [
      "play-slow-30", "play-review-archive", "play-blunder-hunt", "play-rapid-routine", "play-clock-review",
      "tac-fork-1", "tac-pin-1", "tac-hanging-1", "tac-streak-1",
      "end-practice-pawns", "end-qvp",
      "str-french-bishop", "str-open-file", "str-logical-chess",
      "ope-french-map", "ope-scandi-qa5", "ope-opening-puzzles",
    ],
  },
  // Week 2: endgame check plus two baseline games.
  "2026-12-21": {
    core: [
      "play-slow-1", "play-slow-2",
      "tac-deflection-1", "tac-streak-1",
      "end-chk-mates", "end-chk-opposition", "end-chk-rookpawn", "end-chk-lucena", "end-chk-philidor",
      "str-open-file",
      "ope-opening-puzzles",
    ],
    extra: [
      "play-slow-30", "play-review-archive", "play-blunder-hunt",
      "tac-fork-1", "tac-mate3-1", "tac-quiet-1", "tac-defence-1",
      "end-rook-puzzles", "end-practice-pawns", "end-qvp",
      "str-iqp", "str-french-bishop", "str-logical-chess",
      "ope-french-advance", "ope-scandi-qa5", "ope-scandi-nf6",
    ],
  },
  // Week 3: two baseline games plus normal area work.
  "2026-12-28": {
    core: [
      "play-slow-1", "play-slow-2",
      "tac-mate3-1", "tac-pin-1",
      "end-outside-passer",
      "str-own-plans",
      "ope-french-map",
    ],
    extra: [
      "play-slow-30", "play-review-archive", "play-clock-review", "play-rapid-routine",
      "tac-quiet-1", "tac-deflection-1", "tac-streak-1",
      "end-rook-puzzles", "end-qvp", "end-chk-lucena", "end-chk-philidor",
      "str-iqp", "str-minority", "str-majority",
      "ope-french-nc3", "ope-french-exchange", "ope-italian", "ope-scandi-nf6",
    ],
  },
};
