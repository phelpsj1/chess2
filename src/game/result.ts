import { isInCheck } from "./attacks";
import { other, toName } from "./geometry";
import { legalActionsIgnoringDraws } from "./legal";
import type { Action, Color, GameState } from "./types";

export type Result =
  | { status: "playing" }
  | { status: "checkmate"; winner: Color }
  | { status: "stalemate" | "threefold" | "fiftyMove" };

/** Text that is equal for two positions exactly when they count as a repeat. */
export function positionKey(state: GameState): string {
  const pieces = state.board
    .map((piece) => {
      if (!piece) return ".";
      const letter = piece.color === "w" ? piece.type.toUpperCase() : piece.type;
      return letter + (piece.unmoved ? "*" : "") + (piece.flipped ? "!" : "");
    })
    .join("");
  const { w, b } = state.castling;
  const rights = [w.k && "K", w.q && "Q", b.k && "k", b.q && "q"].filter(Boolean).join("");
  const dead = (["w", "b"] as const).map((c) => [...state.dead[c]].sort().join("")).join("/");

  // En passant and revives only matter if they can really be played.
  let extras = "";
  if (state.enPassant || state.lastCapture) {
    const actions = legalActionsIgnoringDraws(state);
    const target = state.enPassant?.target;
    const isEnPassant = (a: Action) =>
      a.type === "move" && a.to === target && state.board[a.from]!.type === "p" &&
      a.from % 8 !== a.to % 8;
    if (target !== undefined && actions.some(isEnPassant)) extras += toName(target);
    if (actions.some((a) => a.type === "revive")) extras += `+${state.lastCapture!.type}`;
  }
  return [pieces, state.turn, rights, dead, extras].join(" ");
}

function drawResult(state: GameState): Result | null {
  if (state.pending) return null;
  if (state.halfmoves >= 100) return { status: "fiftyMove" };
  const current = state.history[state.history.length - 1];
  if (state.history.filter((key) => key === current).length >= 3) return { status: "threefold" };
  return null;
}

export function getResult(state: GameState): Result {
  if (legalActionsIgnoringDraws(state).length === 0) {
    return isInCheck(state, state.turn)
      ? { status: "checkmate", winner: other(state.turn) }
      : { status: "stalemate" };
  }
  return drawResult(state) ?? { status: "playing" };
}

/** Every legal action. Empty once the game is over, including automatic draws. */
export function legalActions(state: GameState): Action[] {
  return drawResult(state) ? [] : legalActionsIgnoringDraws(state);
}
