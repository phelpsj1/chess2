import {
  type Action, applyAction, type Color, type Draft, draftOptions, type DraftType, type GameState,
  finishingBlasts, getResult, legalActions, newGame, pastActions,
} from "@/game";
import { RULES_VERSION } from "@/game/rulesVersion";

/** Everything stored for one share link. Never send this to a client; use `viewFor`. */
export interface Room {
  /** Hashes of the secret tokens that prove who sits where. */
  seats: Record<Color, string | null>;
  picks: Record<Color, Draft | null>;
  state: GameState | null;
  resigned: Color | null;
  rematch: Record<Color, boolean>;
  /** Missing in games begun before draws could be offered. */
  draw?: DrawTalk;
  /** The oldest version with this same position, when only draw offers changed since. */
  positionSince?: number;
  /** The `RULES_VERSION` when the game began. Missing in games begun before it was kept. */
  rules?: number;
  /** Made by our own browser tests on the live site, so it is not kept as a record. */
  test?: true;
}

export interface DrawTalk {
  /** The offer waiting for an answer, and the room version that first showed it. */
  offer: { by: Color; version: number } | null;
  /** Who has used their offer. Each player gets one per move of their own. */
  asked: Record<Color, boolean>;
  agreed: boolean;
}

/**
 * Sent by the page with each request for a room. The first version of it came with the Vaulter: pages
 * opened before that do not send it, no longer reload by themselves and do not know the new rook, so
 * they are asked to reload.
 */
export const ROOM_PAGE = "2";

/** What one visitor may know. */
export interface RoomView {
  version: number;
  /** Null for someone watching. */
  you: Color | null;
  joined: Record<Color, boolean>;
  locked: Record<Color, boolean>;
  state: GameState | null;
  resigned: Color | null;
  rematch: Record<Color, boolean>;
  draw: { offeredBy: Color | null; asked: Record<Color, boolean>; agreed: boolean };
}

export type RoomRequest =
  | { type: "join" }
  | { type: "draft"; picks: Draft }
  | { type: "action"; action: Action; version: number }
  | { type: "resign" }
  | { type: "offerDraw" }
  | { type: "answerDraw"; accept: boolean }
  | { type: "rematch" };

/** A request the rules of the room do not allow. */
export class Refused extends Error {
  constructor(message: string, readonly status = 409) {
    super(message);
  }
}

const TYPES: DraftType[] = ["p", "r", "n", "b", "q"];
const neither = () => ({ w: false, b: false });
const drawOf = (room: Room): DrawTalk => room.draw ?? { offer: null, asked: neither(), agreed: false };

export function newRoom(color: Color, seat: string): Room {
  return {
    seats: { w: null, b: null, [color]: seat },
    picks: { w: null, b: null },
    state: null,
    resigned: null,
    rematch: neither(),
  };
}

export function seatOf(room: Room, seat: string | null): Color | null {
  if (seat === null) return null;
  return room.seats.w === seat ? "w" : room.seats.b === seat ? "b" : null;
}

export function viewFor(room: Room, version: number, seat: string | null): RoomView {
  const { offer, asked, agreed } = drawOf(room);
  return {
    version,
    you: seatOf(room, seat),
    joined: { w: room.seats.w !== null, b: room.seats.b !== null },
    // Only whether each side is done. The picks appear in `state` once both are.
    locked: { w: room.picks.w !== null, b: room.picks.b !== null },
    state: room.state,
    resigned: room.resigned,
    rematch: room.rematch,
    draw: { offeredBy: offer?.by ?? null, asked, agreed },
  };
}

/**
 * Checks picks from a client and drops anything unexpected. `basic` is not draftable.
 * Pass `allPowers` for a game that was already played, which may have a power retired since.
 */
export function readDraft(picks: unknown, allowed: (type: DraftType) => string[] = draftOptions): Draft {
  const given = (picks ?? {}) as Record<string, unknown>;
  const entries = TYPES.map((type) => {
    const id = given[type];
    if (!(allowed(type) as unknown[]).includes(id)) throw new Refused("Invalid draft", 400);
    return [type, id];
  });
  return Object.fromEntries(entries) as Draft;
}

const canonical = (action: unknown) =>
  JSON.stringify(Object.entries((action ?? {}) as object).sort(([a], [b]) => (a < b ? -1 : 1)));

/** The engine's own copy of the requested action, or null if it is not legal. Includes finishing blasts. */
export function findLegal(state: GameState, action: unknown): Action | null {
  const wanted = canonical(action);
  return [...legalActions(state), ...finishingBlasts(state)].find((legal) => canonical(legal) === wanted) ?? null;
}

/** The same for a game that was already played, which may have moves from before a rule changed. */
export function findPlayed(state: GameState, action: unknown): Action | null {
  const wanted = canonical(action);
  return findLegal(state, action) ?? pastActions(state).find((past) => canonical(past) === wanted) ?? null;
}

export const isOver = (room: Room) =>
  room.resigned !== null || drawOf(room).agreed ||
  (room.state !== null && getResult(room.state).status !== "playing");

const otherColor = (color: Color): Color => (color === "w" ? "b" : "w");

/** The winner may still blow up the king. */
const canFinish = (room: Room) =>
  room.resigned === null && !drawOf(room).agreed && room.state !== null && finishingBlasts(room.state).length > 0;

/** Applies a request and returns the new room. Never changes its input. */
export function handle(
  room: Room, version: number, seat: string, request: RoomRequest,
): Room {
  const you = seatOf(room, seat);

  if (request.type === "join") {
    if (you) return room;
    const free = (["w", "b"] as const).find((color) => room.seats[color] === null);
    if (!free) throw new Refused("This game already has two players");
    return { ...room, seats: { ...room.seats, [free]: seat } };
  }
  if (!you) throw new Refused("You are not a player in this game", 403);

  switch (request.type) {
    case "draft": {
      if (room.picks[you]) throw new Refused("Your picks are already locked in");
      const picks = { ...room.picks, [you]: readDraft(request.picks) };
      const { w, b } = picks;
      return { ...room, picks, state: w && b ? newGame({ w, b }) : null, rules: RULES_VERSION };
    }
    case "action": {
      if (!room.state || (isOver(room) && !canFinish(room))) throw new Refused("There is no game in progress");
      // A draw offer arriving first does not make a move stale.
      const current = request.version >= (room.positionSince ?? version) && request.version <= version;
      if (!current) throw new Refused("The game has moved on");
      const mover = isOver(room) ? otherColor(room.state.turn) : room.state.turn;
      if (mover !== you) throw new Refused("It is not your turn");
      const action = findLegal(room.state, request.action);
      if (!action) throw new Refused("That is not a legal action", 400);
      const draw = drawOf(room);
      // Moving turns down the opponent's offer, unless it arrived too late for this player to see.
      const seen = draw.offer && draw.offer.by !== you && draw.offer.version <= request.version;
      const offer = seen ? null : draw.offer;
      return {
        ...room,
        state: applyAction(room.state, action),
        draw: { ...draw, offer, asked: { ...draw.asked, [you]: offer?.by === you } },
        positionSince: undefined,
      };
    }
    case "resign":
      if (!room.state || isOver(room)) throw new Refused("There is no game in progress");
      return { ...room, resigned: you };
    case "offerDraw": {
      if (!room.state || isOver(room)) throw new Refused("There is no game in progress");
      const draw = drawOf(room);
      // Both players want a draw.
      if (draw.offer && draw.offer.by !== you) return { ...room, draw: { ...draw, offer: null, agreed: true } };
      if (draw.asked[you]) throw new Refused("You can offer a draw again after your next move");
      return {
        ...room,
        draw: { ...draw, offer: { by: you, version: version + 1 }, asked: { ...draw.asked, [you]: true } },
        positionSince: room.positionSince ?? version,
      };
    }
    case "answerDraw": {
      if (!room.state || isOver(room)) throw new Refused("There is no game in progress");
      const draw = drawOf(room);
      if (!draw.offer || draw.offer.by === you) throw new Refused("There is no draw offer to answer");
      return {
        ...room,
        draw: { ...draw, offer: null, agreed: request.accept === true },
        positionSince: room.positionSince ?? version,
      };
    }
    case "rematch": {
      if (!isOver(room)) throw new Refused("The game is not over");
      const rematch = { ...room.rematch, [you]: true };
      if (!rematch.w || !rematch.b) return { ...room, rematch };
      // Both agreed: swap colors and draft again.
      return {
        ...newRoom("w", room.seats.b!),
        seats: { w: room.seats.b, b: room.seats.w },
        ...(room.test && { test: true }),
      };
    }
    default:
      throw new Refused("Unknown request", 400);
  }
}
