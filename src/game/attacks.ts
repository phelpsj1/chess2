import { blastGivesCheck } from "./blast";
import { findKing } from "./board";
import { other } from "./geometry";
import type { Color, GameState, Square } from "./types";
import { variantOf } from "./variants";

function givesCheck(state: GameState, from: Square, king: Square): boolean {
  const { attacks, blastRadius } = variantOf(state, state.board[from]!);
  return (!!blastRadius && blastGivesCheck(state, from, blastRadius)) || attacks(state, from).includes(king);
}

/** Enemy pieces giving check to `color`'s king. */
export function checkers(state: GameState, color: Color): Square[] {
  const king = findKing(state, color);
  if (king === null) return [];
  return state.board.flatMap((piece, from) =>
    piece?.color === other(color) && givesCheck(state, from, king) ? [from] : [],
  );
}

/** The same as having any checkers, but stops at the first, because the computer asks this constantly. */
export function isInCheck(state: GameState, color: Color): boolean {
  const king = findKing(state, color);
  return king !== null &&
    state.board.some((piece, from) => piece?.color === other(color) && givesCheck(state, from, king));
}

/** False if the king is in check or has been destroyed. */
export function isKingSafe(state: GameState, color: Color): boolean {
  return findKing(state, color) !== null && !isInCheck(state, color);
}
