import { isInCheck, isKingSafe } from "./attacks";
import { actorSquare } from "./board";
import { castlingActions } from "./king";
import { transition } from "./transition";
import type { Action, GameState } from "./types";
import { variantOf } from "./variants";

/** Everything the pieces could do, before checking that the player's own king stays safe. */
export function candidates(state: GameState): Action[] {
  if (state.pending) {
    return state.pending.tiles.map((tile) => ({ type: "chooseReviveTile", tile }));
  }
  const actions = state.board.flatMap((piece, from) =>
    piece?.color === state.turn ? variantOf(state, piece).actions(state, from) : [],
  );
  return actions.concat(castlingActions(state, (s) => isInCheck(s, state.turn)));
}

/** The state after a candidate action, or null if it would leave the player's own king unsafe. */
export function transitionIfLegal(state: GameState, action: Action): GameState | null {
  const next = transition(state, action);
  const from = actorSquare(action);
  // Both tiles were proven safe before the queen revive was allowed.
  if (from === null) return next;
  const { safetyStates } = variantOf(state, state.board[from]!);
  const boards = safetyStates?.(state, action) ?? [next];
  return boards.every((board) => isKingSafe(board, state.turn)) ? next : null;
}

/** Actions that earlier rules allowed here and the present ones do not. Never offered to a player. */
export function pastActions(state: GameState): Action[] {
  if (state.pending) return [];
  return state.board
    .flatMap((piece, from) =>
      piece?.color === state.turn ? (variantOf(state, piece).pastActions?.(state, from) ?? []) : [])
    .filter((action) => transitionIfLegal(state, action));
}

/** Every legal action by the pieces, ignoring whether the game is already drawn. */
export function legalActionsIgnoringDraws(state: GameState): Action[] {
  return candidates(state).filter((action) => transitionIfLegal(state, action));
}
