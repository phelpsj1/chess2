/** What a player would notice about a change. */
export interface Change {
  kind: "Rules" | "New" | "Better";
  text: string;
  /** The `RULES_VERSION` this change brought in. A test checks that the current one is listed. */
  rulesVersion?: number;
}

export interface ChangeDay {
  /** The day it went live, in US Central time, as YYYY-MM-DD. */
  date: string;
  changes: Change[];
}

/**
 * What changed in the game, newest first, for players. Add to it in the pull request that makes the
 * change. Leave out work a player would not notice, such as tests and hosting.
 */
export const CHANGELOG: ChangeDay[] = [
  {
    date: "2027-01-01",
    changes: [
      {
        kind: "Rules",
        rulesVersion: 6,
        text: "Trickster can now trade places with one of your pawns too, at any distance, but the pawn dies. Trading with any other piece still costs nothing. A player suggested this.",
      },
    ],
  },
  {
    date: "2026-12-31",
    changes: [
      {
        kind: "Rules",
        rulesVersion: 5,
        text: "Trickster now trades places with one of your other pieces, at any distance, and nothing is lost. Before, it had to sacrifice the piece. It can’t trade with a pawn or the king. A player suggested this.",
      },
      { kind: "Better", text: "Premoves show every tile the piece could go to, and the piece moves there on your board at once. You can line up several in a row. Right-click, or press Cancel, to take them back." },
      { kind: "New", text: "Premoves: line up your next move while your opponent is thinking, and it plays as soon as it’s your turn. If it isn’t legal by then, nothing happens. Works in online games and against the computer. A player suggested this." },
      { kind: "New", text: "Pick how hard the computer plays: Easy, Medium or Hard. Hard is the computer as it was before. A player suggested this." },
      { kind: "New", text: "Powers, captures and the end of a game have ink animations on the board. They also play when you step forward through old moves." },
      { kind: "New", text: "This page, which lists what has changed in the game." },
      {
        kind: "Rules",
        rulesVersion: 4,
        text: "Vaulter replaces Stonewall as a rook power. It can jump over one friendly piece, but it can’t capture with that jump. Games begun with Stonewall keep it.",
      },
      {
        kind: "Rules",
        rulesVersion: 3,
        text: "Ambusher can capture pawns again, but it must stay on that tile. After any other capture it can still jump back. A player suggested this.",
      },
    ],
  },
  {
    date: "2026-12-30",
    changes: [
      { kind: "Rules", rulesVersion: 2, text: "Ambusher can no longer capture pawns. This lasted less than a day." },
      { kind: "Rules", text: "Outrider can no longer capture on its second jump." },
      { kind: "Rules", text: "When a Reaper or Regent helps give checkmate, the winner can set it off to destroy the king. The result stays the same." },
      { kind: "New", text: "Play against the computer. Later the same day, it learned to think further ahead." },
      { kind: "New", text: "Every power has its own piece art, so you can tell them apart on the board." },
      { kind: "New", text: "Each power has a moving example, on the draft screen and on the page of all powers." },
      { kind: "New", text: "A Reaper’s blast plays a full-screen manga scene. Animations on the board replaced it the next day." },
      { kind: "New", text: "Pieces slide when they move, and powers have their own animations." },
      { kind: "New", text: "A move list, with arrows to look back through the game." },
      { kind: "New", text: "Draw arrows and mark tiles with the right mouse button or the pencil button. Only you can see them." },
      { kind: "New", text: "Offer your opponent a draw." },
      { kind: "New", text: "A Feedback button, for telling us what to fix or change." },
      { kind: "Better", text: "Your opponent’s moves show up almost at once in online games." },
      { kind: "Better", text: "The game fits phones, both upright and sideways." },
      { kind: "Better", text: "Popups show the result, draw offers and promotion choices, and ask before you resign." },
      { kind: "Better", text: "Links to a game are shorter, with a 6-character code." },
      { kind: "Better", text: "The game no longer points out when a king is in check. You have to spot it." },
      { kind: "New", text: "The first version of Chess Two: 15 powers, for two players on one device or by a shared link." },
    ],
  },
];
