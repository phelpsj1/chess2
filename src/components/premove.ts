import { type Action, type Color, type GameState, type MoveAction, type PromotionType, type Square, variantOf } from "@/game";

export interface Premove {
  from: Square;
  to: Square;
  /** What a pawn becomes, picked when the premove is set. */
  promotion?: PromotionType;
}

/** Moves lined up during the opponent's turn. They never leave this browser before they are played. */
export interface Lineup {
  /** One for each of the player's next turns. */
  moves: Premove[];
  color: Color;
  /** How many actions the game had at the start of the opponent's turn they wait for. */
  at: number;
}

/** Where a piece is dropped to play a move. For an Outrider's double jump, the second tile. */
export const landing = (action: Action): Square | null =>
  action.type === "move" ? (action.then ?? action.to) : null;

/** The legal moves from one tile to another. Several mean the player has to pick one. */
export const movesBetween = (actions: Action[], from: Square, to: Square): MoveAction[] =>
  actions.filter((a): a is MoveAction => a.type === "move" && a.from === from && landing(a) === to);

/**
 * Whether a lineup still waits for this turn of the opponent, or for the player's turn right after it.
 * False if the player's move before it was taken back, if that turn has passed, or in another game.
 */
export function stillStands(lineup: Lineup, { log, turn }: GameState, viewer: unknown): boolean {
  if (!log || lineup.color !== viewer || log.length < lineup.at) return false;
  // Choosing the tile for a revived queen is not a turn
  const turns = log.slice(lineup.at).filter((action) => action.type !== "chooseReviveTile").length;
  return turns === (turn === viewer ? 1 : 0);
}

/**
 * Every move a piece could make if the other pieces were in the right places, since the opponent's move
 * can clear a tile, or put something there to take. A piece's own rules say how it moves, so this asks
 * them about a board without other pieces, and about one with a single enemy for each tile.
 */
export function premovesFrom(state: GameState, from: Square): Premove[] {
  const piece = state.board[from];
  if (!piece) return [];
  const { actions } = variantOf(state, piece);
  const alone: GameState = { ...state, board: state.board.map((_, tile) => (tile === from ? piece : null)), enPassant: null };
  const enemy = { type: "p", color: piece.color === "w" ? "b" : "w" } as const;
  const found = state.board.flatMap((there, to): Premove[] => {
    // The player's own king never leaves a tile during the opponent's turn
    if (to === from || (there?.type === "k" && there.color === piece.color)) return [];
    const moves = [alone, { ...alone, board: alone.board.with(to, enemy) }]
      .map((board) => movesBetween(actions(board, from), from, to))
      .find((some) => some.length > 0) ?? [];
    return moves.some((move) => move.promotion)
      ? moves.map(({ promotion }) => ({ from, to, promotion }))
      : moves.slice(0, 1).map(() => ({ from, to }));
  });
  if (piece.type === "k") {
    const rights = state.castling[piece.color];
    if (rights.k) found.push({ from, to: from + 2 });
    if (rights.q) found.push({ from, to: from - 2 });
  }
  return found;
}

/** The position with a premove carried out, as the board shows it. What a power adds is left out. */
function carriedOut(state: GameState, { from, to, promotion }: Premove): GameState {
  const { type, color } = state.board[from]!;
  const board = state.board.slice();
  const put = (start: Square, end: Square) => {
    const piece = board[start];
    board[start] = null;
    board[end] = piece && { type: piece.type, color: piece.color };
  };
  put(from, to);
  if (promotion) board[to] = { type: promotion, color };
  const rights = { ...state.castling[color] };
  const home = color === "w" ? 0 : 56;
  if (type === "k") {
    if (to - from === 2) put(from + 3, from + 1);
    if (from - to === 2) put(from - 4, from - 1);
  }
  if (type === "k" || from === home + 7) rights.k = false;
  if (type === "k" || from === home) rights.q = false;
  return { ...state, board, castling: { ...state.castling, [color]: rights } };
}

/**
 * Carries out a lineup on top of a position. Stops at a premove whose piece is gone, because that one
 * and all after it can no longer be played.
 */
export function lookAhead(state: GameState, { moves, color }: Lineup): { seen: GameState; fits: Premove[] } {
  let seen = state;
  const fits: Premove[] = [];
  for (const move of moves) {
    if (seen.board[move.from]?.color !== color) break;
    seen = carriedOut(seen, move);
    fits.push(move);
  }
  return { seen, fits };
}
