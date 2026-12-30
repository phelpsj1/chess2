import { defaultPieces, type PieceRenderObject } from "react-chessboard";
import { type Color, draftOptions, type GameState, type Piece, type PieceType } from "@/game";
import { DRAFT_ORDER } from "./labels";
import { SKINS } from "./skins";

const code = (color: Color, type: PieceType) => color + type.toUpperCase();

/**
 * The name the board uses to pick a piece's image, such as `wN-reaper`.
 * It has to start like `wN`, because react-chessboard reads the type from the second letter.
 * Flipped rooks get their own name so the board can draw them upside down.
 */
export function boardCode(state: GameState, piece: Piece): string {
  const base = code(piece.color, piece.type);
  if (piece.type === "k") return base;
  return `${base}-${state.drafts[piece.color][piece.type]}${piece.flipped ? "-flipped" : ""}`;
}

/** A piece in its power's look, or the standard one for kings and pieces with no power given. */
function PieceImage({ color, type, power }: { color: Color; type: PieceType; power?: string }) {
  const skin = power && SKINS[power];
  if (!skin) return defaultPieces[code(color, type)]();
  return <span className="block size-full" dangerouslySetInnerHTML={{ __html: skin[color] }} />;
}

/** The images for every piece that can stand on the board. */
export const boardPieces: PieceRenderObject = { ...defaultPieces };
for (const color of ["w", "b"] as const) {
  for (const type of DRAFT_ORDER) {
    for (const power of draftOptions(type)) {
      const name = `${code(color, type)}-${power}`;
      const image = <PieceImage color={color} type={type} power={power} />;
      boardPieces[name] = () => image;
      boardPieces[`${name}-flipped`] = () => <div className="size-full rotate-180">{image}</div>;
    }
  }
}

export function PieceIcon({ color, type, power, className }: {
  color: Color;
  type: PieceType;
  /** The drafted variant id. Leave it out for the standard piece. */
  power?: string;
  className?: string;
}) {
  return (
    <span aria-hidden className={`inline-block shrink-0 ${className ?? "size-8"}`}>
      <PieceImage color={color} type={type} power={power} />
    </span>
  );
}
