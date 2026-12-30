import { defaultPieces, type PieceRenderObject } from "react-chessboard";
import type { Color, Piece, PieceType } from "@/game";

const code = (color: Color, type: PieceType) => color + type.toUpperCase();

/** Flipped rooks get their own piece code so the board can draw them upside down. */
export const boardCode = (piece: Piece) =>
  piece.flipped ? `${piece.color}R-flipped` : code(piece.color, piece.type);

const flippedRook = (color: Color) =>
  function FlippedRook() {
    return (
      <div style={{ transform: "rotate(180deg)", width: "100%", height: "100%" }}>
        {defaultPieces[code(color, "r")]()}
      </div>
    );
  };

export const boardPieces: PieceRenderObject = {
  ...defaultPieces,
  "wR-flipped": flippedRook("w"),
  "bR-flipped": flippedRook("b"),
};

export function PieceIcon({ color, type, className }: {
  color: Color;
  type: PieceType;
  className?: string;
}) {
  return (
    <span aria-hidden className={`inline-block shrink-0 ${className ?? "size-8"}`}>
      {defaultPieces[code(color, type)]()}
    </span>
  );
}
