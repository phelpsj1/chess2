import { fromName, squareAt } from "./geometry";
import { positionKey } from "./result";
import type { Color, Draft, GameState, Piece, PieceType } from "./types";

export const START_FEN = "rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1";
export const BASIC_DRAFT: Draft = { p: "basic", r: "basic", n: "basic", b: "basic", q: "basic" };

/** Loads a FEN. Pawns on their starting rank count as never having moved. */
export function fromFen(fen: string, drafts: Partial<Record<Color, Partial<Draft>>> = {}): GameState {
  const [placement, turn, castling, enPassant, halfmoves] = fen.split(" ");
  const board: (Piece | null)[] = Array(64).fill(null);
  placement.split("/").forEach((row, index) => {
    const rank = 7 - index;
    let file = 0;
    for (const char of row) {
      if (/\d/.test(char)) {
        file += Number(char);
        continue;
      }
      const color: Color = char === char.toUpperCase() ? "w" : "b";
      const piece: Piece = { type: char.toLowerCase() as PieceType, color };
      if (piece.type === "p" && rank === (color === "w" ? 1 : 6)) piece.unmoved = true;
      board[squareAt(file++, rank)] = piece;
    }
  });

  const target = enPassant && enPassant !== "-" ? fromName(enPassant) : null;
  const state: GameState = {
    board,
    turn: turn as Color,
    drafts: { w: { ...BASIC_DRAFT, ...drafts.w }, b: { ...BASIC_DRAFT, ...drafts.b } },
    dead: { w: [], b: [] },
    lastCapture: null,
    castling: {
      w: { k: castling.includes("K"), q: castling.includes("Q") },
      b: { k: castling.includes("k"), q: castling.includes("q") },
    },
    enPassant: target === null ? null : { target, pawn: target + (turn === "w" ? -8 : 8) },
    lastMove: null,
    pending: null,
    log: [],
    history: [],
    halfmoves: Number(halfmoves ?? 0),
  };
  return { ...state, history: [positionKey(state)] };
}

export function newGame(drafts: Record<Color, Draft>): GameState {
  return fromFen(START_FEN, drafts);
}

