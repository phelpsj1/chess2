import { movesTo, rays } from "../board";
import { DIAGONAL } from "../geometry";
import type { GameState, Square, Variant } from "../types";

const attacks = (state: GameState, from: Square) => rays(state, from, DIAGONAL);

const basic: Variant = {
  name: "Basic",
  text: "Standard bishop.",
  actions: (state, from) => movesTo(state, from, attacks(state, from)),
  attacks,
};

export const bishopVariants = { basic };
