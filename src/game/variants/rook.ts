import { movesTo, quietMovesTo, rays, resolveMove, revive, setSquare, steps } from "../board";
import { DIAGONAL, promotionRank, rankOf, STRAIGHT } from "../geometry";
import type { GameState, Square, Variant } from "../types";

const attacks = (state: GameState, from: Square) => rays(state, from, STRAIGHT);

const basic: Variant = {
  name: "Basic",
  text: "Standard rook.",
  actions: (state, from) => movesTo(state, from, attacks(state, from)),
  attacks,
};

const bastion: Variant = {
  ...basic,
  name: "Bastion",
  text: "May also move one tile diagonally, but cannot capture that way.",
  actions: (state, from) => [
    ...basic.actions(state, from),
    ...quietMovesTo(state, from, steps(from, DIAGONAL)),
  ],
};

const stonewall: Variant = {
  name: "Stonewall",
  text: "May spend a turn to flip over for good. It can then never move, attack or be taken.",
  actions: (state, from) =>
    state.board[from]!.flipped ? [] : [...basic.actions(state, from), { type: "flip", from }],
  attacks: (state, from) => (state.board[from]!.flipped ? [] : attacks(state, from)),
  resolve(draft, action) {
    if (action.type === "move") resolveMove(draft, action.from, action.to);
    if (action.type === "flip") {
      setSquare(draft, action.from, { ...draft.board[action.from]!, flipped: true });
    }
  },
};

const garrison: Variant = {
  ...basic,
  name: "Garrison",
  text: "When it captures a non-pawn piece, one of your dead pawns returns on the tile it came from.",
  resolve(draft, action) {
    if (action.type !== "move") return;
    const color = draft.turn;
    const captured = resolveMove(draft, action.from, action.to);
    if (!captured || captured.type === "p" || !draft.dead[color].includes("p")) return;
    if (rankOf(action.from) !== promotionRank(color)) revive(draft, color, "p", action.from);
  },
};

export const rookVariants = { basic, bastion, stonewall, garrison };
