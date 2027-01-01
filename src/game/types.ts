import type { bishopVariants } from "./variants/bishop";
import type { knightVariants } from "./variants/knight";
import type { pawnVariants } from "./variants/pawn";
import type { queenVariants } from "./variants/queen";
import type { rookVariants } from "./variants/rook";

export type Color = "w" | "b";
export type PieceType = "p" | "r" | "n" | "b" | "q" | "k";
export type PromotionType = "q" | "r" | "b" | "n";

/** 0 is a1, 7 is h1, 63 is h8. */
export type Square = number;

export interface Piece {
  type: PieceType;
  color: Color;
  /** Original pawn that has never moved. Only these get the long first step. */
  unmoved?: true;
  /** Stonewall rook turned upside down. Only in games from before Stonewall was retired. */
  flipped?: true;
}

/** The variant each player uses for each piece type. `basic` is for tests only. */
export interface Draft {
  p: keyof typeof pawnVariants;
  r: keyof typeof rookVariants;
  n: keyof typeof knightVariants;
  b: keyof typeof bishopVariants;
  q: keyof typeof queenVariants;
}

export interface MoveAction {
  type: "move";
  from: Square;
  to: Square;
  promotion?: PromotionType;
  /** Ambusher: jump back to `from` after capturing. */
  returnHome?: true;
  /** Outrider: tile reached by the second jump. */
  then?: Square;
}

export type Action =
  | MoveAction
  | { type: "flip"; from: Square }
  | { type: "blast"; from: Square }
  /** Trickster: the queen on `from` and the piece on `to` trade places. */
  | { type: "swap"; from: Square; to: Square }
  /**
   * Trickster: the queen goes to `to`, and the pawn there dies. In games from before `swap` it can be any
   * piece but the king, and those still have to replay.
   */
  | { type: "swapSacrifice"; from: Square; to: Square }
  /** One bishop, or two when reviving a queen. */
  | { type: "revive"; bishops: Square[] }
  | { type: "chooseReviveTile"; tile: Square };

export interface GameState {
  board: (Piece | null)[];
  turn: Color;
  drafts: Record<Color, Draft>;
  /** Dead pieces, keyed by the color they belonged to. */
  dead: Record<Color, PieceType[]>;
  /** The piece captured on the last turn. Blasts and sacrifices do not count. */
  lastCapture: { color: Color; type: PieceType } | null;
  castling: Record<Color, { k: boolean; q: boolean }>;
  /** `target` is the tile that was skipped, `pawn` is where the pawn now stands. */
  enPassant: { target: Square; pawn: Square } | null;
  lastMove: Action | null;
  /** A queen waiting for the player to move to choose her tile. */
  pending: { type: "reviveTile"; color: Color; tiles: Square[] } | null;
  /** Every action so far, for looking back. Missing in online games begun before it was kept. */
  log?: Action[];
  /** One key per position reached, used for threefold repetition. */
  history: string[];
  /** Turns by either side since the last pawn move, capture or special action. A `swap` counts as a plain move. */
  halfmoves: number;
}

export interface Variant {
  name: string;
  /** Short rule text for the draft screen. */
  text: string;
  /** No longer offered in drafts. Kept so that games begun with it, and saved ones, still play. */
  retired?: true;
  /** Candidate actions. King safety is checked later, in legal.ts. */
  actions(state: GameState, from: Square): Action[];
  /** Actions it offered under earlier rules, for checking the moves of games from then. */
  pastActions?(state: GameState, from: Square): Action[];
  /** Tiles where this piece could capture by moving, given the current blockers. */
  attacks(state: GameState, from: Square): Square[];
  /** Set for pieces that can blast. The radius also gives check. */
  blastRadius?: number;
  /** Carries out an action by changing `draft`, a private copy of `before`. Defaults to a plain move. */
  resolve?(draft: GameState, action: Action, before: GameState): void;
  /**
   * Boards on which the player's own king must be safe.
   * Replaces the default check of the resulting board.
   */
  safetyStates?(state: GameState, action: Action): GameState[] | null;
}
