import { Chess } from "chess.js";
import { describe, expect, it } from "vitest";
import { applyAction, getResult, isInCheck, legalActions, toName } from ".";
import { fromFen, START_FEN } from "./setup";
import { pick, seeded } from "./testing/random";
import type { Action, GameState } from "./types";

function perft(state: GameState, depth: number): number {
  const actions = legalActions(state);
  if (depth === 1) return actions.length;
  return actions.reduce((sum, action) => sum + perft(applyAction(state, action), depth - 1), 0);
}

const lan = (action: Action) => {
  if (action.type !== "move") throw new Error(`Basic pieces cannot ${action.type}`);
  return toName(action.from) + toName(action.to) + (action.promotion ?? "");
};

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

  it.each([1, 2, 3, 4, 5, 6, 7, 8])("random game %i: same moves, check and result", (seed) => {
    const random = seeded(seed);
    const chess = new Chess();
    let state = fromFen(START_FEN);
    for (let ply = 0; ply < 200; ply++) {
      const theirs = chess.moves({ verbose: true }).map((move) => move.lan).sort();
      const result = getResult(state);
      expect(isInCheck(state, state.turn)).toBe(chess.isCheck());
      expect(result.status === "checkmate").toBe(chess.isCheckmate());
      expect(result.status === "stalemate").toBe(chess.isStalemate());
      expect(result.status === "threefold").toBe(chess.isThreefoldRepetition());
      if (result.status !== "playing") break;
      expect(legalActions(state).map(lan).sort()).toEqual(theirs);

      const action = pick(random, legalActions(state));
      state = applyAction(state, action);
      chess.move(lan(action));
    }
  });
});

describe("draws", () => {
  const play = (state: GameState, ...moves: string[]) =>
    moves.reduce((s, move) => {
      const action = legalActions(s).find((a) => lan(a) === move);
      if (!action) throw new Error(`Illegal: ${move}`);
      return applyAction(s, action);
    }, state);
  const shuffle = ["g1f3", "g8f6", "f3g1", "f6g8"];

  it("ends the game on the third repetition", () => {
    const twice = play(fromFen(START_FEN), ...shuffle);
    expect(getResult(twice).status).toBe("playing");
    const thrice = play(twice, ...shuffle);
    expect(getResult(thrice).status).toBe("threefold");
    expect(legalActions(thrice)).toEqual([]);
  });

  it("ends the game after 50 moves each without progress", () => {
    const state = fromFen("4k3/8/8/8/8/8/8/R3K3 w - - 99 80");
    expect(getResult(state).status).toBe("playing");
    expect(getResult(play(state, "a1a2")).status).toBe("fiftyMove");
  });

  it("prefers checkmate over the 50-move draw", () => {
    const state = fromFen("6k1/5ppp/8/8/8/8/8/R3K3 w - - 99 80");
    expect(getResult(play(state, "a1a8"))).toEqual({ status: "checkmate", winner: "w" });
  });
});
