import { describe, expect, it } from "vitest";
import { applyAction, type Draft, draftOptions, getResult, legalActions, newGame } from "@/game";
import { act, move, play, sq } from "@/game/testing/play";
import { pick, seeded } from "@/game/testing/random";
import { moveRecord } from "./moveRecord";

const BASIC: Draft = { p: "basic", r: "basic", n: "basic", b: "basic", q: "basic" };
const game = (white: Partial<Draft> = {}, black: Partial<Draft> = {}) =>
  newGame({ w: { ...BASIC, ...white }, b: { ...BASIC, ...black } });
const moves = (state: ReturnType<typeof game>) =>
  moveRecord(state)!.turns.map(({ piece, text }) => (piece ?? "") + text);

describe("move text", () => {
  it("writes plain moves, captures and castling in standard notation", () => {
    const state = play(
      game(), "e2e4", "d7d5", "e4d5", "d8d5", "g1f3", "g8f6", "f1e2", "a7a6", "e1g1",
    );
    expect(moves(state)).toEqual(["e4", "d5", "exd5", "qxd5", "nf3", "nf6", "be2", "a6", "O-O"]);
  });

  it("says which piece moved when two could", () => {
    expect(moves(play(game(), "g1f3", "a7a6", "d2d3", "a6a5", "f3d2")).at(-1)).toBe("nfd2");
    const rogue = play(game({ p: "rogue" }), "e2e4", "a7a6", "d2d3", "a6a5", "e4e3");
    expect(moves(rogue).at(-1)).toBe("e3");
  });

  it("writes en passant and promotion", () => {
    const state = play(game(), "e2e4", "a7a6", "e4e5", "d7d5", "e5d6", "a6a5", "d6c7", "a5a4");
    const promoted = act(state, move("c7", "b8", { promotion: "n" }));
    expect(moves(promoted).slice(4)).toEqual(["exd6", "a5", "dxc7", "a4", "cxb8=N"]);
  });

  it("writes the powers", () => {
    const ambush = play(game({ n: "ambusher" }), "g1f3", "b8c6", "f3e5", "a7a6");
    expect(moves(act(ambush, move("e5", "c6", { returnHome: true }))).at(-1)).toBe("nxc6 and back");
    expect(moves(act(game({ n: "outrider" }), move("g1", "f3", { then: sq("e5") })))).toEqual(["ne5"]);
    expect(moves(act(game({ r: "stonewall" }), { type: "flip", from: sq("h1") }))).toEqual(["rh1 flips"]);
    const swap = act(game({ q: "trickster" }), { type: "swap", from: sq("d1"), to: sq("h1") });
    expect(moves(swap)).toEqual(["qswaps with h1"]);
    const pawn = act(game({ q: "trickster" }), { type: "swapSacrifice", from: sq("d1"), to: sq("h2") });
    expect(moves(pawn)).toEqual(["qsacrifices h2"]);
    const reaper = play(game({ n: "reaper" }), "b1c3", "a7a6");
    expect(moves(act(reaper, { type: "blast", from: sq("c3") })).at(-1)).toBe("nc3 blasts");
  });

  it("counts a queen revive and the opponent's choice of tile as one turn", () => {
    const lost = play(game({ b: "saint" }), "e2e4", "a7a6", "d1h5", "a6a5", "h5h7", "h8h7");
    const revive = act(lost, { type: "revive", bishops: [sq("c1"), sq("f1")] });
    expect(moves(revive).at(-1)).toBe("brevives queen");
    const chosen = act(revive, { type: "chooseReviveTile", tile: sq("f1") });
    expect(moves(chosen)).toHaveLength(7);
    expect(moves(chosen).at(-1)).toBe("brevives queen f1");
    expect(moves(play(chosen, "a5a4")).at(-1)).toBe("a4");
  });

  it("never marks a check", () => {
    const state = play(game(), "e2e4", "f7f6", "d1h5");
    expect(moves(state).at(-1)).toBe("qh5");
  });
});

describe("replay", () => {
  it("is missing for games without a log", () => {
    const { log: _, ...old } = game();
    expect(moveRecord(applyAction(old, move("e2", "e4")))).toBeNull();
  });

  it("still replays an Outrider's second-jump capture from before that was banned", () => {
    const start = play(game({ n: "outrider" }), "a2a3", "e7e5");
    const old = play(applyAction(start, move("g1", "f3", { then: sq("e5") })), "a7a6");
    expect(moves(old)).toEqual(["a3", "e5", "nxe5", "a6"]);
    expect(moveRecord(old)!.turns.at(-1)!.state).toEqual(old);
  });

  it.each([{}, { returnHome: true as const }])("still replays an Ambusher's pawn capture, and its return from before that was banned", (how) => {
    const start = play(game({ n: "ambusher" }), "g1f3", "e7e5");
    const old = play(applyAction(start, move("f3", "e5", how)), "a7a6");
    expect(moves(old)).toEqual(["nf3", "e5", how.returnHome ? "nxe5 and back" : "nxe5", "a6"]);
    expect(moveRecord(old)!.turns.at(-1)!.state).toEqual(old);
  });

  it("still replays a Trickster's sacrifice of a piece from before only pawns died", () => {
    const sacrifice = { type: "swapSacrifice", from: sq("d1"), to: sq("h1") } as const;
    const old = play(applyAction(game({ q: "trickster" }), sacrifice), "a7a6");
    expect(old.dead.w).toEqual(["r"]);
    expect(moves(old)).toEqual(["qsacrifices h1", "a6"]);
    expect(moveRecord(old)!.turns.at(-1)!.state).toEqual(old);
  });

  it("gives up quietly if the log no longer fits the rules", () => {
    expect(moveRecord({ ...game(), log: [move("e4", "e5")] })).toBeNull();
  });

  it.each(Array.from({ length: 20 }, (_, i) => i + 1))("random game %i ends where it should", (seed) => {
    const random = seeded(seed);
    const draft = (): Draft => ({
      p: pick(random, draftOptions("p")), r: pick(random, draftOptions("r")),
      n: pick(random, draftOptions("n")), b: pick(random, draftOptions("b")),
      q: pick(random, draftOptions("q")),
    });
    let state = newGame({ w: draft(), b: draft() });
    for (let ply = 0; ply < 80 && getResult(state).status === "playing"; ply++) {
      state = applyAction(state, pick(random, legalActions(state)));
    }
    const { start, turns } = moveRecord(state)!;
    expect(start).toEqual(newGame(state.drafts));
    expect(turns.at(-1)!.state).toEqual(state);
    turns.forEach((turn, i) => {
      if (!turn.state.pending) expect(turn.state.turn).toBe(i % 2 === 0 ? "b" : "w");
    });
  });
});
