import { createHash } from "node:crypto";
import { deflateRawSync, inflateRawSync } from "node:zlib";
import { type Action, applyAction, type Color, type GameState, getResult, newGame } from "@/game";
import { RULES_VERSION } from "@/game/rulesVersion";
import { findLegal, isOver, readDraft, Refused, type Room } from "./room";

/** `online` games were checked move by move. The others come from a browser, so they can be made up. */
export type Source = "online" | "computer" | "device";
export type HowEnded = "checkmate" | "stalemate" | "threefold" | "fiftyMove" | "resigned" | "agreed";

/** One finished game, without its moves. Holds nothing about who played or the game's link. */
export interface GameRecord {
  id: string;
  source: Source;
  /** When it ended, in server time. Null if unknown. */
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

/** The blast a winner may add after checkmate is left out, so a game is the same with or without it. */
function upToTheEnd(state: GameState): Pick<GameState, "drafts" | "log"> {
  const kings = state.board.filter((piece) => piece?.type === "k").length;
  return { drafts: state.drafts, log: kings < 2 ? state.log?.slice(0, -1) : state.log };
}

function outcome(state: GameState, resigned: Color | null, agreed: boolean): Pick<GameRecord, "winner" | "how"> | null {
  if (resigned) return { winner: resigned === "w" ? "b" : "w", how: "resigned" };
  if (agreed) return { winner: null, how: "agreed" };
  const result = getResult(state);
  if (result.status === "playing") return null;
  return { winner: result.status === "checkmate" ? result.winner : null, how: result.status };
}

/** The record of an online game, or null if it is not over or was only a test. */
export function recordOfRoom(roomId: string, room: Room, at: number | null): PackedRecord | null {
  if (!room.state || room.test || !isOver(room)) return null;
  // Games begun before versions were kept all used the first.
  const began = room.rules ?? 1;
  return pack(roomId, upToTheEnd(room.state), {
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

  let state = newGame({ w: readDraft(drafts.w), b: readDraft(drafts.b) });
  for (const given of log) {
    if (getResult(state).status !== "playing") break; // only a finishing blast can follow
    const action = findLegal(state, given);
    if (!action) throw bad();
    state = applyAction(state, action);
  }
  const playing = getResult(state).status === "playing";
  const end = outcome(state, playing && isColor(ended) ? ended : null, playing && ended === "draw");
  if (!end) throw bad();
  return pack("", state, {
    source, at, rules: String(RULES_VERSION), ...end, ...(source === "computer" && { player: player as Color }),
  });
}
