import { findKing } from "./board";
import { other } from "./geometry";
import type { Color, GameState, Square } from "./types";
import { variantOf } from "./variants";

/** Enemy pieces giving check to `color`'s king. */
export function checkers(state: GameState, color: Color): Square[] {
  const king = findKing(state, color);
  if (king === null) return [];
  const found: Square[] = [];
  state.board.forEach((piece, from) => {
    if (piece?.color !== other(color)) return;
    if (variantOf(state, piece).attacks(state, from).includes(king)) found.push(from);
  });
  return found;
}

export function isInCheck(state: GameState, color: Color): boolean {
  return checkers(state, color).length > 0;
}

/** False if the king is in check or has been destroyed. */
export function isKingSafe(state: GameState, color: Color): boolean {
  return findKing(state, color) !== null && !isInCheck(state, color);
}
