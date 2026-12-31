import { describe, expect, it } from "vitest";
import { draftOptions, getResult, isInCheck } from "..";
import { fromFen } from "../setup";
import { act, at, isLegal, move, play, sq, targets } from "../testing/play";
import type { Action, GameState, PieceType } from "../types";

describe("Bastion", () => {
  const drafts = { w: { r: "bastion" } } as const;

  it("moves one tile diagonally onto empty tiles only", () => {
    const state = fromFen("4k3/8/8/2n5/3R4/2P5/8/K7 w - - 0 1", drafts);
    const found = targets(state, "d4");
    expect(found).toEqual(expect.arrayContaining(["e3", "e5"]));
    expect(found).not.toContain("c5");
    expect(found).not.toContain("c3");
    expect(found).not.toContain("f6");
  });

  it("does not give check diagonally", () => {
    expect(isInCheck(fromFen("8/8/8/4k3/3R4/8/8/K7 b - - 0 1", drafts), "b")).toBe(false);
    expect(isInCheck(fromFen("8/8/8/3k4/3R4/8/8/K7 b - - 0 1", drafts), "b")).toBe(true);
  });

  it("can still castle", () => {
    expect(isLegal(fromFen("4k3/8/8/8/8/8/8/4K2R w K - 0 1", drafts), move("e1", "g1"))).toBe(true);
  });
});

describe("Vaulter", () => {
  const drafts = { w: { r: "vaulter" } } as const;

  it("jumps one friendly piece to any empty tile beyond it", () => {
    const state = fromFen("4k3/8/8/8/8/3P4/3R4/K7 w - - 0 1", drafts);
    expect(targets(state, "d2")).toEqual(expect.arrayContaining(["d4", "d5", "d6", "d7", "d8"]));
    expect(targets(state, "d2")).not.toContain("d3");
    const next = play(state, "d2d6");
    expect(at(next, "d3")?.type).toBe("p");
    expect(at(next, "d6")).toEqual({ type: "r", color: "w" });
  });

  it("jumps along a rank too, and over its own king", () => {
    expect(targets(fromFen("4k3/8/8/8/8/8/8/2RK4 w - - 0 1", drafts), "c1")).toContain("g1");
  });

  it("cannot jump two pieces, an enemy piece, or onto anything", () => {
    const up = (fen: string) => targets(fromFen(fen, drafts), "d2").filter((tile) => tile[0] === "d");
    expect(up("4k3/8/8/8/3P4/3P4/3R4/K7 w - - 0 1")).toEqual(["d1"]);
    expect(up("4k3/8/8/3P4/8/3P4/3R4/K7 w - - 0 1").sort()).toEqual(["d1", "d4"]);
    expect(up("4k3/8/8/8/8/3n4/3R4/K7 w - - 0 1").sort()).toEqual(["d1", "d3"]);
    // An enemy beyond the friend can be neither taken nor passed
    expect(up("4k3/8/8/3n4/8/3P4/3R4/K7 w - - 0 1").sort()).toEqual(["d1", "d4"]);
  });

  it("captures and gives check like a normal rook, but not through the piece it can jump", () => {
    expect(isLegal(fromFen("4k3/8/8/3n4/8/8/3R4/K7 w - - 0 1", drafts), move("d2", "d5"))).toBe(true);
    expect(isInCheck(fromFen("3k4/8/8/8/8/8/3R4/K7 b - - 0 1", drafts), "b")).toBe(true);
    expect(isInCheck(fromFen("3k4/8/8/8/8/3P4/3R4/K7 b - - 0 1", drafts), "b")).toBe(false);
  });

  it("can jump in to block a check, but not out of a pin", () => {
    const check = fromFen("4r1k1/8/8/8/8/8/N7/R3K3 w - - 0 1", drafts);
    expect(targets(fromFen("4r1k1/8/8/8/R1N5/8/8/4K3 w - - 0 1", drafts), "a4")).toEqual(["e4"]);
    expect(isLegal(check, move("a1", "a5"))).toBe(false);
    expect(targets(fromFen("4r1k1/8/8/8/3PR3/8/8/4K3 w - - 0 1", drafts), "e4").every((tile) => tile[0] === "e")).toBe(true);
  });

  it("can still castle", () => {
    expect(isLegal(fromFen("4k3/8/8/8/8/8/8/4K2R w K - 0 1", drafts), move("e1", "g1"))).toBe(true);
  });
});

describe("Stonewall, in games begun before it was retired", () => {
  const drafts = { w: { r: "stonewall" } } as const;
  const flip = (name: string): Action => ({ type: "flip", from: sq(name) });

  it("can no longer be drafted", () => {
    expect(draftOptions("r")).toEqual(["bastion", "vaulter", "garrison"]);
  });

  it("flips as a full turn and can never act again", () => {
    let state = act(fromFen("4k3/8/8/8/3R4/8/8/K7 w - - 5 1", drafts), flip("d4"));
    expect(at(state, "d4")).toEqual({ type: "r", color: "w", flipped: true });
    expect(state.turn).toBe("b");
    expect(state.halfmoves).toBe(0);
    state = play(state, "e8e7");
    expect(targets(state, "d4")).toEqual([]);
    expect(isLegal(state, flip("d4"))).toBe(false);
  });

  it("cannot be taken once flipped, and blocks movement", () => {
    const before = fromFen("3qk3/8/8/8/3R4/4k3/8/K7 w - - 0 1", drafts);
    const state = act(fromFen("3qk3/8/8/8/3R4/8/8/K7 w - - 0 1", drafts), flip("d4"));
    expect(at(before, "d4")?.flipped).toBeUndefined();
    expect(targets(state, "d8")).toContain("d5");
    expect(targets(state, "d8")).not.toContain("d4");
    expect(targets(state, "d8")).not.toContain("d3");
  });

  it("cannot be taken by a king, and does not give check", () => {
    const state = act(fromFen("8/8/8/4k3/3R4/8/8/K7 w - - 0 1", drafts), flip("d4"));
    expect(targets(state, "e5")).not.toContain("d4");
    expect(targets(state, "e5")).toContain("e4");
    expect(isInCheck(act(fromFen("8/8/8/4k3/4R3/8/8/K7 w - - 0 1", drafts), flip("e4")), "b")).toBe(false);
  });

  it("cannot castle once flipped", () => {
    const start = fromFen("4k2r/7p/8/8/8/8/8/4K2R w K - 0 1", drafts);
    const state = play(act(start, flip("h1")), "h7h6");
    expect(isLegal(state, move("e1", "g1"))).toBe(false);
  });

  it("cannot flip out of check, and flipping prevents stalemate", () => {
    expect(isLegal(fromFen("k3r3/8/8/8/R7/8/8/4K3 w - - 0 1", drafts), flip("a4"))).toBe(false);
    // Nothing of White's can move, but the rook in the corner can still flip.
    const fen = "8/8/8/2b5/8/p5k1/Pp6/RP5K w - - 0 1";
    expect(getResult(fromFen(fen)).status).toBe("stalemate");
    expect(getResult(fromFen(fen, drafts)).status).toBe("playing");
    expect(isLegal(fromFen(fen, drafts), flip("a1"))).toBe(true);
  });
});

describe("Garrison", () => {
  const load = (fen: string, dead: PieceType[] = ["p"]): GameState => ({
    ...fromFen(fen, { w: { r: "garrison" }, b: { r: "garrison" } }),
    dead: { w: dead, b: ["p"] },
  });

  it("revives one dead pawn where the rook stood", () => {
    const next = play(load("4k3/8/8/3n4/8/8/3R4/K7 w - - 0 1", ["p", "p"]), "d2d5");
    expect(at(next, "d5")?.type).toBe("r");
    expect(at(next, "d2")).toEqual({ type: "p", color: "w" });
    expect(next.dead.w).toEqual(["p"]);
    expect(targets(play(next, "e8e7"), "d2")).toEqual(["d3"]);
  });

  it("does nothing without a dead pawn, or when capturing a pawn", () => {
    expect(at(play(load("4k3/8/8/3n4/8/8/3R4/K7 w - - 0 1", ["n"]), "d2d5"), "d2")).toBeNull();
    expect(at(play(load("4k3/8/8/3p4/8/8/3R4/K7 w - - 0 1"), "d2d5"), "d2")).toBeNull();
  });

  it("does not revive on the promotion rank, but may on the home rank", () => {
    expect(at(play(load("3R4/8/8/3n4/8/8/8/K6k w - - 0 1"), "d8d5"), "d8")).toBeNull();
    expect(at(play(load("7k/8/8/3n4/8/8/8/K2R4 w - - 0 1"), "d1d5"), "d1")?.type).toBe("p");
    expect(at(play(load("7k/8/8/8/3N4/8/8/K2r4 b - - 0 1"), "d1d4"), "d1")).toBeNull();
  });

  it("can capture while pinned when the revived pawn keeps blocking", () => {
    const fen = "3rk3/8/8/8/3R2n1/8/8/3K4 w - - 0 1";
    expect(isLegal(load(fen), move("d4", "g4"))).toBe(true);
    expect(isLegal(load(fen, []), move("d4", "g4"))).toBe(false);
  });

  it("gives check like a normal rook", () => {
    expect(isInCheck(load("4k3/8/8/8/4R3/8/8/K7 b - - 0 1"), "b")).toBe(true);
  });
});
