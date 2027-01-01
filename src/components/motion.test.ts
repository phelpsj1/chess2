import { describe, expect, it } from "vitest";
import { type Draft, draftOptions, getResult, legalActions, type GameState, newGame, toName, applyAction } from "@/game";
import { act, move, play, sq } from "@/game/testing/play";
import { pick, seeded } from "@/game/testing/random";
import { motionBetween } from "./motion";
import { boardCode } from "./PieceIcon";

const BASIC: Draft = { p: "basic", r: "basic", n: "basic", b: "basic", q: "basic" };
const game = (white: Partial<Draft> = {}, black: Partial<Draft> = {}) =>
  newGame({ w: { ...BASIC, ...white }, b: { ...BASIC, ...black } });

/** The animation with tile names, leaving out what is empty. */
function named(old: GameState, now: GameState) {
  const motion = motionBetween(old, now);
  if (!motion) return null;
  const { slides, vanish, appear, flips, blast } = motion;
  return {
    ...(slides.length > 0 && { slides: slides.map((path) => path.map(toName).join(" ")) }),
    ...(vanish.length > 0 && { vanish: vanish.map(toName) }),
    ...(appear.length > 0 && { appear: appear.map(toName) }),
    ...(flips.length > 0 && { flips: flips.map(toName) }),
    ...(blast && { blast: `${toName(blast.center)} ${blast.radius}` }),
  };
}

describe("standard moves", () => {
  it("slides the piece that moved, forward and back", () => {
    const start = game();
    const after = play(start, "e2e4");
    expect(named(start, after)).toEqual({ slides: ["e2 e4"] });
    expect(named(after, start)).toEqual({ slides: ["e4 e2"] });
  });

  it("removes what was captured, and puts it back when going back", () => {
    const before = play(game(), "e2e4", "d7d5");
    const after = play(before, "e4d5");
    expect(named(before, after)).toEqual({ slides: ["e4 d5"], vanish: ["d5"] });
    expect(named(after, before)).toEqual({ slides: ["d5 e4"], appear: ["d5"] });
    const passing = play(game(), "e2e4", "a7a6", "e4e5", "d7d5");
    expect(named(passing, play(passing, "e5d6"))).toEqual({ slides: ["e5 d6"], vanish: ["d5"] });
  });

  it("moves both pieces when castling", () => {
    const before = play(game(), "g1f3", "a7a6", "e2e4", "a6a5", "f1e2", "b7b6");
    expect(named(before, play(before, "e1g1"))).toEqual({ slides: ["e1 g1", "h1 f1"] });
  });

  it("does not animate the same position or a jump through the game", () => {
    const start = game();
    const after = play(start, "e2e4", "e7e5", "d2d4");
    expect(motionBetween(after, structuredClone(after))).toBeNull();
    expect(motionBetween(start, after)).toBeNull();
  });
});

describe("powers", () => {
  it("shows an Ambusher going there and back", () => {
    const before = play(game({ n: "ambusher" }), "g1f3", "b8c6", "f3e5", "a7a6");
    const after = act(before, move("e5", "c6", { returnHome: true }));
    expect(named(before, after)).toEqual({ slides: ["e5 c6 e5"], vanish: ["c6"] });
  });

  it("shows both of an Outrider's jumps", () => {
    const start = game({ n: "outrider" });
    const after = act(start, move("g1", "f3", { then: sq("e5") }));
    expect(named(start, after)).toEqual({ slides: ["g1 f3 e5"] });
  });

  it("sends a Zealot by way of the side it bounced off", () => {
    const before = play(game({ b: "zealot" }), "e2e4", "h7h6", "f1d3", "h6h5");
    expect(named(before, play(before, "d3b7"))).toEqual({ slides: ["d3 a6 b7"], vanish: ["b7"] });
    const direct = play(game({ b: "zealot" }), "e2e4", "h7h6");
    expect(named(direct, play(direct, "f1a6"))).toEqual({ slides: ["f1 a6"] });
  });

  it("turns a Stonewall over", () => {
    const start = game({ r: "stonewall" });
    expect(named(start, act(start, { type: "flip", from: sq("h1") }))).toEqual({ flips: ["h1"] });
  });

  it("blasts everything that was destroyed", () => {
    const before = play(game({ n: "reaper" }), "b1c3", "a7a6", "c3d5", "a6a5", "d5b6", "a5a4");
    const after = act(before, { type: "blast", from: sq("b6") });
    expect(named(before, after)).toEqual({ vanish: ["b6", "b7", "c7"], blast: "b6 1" });
    expect(named(after, before)).toEqual({ appear: ["b6", "b7", "c7"] });
  });

  it("slides a Trickster and its partner past each other, both ways", () => {
    const start = game({ q: "trickster" });
    const after = act(start, { type: "swap", from: sq("d1"), to: sq("h1") });
    expect(named(start, after)).toEqual({ slides: ["d1 h1", "h1 d1"] });
    expect(named(after, start)).toEqual({ slides: ["h1 d1", "d1 h1"] });
  });

  it.each(["h2", "h1"])("moves a Trickster onto the pawn it gives up, or in older games any piece: %s", (to) => {
    const start = game({ q: "trickster" });
    const after = applyAction(start, { type: "swapSacrifice", from: sq("d1"), to: sq(to) });
    expect(named(start, after)).toEqual({ slides: [`d1 ${to}`], vanish: [to] });
  });

  it("brings in the pawn a Scion leaves behind", () => {
    const before = play(game({ p: "scion" }), "a2a3", "b8c6", "c2c3", "c6d4");
    expect(named(before, play(before, "c3d4"))).toEqual({
      slides: ["c3 d4"], vanish: ["d4"], appear: ["c3"],
    });
  });

  it("swaps a Saint for the piece it revives, also when that looks the same", () => {
    const before = play(game({ b: "saint" }), "b1c3", "d7d5", "c3d5", "d8d5");
    const after = act(before, { type: "revive", bishops: [sq("f1")] });
    expect(named(before, after)).toEqual({ vanish: ["f1"], appear: ["f1"] });
  });

  it("shows a queen's revive in two steps, or as one in the move list", () => {
    const before = play(game({ b: "saint" }), "e2e4", "a7a6", "d1h5", "a6a5", "h5h7", "h8h7");
    const waiting = act(before, { type: "revive", bishops: [sq("c1"), sq("f1")] });
    const after = act(waiting, { type: "chooseReviveTile", tile: sq("c1") });
    expect(named(before, waiting)).toEqual({ vanish: ["c1", "f1"] });
    expect(named(waiting, after)).toEqual({ appear: ["c1"] });
    expect(named(before, after)).toEqual({ vanish: ["c1", "f1"], appear: ["c1"] });
    // The choice and the move after it can arrive together
    expect(named(waiting, play(after, "g7g6"))).toEqual({ slides: ["g7 g6"], appear: ["c1"] });
  });
});

it("accounts for every change on the board in random games", () => {
  const random = seeded(7);
  const draft = (): Draft => ({
    p: pick(random, draftOptions("p")), r: pick(random, draftOptions("r")),
    n: pick(random, draftOptions("n")), b: pick(random, draftOptions("b")),
    q: pick(random, draftOptions("q")),
  });
  for (let i = 0; i < 30; i++) {
    let state = newGame({ w: draft(), b: draft() });
    for (let turn = 0; turn < 80 && getResult(state).status === "playing"; turn++) {
      const next = applyAction(state, pick(random, legalActions(state)));
      const motion = motionBetween(state, next)!;
      // Rebuild the new position's tiles from the old one and the plan
      const filled = new Set(state.board.flatMap((piece, square) => (piece ? [square] : [])));
      for (const square of motion.vanish) filled.delete(square);
      for (const path of motion.slides) filled.delete(path[0]);
      for (const path of motion.slides) filled.add(path.at(-1)!);
      for (const square of motion.appear) filled.add(square);
      expect([...filled].sort((a, b) => a - b)).toEqual(
        next.board.flatMap((piece, square) => (piece ? [square] : [])),
      );
      const explained = new Set([
        ...motion.vanish, ...motion.appear, ...motion.flips, ...motion.slides.flat(),
      ]);
      const look = (s: GameState, square: number) => s.board[square] && boardCode(s, s.board[square]);
      for (let square = 0; square < 64; square++) {
        if (!explained.has(square)) expect(look(next, square)).toBe(look(state, square));
      }
      state = next;
    }
  }
});
