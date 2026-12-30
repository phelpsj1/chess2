import { cloneState, movesTo, relocate, resolveMove, steps } from "./board";
import { ALL_AROUND, squareAt } from "./geometry";
import type { Action, GameState, Variant } from "./types";

export const king: Variant = {
  name: "King",
  text: "Standard king.",
  actions: (state, from) => movesTo(state, from, steps(from, ALL_AROUND)),
  attacks: (_state, from) => steps(from, ALL_AROUND),
  resolve(draft, action) {
    if (action.type !== "move") return;
    const { from, to } = action;
    resolveMove(draft, from, to);
    if (to - from === 2) relocate(draft, from + 3, from + 1);
    if (from - to === 2) relocate(draft, from - 4, from - 1);
  },
};

/** Castling, except for the final king safety check that every action gets. */
export function castlingActions(
  state: GameState,
  inCheck: (state: GameState) => boolean,
): Action[] {
  const rights = state.castling[state.turn];
  if ((!rights.k && !rights.q) || inCheck(state)) return [];
  const home = squareAt(4, state.turn === "w" ? 0 : 7);
  const actions: Action[] = [];

  const tryCastle = (allowed: boolean, direction: 1 | -1, mustBeEmpty: number[]) => {
    if (!allowed || mustBeEmpty.some((offset) => state.board[home + offset])) return;
    // Put the king on the tile it crosses, so every kind of attack is seen.
    const crossing = cloneState(state);
    relocate(crossing, home, home + direction);
    if (!inCheck(crossing)) actions.push({ type: "move", from: home, to: home + 2 * direction });
  };
  tryCastle(rights.k, 1, [1, 2]);
  tryCastle(rights.q, -1, [-1, -2, -3]);
  return actions;
}
