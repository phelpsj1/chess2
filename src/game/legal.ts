import { isInCheck, isKingSafe } from "./attacks";
import { actorSquare } from "./board";
import { castlingActions } from "./king";
import { transition } from "./transition";
import type { Action, GameState } from "./types";
import { variantOf } from "./variants";

function candidates(state: GameState): Action[] {
  if (state.pending) {
    return state.pending.tiles.map((tile) => ({ type: "chooseReviveTile", tile }));
  }
  const actions = state.board.flatMap((piece, from) =>
    piece?.color === state.turn ? variantOf(state, piece).actions(state, from) : [],
  );
  return actions.concat(castlingActions(state, (s) => isInCheck(s, state.turn)));
}

function isSafe(state: GameState, action: Action): boolean {
  const from = actorSquare(action);
  // Both tiles were proven safe before the queen revive was allowed.
  if (from === null) return true;
  const { safetyStates } = variantOf(state, state.board[from]!);
  const boards = safetyStates?.(state, action) ?? [transition(state, action)];
  return boards.every((board) => isKingSafe(board, state.turn));
}

/** Every legal action by the pieces, ignoring whether the game is already drawn. */
export function legalActionsIgnoringDraws(state: GameState): Action[] {
  return candidates(state).filter((action) => isSafe(state, action));
}
