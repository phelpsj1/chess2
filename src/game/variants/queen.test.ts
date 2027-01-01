import { describe, expect, it } from "vitest";
import { applyAction, checkers, getResult, isInCheck, legalActions, pastActions, toName } from "..";
import { fromFen, START_FEN } from "../setup";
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
  const sacrifice = (from: string, to: string): Action => ({ type: "swapSacrifice", from: sq(from), to: sq(to) });
  const named = (state: GameState, type: "swap" | "swapSacrifice") =>
    legalActions(state).flatMap((a) => (a.type === type ? [`${toName(a.from)}${toName(a.to)}`] : []));
  const swaps = (state: GameState) => named(state, "swap");
  const sacrifices = (state: GameState) => named(state, "swapSacrifice");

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

  it("only trades with its own pieces, never the king or itself, and no pawn for free", () => {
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

  it("no longer sacrifices a piece other than a pawn, though a game that did still replays", () => {
    const state = fromFen("7k/8/8/8/8/3N4/4P3/K2Q4 w - - 9 1", drafts);
    const old = sacrifice("d1", "d3");
    expect(isLegal(state, old)).toBe(false);
    expect(pastActions(state)).toEqual([old]);
    const next = applyAction(state, old);
    expect(at(next, "d3")).toEqual({ type: "q", color: "w" });
    expect(at(next, "d1")).toBeNull();
    expect(next).toMatchObject({ dead: { w: ["n"] }, lastCapture: null, halfmoves: 0 });
  });

  it("could also sacrifice a flipped rook in old games", () => {
    let state = act(fromFen("7k/8/8/6R1/8/8/8/K2Q4 w - - 0 1", drafts), { type: "flip", from: sq("g5") });
    state = play(state, "h8h7");
    expect(pastActions(state)).toEqual([sacrifice("d1", "g5")]);
    expect(applyAction(state, sacrifice("d1", "g5")).dead.w).toEqual(["r"]);
  });

  describe("with a pawn", () => {
    it("lands on its tile at any distance, and the pawn dies", () => {
      const next = act(fromFen("7k/8/8/6P1/8/3N4/8/K2Q4 w - - 9 1", drafts), sacrifice("d1", "g5"));
      expect(at(next, "g5")).toEqual({ type: "q", color: "w" });
      expect(at(next, "d1")).toBeNull();
      expect(next).toMatchObject({ dead: { w: ["p"], b: [] }, lastCapture: null, halfmoves: 0, turn: "b" });
    });

    it("works for Black too", () => {
      const next = act(fromFen("3qk3/8/8/8/p7/8/8/K7 b - - 0 1", drafts), sacrifice("d8", "a4"));
      expect([at(next, "a4")?.type, at(next, "d8")]).toEqual(["q", null]);
      expect(next.dead).toEqual({ w: [], b: ["p"] });
    });

    it("takes any of its own pawns, and never an enemy's", () => {
      expect(sacrifices(fromFen("7k/PP6/8/7p/8/3P4/8/K2Q4 w - - 0 1", drafts)).sort()).toEqual(["d1a7", "d1b7", "d1d3"]);
    });

    it("is not open to other queens", () => {
      for (const q of ["basic", "valkyrie", "regent"] as const) {
        expect(sacrifices(fromFen("7k/8/8/8/8/3P4/8/K2Q4 w - - 0 1", { w: { q } }))).toEqual([]);
      }
    });

    it("never gives the queen a pawn's rights", () => {
      let state = play(act(fromFen(START_FEN, drafts), sacrifice("d1", "a2")), "h7h6");
      expect(at(state, "a2")).toEqual({ type: "q", color: "w" });
      expect(legalActions(state).some((a) => a.type === "move" && a.promotion)).toBe(false);
      state = fromFen("7k/P7/8/8/8/8/8/K2Q4 w - - 0 1", drafts);
      state = play(act(state, sacrifice("d1", "a7")), "h8g8");
      expect(legalActions(state)).toContainEqual(move("a7", "a8"));
      expect(legalActions(state).some((a) => a.type === "move" && a.promotion)).toBe(false);
    });

    it("may take a pawn that just made its long step, and leaves nothing to capture en passant", () => {
      const scion = { w: { q: "trickster", p: "scion" }, b: { p: "scion" } } as const;
      let state = play(fromFen("7k/7p/8/8/3p4/8/4P3/K2Q4 w - - 0 1", scion), "e2e4");
      expect(state.enPassant).not.toBeNull();
      state = play(state, "h7h6");
      state = act(state, sacrifice("d1", "e4"));
      expect(state.enPassant).toBeNull();
      expect(targets(state, "d4")).toEqual(["d3"]);
    });

    it("gives up its own chance to capture en passant, like any other turn", () => {
      const scion = { w: { q: "trickster", p: "scion" }, b: { p: "scion" } } as const;
      let state = play(fromFen("7k/3p4/8/4P3/8/8/7P/K2Q4 b - - 0 1", scion), "d7d5");
      expect(isLegal(state, move("e5", "d6"))).toBe(true);
      state = play(act(state, sacrifice("d1", "h2")), "h8g8");
      expect(isLegal(state, move("e5", "d6"))).toBe(false);
    });

    it("cannot leave its own king in check", () => {
      expect(sacrifices(fromFen("4r2k/8/8/8/8/8/P7/3QK3 w - - 0 1", drafts))).toEqual([]);
      // Pinned: the pawn dies, so nothing takes her place
      expect(sacrifices(fromFen("4r2k/8/8/8/8/8/P3Q3/4K3 w - - 0 1", drafts))).toEqual([]);
      // Here the pawn is the one that shields the king, and she can stand in for it
      expect(sacrifices(fromFen("4r2k/8/8/4P3/8/8/P3Q3/4K3 w - - 0 1", drafts))).toEqual(["e2a2", "e2e5"]);
    });

    it("gives no check by threatening it, but the queen can land with one", () => {
      const fen = (turn: string) => `7k/8/8/8/7P/8/8/KQ6 ${turn} - - 0 1`;
      expect(isInCheck(fromFen(fen("b"), drafts), "b")).toBe(false);
      expect(isInCheck(act(fromFen(fen("w"), drafts), sacrifice("b1", "h4")), "b")).toBe(true);
    });

    it("can give checkmate", () => {
      const state = fromFen("7k/7P/8/6N1/8/8/8/K1Q5 w - - 0 1", drafts);
      expect(getResult(act(state, sacrifice("c1", "h7")))).toEqual({ status: "checkmate", winner: "w" });
    });

    it("leaves a dead pawn that a Garrison can bring back", () => {
      const state = fromFen("6nk/8/8/8/8/8/P7/K2Q2R1 w - - 0 1", { w: { q: "trickster", r: "garrison" } });
      const next = play(act(state, sacrifice("d1", "a2")), "h8h7", "g1g8");
      expect(at(next, "g1")).toEqual({ type: "p", color: "w" });
      expect(next.dead.w).toEqual([]);
    });

    it("leaves nothing for a Saint to revive, not even what was captured before", () => {
      const state = fromFen("7k/8/8/3r4/8/2B5/P7/K2Q4 w - - 0 1", { w: { q: "trickster", b: "saint" } });
      state.dead.w = ["r"];
      state.lastCapture = { color: "w", type: "r" };
      const next = play(act(state, sacrifice("d1", "a2")), "h8g8");
      expect(next.dead.w).toEqual(["r", "p"]);
      expect(legalActions(next).some((a) => a.type === "revive")).toBe(false);
    });

    it("keeps castling rights", () => {
      const next = act(fromFen("4k3/8/8/8/8/8/P7/R2QK2R w KQ - 0 1", drafts), sacrifice("d1", "a2"));
      expect(next.castling.w).toEqual({ k: true, q: true });
      expect(isLegal(play(next, "e8e7"), move("e1", "c1"))).toBe(true);
    });

    it("prevents a stalemate when nothing else can move", () => {
      const shutIn = (q: "basic" | "trickster") => {
        const state = fromFen("5r1k/8/8/8/8/6rr/6PP/6KQ w - - 0 1", { w: { q }, b: { r: "stonewall" } });
        for (const name of ["g3", "h3"]) state.board[sq(name)] = { type: "r", color: "b", flipped: true };
        return state;
      };
      expect(getResult(shutIn("basic")).status).toBe("stalemate");
      expect(getResult(shutIn("trickster")).status).toBe("playing");
      expect(sacrifices(shutIn("trickster"))).toEqual(["h1g2", "h1h2"]);
    });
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
