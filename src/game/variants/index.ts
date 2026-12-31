import { king } from "../king";
import type { Draft, GameState, Piece, Variant } from "../types";
import { bishopVariants } from "./bishop";
import { knightVariants } from "./knight";
import { pawnVariants } from "./pawn";
import { queenVariants } from "./queen";
import { rookVariants } from "./rook";

export const VARIANTS = {
  p: pawnVariants,
  r: rookVariants,
  n: knightVariants,
  b: bishopVariants,
  q: queenVariants,
};

export type DraftType = keyof typeof VARIANTS;

export function getVariant(type: DraftType, id: string): Variant {
  return (VARIANTS[type] as Record<string, Variant>)[id];
}

export function variantOf(state: GameState, piece: Piece): Variant {
  if (piece.type === "k") return king;
  return getVariant(piece.type, state.drafts[piece.color][piece.type]);
}

/** The ids of every power a piece type has ever had, retired ones included. */
export function allPowers<T extends DraftType>(type: T): Draft[T][] {
  return Object.keys(VARIANTS[type]).filter((id) => id !== "basic") as Draft[T][];
}

/** The ids a player may draft for a piece type. */
export function draftOptions<T extends DraftType>(type: T): Draft[T][] {
  return allPowers(type).filter((id) => !getVariant(type, id).retired);
}
