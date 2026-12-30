import { movesTo, rays } from "../board";
import { ALL_AROUND } from "../geometry";
import type { GameState, Square, Variant } from "../types";

const attacks = (state: GameState, from: Square) => rays(state, from, ALL_AROUND);

const basic: Variant = {
  name: "Basic",
  text: "Standard queen.",
  actions: (state, from) => movesTo(state, from, attacks(state, from)),
  attacks,
};

export const queenVariants = { basic };
