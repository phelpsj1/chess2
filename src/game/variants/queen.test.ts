import { describe, expect, it } from "vitest";
import { checkers, getResult, isInCheck, legalActions } from "..";
import { fromFen } from "../setup";
import { act, at, isLegal, move, play, sq, targets } from "../testing/play";
import type { Action } from "../types";

describe("Valkyrie", () => {
  const drafts = { w: { q: "valkyrie" }, b: { n: "outrider" } } as const;

  it("moves and captures like a knight as well as a queen", () => {
    const state = fromFen("7k/8/2n5/8/3Q4/8/8/K7 w - - 0 1", drafts);
    expect(targets(state, "d4")).toEqual(expect.arrayContaining(["c6", "e6", "f5", "d8", "a7"]));
    expect(at(play(state, "d4c6"), "c6")?.type).toBe("q");
  });

  it("only jumps once, even if the opponent's knights jump twice", () => {
    const state = fromFen("7k/8/8/8/8/8/8/KQ6 w - - 0 1", drafts);
    expect(legalActions(state).some((a) => a.type === "move" && a.then !== undefined)).toBe(false);
  });

  it("gives check with a jump over blockers", () => {
    const fen = "8/8/4k3/3pp3/3Q4/8/8/K7 b - - 0 1";
    expect(isInCheck(fromFen(fen, drafts), "b")).toBe(true);
    expect(isInCheck(fromFen(fen), "b")).toBe(false);
  });
});

describe("Trickster", () => {
  const drafts = { w: { q: "trickster", r: "stonewall" } } as const;
  const swap = (from: string, to: string): Action => ({
    type: "swapSacrifice", from: sq(from), to: sq(to),
  });

  it("sacrifices a piece at any distance and takes its tile", () => {
    const next = act(fromFen("7k/8/8/6N1/8/3P4/8/K2Q4 w - - 9 1", drafts), swap("d1", "g5"));
    expect(at(next, "g5")).toEqual({ type: "q", color: "w" });
    expect(at(next, "d1")).toBeNull();
    expect(next.dead.w).toEqual(["n"]);
    expect(next.lastCapture).toBeNull();
    expect(next.halfmoves).toBe(0);
  });

  it("cannot sacrifice the king, itself or an enemy", () => {
    const state = fromFen("7k/8/8/6n1/8/8/8/K2Q4 w - - 0 1", drafts);
    expect(legalActions(state).filter((a) => a.type === "swapSacrifice")).toEqual([]);
  });

  it("can sacrifice a flipped rook", () => {
    let state = act(fromFen("7k/8/8/6R1/8/8/8/K2Q4 w - - 0 1", drafts), { type: "flip", from: sq("g5") });
    state = act(play(state, "h8h7"), swap("d1", "g5"));
    expect(at(state, "g5")).toEqual({ type: "q", color: "w" });
  });

  it("cannot leave its own king in check", () => {
    // The queen is pinned on the file, and the knight is off it.
    const state = fromFen("4r2k/8/8/8/8/8/4Q3/N3K3 w - - 0 1", drafts);
    expect(isLegal(state, swap("e2", "a1"))).toBe(false);
  });

  it("does not give check by threatening to swap, but can swap into check", () => {
    const state = fromFen("7k/8/8/8/8/N7/8/KQ6 b - - 0 1", drafts);
    expect(isInCheck(state, "b")).toBe(false);
    const next = act(fromFen("7k/8/8/8/N7/8/8/1Q4K1 w - - 0 1", drafts), swap("b1", "a4"));
    expect(isInCheck(next, "b")).toBe(false);
    const check = act(fromFen("7k/8/8/N7/8/8/8/KQ6 w - - 0 1", drafts), swap("b1", "a5"));
    expect(isInCheck(check, "b")).toBe(false);
    expect(isInCheck(act(fromFen("7k/8/8/8/7N/8/8/KQ6 w - - 0 1", drafts), swap("b1", "h4")), "b")).toBe(true);
  });
});

describe("Regent", () => {
  const drafts = { w: { q: "regent" }, b: { r: "stonewall" } } as const;
  const blast = (from: string): Action => ({ type: "blast", from: sq(from) });

  it("destroys everything within 2 tiles, both colors, and nothing further", () => {
    const next = act(fromFen("7k/8/1p1p1p2/2P5/n2Q2n1/8/1P1p1p2/K7 w - - 0 1", drafts), blast("d4"));
    for (const name of ["d4", "b6", "d6", "f6", "c5", "b2", "d2", "f2"]) {
      expect(at(next, name)).toBeNull();
    }
    expect(at(next, "a4")?.type).toBe("n");
    expect(at(next, "g4")?.type).toBe("n");
  });

  it("spares flipped rooks", () => {
    let state = fromFen("7k/8/3r4/8/2Q5/8/8/K7 b - - 0 1", drafts);
    state = act(state, { type: "flip", from: sq("d6") });
    expect(at(act(state, blast("c4")), "d6")?.flipped).toBe(true);
  });

  it("gives check within 2 tiles through blockers", () => {
    const state = fromFen("8/8/2k5/2pp4/3Q4/8/8/7K b - - 0 1", drafts);
    expect(checkers(state, "b")).toEqual([sq("d4")]);
    expect(isInCheck(fromFen("8/2k5/2p5/2pp4/3Q4/8/8/7K b - - 0 1", drafts), "b")).toBe(false);
  });

  it("gives no blast check when its own king is in the radius, and cannot blast", () => {
    const fen = "8/8/2k5/2pp4/3Q4/8/3K4/8 b - - 0 1";
    expect(isInCheck(fromFen(fen, drafts), "b")).toBe(false);
    expect(isLegal(fromFen(fen.replace(" b ", " w "), drafts), blast("d4"))).toBe(false);
  });

  it("still gives check with its radius while pinned", () => {
    const pinned = (turn: string) => `4r3/8/8/2k5/4Q3/8/8/4K3 ${turn} - - 0 1`;
    expect(isLegal(fromFen(pinned("w"), drafts), blast("e4"))).toBe(false);
    expect(isInCheck(fromFen(pinned("b"), drafts), "b")).toBe(true);
    // A basic queen does not reach c5, so only the radius gives check.
    expect(isInCheck(fromFen(pinned("b")), "b")).toBe(false);
  });

  it("keeps kings from entering or staying in the radius", () => {
    const state = fromFen("8/2k5/2p5/2pp4/3Q4/8/8/7K b - - 0 1", drafts);
    expect(targets(state, "c7")).not.toContain("b6");
    expect(targets(state, "c7")).toContain("b7");
  });

  it("stops castling through or out of the radius", () => {
    const castle = move("e8", "g8");
    // Pawns block the queen's normal attacks, so only the radius matters.
    const near = "4k2r/5ppp/5ppQ/6pp/8/8/8/K7 b k - 0 1";
    expect(isLegal(fromFen(near, drafts), castle)).toBe(false);
    expect(isLegal(fromFen(near), castle)).toBe(true);
    const out = "4k2r/3ppp2/4Q3/8/8/8/8/K7 b k - 0 1";
    expect(isInCheck(fromFen(out, drafts), "b")).toBe(true);
    expect(isLegal(fromFen(out, drafts), castle)).toBe(false);
  });

  it("can deliver a mate that no block can stop", () => {
    const fen = "k7/pp6/2Q5/8/8/8/8/K6B b - - 0 1";
    const state = fromFen(fen, drafts);
    expect(isInCheck(state, "b")).toBe(true);
    expect(isLegal(state, move("b7", "b6"))).toBe(false);
    expect(isLegal(state, move("b7", "c6"))).toBe(true);
    const guarded = fromFen("k7/p1p5/2Q5/8/8/8/8/K7 b - - 0 1", drafts);
    expect(targets(guarded, "a8")).toEqual([]);
    expect(getResult(guarded).status).toBe("checkmate");
  });
});
