import { movesTo, steps } from "../board";
import { KNIGHT_JUMPS } from "../geometry";
import type { GameState, Square, Variant } from "../types";

const attacks = (_state: GameState, from: Square) => steps(from, KNIGHT_JUMPS);

const basic: Variant = {
  name: "Basic",
  text: "Standard knight.",
  actions: (state, from) => movesTo(state, from, attacks(state, from)),
  attacks,
};

export const knightVariants = { basic };
