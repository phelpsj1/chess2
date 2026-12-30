import type { Color, DraftType, PieceType, Variant } from "@/game";
import { type Draft, getVariant } from "@/game";

export const COLOR_NAME: Record<Color, string> = { w: "White", b: "Black" };

export const PIECE_NAME: Record<PieceType, string> = {
  p: "pawn", r: "rook", n: "knight", b: "bishop", q: "queen", k: "king",
};

export const DRAFT_ORDER: DraftType[] = ["p", "r", "n", "b", "q"];

export const draftedVariant = (draft: Draft, type: DraftType): Variant =>
  getVariant(type, draft[type]);
