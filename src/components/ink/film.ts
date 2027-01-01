import { type Action, applyAction, blastArea, finishingBlasts, type GameState, getResult, type Square, variantOf } from "@/game";
import type { Ended } from "../labels";
import { actionCount, type Motion, motionBetween } from "../motion";
import { boardCode } from "../PieceIcon";
import { drop, duel, type LastKing, rise, scythe } from "./blasts";
import { bow, cage, handshake, topple } from "./endings";
import * as moves from "./moves";
import type { Act, Cast } from "./stage";

/** What plays on the board after a change, one act after another. */
export interface Film {
  /** What each act shows, such as `vaulter`. */
  names: string[];
  acts: Act[];
  /** Seconds to leave out at the start, because the player has already put the piece in place. */
  skips: number;
  /** The last picture stays, such as a fallen king. */
  stays: boolean;
}
type Named = [name: string, act: Act];

/** The Regent has a bigger show for this many enemy pieces. */
const MANY = 5;

const castOf = (state: GameState): Cast => state.board.map((piece) => piece && boardCode(state, piece));
const fileOf = (square: Square) => square % 8;
const rankOf = (square: Square) => Math.floor(square / 8);
const apart = (a: Square, b: Square) =>
  Math.max(Math.abs(fileOf(a) - fileOf(b)), Math.abs(rankOf(a) - rankOf(b)));
const kingOf = (state: GameState, color: string) =>
  state.board.findIndex((piece) => piece?.type === "k" && piece.color === color);
const TILES = Array.from({ length: 64 }, (_, square) => square);
const nearest = (tiles: Square[], to: Square) =>
  tiles.toSorted((a, b) => apart(a, to) - apart(b, to) || a - b)[0];

/** Where a king about to be blown up runs, and where its crown lands. */
function lastKing(before: GameState, king: Square, center: Square, radius: number): LastKing {
  const other = kingOf(before, before.board[king]!.color === "w" ? "b" : "w");
  // One step like any king's, that does not get it out of the blast
  const steps = TILES.filter((tile) =>
    apart(tile, king) === 1 && apart(tile, center) <= radius && tile !== center &&
    !before.board[tile] && apart(tile, other) > 1);
  const step = steps.toSorted((a, b) => apart(b, center) - apart(a, center) || a - b)[0] ?? null;
  const outside = TILES.filter((tile) => apart(tile, center) > radius);
  const free = outside.filter((tile) => !before.board[tile]);
  return { from: king, step, crown: nearest(free.length > 0 ? free : outside, step ?? king) };
}

function blastAct(before: GameState, center: Square, radius: number, motion: Motion): Named {
  const cast = castOf(before);
  const { color } = before.board[center]!;
  const victims = blastArea(center, radius).filter((square) => motion.vanish.includes(square));
  const enemies = victims.filter((square) => before.board[square]!.color !== color);
  const king = victims.find((square) => before.board[square]!.type === "k");
  const last = king === undefined ? undefined : lastKing(before, king, center, radius);
  const blast = { cast, center, victims };
  if (radius > 1) {
    if (last) return ["regent mate", rise(blast, last)];
    return enemies.length >= MANY ? ["regent drop", drop(blast)] : ["regent", rise(blast)];
  }
  if (last) return ["reaper mate", scythe(blast, last)];
  return victims.length === 1 && enemies.length === 1 ? ["reaper duel", duel(blast)] : ["reaper", scythe(blast)];
}

/** The piece that a rook jumped over. */
function jumpedBy(before: GameState, from: Square, to: Square): Square | undefined {
  const step = (Math.sign(fileOf(to) - fileOf(from))) + 8 * Math.sign(rankOf(to) - rankOf(from));
  for (let tile = from + step; tile !== to; tile += step) if (before.board[tile]) return tile;
}

/** The show for one kind of move, or null for a plain slide. */
function moveAct(before: GameState, after: GameState, action: Action & { type: "move" }, motion: Motion): Named | null {
  const cast = castOf(before);
  const { from, to } = action;
  const { type, color } = before.board[from]!;
  const [taken] = motion.vanish;
  const takes = taken !== undefined;
  const [files, ranks] = [Math.abs(fileOf(to) - fileOf(from)), Math.abs(rankOf(to) - rankOf(from))];
  const left = motion.appear.includes(from) ? castOf(after)[from] : null;
  const path = motion.slides[0] ?? [from, to];

  if (type === "k" && files === 2) return ["castle", moves.castle(cast, motion.slides[0], motion.slides[1])];
  if (action.returnHome) return ["ambusher", moves.ambush(cast, from, to)];
  if (action.then !== undefined) return ["outrider", moves.skip(cast, from, to, action.then)];
  if (type === "b" && path.length === 3) return ["zealot", moves.bounce(cast, from, path[1], to, takes)];
  if (type === "b" && files !== ranks) return ["pastor", moves.heavy(cast, from, to)];
  if (type === "r") {
    if (files > 0 && ranks > 0) return ["bastion", moves.heavy(cast, from, to)];
    const jumped = jumpedBy(before, from, to);
    if (jumped !== undefined) return ["vaulter", moves.vault(cast, from, to, jumped)];
    if (left && takes) return ["garrison", moves.hatch(cast, from, to, left)];
  }
  if (type === "q" && files * ranks === 2) return ["valkyrie", moves.leap(cast, from, to, takes)];
  if (type === "p") {
    if (ranks === 3) return ["lancer", moves.thrust(cast, from, to)];
    if (takes && taken !== to) return ["en passant", moves.passant(cast, from, to, taken)];
    if (left && takes) return ["scion", moves.afterimage(cast, from, to)];
    if (takes && (to > from) !== (color === "w")) return ["rogue", moves.backstab(cast, from, to)];
    if (takes && before.board[to]!.type === "q") return ["upset", moves.upset(cast, from, to)];
  }
  return takes ? ["capture", moves.capture(cast, from, to)] : null;
}

/** Everything one action shows. `alone` is false if more follows, so that a plain slide has to be drawn too. */
function actionActs(before: GameState, after: GameState, alone: boolean): Named[] | null {
  const motion = motionBetween(before, after);
  const action = after.lastMove;
  if (!motion || !action) return null;
  const cast = castOf(before);
  const now = castOf(after);
  switch (action.type) {
    case "blast":
      return [blastAct(before, action.from, variantOf(before, before.board[action.from]!).blastRadius!, motion)];
    case "swap":
      return [["trickster", moves.swap(cast, action.from, action.to)]];
    case "swapSacrifice":
      return [["trickster sacrifice", moves.swap(cast, action.from, action.to, true)]];
    case "revive": {
      const { bishops } = action;
      return bishops.length === 2
        ? [["saint queen", moves.reviveQueen(cast, bishops, queenCode(before, after))]]
        : [["saint", moves.revive(cast, bishops[0], now[bishops[0]]!)]];
    }
    case "chooseReviveTile":
      return [["queen chosen", moves.chooseQueen(cast, before.pending!.tiles, action.tile, now[action.tile]!)]];
    case "flip":
      return null;
    case "move": {
      const main = moveAct(before, after, action, motion);
      const promotes = action.promotion !== undefined;
      if (!main && !promotes && alone) return [];
      const acts: Named[] = [main ?? ["slide", moves.slide(cast, motion.slides[0], motion.vanish[0])]];
      if (promotes) {
        const landed = now.with(action.to, cast[action.from]);
        acts.push(["promotion", moves.promote(landed, action.to, now[action.to]!)]);
      }
      return acts;
    }
  }
}

function queenCode(before: GameState, after: GameState) {
  const { color } = after.pending!;
  return boardCode(before, { color, type: "q" } as NonNullable<GameState["board"][number]>);
}

/** What a finished game shows after its last move. */
function endingActs(state: GameState, ended: Ended): Named[] {
  const cast = castOf(state);
  const [white, black] = [kingOf(state, "w"), kingOf(state, "b")];
  if (white < 0 || black < 0) return []; // blown up, and that was the ending
  if (ended === "draw") return [["draw", handshake(cast, white, black)]];
  if (ended) return [["resign", bow(cast, ended === "w" ? white : black)]];
  const result = getResult(state);
  switch (result.status) {
    case "playing":
      return [];
    case "checkmate":
      // A king that can still be blown up waits for that
      return finishingBlasts(state).length > 0 ? [] : [["mate", topple(cast, state.turn === "w" ? white : black)]];
    case "stalemate":
      return [["stalemate", cage(cast, state.turn === "w" ? white : black)]];
    default:
      return [["draw", handshake(cast, white, black)]];
  }
}

export interface Moment {
  state: GameState;
  /** How the players ended the game themselves, if this is where it ended. */
  ended?: Ended;
}

/** The film from one moment of a game to a later one. Null if there is only a plain slide, or nothing, to show. */
export function filmBetween(old: Moment, now: Moment, dropped = false): Film | null {
  const steps = actionCount(now.state) - actionCount(old.state);
  const over = getResult(now.state).status !== "playing";
  const ending = (now.ended && !old.ended) || (steps > 0 && over) ? endingActs(now.state, now.ended ?? null) : [];
  const acts: Named[] = [];
  if (steps === 1 || steps === 2) {
    let before = old.state;
    if (steps === 2) {
      // Reviving a queen, a blast after checkmate, or two moves that arrived together
      const first = now.state.log?.at(-2);
      if (!first) return null;
      const middle = applyAction(before, first);
      const shown = actionActs(before, middle, false);
      if (!shown) return null;
      acts.push(...shown);
      before = middle;
    }
    const shown = actionActs(before, now.state, steps === 1 && ending.length === 0);
    if (!shown) return null;
    acts.push(...shown);
  } else if (steps !== 0) return null;
  acts.push(...ending);
  if (acts.length === 0) return null;
  return {
    names: acts.map(([name]) => name),
    acts: acts.map(([, act]) => act),
    skips: dropped && steps === 1 ? (acts[0][1].landsAt ?? 0) : 0,
    stays: over || !!now.ended,
  };
}
