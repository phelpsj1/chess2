import { positionKey } from "./result";
import { transition } from "./transition";
import type { Action, GameState } from "./types";

/**
 * Returns the state after an action, leaving the input unchanged.
 * Callers must pass an action from `legalActions`.
 */
export function applyAction(state: GameState, action: Action): GameState {
  const next = transition(state, action);
  if (state.log) next.log = [...state.log, action];
  if (next.pending) return next;
  return { ...next, history: [...state.history, positionKey(next)] };
}
