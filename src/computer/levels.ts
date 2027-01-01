export type Level = "easy" | "medium" | "hard";

interface Strength {
  name: string;
  /**
   * How many turns it looks ahead, its own included. After that it only follows captures, so at 1 it
   * can miss a checkmate. Counted in turns rather than time, so that a level plays the same on a slow
   * phone as on a fast laptop.
   */
  depth: number;
  /**
   * How much worse than the best its move may be on its most careless turn, in hundredths of a pawn.
   * Most turns are far more careful. Below the worth of a piece, so it never gives one away knowingly.
   */
  slip: number;
}

export const LEVELS: Record<Level, Strength> = {
  easy: { name: "Easy", depth: 1, slip: 250 },
  medium: { name: "Medium", depth: 2, slip: 100 },
  hard: { name: "Hard", depth: 6, slip: 0 },
};
export const DEFAULT_LEVEL: Level = "medium";

export const isLevel = (value: unknown): value is Level =>
  typeof value === "string" && Object.hasOwn(LEVELS, value);
