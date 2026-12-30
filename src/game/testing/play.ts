import { applyAction, fromName, legalActions, toName } from "..";
import type { Action, GameState, MoveAction } from "../types";

export const sq = fromName;

/** The piece on a named tile. */
export const at = (state: GameState, name: string) => state.board[sq(name)];

const sameAction = (a: Action, b: Action) => {
  const text = (action: Action) => JSON.stringify(Object.entries(action).sort());
  return text(a) === text(b);
};

export const isLegal = (state: GameState, action: Action) =>
  legalActions(state).some((a) => sameAction(a, action));

/** Applies an action, failing if the engine does not offer it. */
export function act(state: GameState, action: Action): GameState {
  if (!isLegal(state, action)) throw new Error(`Illegal: ${JSON.stringify(action)}`);
  return applyAction(state, action);
}

export const move = (from: string, to: string, extra: Partial<MoveAction> = {}): Action => ({
  type: "move",
  from: sq(from),
  to: sq(to),
  ...extra,
});

/** Plays plain moves written like "e2e4". */
export const play = (state: GameState, ...moves: string[]) =>
  moves.reduce((s, m) => act(s, move(m.slice(0, 2), m.slice(2))), state);

/** Names of the tiles a piece can move to, sorted, without repeats. */
export function targets(state: GameState, from: string): string[] {
  const found = legalActions(state).flatMap((a) =>
    a.type === "move" && a.from === sq(from) ? [toName(a.to)] : [],
  );
  return [...new Set(found)].sort();
}
