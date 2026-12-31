import { describe, expect, it } from "vitest";
import { getResult, isInCheck } from "..";
import { fromFen } from "../setup";
import { act, at, isLegal, move, play, sq, targets } from "../testing/play";
import type { Action } from "../types";

describe("Ambusher", () => {
  const drafts = { w: { n: "ambusher" } } as const;
  const home = (from: string, to: string) => move(from, to, { returnHome: true });

  it("may capture and return, or capture and stay", () => {
    const state = fromFen("7k/8/8/3r4/8/4N3/8/K7 w - - 0 1", drafts);
    const back = act(state, home("e3", "d5"));
    expect(at(back, "e3")?.type).toBe("n");
    expect(at(back, "d5")).toBeNull();
    expect(back.dead.b).toEqual(["r"]);
    expect(back.turn).toBe("b");
    expect(at(play(state, "e3d5"), "d5")?.type).toBe("n");
  });

  it("cannot return without capturing", () => {
    expect(isLegal(fromFen("7k/8/8/8/8/4N3/8/K7 w - - 0 1", drafts), home("e3", "d5"))).toBe(false);
  });

  it("cannot capture and return while pinned", () => {
    const state = fromFen("4r2k/8/8/3b4/8/4N3/8/4K3 w - - 0 1", drafts);
    expect(isLegal(state, home("e3", "d5"))).toBe(false);
    expect(isLegal(state, move("e3", "d5"))).toBe(false);
  });

  it("can only return if that keeps the king safe", () => {
    // Capturing on e5 blocks the rook. Returning would open the file again.
    const blocking = fromFen("4r2k/8/8/4b3/2N5/8/8/4K3 w - - 0 1", drafts);
    expect(isLegal(blocking, home("c4", "e5"))).toBe(false);
    expect(isLegal(blocking, move("c4", "e5"))).toBe(true);
    // Capturing the checking piece itself is safe either way.
    const checker = fromFen("7k/8/8/4r3/2N5/8/8/4K3 w - - 0 1", drafts);
    expect(isLegal(checker, home("c4", "e5"))).toBe(true);
  });

  it.each(["scion", "lancer", "rogue"] as const)("may capture a %s pawn, but not return from it", (p) => {
    const state = fromFen("7k/8/8/3p4/8/4N3/8/K7 w - - 0 1", { w: { n: "ambusher" }, b: { p } });
    expect(isLegal(state, home("e3", "d5"))).toBe(false);
    const next = act(state, move("e3", "d5"));
    expect(at(next, "d5")?.type).toBe("n");
    expect(at(next, "e3")).toBeNull();
    expect(next.dead.b).toEqual(["p"]);
  });

  it("can return from capturing a pawn that has promoted", () => {
    const state = fromFen("7k/8/8/8/8/1N6/3p4/K7 b - - 0 1", drafts);
    const promoted = act(state, move("d2", "d1", { promotion: "q" }));
    const next = play(promoted, "a1a2", "d1d2");
    expect(isLegal(next, home("b3", "d2"))).toBe(true);
  });

  it("can stop a check by capturing the pawn that gives it", () => {
    const state = fromFen("7k/8/8/8/8/1N6/3p4/4K3 w - - 0 1", drafts);
    expect(isInCheck(state, "w")).toBe(true);
    expect(isLegal(state, move("b3", "d2"))).toBe(true);
    expect(isLegal(state, home("b3", "d2"))).toBe(false);
  });

  it("guards a pawn's tile, so a king cannot capture there", () => {
    const state = fromFen("8/8/3k4/3P4/8/4N3/8/K7 b - - 0 1", drafts);
    expect(isLegal(state, move("d6", "d5"))).toBe(false);
  });

  it("gives check like a normal knight", () => {
    expect(isInCheck(fromFen("8/8/8/3k4/8/4N3/8/K7 b - - 0 1", drafts), "b")).toBe(true);
  });
});

describe("Outrider", () => {
  const drafts = { w: { n: "outrider" } } as const;
  const twice = (from: string, via: string, to: string) => move(from, via, { then: sq(to) });

  it("may repeat the same jump onto an empty tile", () => {
    const state = fromFen("7k/8/8/8/8/8/8/KN6 w - - 0 1", drafts);
    const next = act(state, twice("b1", "c3", "d5"));
    expect(at(next, "d5")?.type).toBe("n");
    expect(at(next, "c3")).toBeNull();
    expect(isLegal(state, twice("b1", "c3", "e4"))).toBe(false);
  });

  it("captures with its first jump but not its second", () => {
    const second = fromFen("7k/8/8/3p4/8/8/8/KN6 w - - 0 1", drafts);
    expect(isLegal(second, twice("b1", "c3", "d5"))).toBe(false);
    const first = fromFen("7k/8/8/8/8/2p5/8/KN6 w - - 0 1", drafts);
    expect(act(first, move("b1", "c3")).dead.b).toEqual(["p"]);
  });

  it("cannot jump again from an occupied tile, even by capturing there", () => {
    const enemy = fromFen("7k/8/8/8/8/2p5/8/KN6 w - - 0 1", drafts);
    expect(isLegal(enemy, twice("b1", "c3", "d5"))).toBe(false);
    expect(isLegal(enemy, move("b1", "c3"))).toBe(true);
    const own = fromFen("7k/8/8/8/8/2P5/8/KN6 w - - 0 1", drafts);
    expect(isLegal(own, twice("b1", "c3", "d5"))).toBe(false);
  });

  it("cannot land its second jump on its own piece", () => {
    const state = fromFen("7k/8/8/3P4/8/8/8/KN6 w - - 0 1", drafts);
    expect(isLegal(state, twice("b1", "c3", "d5"))).toBe(false);
  });

  it("may block a check with its second jump, though the first leaves the king in check", () => {
    const block = fromFen("4r2k/8/8/8/8/8/8/2N1K3 w - - 0 1", drafts);
    expect(isLegal(block, move("c1", "d3"))).toBe(false);
    expect(isLegal(block, twice("c1", "d3", "e5"))).toBe(true);
  });

  it("cannot capture a checking piece with its second jump", () => {
    const state = fromFen("4r2k/8/N7/8/8/8/8/4K3 w - - 0 1", drafts);
    expect(isLegal(state, twice("a6", "c7", "e8"))).toBe(false);
  });

  it("cannot leave its king in check where it finally lands", () => {
    const pinned = fromFen("4r2k/8/8/8/8/4N3/8/4K3 w - - 0 1", drafts);
    expect(targets(pinned, "e3")).toEqual([]);
  });

  it("gives check with a single jump but not a double", () => {
    expect(isInCheck(fromFen("8/8/8/8/8/2k5/8/KN6 b - - 0 1", drafts), "b")).toBe(true);
    expect(isInCheck(fromFen("8/8/8/3k4/8/8/8/KN6 b - - 0 1", drafts), "b")).toBe(false);
    // The enemy king may also step onto a tile only the second jump reaches.
    expect(targets(fromFen("8/8/3k4/8/8/8/8/KN6 b - - 0 1", drafts), "d6")).toContain("d5");
  });
});

describe("Reaper", () => {
  const drafts = { w: { n: "reaper" }, b: { r: "stonewall" } } as const;
  const blast = (from: string): Action => ({ type: "blast", from: sq(from) });

  it("destroys itself and everything within 1 tile, both colors", () => {
    const state = fromFen("7k/8/2p1p3/2PN4/2q1p3/5p2/8/K7 w - - 7 1", drafts);
    const next = act(state, blast("d5"));
    for (const name of ["d5", "c6", "e6", "c5", "c4", "e4"]) expect(at(next, name)).toBeNull();
    expect(at(next, "f3")?.type).toBe("p");
    expect([...next.dead.w].sort()).toEqual(["n", "p"]);
    expect([...next.dead.b].sort()).toEqual(["p", "p", "p", "q"]);
    expect(next.halfmoves).toBe(0);
  });

  it("does not count as a capture", () => {
    expect(act(fromFen("7k/8/4p3/3N4/8/8/8/K7 w - - 0 1", drafts), blast("d5")).lastCapture).toBeNull();
  });

  it("does not trigger the powers of destroyed pieces", () => {
    const state = fromFen("7k/8/4n3/3N4/8/8/8/K7 w - - 0 1", { w: { n: "reaper" }, b: { n: "reaper" } });
    expect(act(state, blast("d5")).board.filter(Boolean)).toHaveLength(2);
  });

  it("spares flipped rooks", () => {
    let state = fromFen("7k/8/4r3/3N4/8/8/8/K7 b - - 0 1", drafts);
    state = act(state, { type: "flip", from: sq("e6") });
    expect(at(act(state, blast("d5")), "e6")?.flipped).toBe(true);
  });

  it("cannot destroy or expose its own king", () => {
    expect(isLegal(fromFen("7k/8/8/8/8/8/1N6/K7 w - - 0 1", drafts), blast("b2"))).toBe(false);
    expect(isLegal(fromFen("4r2k/8/8/8/4N3/8/8/4K3 w - - 0 1", drafts), blast("e4"))).toBe(false);
  });

  it("ends castling when it destroys a rook at home", () => {
    const state = fromFen("4k2r/6N1/8/8/8/8/8/K7 w k - 0 1", { w: { n: "reaper" } });
    expect(act(state, blast("g7")).castling.b.k).toBe(false);
  });

  it("gives check within 1 tile, unless its own king is there too", () => {
    expect(isInCheck(fromFen("8/8/4k3/3N4/8/8/8/K7 b - - 0 1", drafts), "b")).toBe(true);
    expect(isInCheck(fromFen("8/8/4k3/3N4/2K5/8/8/8 b - - 0 1", drafts), "b")).toBe(false);
  });

  it("still gives check with its radius while pinned", () => {
    const pinned = (turn: string) => fromFen(`4r3/8/8/3k4/4N3/8/8/4K3 ${turn} - - 0 1`, drafts);
    expect(isLegal(pinned("w"), blast("e4"))).toBe(false);
    expect(isInCheck(pinned("b"), "b")).toBe(true);
  });

  it("keeps the enemy king out of its radius, unless it captures the Reaper", () => {
    const state = fromFen("8/8/5k2/3N4/8/8/8/K7 b - - 0 1", drafts);
    expect(targets(state, "f6")).not.toContain("e6");
    const adjacent = fromFen("8/8/4k3/3N4/8/8/8/K7 b - - 0 1", drafts);
    expect(targets(adjacent, "e6")).toContain("d5");
    expect(targets(adjacent, "e6")).not.toContain("d6");
  });

  it("can deliver checkmate with the radius", () => {
    // The pawn guards the Reaper, and every other tile is inside its radius.
    const fen = "7k/6N1/7P/8/8/8/8/K7 b - - 0 1";
    expect(getResult(fromFen(fen, drafts)).status).toBe("checkmate");
    expect(getResult(fromFen(fen)).status).toBe("playing");
  });
});
