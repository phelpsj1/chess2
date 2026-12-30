import { describe, expect, it } from "vitest";
import { applyAction, type Draft, type GameState, getResult, legalActions, newGame } from "@/game";
import { fromFen } from "@/game/setup";
import { isLegal, move, sq } from "@/game/testing/play";
import { pick, seeded } from "@/game/testing/random";
import { chooseAction, chooseDraft } from "./search";

/** Stops after a number of positions, so that tests do not depend on the machine's speed. */
const after = (positions: number) => () => positions-- <= 0;
const think = (state: GameState, positions = 3_000) => chooseAction(state, () => 0, after(positions));

describe("computer opponent", () => {
  it("mates when it can", () => {
    expect(think(fromFen("6k1/5ppp/8/8/8/8/8/R3K3 w - - 0 1"))).toEqual(move("a1", "a8"));
  });

  it("takes a free queen, but not a guarded pawn with its queen", () => {
    expect(think(fromFen("4k3/8/8/3q4/8/2N5/8/4K3 w - - 0 1"))).toEqual(move("c3", "d5"));
    expect(think(fromFen("4k3/8/2p5/3p4/8/8/8/3QK3 w - - 0 1"))).not.toEqual(move("d1", "d5"));
  });

  it("blasts when that wins material", () => {
    const state = fromFen("4k3/8/2q1r3/3N4/2r5/8/8/K7 w - - 0 1", { w: { n: "reaper" } });
    expect(think(state)).toEqual({ type: "blast", from: sq("d5") });
  });

  it("avoids a draw by repetition when it is winning", () => {
    let state = fromFen("7k/8/8/8/8/8/8/KQ6 w - - 0 1");
    for (const [from, to] of [["b1", "b2"], ["h8", "g8"], ["b2", "b1"], ["g8", "h8"], ["b1", "b2"], ["h8", "g8"]]) {
      state = applyAction(state, move(from, to));
    }
    state = applyAction(state, think(state)!);
    expect(getResult(state).status).toBe("playing");
  });

  it("answers nothing once the game is over", () => {
    expect(think(fromFen("k7/8/1Q6/8/8/8/8/K7 b - - 0 1"))).toBeNull();
  });

  it("has an answer even with no time at all", () => {
    expect(think(newGame({ w: chooseDraft(() => 0), b: chooseDraft(() => 0.99) }), 0)).not.toBeNull();
  });

  it.each([1, 2, 3, 4, 5, 6])("beats random play with legal actions, game %i", (seed) => {
    const random = seeded(seed);
    const drafts: Record<"w" | "b", Draft> = { w: chooseDraft(random), b: chooseDraft(random) };
    const computer = seed % 2 ? "w" : "b";
    let state = newGame(drafts);
    for (let turn = 0; turn < 300 && getResult(state).status === "playing"; turn++) {
      const action = state.turn === computer
        ? chooseAction(state, random, after(400))!
        : pick(random, legalActions(state));
      expect(isLegal(state, action)).toBe(true);
      state = applyAction(state, action);
    }
    expect(getResult(state)).toEqual({ status: "checkmate", winner: computer });
  });
});
