import { findKing, kill } from "./board";
import { fileOf, other, rankOf } from "./geometry";
import type { Action, GameState, Square } from "./types";

const distance = (a: Square, b: Square) =>
  Math.max(Math.abs(fileOf(a) - fileOf(b)), Math.abs(rankOf(a) - rankOf(b)));

/** Tiles hit by a blast, not counting the piece's own tile. Blockers do not matter. */
export function blastArea(from: Square, radius: number): Square[] {
  return Array.from({ length: 64 }, (_, square) => square).filter(
    (square) => square !== from && distance(from, square) <= radius,
  );
}

/** True if the piece could destroy the enemy king without destroying its own. */
export function blastGivesCheck(state: GameState, from: Square, radius: number): boolean {
  const { color } = state.board[from]!;
  const target = findKing(state, other(color));
  const own = findKing(state, color);
  if (target === null || distance(from, target) > radius) return false;
  return own === null || distance(from, own) > radius;
}

export const blastAction = (from: Square): Action => ({ type: "blast", from });

/** Sacrifices the piece and destroys everything around it except flipped rooks. */
export function resolveBlast(draft: GameState, from: Square, radius: number): void {
  kill(draft, from);
  for (const square of blastArea(from, radius)) {
    const piece = draft.board[square];
    if (piece && !piece.flipped) kill(draft, square);
  }
}
