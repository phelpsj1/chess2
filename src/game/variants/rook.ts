import { movesTo, rays } from "../board";
import { STRAIGHT } from "../geometry";
import type { GameState, Square, Variant } from "../types";

const attacks = (state: GameState, from: Square) => rays(state, from, STRAIGHT);

const basic: Variant = {
  name: "Basic",
  text: "Standard rook.",
  actions: (state, from) => movesTo(state, from, attacks(state, from)),
  attacks,
};

export const rookVariants = { basic };
