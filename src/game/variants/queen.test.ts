import { describe, expect, it } from "vitest";
import { applyAction, checkers, getResult, isInCheck, legalActions, pastActions, toName } from "..";
import { fromFen } from "../setup";
import { act, at, isLegal, move, play, sq, targets } from "../testing/play";
import type { Action, GameState } from "../types";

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
  const drafts = { w: { q: "trickster", r: "stonewall" }, b: { q: "trickster" } } as const;
  const swap = (from: string, to: string): Action => ({ type: "swap", from: sq(from), to: sq(to) });
  const swaps = (state: GameState) =>
    legalActions(state).flatMap((a) => (a.type === "swap" ? [`${toName(a.from)}${toName(a.to)}`] : []));

  it("trades places at any distance and loses nothing", () => {
    const next = act(fromFen("7k/8/8/6N1/8/3P4/8/K2Q4 w - - 9 1", drafts), swap("d1", "g5"));
    expect(at(next, "g5")).toEqual({ type: "q", color: "w" });
    expect(at(next, "d1")).toEqual({ type: "n", color: "w" });
    expect(next.dead).toEqual({ w: [], b: [] });
    expect(next.turn).toBe("b");
  });

  it("works for Black too", () => {
    const next = act(fromFen("3qk2r/8/8/8/8/8/8/K7 b k - 0 1", drafts), swap("d8", "h8"));
    expect([at(next, "h8")?.type, at(next, "d8")?.type]).toEqual(["q", "r"]);
    expect(next.castling.b.k).toBe(false);
  });

  it("only trades with its own pieces, never a pawn, the king or itself", () => {
    const state = fromFen("7k/8/8/n5N1/8/3P4/8/KB1Q3R w - - 0 1", drafts);
    expect(swaps(state).sort()).toEqual(["d1b1", "d1g5", "d1h1"]);
    expect(swaps(fromFen("7k/P7/8/8/8/3P4/8/K2Q4 w - - 0 1", drafts))).toEqual([]);
  });

  it("cannot trade with a flipped rook", () => {
    let state = act(fromFen("7k/8/8/6R1/8/8/8/K2Q4 w - - 0 1", drafts), { type: "flip", from: sq("g5") });
    state = play(state, "h8h7");
    expect(swaps(state)).toEqual([]);
  });

  it("may trade with another queen, which only uses the turn", () => {
    const state = fromFen("7k/8/8/8/8/Q7/8/K2Q4 w - - 0 1", drafts);
    const next = act(state, swap("d1", "a3"));
    expect(next.board).toEqual(state.board);
    expect(next.turn).toBe("b");
  });

  it("is no capture, and does not reset the 50-move count", () => {
    const state = fromFen("7k/8/8/3r4/8/2B5/8/K2Q4 w - - 9 1", { w: { q: "trickster", b: "saint" } });
    state.dead.w = ["r"];
    state.lastCapture = { color: "w", type: "r" };
    const next = act(state, swap("d1", "c3"));
    expect(next.lastCapture).toBeNull();
    expect(next.halfmoves).toBe(10);
    expect(next.dead.w).toEqual(["r"]);
    const last = act(fromFen("7k/8/8/6N1/8/8/8/K2Q4 w - - 99 1", drafts), swap("d1", "g5"));
    expect(getResult(last).status).toBe("fiftyMove");
  });

  it("can repeat a position by swapping back and forth", () => {
    let state = fromFen("6k1/8/8/8/8/8/1B6/K2Q4 w - - 0 1", drafts);
    for (const [from, to] of [["d1", "b2"], ["b2", "d1"], ["d1", "b2"], ["b2", "d1"]]) {
      state = act(state, swap(from, to));
      state = play(state, at(state, "g8") ? "g8h7" : "h7g8");
    }
    expect(getResult(state).status).toBe("threefold");
  });

  it("ends castling with a rook that leaves its corner, and gives none to one that arrives", () => {
    let state = fromFen("4k3/p7/8/8/8/8/8/R2QK2R w KQ - 0 1", drafts);
    const { castling } = act(state, swap("d1", "h1"));
    expect(castling.w).toEqual({ k: false, q: true });
    state = play(act(state, swap("d1", "h1")), "a7a6");
    state = act(state, swap("h1", "d1"));
    expect(at(state, "h1")?.type).toBe("r");
    state = play(state, "a6a5");
    expect(isLegal(state, move("e1", "g1"))).toBe(false);
  });

  it("cannot leave its own king in check, but a pinned queen may swap, as her partner takes her place", () => {
    const checked = fromFen("4r2k/8/8/8/8/8/8/N2QK3 w - - 0 1", drafts);
    expect(isInCheck(checked, "w")).toBe(true);
    expect(swaps(checked)).toEqual([]);
    const pinned = fromFen("4r2k/8/8/8/8/8/4Q3/N3K3 w - - 0 1", drafts);
    expect(at(act(pinned, swap("e2", "a1")), "e2")?.type).toBe("n");
  });

  it("does not give check by threatening to swap, but can swap into check", () => {
    const fen = (turn: string) => `7k/8/8/8/7N/8/8/KQ6 ${turn} - - 0 1`;
    expect(isInCheck(fromFen(fen("b"), drafts), "b")).toBe(false);
    expect(isInCheck(act(fromFen(fen("w"), drafts), swap("b1", "h4")), "b")).toBe(true);
  });

  it("no longer sacrifices, though a game that did still replays", () => {
    const state = fromFen("7k/8/8/8/8/3P4/8/K2Q4 w - - 9 1", drafts);
    const old: Action = { type: "swapSacrifice", from: sq("d1"), to: sq("d3") };
    expect(isLegal(state, old)).toBe(false);
    expect(pastActions(state)).toEqual([old]);
    const next = applyAction(state, old);
    expect(at(next, "d3")).toEqual({ type: "q", color: "w" });
    expect(at(next, "d1")).toBeNull();
    expect(next).toMatchObject({ dead: { w: ["p"] }, lastCapture: null, halfmoves: 0 });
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
