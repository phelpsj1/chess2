import { describe, expect, it } from "vitest";
import { isInCheck, legalActions } from "..";
import { fromFen } from "../setup";
import { act, at, isLegal, move, play, sq, targets } from "../testing/play";
import type { Action, GameState } from "../types";

describe("Pastor", () => {
  const drafts = { w: { b: "pastor" } } as const;

  it("moves one tile straight onto empty tiles only", () => {
    const found = targets(fromFen("7k/8/8/3n4/3B4/3P4/8/K7 w - - 0 1", drafts), "d4");
    expect(found).toEqual(expect.arrayContaining(["c4", "e4"]));
    for (const name of ["d5", "d3", "b4", "f4"]) expect(found).not.toContain(name);
  });

  it("gives check diagonally but not straight", () => {
    expect(isInCheck(fromFen("8/8/8/3k4/3B4/8/8/K7 b - - 0 1", drafts), "b")).toBe(false);
    expect(isInCheck(fromFen("8/8/8/4k3/3B4/8/8/K7 b - - 0 1", drafts), "b")).toBe(true);
  });
});

describe("Saint", () => {
  const drafts = { w: { b: "saint" } } as const;
  const revive = (...bishops: string[]): Action => ({ type: "revive", bishops: bishops.map(sq) });
  const revives = (state: GameState) => legalActions(state).filter((a) => a.type === "revive");
  /** Loads a position with Black to move, then plays Black's capture. */
  const after = (fen: string, capture: string) => play(fromFen(fen, drafts), capture);

  it("brings back the captured piece on the bishop's tile", () => {
    const next = act(after("3r3k/8/8/8/3N4/8/8/K1B5 b - - 0 1", "d8d4"), revive("c1"));
    expect(at(next, "c1")).toEqual({ type: "n", color: "w" });
    expect(next.dead.w).toEqual(["b"]);
    expect(next.turn).toBe("b");
    expect(next.halfmoves).toBe(0);
  });

  it("only works on the turn right after the capture", () => {
    const state = play(after("3r3k/8/8/8/3N4/8/8/K1B5 b - - 0 1", "d8d4"), "a1a2", "h8g8");
    expect(revives(state)).toEqual([]);
  });

  it("only works for your own pieces, not ones you captured", () => {
    const state = play(fromFen("3n3k/8/8/8/3R4/8/8/K1B5 w - - 0 1", drafts), "d4d8", "h8h7");
    expect(state.dead.b).toEqual(["n"]);
    expect(revives(state)).toEqual([]);
  });

  it("does not work for pieces lost to a blast", () => {
    const start = fromFen("7k/8/8/3n4/3R4/8/8/K1B5 b - - 0 1", { ...drafts, b: { n: "reaper" } });
    const state = act(start, { type: "blast", from: sq("d5") });
    expect(state.dead.w).toEqual(["r"]);
    expect(revives(state)).toEqual([]);
  });

  it("can revive the other bishop", () => {
    const next = act(after("3r3k/8/8/8/3B4/8/8/K1B5 b - - 0 1", "d8d4"), revive("c1"));
    expect(at(next, "c1")?.type).toBe("b");
  });

  it("can use up a turn by reviving the other bishop, even when nothing else is legal", () => {
    // The bishop on g1 is pinned and the king has no safe tile.
    const state = after("8/8/8/8/8/5kB1/8/r5BK b - - 0 1", "f3g3");
    expect(legalActions(state)).toEqual([revive("g1")]);
    const next = act(state, revive("g1"));
    expect(next.board).toEqual(state.board);
    expect(next.dead).toEqual(state.dead);
    expect(next.turn).toBe("b");
  });

  it("revives a pawn without its long step, and never on the promotion rank", () => {
    const start = "3r3k/8/8/8/3P4/8/4B3/K7 b - - 0 1";
    const next = act(after(start, "d8d4"), revive("e2"));
    expect(targets(play(next, "h8h7"), "e2")).toEqual(["e3"]);
    expect(revives(after("3r1B1k/8/8/8/3P4/8/8/K7 b - - 0 1", "d8d4"))).toEqual([]);
  });

  it("revives a captured promoted piece as that piece", () => {
    let state = fromFen("8/P6k/1r6/8/8/8/8/K1B5 w - - 0 1", drafts);
    state = play(act(state, move("a7", "a8", { promotion: "r" })), "b6a6", "a1b1", "a6a8");
    expect(at(act(state, revive("c1")), "c1")?.type).toBe("r");
  });

  it("can block or answer a check", () => {
    // The capturing rook checks along the first rank. The revived rook takes the bishop's place.
    const state = after("r6k/8/8/8/8/8/8/N1B1K3 b - - 0 1", "a8a1");
    expect(isLegal(state, revive("c1"))).toBe(true);
    // A bishop elsewhere does not stop the check.
    const checked = after("r6k/8/8/8/8/8/5B2/N3K3 b - - 0 1", "a8a1");
    expect(isInCheck(checked, "w")).toBe(true);
    expect(revives(checked)).toEqual([]);
  });

  it("gives check with the revived piece", () => {
    const state = after("3r3k/8/8/8/3R4/8/8/K6B b - - 0 1", "d8d4");
    expect(isInCheck(act(state, revive("h1")), "b")).toBe(true);
  });

  describe("reviving a queen", () => {
    const fen = "3r3k/8/8/8/3Q4/8/8/K1B2B2 b - - 0 1";

    it("costs two bishops, and the opponent picks the tile before their turn", () => {
      const state = act(after(fen, "d8d4"), revive("c1", "f1"));
      expect(at(state, "c1")).toBeNull();
      expect(at(state, "f1")).toBeNull();
      expect(state.turn).toBe("b");
      expect(legalActions(state)).toEqual([
        { type: "chooseReviveTile", tile: sq("c1") },
        { type: "chooseReviveTile", tile: sq("f1") },
      ]);
      const next = act(state, { type: "chooseReviveTile", tile: sq("f1") });
      expect(at(next, "f1")).toEqual({ type: "q", color: "w" });
      expect(at(next, "c1")).toBeNull();
      expect(next.dead.w).toEqual(["b", "b"]);
      expect(next.pending).toBeNull();
      expect(next.turn).toBe("b");
      expect(targets(next, "d4").length).toBeGreaterThan(0);
    });

    it("is impossible with one bishop", () => {
      expect(revives(after("3r3k/8/8/8/3Q4/8/8/K1B5 b - - 0 1", "d8d4"))).toEqual([]);
    });

    it("lets the player choose which two of three bishops to use", () => {
      const state = after("3r3k/8/8/8/3Q4/8/8/K1B2B1B b - - 0 1", "d8d4");
      expect(revives(state)).toHaveLength(3);
    });

    it("is illegal if either tile would leave the king in check", () => {
      // The bishop on b1 blocks a rook. A queen on b1 would too, but one on g5 would not.
      const state = after("3r3k/8/8/6B1/3Q4/8/8/KB5r b - - 0 1", "d8d4");
      expect(revives(state)).toEqual([]);
    });

    it("is legal if both tiles block the same check", () => {
      const taken = after("q6k/8/8/8/8/8/8/Q1BB3K b - - 0 1", "a8a1");
      expect(isLegal(taken, revive("c1", "d1"))).toBe(true);
    });
  });
});

describe("Zealot", () => {
  const drafts = { w: { b: "zealot" } } as const;

  it("bounces off a side and must travel all the way", () => {
    // From d3, the right side is met at h7, then the bounce leads to g8.
    const found = targets(fromFen("k7/8/8/8/8/3B4/8/K7 w - - 0 1", drafts), "d3");
    expect(found).toContain("g8");
    // The left side is met at a6, then b7 and c8. Only c8 is allowed.
    expect(found).toContain("c8");
    expect(found).not.toContain("b7");
  });

  it("captures the first enemy after a bounce", () => {
    const found = targets(fromFen("7k/1p6/8/8/8/3B4/8/K7 w - - 0 1", drafts), "d3");
    expect(found).toContain("b7");
    expect(found).not.toContain("c8");
  });

  it("stops before its own piece or a flipped rook", () => {
    expect(targets(fromFen("2N4k/8/8/8/8/3B4/8/K7 w - - 0 1", drafts), "d3")).toContain("b7");
    const start = fromFen("2r4k/8/8/8/8/3B4/8/K7 b - - 0 1", { ...drafts, b: { r: "stonewall" } });
    const found = targets(act(start, { type: "flip", from: sq("c8") }), "d3");
    expect(found).toContain("b7");
    expect(found).not.toContain("c8");
  });

  it("does not bounce out of a corner or off a piece", () => {
    expect(targets(fromFen("6k1/8/8/8/3B4/8/8/K7 w - - 0 1", drafts), "d4")).toEqual(
      expect.arrayContaining(["h8"]),
    );
    // With the edge tile a6 occupied, there is no bounce to b7 or c8.
    const found = targets(fromFen("7k/8/p7/8/8/3B4/8/K7 w - - 0 1", drafts), "d3");
    expect(found).toContain("a6");
    expect(found).not.toContain("c8");
  });

  it("lists a tile once when two bounces meet there", () => {
    const state = fromFen("k7/8/8/8/B7/8/8/K7 w - - 0 1", drafts);
    const toH5 = legalActions(state).filter((a) => a.type === "move" && a.to === sq("h5"));
    expect(toH5).toHaveLength(1);
  });

  it("gives check by bouncing, which can be blocked before or after the bounce", () => {
    const check = (fen: string) => isInCheck(fromFen(fen, drafts), "b");
    expect(check("2k5/8/8/8/8/3B4/8/K7 b - - 0 1")).toBe(true);
    expect(check("8/1k6/8/8/8/3B4/8/K7 b - - 0 1")).toBe(true);
    expect(check("2k5/8/8/1p6/8/3B4/8/K7 b - - 0 1")).toBe(false);
    expect(check("2k5/1p6/8/8/8/3B4/8/K7 b - - 0 1")).toBe(false);
  });
});
