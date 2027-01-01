import {
  type Action, applyAction, type Draft, type DraftType, fromName, type GameState, legalActions, type PieceType,
  type Square,
} from "@/game";
import { fromFen } from "@/game/setup";
import { type Motion, motionBetween } from "./motion";

/** The most moves one diagram plays before it starts again. */
const MAX_PLAYS = 4;

/** One position that shows a power at work. White has the power. */
interface Example {
  /** Both kings have to be there, but can stand outside the part that is shown. */
  fen: string;
  /** The part of the board to show: its bottom left tile, and how many tiles wide and high. */
  from: string;
  size: number;
  /** The tile of the piece with the power. */
  piece: string;
  /** What it does. Leave it out for a power that is only about where the piece can go. */
  action?: Action;
  /** Something else it can do there, played in turn with `action`. */
  also?: Action;
  /** White's piece that was captured on the turn before. */
  lost?: PieceType;
  /** White pawns captured earlier. */
  deadPawns?: number;
  caption: string;
}

const at = fromName;
const move = (from: string, to: string, more = {}): Action => ({ type: "move", from: at(from), to: at(to), ...more });

/** An example for every power, retired ones included. A test plays each one. */
export const EXAMPLES: Record<string, Example> = {
  scion: {
    fen: "7k/8/8/4n3/3P4/8/8/7K w - - 0 1", from: "b2", size: 5, piece: "d4", action: move("d4", "e5"),
    caption: "It takes the knight and leaves a new pawn behind.",
  },
  lancer: {
    fen: "7k/8/8/8/8/8/3P4/7K w - - 0 1", from: "b1", size: 5, piece: "d2",
    caption: "Its first step can be 1, 2 or 3 tiles.",
  },
  rogue: {
    fen: "7k/8/8/8/3P4/2p5/8/7K w - - 0 1", from: "b2", size: 5, piece: "d4",
    caption: "It can step back, or take a piece diagonally behind it.",
  },
  bastion: {
    fen: "7k/8/8/8/3R4/8/8/7K w - - 0 1", from: "b2", size: 5, piece: "d4",
    caption: "One step diagonally, but only onto an empty tile.",
  },
  vaulter: {
    fen: "7k/8/8/8/8/3P4/3R4/7K w - - 0 1", from: "b2", size: 5, piece: "d2",
    caption: "It jumps its own pawn and lands on any empty tile beyond.",
  },
  stonewall: {
    fen: "7k/8/5q2/8/3R4/8/8/7K w - - 0 1", from: "b2", size: 5, piece: "d4", action: { type: "flip", from: at("d4") },
    caption: "Flipped, it is a wall for good. The queen can’t take it.",
  },
  garrison: {
    fen: "7k/8/8/3n4/8/3R4/8/7K w - - 0 1", from: "b2", size: 5, piece: "d3", action: move("d3", "d5"), deadPawns: 1,
    caption: "It takes the knight, and a pawn you lost earlier returns where the rook stood.",
  },
  ambusher: {
    fen: "7k/8/8/4r3/8/3N4/8/7K w - - 0 1", from: "b2", size: 5, piece: "d3",
    action: move("d3", "e5", { returnHome: true }),
    caption: "It takes the rook and is back home in the same turn.",
  },
  outrider: {
    fen: "7k/8/8/8/8/8/1N6/7K w - - 0 1", from: "a1", size: 6, piece: "b2",
    caption: "The same jump twice in one turn, if both tiles are empty.",
  },
  reaper: {
    fen: "7k/8/8/2rpb3/3N4/2P5/8/7K w - - 0 1", from: "b2", size: 5, piece: "d4",
    action: { type: "blast", from: at("d4") },
    caption: "It destroys everything within 1 tile, your own pawn and itself included.",
  },
  pastor: {
    fen: "7k/8/8/8/3B4/8/8/7K w - - 0 1", from: "b2", size: 5, piece: "d4",
    caption: "One step straight, but only onto an empty tile.",
  },
  saint: {
    fen: "k7/8/8/5n2/3B4/8/8/7K w - - 0 1", from: "b2", size: 5, piece: "d4", lost: "r",
    action: { type: "revive", bishops: [at("d4")] },
    caption: "The knight just took your rook. The bishop gives itself up, and the rook returns on its tile.",
  },
  zealot: {
    fen: "8/5p2/k7/8/8/5B2/8/K7 w - - 0 1", from: "d3", size: 5, piece: "f3",
    caption: "It bounces off the side of the board and takes the pawn.",
  },
  valkyrie: {
    fen: "8/7k/8/8/3Q4/8/8/7K w - - 0 1", from: "b2", size: 5, piece: "d4",
    caption: "All of a queen’s moves, and a knight’s jumps too.",
  },
  trickster: {
    fen: "7k/8/8/4N3/8/5P2/2Q5/7K w - - 0 1", from: "b2", size: 5, piece: "c2",
    action: { type: "swap", from: at("c2"), to: at("e5") },
    also: { type: "swapSacrifice", from: at("c2"), to: at("f3") },
    caption: "It trades places with your own knight, however far away. It can with the pawn too, but then the pawn dies.",
  },
  regent: {
    fen: "8/7k/8/1r2n3/3Q4/2P5/4p3/7K w - - 0 1", from: "b2", size: 5, piece: "d4",
    action: { type: "blast", from: at("d4") },
    caption: "It destroys everything within 2 tiles, your own pawn and itself included.",
  },
};

export interface Diagram {
  caption: string;
  /** The tiles to show, from the top left, row by row. */
  tiles: Square[];
  size: number;
  piece: Square;
  before: GameState;
  /** The board after the power is used. Null if the diagram shows where the piece can go instead. */
  after: GameState | null;
  /** Where any piece of its type can go, and where only this power lets it go. */
  usual: Set<Square>;
  added: Set<Square>;
  /** Tiles a blast hits. */
  hit: Set<Square>;
  /** What the piece plays, one after another: its power, or a few of the moves the power adds. */
  plays: { after: GameState; motion: Motion }[];
}

/** Works out a power's diagram by asking the rules engine, so that it always shows the real rules. */
export function diagramFor(type: DraftType, power: string): Diagram {
  const { fen, from, size, piece, action, also, lost, deadPawns = 0, caption } = EXAMPLES[power];
  const square = at(piece);
  const position = (id: string): GameState => {
    const state = fromFen(fen, { w: { [type]: id } as Partial<Draft> });
    state.dead.w = [...Array<PieceType>(deadPawns).fill("p"), ...(lost ? [lost] : [])];
    state.lastCapture = lost ? { color: "w", type: lost } : null;
    return state;
  };
  const goes = (state: GameState) =>
    new Set(legalActions(state).flatMap((a) => (a.type === "move" && a.from === square ? [a.then ?? a.to] : [])));

  const before = position(power);
  const after = action ? applyAction(before, action) : null;
  const usual = goes(position("basic"));
  const added = new Set(after ? [] : [...goes(before)].filter((tile) => !usual.has(tile)));
  const corner = at(from);
  const tiles = Array.from({ length: size * size }, (_, i) =>
    corner + (size - 1 - Math.floor(i / size)) * 8 + (i % size));
  const shown = action ? [action, ...(also ? [also] : [])] : legalActions(before).filter((a) =>
    a.type === "move" && a.from === square && added.has(a.then ?? a.to) && tiles.includes(a.then ?? a.to));
  // Spread out over them, so that they are not all in one direction
  const some = shown.filter((_, i) => i % Math.ceil(shown.length / MAX_PLAYS) === 0);
  return {
    plays: some.map((play) => {
      const next = applyAction(before, play);
      return { after: next, motion: motionBetween(before, next)! };
    }),
    caption, tiles, size, piece: square, before, after,
    usual: after ? new Set() : usual,
    added,
    hit: new Set(action?.type === "blast" ? tiles.filter((tile) => before.board[tile] && !after!.board[tile]) : []),
  };
}
