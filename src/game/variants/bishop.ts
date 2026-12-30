import {
  canCapture, cloneState, kill, movesTo, quietMovesTo, ray, rays, resolveMove, revive, steps,
} from "../board";
import { DIAGONAL, type Direction, fileOf, promotionRank, rankOf, STRAIGHT } from "../geometry";
import type { Action, Color, GameState, Square, Variant } from "../types";

const attacks = (state: GameState, from: Square) => rays(state, from, DIAGONAL);

const basic: Variant = {
  name: "Basic",
  text: "Standard bishop.",
  actions: (state, from) => movesTo(state, from, attacks(state, from)),
  attacks,
};

const pastor: Variant = {
  ...basic,
  name: "Pastor",
  text: "May also move one tile straight in any direction, but cannot capture that way.",
  actions: (state, from) => [
    ...basic.actions(state, from),
    ...quietMovesTo(state, from, steps(from, STRAIGHT)),
  ],
};

function bishopSquares(state: GameState, color: Color): Square[] {
  return state.board.flatMap((piece, square) =>
    piece?.type === "b" && piece.color === color ? [square] : [],
  );
}

/** Revives this bishop can take part in. A pair is listed once, by its lower tile. */
function reviveActions(state: GameState, from: Square): Action[] {
  const { color } = state.board[from]!;
  const lost = state.lastCapture;
  if (lost?.color !== color) return [];
  if (lost.type === "q") {
    return bishopSquares(state, color)
      .filter((second) => second > from)
      .map((second) => ({ type: "revive", bishops: [from, second] }));
  }
  if (lost.type === "p" && rankOf(from) === promotionRank(color)) return [];
  return [{ type: "revive", bishops: [from] }];
}

const saint: Variant = {
  ...basic,
  name: "Saint",
  text:
    "Right after one of your pieces is captured, may sacrifice itself to bring that piece back on its tile. " +
    "A queen costs two bishops, and your opponent picks which tile she returns on.",
  actions: (state, from) => [...basic.actions(state, from), ...reviveActions(state, from)],
  resolve(draft, action, before) {
    if (action.type === "move") resolveMove(draft, action.from, action.to);
    if (action.type !== "revive") return;
    const color = draft.turn;
    for (const square of action.bishops) kill(draft, square);
    if (action.bishops.length === 2) {
      draft.pending = { type: "reviveTile", color, tiles: action.bishops };
    } else {
      revive(draft, color, before.lastCapture!.type, action.bishops[0]);
    }
  },
  /** The opponent picks the queen's tile, so the king must be safe with either. */
  safetyStates(state, action) {
    if (action.type !== "revive" || action.bishops.length !== 2) return null;
    return action.bishops.map((tile) => {
      const draft = cloneState(state);
      for (const square of action.bishops) kill(draft, square);
      revive(draft, state.turn, "q", tile);
      return draft;
    });
  },
};

/** Tiles crossed after bouncing off the side reached in one direction. */
function bouncePath(state: GameState, from: Square, [df, dr]: Direction): Square[] {
  const edge = ray(state, from, [df, dr]).at(-1);
  if (edge === undefined || state.board[edge]) return [];
  const hitsSide = fileOf(edge) === (df > 0 ? 7 : 0);
  const hitsEnd = rankOf(edge) === (dr > 0 ? 7 : 0);
  if (hitsSide && hitsEnd) return []; // corner
  return ray(state, edge, hitsSide ? [-df, dr] : [df, -dr]);
}

/** The side tile a bishop bounced off on its way, or null if it went there directly. For showing the move. */
export function bounceTile(state: GameState, from: Square, to: Square): Square | null {
  const direction = DIAGONAL.find((d) => bouncePath(state, from, d).includes(to));
  return direction ? ray(state, from, direction).at(-1)! : null;
}

/** After a bounce it must travel as far as it can, so each path has one end tile. */
function bounceMoves(state: GameState, from: Square): Action[] {
  const { color } = state.board[from]!;
  const ends = DIAGONAL.flatMap((direction) => {
    const path = bouncePath(state, from, direction);
    const last = path.at(-1);
    if (last === undefined) return [];
    if (!state.board[last] || canCapture(state, last, color)) return [last];
    return path.slice(-2, -1); // stops just before the piece, if there is room
  });
  // Two different bounces can meet on the same tile.
  return movesTo(state, from, [...new Set(ends)]);
}

const zealot: Variant = {
  ...basic,
  name: "Zealot",
  text: "May bounce once off the side of the board. After bouncing it must travel as far as it can.",
  actions: (state, from) => [...basic.actions(state, from), ...bounceMoves(state, from)],
  attacks: (state, from) => [
    ...attacks(state, from),
    ...DIAGONAL.flatMap((direction) => bouncePath(state, from, direction).slice(-1)),
  ],
};

export const bishopVariants = { basic, pastor, saint, zealot };
