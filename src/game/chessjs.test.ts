import { Chess } from "chess.js";
import { describe, expect, it } from "vitest";
import { applyAction, getResult, isInCheck, legalActions, toName } from ".";
import { fromFen, START_FEN } from "./setup";
import { pick, seeded } from "./testing/random";
import type { Action, GameState } from "./types";

const lan = (action: Action) => {
  if (action.type !== "move") throw new Error(`Basic pieces cannot ${action.type}`);
  return toName(action.from) + toName(action.to) + (action.promotion ?? "");
};

describe("basic pieces match chess.js", () => {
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
