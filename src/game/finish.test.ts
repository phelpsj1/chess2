import { describe, expect, it } from "vitest";
import { applyAction, type Draft, finishingBlasts, type GameState, getResult, legalActions, newGame } from ".";
import { fromFen } from "./setup";
import { at, sq } from "./testing/play";
import type { Action } from "./types";

/** The game a player reported in issue 26, which ended with Black's Reaper beside the king. */
const REPORTED = {"drafts":{"w":{"p":"rogue","r":"bastion","n":"ambusher","b":"saint","q":"regent"},"b":{"p":"rogue","r":"bastion","n":"reaper","b":"zealot","q":"regent"}},
  "log":[{"type":"move","from":6,"to":21},
    {"type":"move","from":50,"to":34},
    {"type":"move","from":1,"to":18},
    {"type":"move","from":51,"to":43},
    {"type":"move","from":18,"to":28},
    {"type":"move","from":43,"to":35},
    {"type":"move","from":28,"to":34},
    {"type":"move","from":52,"to":44},
    {"type":"move","from":34,"to":44,"returnHome":true},
    {"type":"move","from":61,"to":34},
    {"type":"revive","bishops":[2]},
    {"type":"move","from":62,"to":45},
    {"type":"move","from":9,"to":25},
    {"type":"move","from":34,"to":25},
    {"type":"move","from":0,"to":9},
    {"type":"move","from":25,"to":9},
    {"type":"move","from":2,"to":19},
    {"type":"move","from":59,"to":41},
    {"type":"move","from":19,"to":9,"returnHome":true},
    {"type":"move","from":45,"to":28},
    {"type":"move","from":21,"to":38},
    {"type":"move","from":28,"to":38},
    {"type":"move","from":19,"to":36},
    {"type":"move","from":38,"to":28},
    {"type":"move","from":36,"to":53,"returnHome":true},
    {"type":"move","from":28,"to":13}]} as unknown as {
  drafts: Record<"w" | "b", Draft>;
  log: Action[];
};
const blast = (tile: string): Action => ({ type: "blast", from: sq(tile) });

describe("finishing blast", () => {
  const mated: GameState = REPORTED.log.reduce(applyAction, newGame(REPORTED.drafts));

  it("lets the winner of the reported game blow up the king", () => {
    expect(getResult(mated)).toEqual({ status: "checkmate", winner: "b" });
    expect(legalActions(mated)).toEqual([]);
    expect(finishingBlasts(mated)).toEqual([blast("f2")]);

    const after = applyAction(mated, blast("f2"));
    expect(at(after, "e1")).toBeNull();
    expect(after.dead.w).toContain("k");
    expect(getResult(after)).toEqual({ status: "checkmate", winner: "b" });
    expect(legalActions(after)).toEqual([]);
    expect(finishingBlasts(after)).toEqual([]);
    expect(JSON.parse(JSON.stringify(after))).toEqual(after);
  });

  it("works for a Regent two tiles away", () => {
    const state = fromFen("7k/8/5KQ1/8/8/8/8/8 b - - 0 1", { w: { q: "regent" } });
    // The blast would destroy its own king too, so it gives no check, and there is nothing to finish
    expect(getResult(state).status).toBe("stalemate");
    expect(finishingBlasts(state)).toEqual([]);
    const mate = fromFen("7k/8/7Q/8/8/8/8/K5R1 b - - 0 1", { w: { q: "regent" } });
    expect(getResult(mate)).toEqual({ status: "checkmate", winner: "w" });
    expect(finishingBlasts(mate)).toEqual([blast("h6")]);
  });

  it("is only for checkmates with a blast in them", () => {
    expect(finishingBlasts(newGame(REPORTED.drafts))).toEqual([]);
    const backRank = fromFen("R5k1/5ppp/8/8/8/8/8/K7 b - - 0 1", { w: { n: "reaper" } });
    expect(getResult(backRank).status).toBe("checkmate");
    expect(finishingBlasts(backRank)).toEqual([]);
    // In check from a Reaper, but with somewhere to go
    const check = fromFen("7k/8/8/8/8/8/1N6/k6K b - - 0 1", { w: { n: "reaper" } });
    expect(getResult(check).status).toBe("playing");
    expect(finishingBlasts(check)).toEqual([]);
  });
});
