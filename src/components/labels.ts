import type { Color, DraftType, PieceType, Result, Variant } from "@/game";
import { type Draft, getVariant } from "@/game";

export const COLOR_NAME: Record<Color, string> = { w: "White", b: "Black" };

export const PIECE_NAME: Record<PieceType, string> = {
  p: "pawn", r: "rook", n: "knight", b: "bishop", q: "queen", k: "king",
};

export const DRAFT_ORDER: DraftType[] = ["p", "r", "n", "b", "q"];

/** The color that resigned, or a draw the players agreed. */
export type Ended = Color | "draw" | null;

/** How the game ended, or null while it is being played. */
export function endText(result: Result, ended?: Ended): string | null {
  if (ended === "draw") return "Draw by agreement";
  if (ended) return `${COLOR_NAME[ended]} resigned. ${COLOR_NAME[ended === "w" ? "b" : "w"]} wins`;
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

/** Null for a draw, or while the game is being played. */
export function winnerOf(result: Result, ended?: Ended): Color | null {
  if (ended) return ended === "draw" ? null : ended === "w" ? "b" : "w";
  return result.status === "checkmate" ? result.winner : null;
}

/** Why the game ended, to go under who won. */
export function endReason(result: Result, ended?: Ended): string {
  if (ended === "draw") return "by agreement";
  if (ended) return `${COLOR_NAME[ended]} resigned`;
  switch (result.status) {
    case "checkmate": return "by checkmate";
    case "stalemate": return "by stalemate";
    case "threefold": return "by repetition";
    case "fiftyMove": return "by the 50-move rule";
    case "playing": return "";
  }
}
