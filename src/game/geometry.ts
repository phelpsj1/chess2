import type { Color, Square } from "./types";

export type Direction = readonly [file: number, rank: number];

export const STRAIGHT: Direction[] = [[1, 0], [-1, 0], [0, 1], [0, -1]];
export const DIAGONAL: Direction[] = [[1, 1], [1, -1], [-1, 1], [-1, -1]];
export const ALL_AROUND: Direction[] = [...STRAIGHT, ...DIAGONAL];
export const KNIGHT_JUMPS: Direction[] = [
  [1, 2], [2, 1], [2, -1], [1, -2], [-1, -2], [-2, -1], [-2, 1], [-1, 2],
];

export const fileOf = (square: Square) => square % 8;
export const rankOf = (square: Square) => Math.floor(square / 8);
export const squareAt = (file: number, rank: number): Square => rank * 8 + file;

/** The square one step away, or null if that leaves the board. */
export function step(from: Square, direction: Direction): Square | null {
  const file = fileOf(from) + direction[0];
  const rank = rankOf(from) + direction[1];
  return file < 0 || file > 7 || rank < 0 || rank > 7 ? null : squareAt(file, rank);
}

export function toName(square: Square): string {
  return "abcdefgh"[fileOf(square)] + (rankOf(square) + 1);
}

export function fromName(name: string): Square {
  const file = "abcdefgh".indexOf(name[0]);
  const rank = Number(name[1]) - 1;
  if (name.length !== 2 || file < 0 || !(rank >= 0 && rank <= 7)) {
    throw new Error(`Not a square: ${name}`);
  }
  return squareAt(file, rank);
}

export const other = (color: Color): Color => (color === "w" ? "b" : "w");
export const forward = (color: Color) => (color === "w" ? 1 : -1);
export const promotionRank = (color: Color) => (color === "w" ? 7 : 0);
