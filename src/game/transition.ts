import { actorSquare, cloneState, resolveMove, revive } from "./board";
import { other } from "./geometry";
import type { Action, GameState } from "./types";
import { variantOf } from "./variants";

/** Carries out an action without recording history. Assumes the action is legal. */
export function transition(state: GameState, action: Action): GameState {
  const draft = cloneState(state);
  draft.lastMove = action;

  // The opponent only picks a tile here, then takes their normal turn.
  if (action.type === "chooseReviveTile") {
    revive(draft, state.pending!.color, "q", action.tile);
    draft.pending = null;
    return draft;
  }

  draft.lastCapture = null;
  draft.enPassant = null;
  const actor = state.board[actorSquare(action)!];
  if (!actor) throw new Error("No piece there to act");

  const { resolve } = variantOf(state, actor);
  if (resolve) resolve(draft, action, state);
  else if (action.type === "move") resolveMove(draft, action.from, action.to);

  const quiet = action.type === "swap" || (action.type === "move" && actor.type !== "p" && !draft.lastCapture);
  draft.halfmoves = quiet ? state.halfmoves + 1 : 0;
  // The same as the other player's turn, except that a finishing blast is played after the game is won
  draft.turn = other(actor.color);
  return draft;
}
