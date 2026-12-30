import { describe, expect, it } from "vitest";
import { getResult, isInCheck } from "..";
import { fromFen, START_FEN } from "../setup";
import { act, at, isLegal, move, play, targets } from "../testing/play";

describe("Scion", () => {
  const drafts = { w: { p: "scion" } } as const;

  it("leaves a pawn behind after capturing a non-pawn piece", () => {
    const next = play(fromFen("4k3/8/8/3n4/4P3/8/8/4K3 w - - 0 1", drafts), "e4d5");
    expect(at(next, "d5")).toEqual({ type: "p", color: "w" });
    expect(at(next, "e4")).toEqual({ type: "p", color: "w" });
  });

  it("leaves nothing after capturing a pawn, normally or en passant", () => {
    const next = play(fromFen("4k3/8/8/3p4/4P3/8/8/4K3 w - - 0 1", drafts), "e4d5");
    expect(at(next, "e4")).toBeNull();
    const passed = play(fromFen("4k3/8/8/3pP3/8/8/8/4K3 w - d6 0 1", drafts), "e5d6");
    expect(at(passed, "e5")).toBeNull();
    expect(at(passed, "d5")).toBeNull();
  });

  it("leaves a pawn that never gets the long first step, even on the starting rank", () => {
    const next = play(fromFen("4k3/7p/8/8/8/3n4/4P3/4K3 w - - 0 1", drafts), "e2d3", "h7h6");
    expect(at(next, "e2")).toEqual({ type: "p", color: "w" });
    expect(targets(next, "e2")).toEqual(["e3"]);
  });

  it("leaves a pawn when it captures and promotes", () => {
    const state = fromFen("3n3k/4P3/8/8/8/8/8/4K3 w - - 0 1", drafts);
    const next = act(state, move("e7", "d8", { promotion: "q" }));
    expect(at(next, "d8")?.type).toBe("q");
    expect(at(next, "e7")?.type).toBe("p");
  });

  it("can capture while pinned on a file, because the new pawn still blocks", () => {
    const state = fromFen("4r2k/8/8/3n4/4P3/8/8/4K3 w - - 0 1", drafts);
    expect(targets(state, "e4")).toEqual(["d5", "e5"]);
    expect(targets(fromFen("4r2k/8/8/3n4/4P3/8/8/4K3 w - - 0 1"), "e4")).toEqual(["e5"]);
  });

  it("gives check like a normal pawn", () => {
    expect(isInCheck(fromFen("8/8/8/3k4/4P3/8/8/4K3 b - - 0 1", drafts), "b")).toBe(true);
  });
});

describe("Lancer", () => {
  const both = { w: { p: "lancer" }, b: { p: "lancer" } } as const;

  it("moves up to 3 tiles on its first step only", () => {
    const state = fromFen(START_FEN, both);
    expect(targets(state, "e2")).toEqual(["e3", "e4", "e5"]);
    expect(targets(play(state, "e2e3", "a7a6"), "e3")).toEqual(["e4"]);
  });

  it("cannot pass through or land on a piece", () => {
    expect(targets(fromFen("4k3/8/8/4n3/8/8/4P3/4K3 w - - 0 1", both), "e2")).toEqual(["e3", "e4"]);
    expect(targets(fromFen("4k3/8/8/8/4n3/8/4P3/4K3 w - - 0 1", both), "e2")).toEqual(["e3"]);
  });

  it.each(["e2e4", "e2e5"])("cannot be captured en passant after %s", (first) => {
    const state = play(fromFen("4k3/8/8/8/3p1p2/8/4P3/4K3 w - - 0 1", both), first);
    expect(state.enPassant).toBeNull();
    expect(targets(state, "d4")).toEqual(["d3"]);
  });

  it("can capture other pawns en passant", () => {
    const state = play(fromFen("4k3/3p4/8/4P3/8/8/8/4K3 b - - 0 1", { w: both.w }), "d7d5");
    expect(at(play(state, "e5d6"), "d5")).toBeNull();
  });

  it("does not attack along its long step", () => {
    expect(isInCheck(fromFen("8/8/8/4k3/8/8/4P3/4K3 b - - 0 1", both), "b")).toBe(false);
    expect(isInCheck(fromFen("8/8/8/8/8/3k4/4P3/4K3 b - - 0 1", both), "b")).toBe(true);
  });

  it("can block check with a 3-tile step", () => {
    const fen = "7k/8/8/K6r/8/8/4P3/8 w - - 0 1";
    expect(isLegal(fromFen(fen, both), move("e2", "e5"))).toBe(true);
  });
});

describe("Rogue", () => {
  const drafts = { w: { p: "rogue" } } as const;

  it("moves one tile back and captures diagonally back", () => {
    const state = fromFen("4k3/8/8/8/4P3/3n1n2/8/K7 w - - 0 1", drafts);
    expect(targets(state, "e4")).toEqual(["d3", "e3", "e5", "f3"]);
  });

  it("cannot capture straight back or move diagonally without capturing", () => {
    expect(targets(fromFen("4k3/8/8/8/4P3/4n3/8/K7 w - - 0 1", drafts), "e4")).toEqual(["e5"]);
  });

  it("does not regain the long step by returning to its starting tile", () => {
    const state = play(fromFen(START_FEN, drafts), "e2e3", "a7a6", "e3e2", "a6a5");
    expect(targets(state, "e2")).toEqual(["e3"]);
  });

  it("can back up to its own first rank without promoting", () => {
    const next = play(fromFen("4k3/8/8/8/8/8/P7/4K3 w - - 0 1", drafts), "a2a1");
    expect(at(next, "a1")).toEqual({ type: "p", color: "w" });
  });

  it("cannot capture en passant backwards", () => {
    // Black skips d6. The Rogue on e7 has it diagonally behind.
    const state = play(fromFen("7k/3pP3/8/8/8/8/8/K7 b - - 0 1", drafts), "d7d5");
    expect(targets(state, "e7")).toEqual(["e6", "e8"]);
  });

  it("gives check backwards", () => {
    const fen = "8/8/8/8/4P3/3k4/8/K7 b - - 0 1";
    expect(isInCheck(fromFen(fen, drafts), "b")).toBe(true);
    expect(isInCheck(fromFen(fen), "b")).toBe(false);
  });

  it("does not count its backward step as an attack", () => {
    const state = fromFen("8/8/8/8/4P3/4k3/8/K7 b - - 0 1", drafts);
    expect(isInCheck(state, "b")).toBe(false);
    expect(getResult(state).status).toBe("playing");
  });
});
