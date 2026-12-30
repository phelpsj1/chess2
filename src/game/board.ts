import { type Direction, fileOf, rankOf, step } from "./geometry";
import type { Action, Color, GameState, MoveAction, Piece, PieceType, Square } from "./types";

// Reading the board

/** Squares along a direction, up to and including the first piece met. */
export function ray(state: GameState, from: Square, direction: Direction): Square[] {
  const squares: Square[] = [];
  let next = step(from, direction);
  while (next !== null) {
    squares.push(next);
    if (state.board[next]) break;
    next = step(next, direction);
  }
  return squares;
}

// These two run for every piece at every position the computer looks at, so they use plain loops.

export function rays(state: GameState, from: Square, directions: Direction[]): Square[] {
  const squares: Square[] = [];
  for (const direction of directions) {
    for (let next = step(from, direction); next !== null; next = step(next, direction)) {
      squares.push(next);
      if (state.board[next]) break;
    }
  }
  return squares;
}

export function steps(from: Square, directions: Direction[]): Square[] {
  const squares: Square[] = [];
  for (const direction of directions) {
    const next = step(from, direction);
    if (next !== null) squares.push(next);
  }
  return squares;
}

/** Kings are never actually captured, and flipped rooks cannot be. */
export function canCapture(state: GameState, square: Square, by: Color): boolean {
  const piece = state.board[square];
  return !!piece && piece.color !== by && !piece.flipped && piece.type !== "k";
}

export function movesTo(state: GameState, from: Square, targets: Square[]): MoveAction[] {
  const { color } = state.board[from]!;
  return targets
    .filter((to) => !state.board[to] || canCapture(state, to, color))
    .map((to) => ({ type: "move", from, to }));
}

/** Moves that may only land on empty tiles. */
export function quietMovesTo(state: GameState, from: Square, targets: Square[]): MoveAction[] {
  return movesTo(state, from, targets.filter((to) => !state.board[to]));
}

export function findKing(state: GameState, color: Color): Square | null {
  for (let square = 0; square < 64; square++) {
    const piece = state.board[square];
    if (piece?.type === "k" && piece.color === color) return square;
  }
  return null;
}

/** The square of the piece carrying out an action, or null for a tile choice. */
export function actorSquare(action: Action): Square | null {
  if (action.type === "chooseReviveTile") return null;
  return action.type === "revive" ? action.bishops[0] : action.from;
}

// Changing a private copy

/** Copies everything an action can change. Pieces are replaced, never edited. */
export function cloneState(state: GameState): GameState {
  return {
    ...state,
    board: state.board.slice(),
    dead: { w: state.dead.w.slice(), b: state.dead.b.slice() },
    castling: { w: { ...state.castling.w }, b: { ...state.castling.b } },
  };
}

/** Every board change goes through here, so touching a home corner always ends castling. */
export function setSquare(draft: GameState, square: Square, piece: Piece | null): void {
  draft.board[square] = piece;
  const rank = rankOf(square);
  if (rank !== 0 && rank !== 7) return;
  const rights = draft.castling[rank === 0 ? "w" : "b"];
  const file = fileOf(square);
  if (file === 4 || file === 0) rights.q = false;
  if (file === 4 || file === 7) rights.k = false;
}

/** Removes a piece by blast or sacrifice. */
export function kill(draft: GameState, square: Square): Piece {
  const piece = draft.board[square]!;
  draft.dead[piece.color].push(piece.type);
  setSquare(draft, square, null);
  return piece;
}

/** Removes a piece by capture. */
export function capture(draft: GameState, square: Square): Piece {
  const piece = kill(draft, square);
  draft.lastCapture = { color: piece.color, type: piece.type };
  return piece;
}

export function relocate(draft: GameState, from: Square, to: Square): void {
  const { type, color } = draft.board[from]!;
  setSquare(draft, from, null);
  setSquare(draft, to, { type, color });
}

/** Moves a piece, capturing whatever is on the target. Returns the captured piece. */
export function resolveMove(draft: GameState, from: Square, to: Square): Piece | null {
  const captured = draft.board[to] ? capture(draft, to) : null;
  relocate(draft, from, to);
  return captured;
}

/** Returns a dead piece to the board. It never counts as an unmoved original. */
export function revive(draft: GameState, color: Color, type: PieceType, square: Square): void {
  const index = draft.dead[color].indexOf(type);
  if (index < 0) throw new Error(`No dead ${type} to revive`);
  draft.dead[color].splice(index, 1);
  setSquare(draft, square, { type, color });
}
