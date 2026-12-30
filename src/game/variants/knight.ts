import { blastAction, resolveBlast } from "../blast";
import { cloneState, movesTo, relocate, resolveMove, steps } from "../board";
import { KNIGHT_JUMPS, step } from "../geometry";
import type { GameState, Square, Variant } from "../types";

const attacks = (_state: GameState, from: Square) => steps(from, KNIGHT_JUMPS);

const basic: Variant = {
  name: "Basic",
  text: "Standard knight.",
  actions: (state, from) => movesTo(state, from, attacks(state, from)),
  attacks,
};

const ambusher: Variant = {
  ...basic,
  name: "Ambusher",
  text: "After capturing, it may jump straight back to the tile it came from.",
  actions: (state, from) =>
    movesTo(state, from, attacks(state, from)).flatMap((move) =>
      state.board[move.to] ? [move, { ...move, returnHome: true }] : [move],
    ),
  resolve(draft, action) {
    if (action.type !== "move") return;
    resolveMove(draft, action.from, action.to);
    if (action.returnHome) relocate(draft, action.to, action.from);
  },
  /** The king must be safe after the capture and again after the return. */
  safetyStates(state, action) {
    if (action.type !== "move" || !action.returnHome) return null;
    const captured = cloneState(state);
    resolveMove(captured, action.from, action.to);
    const returned = cloneState(captured);
    relocate(returned, action.to, action.from);
    return [captured, returned];
  },
};

/** Tiles reachable by repeating a jump whose first landing tile is empty. */
function doubleJumps(state: GameState, from: Square): { via: Square; to: Square }[] {
  return KNIGHT_JUMPS.flatMap((jump) => {
    const via = step(from, jump);
    if (via === null || state.board[via]) return [];
    const to = step(via, jump);
    return to === null ? [] : [{ via, to }];
  });
}

const outrider: Variant = {
  name: "Outrider",
  text: "After landing on an empty tile, it may make the same jump once more in the same direction.",
  actions: (state, from) => [
    ...basic.actions(state, from),
    ...doubleJumps(state, from).flatMap(({ via, to }) =>
      movesTo(state, from, [to]).map((move) => ({ ...move, to: via, then: to })),
    ),
  ],
  attacks: (state, from) => [
    ...attacks(state, from),
    ...doubleJumps(state, from).map(({ to }) => to),
  ],
  resolve(draft, action) {
    if (action.type === "move") resolveMove(draft, action.from, action.then ?? action.to);
  },
};

const REAPER_RADIUS = 1;

const reaper: Variant = {
  ...basic,
  name: "Reaper",
  text: "May sacrifice itself to destroy every piece within 1 tile, yours included. An enemy king in range is in check.",
  blastRadius: REAPER_RADIUS,
  actions: (state, from) => [...basic.actions(state, from), blastAction(from)],
  resolve(draft, action) {
    if (action.type === "move") resolveMove(draft, action.from, action.to);
    if (action.type === "blast") resolveBlast(draft, action.from, REAPER_RADIUS);
  },
};

export const knightVariants = { basic, ambusher, outrider, reaper };
