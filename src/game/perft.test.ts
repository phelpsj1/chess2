import { Chess } from "chess.js";
import { describe, expect, it } from "vitest";
import { applyAction, legalActions } from ".";
import { fromFen, START_FEN } from "./setup";
import type { GameState } from "./types";

function perft(state: GameState, depth: number): number {
  const actions = legalActions(state);
  if (depth === 1) return actions.length;
  return actions.reduce((sum, action) => sum + perft(applyAction(state, action), depth - 1), 0);
}

const POSITIONS: [name: string, fen: string][] = [
  ["start", START_FEN],
  ["kiwipete", "r3k2r/p1ppqpb1/bn2pnp1/3PN3/1p2P3/2N2Q1p/PPPBBPPP/R3K2R w KQkq - 0 1"],
  ["en passant pins", "8/2p5/3p4/KP5r/1R3p1k/8/4P1P1/8 w - - 0 1"],
  ["promotions", "r3k2r/Pppp1ppp/1b3nbN/nP6/BBP1P3/q4N2/Pp1P2PP/R2Q1RK1 w kq - 0 1"],
  ["promotion with check", "rnbq1k1r/pp1Pbppp/2p5/8/2B5/8/PPP1NnPP/RNBQK2R w KQ - 1 8"],
  ["castling through attack", "r3k2r/8/8/8/8/5r2/8/R3K2R w KQkq - 0 1"],
  ["en passant discovered check", "8/8/8/K2pP2r/8/8/8/7k w - d6 0 1"],
];

describe("basic pieces match chess.js", () => {
  it.concurrent.each(POSITIONS)("perft to depth 3: %s", async (_name, fen) => {
    for (const depth of [1, 2, 3]) {
      expect(perft(fromFen(fen), depth)).toBe(new Chess(fen).perft(depth));
    }
  });
});
