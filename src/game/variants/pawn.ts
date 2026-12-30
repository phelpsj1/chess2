import { canCapture, capture, movesTo, quietMovesTo, relocate, setSquare, steps } from "../board";
import { fileOf, forward, promotionRank, rankOf, squareAt, step } from "../geometry";
import type { Action, GameState, PromotionType, Square, Variant } from "../types";

const PROMOTIONS: PromotionType[] = ["q", "r", "b", "n"];

function forwardDiagonals(state: GameState, from: Square): Square[] {
  const up = forward(state.board[from]!.color);
  return steps(from, [[-1, up], [1, up]]);
}

function pawnActions(state: GameState, from: Square, longStep: number): Action[] {
  const { color, unmoved } = state.board[from]!;
  const targets: Square[] = [];

  let next: Square | null = from;
  for (let i = 0; i < (unmoved ? longStep : 1); i++) {
    next = step(next, [0, forward(color)]);
    if (next === null || state.board[next]) break;
    targets.push(next);
  }
  for (const to of forwardDiagonals(state, from)) {
    if (canCapture(state, to, color) || state.enPassant?.target === to) targets.push(to);
  }

  return targets.flatMap((to): Action[] =>
    rankOf(to) === promotionRank(color)
      ? PROMOTIONS.map((promotion) => ({ type: "move", from, to, promotion }))
      : [{ type: "move", from, to }],
  );
}

function resolvePawn(draft: GameState, action: Action) {
  if (action.type !== "move") return null;
  const { from, to, promotion } = action;
  const { color } = draft.board[from]!;

  let captured = null;
  if (draft.board[to]) captured = capture(draft, to);
  // A diagonal move onto an empty tile can only be en passant.
  else if (fileOf(from) !== fileOf(to)) captured = capture(draft, squareAt(fileOf(to), rankOf(from)));

  relocate(draft, from, to);
  if (promotion) draft.board[to] = { type: promotion, color };
  return captured;
}

/** Records the skipped tile after a two-tile step. */
function allowEnPassant(draft: GameState, action: Action): void {
  if (action.type !== "move" || Math.abs(action.to - action.from) !== 16) return;
  draft.enPassant = { target: (action.from + action.to) / 2, pawn: action.to };
}

const basic: Variant = {
  name: "Basic",
  text: "Standard pawn.",
  actions: (state, from) => pawnActions(state, from, 2),
  attacks: forwardDiagonals,
  resolve(draft, action) {
    resolvePawn(draft, action);
    allowEnPassant(draft, action);
  },
};

const scion: Variant = {
  ...basic,
  name: "Scion",
  text: "When it captures a non-pawn piece, it leaves a new pawn on the tile it came from.",
  resolve(draft, action) {
    const color = draft.turn;
    const captured = resolvePawn(draft, action);
    allowEnPassant(draft, action);
    if (action.type === "move" && captured && captured.type !== "p") {
      setSquare(draft, action.from, { type: "p", color });
    }
  },
};

const lancer: Variant = {
  ...basic,
  name: "Lancer",
  text: "May move up to 3 tiles on its first step. Cannot be captured en passant.",
  actions: (state, from) => pawnActions(state, from, 3),
  resolve: (draft, action) => void resolvePawn(draft, action),
};

function backwardDiagonals(state: GameState, from: Square): Square[] {
  const down = -forward(state.board[from]!.color);
  return steps(from, [[-1, down], [1, down]]);
}

const rogue: Variant = {
  ...basic,
  name: "Rogue",
  text: "May also move one tile straight back, or capture one tile diagonally back.",
  actions(state, from) {
    const { color } = state.board[from]!;
    const captures = backwardDiagonals(state, from).filter((to) => canCapture(state, to, color));
    return [
      ...pawnActions(state, from, 2),
      ...quietMovesTo(state, from, steps(from, [[0, -forward(color)]])),
      ...movesTo(state, from, captures),
    ];
  },
  attacks: (state, from) => [...forwardDiagonals(state, from), ...backwardDiagonals(state, from)],
};

export const pawnVariants = { basic, scion, lancer, rogue };
