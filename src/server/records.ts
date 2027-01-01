import { createHash } from "node:crypto";
import { deflateRawSync, inflateRawSync } from "node:zlib";
import { type Action, allPowers, applyAction, type Color, type GameState, getResult, newGame } from "@/game";
import { RULES_VERSION } from "@/game/rulesVersion";
import { findPlayed, isOver, readDraft, Refused, type Room } from "./room";

/** `online` games were checked move by move. The others come from a browser, so they can be made up. */
export type Source = "online" | "computer" | "device";
export type HowEnded = "checkmate" | "stalemate" | "threefold" | "fiftyMove" | "resigned" | "agreed";

/** One finished game, without its moves. Holds nothing about who played or the game's link. */
export interface GameRecord {
  id: string;
  source: Source;
  /** When it ended, in server time. Null for some games from before they were kept. */
  at: number | null;
  /** The `RULES_VERSION` it was played under, or like "1-2" if it changed during the game. */
  rules: string;
  drafts: GameState["drafts"];
  winner: Color | null;
  how: HowEnded;
  /** Turns by either side. Null if the moves were not kept. */
  turns: number | null;
  /** The person's color in a game against the computer. */
  player?: Color;
}

/** A record as it is stored: a short summary, and the moves on their own because they are larger. */
export interface PackedRecord {
  id: string;
  summary: string;
  moves: string;
}

const MAX_ACTIONS = 800;

export const unpackMoves = (moves: string): Action[] | null =>
  moves ? JSON.parse(inflateRawSync(Buffer.from(moves, "base64")).toString()) : null;

function pack(
  /** Told apart by this and the moves, so saving the same game again changes nothing. */
  origin: string,
  { drafts, log }: Pick<GameState, "drafts" | "log">,
  record: Omit<GameRecord, "id" | "drafts" | "turns">,
): PackedRecord {
  const id = createHash("sha256")
    .update(JSON.stringify([record.source, origin, drafts, log, record.how]))
    .digest("base64url").slice(0, 16);
  // Choosing the tile of a revived queen finishes the other player's turn.
  const turns = log ? log.filter(({ type }) => type !== "chooseReviveTile").length : null;
  const full: GameRecord = { id, ...record, drafts, turns };
  return {
    id,
    summary: JSON.stringify(full),
    moves: log ? deflateRawSync(JSON.stringify(log)).toString("base64") : "",
  };
}

function outcome(state: GameState, resigned: Color | null, agreed: boolean): Pick<GameRecord, "winner" | "how"> | null {
  if (resigned) return { winner: resigned === "w" ? "b" : "w", how: "resigned" };
  if (agreed) return { winner: null, how: "agreed" };
  const result = getResult(state);
  if (result.status === "playing") return null;
  return { winner: result.status === "checkmate" ? result.winner : null, how: result.status };
}

/** The record of an online game that just ended, before any finishing blast. Null for our own tests. */
export function recordOfRoom(roomId: string, room: Room, at: number): PackedRecord | null {
  if (!room.state || room.test || !isOver(room)) return null;
  // Games begun before versions were kept all used the first.
  const began = room.rules ?? 1;
  return pack(roomId, room.state, {
    source: "online",
    at,
    rules: began === RULES_VERSION ? String(began) : `${began}-${RULES_VERSION}`,
    ...outcome(room.state, room.resigned, room.draw?.agreed ?? false)!,
  });
}

/** What a browser sends when a game it ran by itself is over. */
export interface FinishedGame {
  source: "computer" | "device";
  drafts: GameState["drafts"];
  log: GameState["log"];
  player?: Color;
  ended: Color | "draw" | null;
}

/** Plays the moves again, so only a real, finished game is kept. */
export function recordOfReport(body: Record<string, unknown>, at: number): PackedRecord {
  const bad = () => new Refused("That is not a finished game", 400);
  const { source, log, player, ended } = body;
  const isColor = (value: unknown): value is Color => value === "w" || value === "b";
  if (source !== "computer" && source !== "device") throw bad();
  if (source === "computer" && !isColor(player)) throw bad();
  if (!Array.isArray(log) || log.length > MAX_ACTIONS) throw bad();
  const drafts = (body.drafts ?? {}) as Record<Color, unknown>;

  let state = newGame({ w: readDraft(drafts.w, allPowers), b: readDraft(drafts.b, allPowers) });
  let older = false;
  for (const given of log) {
    const action = findPlayed(state, given);
    // Only a finishing blast can follow, unless the game went on with a move that no longer exists
    const past = action?.type === "swapSacrifice" && state.board[action.to]!.type !== "p";
    if (getResult(state).status !== "playing" && !past) break;
    if (!action) throw bad();
    older ||= past;
    state = applyAction(state, action);
  }
  const playing = getResult(state).status === "playing";
  const end = outcome(state, playing && isColor(ended) ? ended : null, playing && ended === "draw");
  if (!end) throw bad();
  // Version 4 was the last in which a Trickster sacrificed anything but a pawn
  return pack("", state, {
    source, at, rules: older ? `4-${RULES_VERSION}` : String(RULES_VERSION), ...end, ...(source === "computer" && { player: player as Color }),
  });
}
