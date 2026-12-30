import type { Color, DraftType, PieceType, Result, Variant } from "@/game";
import { type Draft, getVariant } from "@/game";

export const COLOR_NAME: Record<Color, string> = { w: "White", b: "Black" };

export const PIECE_NAME: Record<PieceType, string> = {
  p: "pawn", r: "rook", n: "knight", b: "bishop", q: "queen", k: "king",
};

export const DRAFT_ORDER: DraftType[] = ["p", "r", "n", "b", "q"];

/** How the game ended, or null while it is being played. */
export function endText(result: Result, resigned?: Color | null): string | null {
  if (resigned) return `${COLOR_NAME[resigned]} resigned. ${COLOR_NAME[resigned === "w" ? "b" : "w"]} wins`;
  switch (result.status) {
    case "checkmate": return `Checkmate. ${COLOR_NAME[result.winner]} wins`;
    case "stalemate": return "Draw by stalemate";
    case "threefold": return "Draw by repetition";
    case "fiftyMove": return "Draw by the 50-move rule";
    case "playing": return null;
  }
}

export const draftedVariant = (draft: Draft, type: DraftType): Variant =>
  getVariant(type, draft[type]);
