import { blastAction, resolveBlast } from "../blast";
import { kill, movesTo, rays, relocate, resolveMove, setSquare, steps } from "../board";
import { ALL_AROUND, KNIGHT_JUMPS } from "../geometry";
import type { Action, GameState, Square, Variant } from "../types";

const attacks = (state: GameState, from: Square) => rays(state, from, ALL_AROUND);

const basic: Variant = {
  name: "Basic",
  text: "Standard queen.",
  actions: (state, from) => movesTo(state, from, attacks(state, from)),
  attacks,
};

const valkyrieAttacks = (state: GameState, from: Square) => [
  ...attacks(state, from),
  ...steps(from, KNIGHT_JUMPS),
];

const valkyrie: Variant = {
  name: "Valkyrie",
  text: "May also move and capture like a standard knight.",
  actions: (state, from) => movesTo(state, from, valkyrieAttacks(state, from)),
  attacks: valkyrieAttacks,
};

/** Tiles of the player's other pieces, except the king. */
const ownPieces = (state: GameState, from: Square): Square[] => {
  const { color } = state.board[from]!;
  return state.board.flatMap((piece, to) =>
    piece?.color === color && piece.type !== "k" && to !== from ? [to] : [],
  );
};

const isPawn = (state: GameState, square: Square) => state.board[square]!.type === "p";

/** A pawn dies when the queen trades places with it. Any other piece lives. */
function swapActions(state: GameState, from: Square): Action[] {
  return ownPieces(state, from)
    .filter((to) => !state.board[to]!.flipped)
    .map((to) => ({ type: isPawn(state, to) ? "swapSacrifice" : "swap", from, to }));
}

const trickster: Variant = {
  ...basic,
  name: "Trickster",
  text: "May trade places with one of your other pieces, at any distance, but not the king. If it is a pawn, the pawn dies.",
  actions: (state, from) => [...basic.actions(state, from), ...swapActions(state, from)],
  // Until rules version 5 it could sacrifice any of them, flipped rooks too
  pastActions: (state, from) =>
    ownPieces(state, from).filter((to) => !isPawn(state, to)).map((to) => ({ type: "swapSacrifice", from, to })),
  resolve(draft, action) {
    if (action.type === "move") resolveMove(draft, action.from, action.to);
    if (action.type === "swap") {
      const [queen, partner] = [draft.board[action.from], draft.board[action.to]];
      setSquare(draft, action.from, partner);
      setSquare(draft, action.to, queen);
    }
    if (action.type === "swapSacrifice") {
      kill(draft, action.to);
      relocate(draft, action.from, action.to);
    }
  },
};

const REGENT_RADIUS = 2;

const regent: Variant = {
  ...basic,
  name: "Regent",
  text: "May sacrifice itself to destroy every piece within 2 tiles, yours included. An enemy king in range is in check.",
  blastRadius: REGENT_RADIUS,
  actions: (state, from) => [...basic.actions(state, from), blastAction(from)],
  resolve(draft, action) {
    if (action.type === "move") resolveMove(draft, action.from, action.to);
    if (action.type === "blast") resolveBlast(draft, action.from, REGENT_RADIUS);
  },
};

export const queenVariants = { basic, valkyrie, trickster, regent };
