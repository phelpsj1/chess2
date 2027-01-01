import { describe, expect, it } from "vitest";
import {
  allPowers, applyAction, type Color, type Draft, draftOptions, type GameState, getResult, isInCheck,
  legalActions, newGame,
} from ".";
import { other } from "./geometry";
import { pick, seeded } from "./testing/random";

function randomDraft(random: () => number): Draft {
  return {
    p: pick(random, draftOptions("p")),
    r: pick(random, allPowers("r")), // games begun with a retired rook still have to work
    n: pick(random, draftOptions("n")),
    b: pick(random, draftOptions("b")),
    q: pick(random, draftOptions("q")),
  };
}

const kings = (state: GameState, color: Color) =>
  state.board.filter((p) => p?.type === "k" && p.color === color).length;

const seen = new Set<string>();

describe("random games with mixed drafts", () => {
  it.each(Array.from({ length: 60 }, (_, i) => i + 1))("game %i keeps every invariant", (seed) => {
    const random = seeded(seed);
    let state = newGame({ w: randomDraft(random), b: randomDraft(random) });

    for (let ply = 0; ply < 150 && getResult(state).status === "playing"; ply++) {
      const actions = legalActions(state);
      expect(actions.length).toBeGreaterThan(0);
      expect(new Set(actions.map((a) => JSON.stringify(a))).size).toBe(actions.length);

      // Prefer special actions sometimes, since plain moves outnumber them.
      const special = actions.filter((a) => a.type !== "move");
      const action = pick(random, special.length && random() < 0.15 ? special : actions);
      seen.add(action.type);

      const before = JSON.stringify(state);
      const next = applyAction(state, action);
      expect(JSON.stringify(state)).toBe(before);
      expect(JSON.parse(JSON.stringify(next))).toEqual(next);
      expect([kings(next, "w"), kings(next, "b")]).toEqual([1, 1]);
      if (!next.pending) expect(isInCheck(next, other(next.turn))).toBe(false);
      state = next;
    }
  });

  it("reached every kind of action", () => {
    expect([...seen].sort()).toEqual([
      "blast", "chooseReviveTile", "flip", "move", "revive", "swap", "swapSacrifice",
    ]);
  });
});
