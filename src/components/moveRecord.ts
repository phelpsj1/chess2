import {
  type Action, applyAction, type GameState, legalActions, newGame, type PieceType, toName,
} from "@/game";
import { PIECE_NAME } from "./labels";

/** One line entry in the move list. */
export interface Turn {
  /** The piece to draw before the text. Null for pawns and castling, as in standard notation. */
  piece: PieceType | null;
  text: string;
  /** The position after this turn. */
  state: GameState;
}

export interface MoveRecord {
  start: GameState;
  turns: Turn[];
}

/** Where a piece ends up on the board, ignoring an Ambusher's return. */
const landing = (action: Action) => (action.type === "move" ? (action.then ?? action.to) : null);

/** The starting tile, as much of it as is needed to tell which piece moved. */
function origin(before: GameState, action: Action & { type: "move" }, captured: boolean): string {
  const { type } = before.board[action.from]!;
  const from = toName(action.from);
  const rivals = legalActions(before).flatMap((other) =>
    other.type === "move" && other.from !== action.from &&
    before.board[other.from]!.type === type && landing(other) === landing(action)
      ? [toName(other.from)]
      : [],
  );
  const sharesFile = rivals.some((name) => name[0] === from[0]);
  if (type === "p") return sharesFile ? from : captured ? from[0] : "";
  if (rivals.length === 0) return "";
  if (!sharesFile) return from[0];
  return rivals.some((name) => name[1] === from[1]) ? from : from[1];
}

/** Checks are left out on purpose: the game screen never points them out. */
function describe(before: GameState, action: Action, after: GameState): Omit<Turn, "state"> {
  switch (action.type) {
    case "move": {
      const { type } = before.board[action.from]!;
      const distance = action.to - action.from;
      if (type === "k" && Math.abs(distance) === 2) {
        return { piece: null, text: distance > 0 ? "O-O" : "O-O-O" };
      }
      const captured = after.lastCapture !== null;
      const text =
        origin(before, action, captured) + (captured ? "x" : "") + toName(landing(action)!) +
        (action.promotion ? `=${action.promotion.toUpperCase()}` : "") +
        (action.returnHome ? " and back" : "");
      return { piece: type === "p" ? null : type, text };
    }
    case "flip":
      return { piece: "r", text: `${toName(action.from)} flips` };
    case "blast":
      return { piece: before.board[action.from]!.type, text: `${toName(action.from)} blasts` };
    case "swap":
      return { piece: "q", text: `swaps with ${toName(action.to)}` };
    case "swapSacrifice":
      return { piece: "q", text: `swaps to ${toName(action.to)}` };
    case "revive": {
      const tile = action.bishops.length === 1 ? ` ${toName(action.bishops[0])}` : "";
      return { piece: "b", text: `revives ${PIECE_NAME[before.lastCapture!.type]}${tile}` };
    }
    case "chooseReviveTile":
      return { piece: null, text: toName(action.tile) };
  }
}

/**
 * Replays a game from its log. Null if that is not possible: the game began before logs were
 * kept, or the rules changed while it was being played.
 */
export function moveRecord({ drafts, log }: GameState): MoveRecord | null {
  if (!log) return null;
  const start = newGame(drafts);
  const turns: Turn[] = [];
  let state = start;
  try {
    for (const action of log) {
      const after = applyAction(state, action);
      const entry = describe(state, action, after);
      // Neither of these is a turn of its own: the opponent's choice of tile finishes the revive, and a
      // blast after checkmate finishes the winner's last turn.
      const choice = action.type === "chooseReviveTile";
      const finish = action.type === "blast" && state.board[action.from]!.color !== state.turn;
      const last = choice || finish ? turns.pop() : undefined;
      turns.push(
        last
          ? { ...last, text: `${last.text}${finish ? ", then" : ""} ${entry.text}`, state: after }
          : { ...entry, state: after },
      );
      state = after;
    }
  } catch {
    return null;
  }
  return { start, turns };
}
