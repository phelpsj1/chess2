import { describe, expect, it } from "vitest";
import { type Action, applyAction, type Draft, type GameState, getResult, legalActions, newGame } from "@/game";
import { fromFen } from "@/game/setup";
import { isLegal, move, sq } from "@/game/testing/play";
import { pick, seeded } from "@/game/testing/random";
import { type Level, LEVELS } from "./levels";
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

describe("levels", () => {
  const levels = Object.keys(LEVELS) as Level[];
  const answer = (state: GameState, level: Level, seed: number) =>
    chooseAction(state, seeded(seed), after(3_000), level)!;
  /** How many of 200 seeded tries choose this action. */
  const times = (state: GameState, level: Level, action: Action) =>
    Array.from({ length: 200 }, (_, seed) => answer(state, level, seed))
      .filter((chosen) => JSON.stringify(chosen) === JSON.stringify(action)).length;

  it.each(levels)("%s gives legal actions, with powers in reach", (level) => {
    const positions = [
      newGame({ w: chooseDraft(seeded(1)), b: chooseDraft(seeded(2)) }),
      fromFen("4k3/8/2q1r3/3N4/2r5/8/8/K7 w - - 0 1", { w: { n: "reaper" } }),
      fromFen("r3k3/8/8/3q4/8/8/PP6/RN1QK3 b - - 0 1", { b: { q: "regent", r: "vaulter" } }),
      fromFen("4k3/pp6/8/8/8/8/PP6/RN1QK3 w - - 0 1", { w: { q: "trickster", n: "outrider" } }),
      fromFen("r3k3/8/8/8/8/8/8/2B1KB2 w - - 0 1", { w: { b: "saint" } }),
    ];
    for (const state of positions) {
      for (let seed = 0; seed < 20; seed++) expect(isLegal(state, answer(state, level, seed))).toBe(true);
    }
  });

  it.each(["easy", "medium"] as const)("%s mates in one", (level) => {
    expect(times(fromFen("6k1/5ppp/8/8/8/8/8/R3K3 w - - 0 1"), level, move("a1", "a8"))).toBe(200);
  });

  it.each(["medium", "hard"] as const)("%s has a Trickster give up a pawn to mate, but never for nothing", (level) => {
    const sacrifice: Action = { type: "swapSacrifice", from: sq("c1"), to: sq("h7") };
    const trickster = { w: { q: "trickster" } } as const;
    expect(answer(fromFen("r6k/5ppP/8/6N1/8/8/8/1KQ5 w - - 0 1", trickster), level, 1)).toEqual(sacrifice);
    const quiet = fromFen("4k3/pp6/8/8/8/8/PP6/3QK3 w - - 0 1", trickster);
    for (let seed = 0; seed < 20; seed++) expect(answer(quiet, level, seed).type).not.toBe("swapSacrifice");
  });

  it("only Easy can miss a mate for a capture", () => {
    const state = fromFen("6k1/5ppp/8/8/q7/1P6/8/3RK3 w - - 0 1");
    expect(times(state, "easy", move("b3", "a4"))).toBe(200);
    expect(times(state, "medium", move("d1", "d8"))).toBe(200);
  });

  it.each(["easy", "medium"] as const)("%s takes a free queen, and never a guarded pawn with its queen", (level) => {
    expect(times(fromFen("4k3/8/8/3q4/8/2N5/8/4K3 w - - 0 1"), level, move("c3", "d5"))).toBe(200);
    expect(times(fromFen("4k3/8/2p5/3p4/8/8/8/3QK3 w - - 0 1"), level, move("d1", "d5"))).toBe(0);
  });

  it("the easier the level, the more often it passes up a free pawn", () => {
    const state = fromFen("4k3/8/8/3p4/8/2N5/8/4K3 w - - 0 1");
    const [easy, medium, hard] = levels.map((level) => times(state, level, move("c3", "d5")));
    expect(easy).toBeGreaterThan(100);
    expect(easy).toBeLessThan(medium);
    expect(medium).toBeLessThanOrEqual(hard);
    expect(hard).toBe(200);
  });

  it("Hard plays as it did before there were levels", () => {
    const random = seeded(6);
    let state = newGame({ w: chooseDraft(random), b: chooseDraft(random) });
    // Rules version 6 added `swapSacrifice` to what can be picked. Leaving it out keeps the same position.
    const options = () => legalActions(state).filter(({ type }) => type !== "swapSacrifice");
    for (let turn = 0; turn < 12; turn++) state = applyAction(state, pick(random, options()));
    // Written down from the version before. A change that makes Hard stronger may change them.
    const before = [move("e2", "e4"), move("f2", "a7"), move("f2", "a7"), move("c1", "d2")];
    expect([1, 2, 3, 4].map((seed) => answer(state, "hard", seed))).toEqual(before);
  });

  it("Easy and Medium stop by themselves, so they do not depend on the machine's speed", () => {
    const state = newGame({ w: chooseDraft(seeded(1)), b: chooseDraft(seeded(2)) });
    for (const level of ["easy", "medium"] as const) {
      expect(chooseAction(state, seeded(1), () => false, level)).not.toBeNull();
    }
  });
});
