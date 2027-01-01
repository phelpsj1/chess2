import type { Action, Color, GameState, MoveAction, Square } from "@/game";

/** A move lined up during the opponent's turn. It never leaves this browser before it is played. */
export interface Premove {
  from: Square;
  to: Square;
  color: Color;
  /** How many actions the game had when it was set. */
  at: number;
}

/** Where a piece is dropped to play a move. For an Outrider's double jump, the second tile. */
export const landing = (action: Action): Square | null =>
  action.type === "move" ? (action.then ?? action.to) : null;

/** The legal moves from one tile to another. Several mean the player has to pick one. */
export const movesBetween = (actions: Action[], from: Square, to: Square): MoveAction[] =>
  actions.filter((a): a is MoveAction => a.type === "move" && a.from === from && landing(a) === to);

/**
 * Whether a premove is still for this turn of the opponent, or for the player's turn right after it.
 * False if the player's move before it was taken back, if that turn has passed, or in another game.
 */
export function stillStands(premove: Premove, { log, turn }: GameState, viewer: unknown): boolean {
  if (!log || premove.color !== viewer || log.length < premove.at) return false;
  // Choosing the tile for a revived queen is not a turn
  const turns = log.slice(premove.at).filter((action) => action.type !== "chooseReviveTile").length;
  return turns === (turn === viewer ? 1 : 0);
}
