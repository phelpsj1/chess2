import { expect, test } from "vitest";
import { applyAction, type Color, type Draft, draftOptions, type DraftType, type GameState, getResult, legalActions, newGame, toName } from "@/game";
import { fromFen } from "@/game/setup";
import { move, play, sq } from "@/game/testing/play";
import { landing, type Lineup, lookAhead, movesBetween, type Premove, premovesFrom, stillStands } from "./premove";

const PLAIN: Draft = { p: "lancer", r: "bastion", n: "ambusher", b: "pastor", q: "trickster" };
const start = (white: Partial<Draft> = {}) => newGame({ w: { ...PLAIN, ...white }, b: PLAIN });
const position = (fen: string, white: Partial<Draft> = {}) => fromFen(fen, { w: { ...PLAIN, ...white }, b: PLAIN });
const between = (state: GameState, from: string, to: string) => movesBetween(legalActions(state), sq(from), sq(to));

test("finds the one legal move between two tiles, or none", () => {
  expect(between(start(), "e2", "e4")).toEqual([move("e2", "e4")]);
  expect(between(start(), "e2", "e6")).toEqual([]);
  expect(between(start(), "d1", "d2"), "a tile with the player's own piece").toEqual([]);
});

test("a trade of places is not a move between its tiles", () => {
  expect(legalActions(start())).toContainEqual({ type: "swap", from: sq("d1"), to: sq("a1") });
  expect(between(start(), "d1", "a1")).toEqual([]);
});

test("finds every move the player has to pick from", () => {
  expect(between(position("7k/P7/8/8/8/8/8/K7 w - - 0 1"), "a7", "a8")).toHaveLength(4);
  const capture = position("7k/8/8/8/8/2b5/8/KN6 w - - 0 1");
  expect(between(capture, "b1", "c3")).toEqual([move("b1", "c3"), move("b1", "c3", { returnHome: true })]);
});

test("an Outrider's second jump is found by where it ends", () => {
  const state = position("7k/8/8/8/8/8/8/KN6 w - - 0 1", { n: "outrider" });
  expect(between(state, "b1", "c3")).toEqual([move("b1", "c3")]);
  expect(between(state, "b1", "d5")).toEqual([move("b1", "c3", { then: sq("d5") })]);
});

const set = (state: GameState, color: "w" | "b" = "w"): Lineup =>
  ({ moves: [{ from: sq("d2"), to: sq("d4") }], color, at: state.log!.length });

test("stands for the rest of the opponent's turn and the player's next turn only", () => {
  const before = start();
  const waiting = play(before, "e2e4");
  const premove = set(waiting);
  expect(stillStands(premove, waiting, "w")).toBe(true);
  expect(stillStands(premove, play(waiting, "e7e5"), "w")).toBe(true);
  // The server refused e2e4, which makes it White's turn again
  expect(stillStands(premove, before, "w")).toBe(false);
  // White played something else in another tab
  expect(stillStands(premove, play(waiting, "e7e5", "a2a3"), "w")).toBe(false);
  expect(stillStands(premove, play(waiting, "e7e5", "a2a3", "a7a6"), "w")).toBe(false);
});

test("does not stand in a game with other colors, or for a watcher", () => {
  const waiting = play(start(), "e2e4");
  for (const viewer of ["b", "both", null]) expect(stillStands(set(waiting), waiting, viewer)).toBe(false);
});

test("choosing the tile of a revived queen does not count as a turn", () => {
  const taken = play(start({ b: "saint" }), "e2e4", "a7a6", "d1h5", "a6a5", "h5h7", "h8h7");
  const whiteRevives = applyAction(taken, { type: "revive", bishops: [sq("c1"), sq("f1")] });
  const chosen = applyAction(whiteRevives, { type: "chooseReviveTile", tile: sq("f1") });
  // White waits while Black chooses, and then moves
  expect(stillStands(set(whiteRevives), chosen, "w")).toBe(true);
  expect(stillStands(set(whiteRevives), play(chosen, "a5a4"), "w")).toBe(true);
  // Black lined up a move, and has to choose before it can be played
  expect(stillStands(set(taken, "b"), whiteRevives, "b")).toBe(true);
  expect(stillStands(set(taken, "b"), chosen, "b")).toBe(true);
});

const reach = (state: GameState, from: string) =>
  [...new Set(premovesFrom(state, sq(from)).map(({ to }) => toName(to)))].sort().join(" ");

test("offers tiles that are blocked now, but may not be after the opponent's move", () => {
  expect(reach(start(), "a1")).toBe("a2 a3 a4 a5 a6 a7 a8 b1 b2 c1 d1 f1 g1 h1");
  expect(reach(start(), "g1"), "a knight's own pieces can be taken").toBe("e2 f3 h3");
  expect(reach(start(), "e2"), "a Lancer, with both captures").toBe("d3 e3 e4 e5 f3");
  expect(reach(start(), "e4"), "an empty tile").toBe("");
});

test("offers what each power adds", () => {
  const lone = (piece: string, white: Partial<Draft>) => reach(position(`7k/8/8/8/3${piece}4/8/8/K7 w - - 0 1`, white), "d4");
  expect(lone("P", { p: "rogue" })).toBe("c3 c5 d3 d5 e3 e5");
  expect(lone("N", { n: "outrider" }).split(" ")).toEqual(expect.arrayContaining(["e6", "f8", "b5"]));
  expect(lone("B", { b: "pastor" }).split(" ")).toEqual(expect.arrayContaining(["d5", "c4"]));
  expect(lone("Q", { q: "valkyrie" }).split(" ")).toEqual(expect.arrayContaining(["e6", "b5"]));
  // It stops before whatever is in its way, so any tile after a bounce is possible
  expect(reach(position("7k/8/8/8/8/8/8/K1B5 w - - 0 1", { b: "zealot" }), "c1").split(" "))
    .toEqual(expect.arrayContaining(["h6", "g7", "f8", "a3", "b4", "c5", "d6", "e7"]));
});

test("offers castling only while the king and rook have not moved", () => {
  expect(reach(start(), "e1")).toBe("c1 d1 d2 e2 f1 f2 g1");
  const moved = play(start(), "g1f3", "a7a6", "h1g1", "a6a5", "g1h1");
  expect(reach(moved, "e1")).toBe("c1 d1 d2 e2 f1 f2");
});

/** The same numbers every run. */
function random(seed: number) {
  let n = seed;
  return (below: number) => {
    n = (Math.imul(n, 1103515245) + 12345) & 0x7fffffff;
    return Math.floor((n / 0x80000000) * below);
  };
}

test("every move that turns out legal could be lined up, with any powers", () => {
  const next = random(7);
  const pick = <T,>(list: T[]) => list[next(list.length)];
  const army = () => Object.fromEntries((["p", "r", "n", "b", "q"] as DraftType[]).map((t) => [t, pick(draftOptions(t))])) as unknown as Draft;
  let checked = 0;
  for (let game = 0; game < 40; game++) {
    let state = newGame({ w: army(), b: army() });
    for (let turn = 0; turn < 60 && getResult(state).status === "playing"; turn++) {
      const reply = applyAction(state, pick(legalActions(state)));
      if (!reply.pending && reply.turn !== state.turn) {
        for (const action of legalActions(reply)) {
          // A piece that only just came back could not be picked up before
          if (action.type !== "move" || state.board[action.from]?.color !== reply.turn) continue;
          const offered = premovesFrom(state, action.from);
          const found = offered.some((p) => p.to === landing(action) && p.promotion === action.promotion);
          if (!found) throw new Error(`${JSON.stringify(action)} was not offered in ${JSON.stringify(state)}`);
          checked++;
        }
      }
      state = reply;
    }
  }
  expect(checked).toBeGreaterThan(10_000);
});

const line = (state: GameState, color: Color, ...moves: string[]) => lookAhead(state, {
  color, at: 0, moves: moves.map((m): Premove => ({ from: sq(m.slice(0, 2)), to: sq(m.slice(2, 4)) })),
});

test("shows a line of premoves carried out, each from where the last one ended", () => {
  const { seen, fits } = line(start(), "b", "g8f6", "f6e4", "e7e5");
  expect(fits).toHaveLength(3);
  expect(seen.board[sq("e4")]).toEqual({ type: "n", color: "b" });
  expect(seen.board[sq("g8")]).toBeNull();
  expect(reach(seen, "e5"), "a pawn that moved has no long step left").toBe("d4 e4 f4");
});

test("shows castling and promotion", () => {
  const castled = line(start(), "w", "e1g1").seen;
  expect(castled.board[sq("g1")]?.type).toBe("k");
  expect(castled.board[sq("f1")]?.type).toBe("r");
  expect(reach(castled, "g1")).not.toContain("e1");
  const { seen } = lookAhead(position("7k/P7/8/8/8/8/8/K7 b - - 0 1"), {
    color: "w", at: 0, moves: [{ from: sq("a7"), to: sq("a8"), promotion: "q" }],
  });
  expect(seen.board[sq("a8")]).toEqual({ type: "q", color: "w" });
});

test("drops a premove whose piece was taken, and all after it", () => {
  const before = play(start({ n: "ambusher" }), "e2e4", "d7d5");
  expect(line(before, "b", "a7a6", "d5d4", "h7h6").fits).toHaveLength(3);
  expect(line(play(before, "e4d5"), "b", "a7a6", "d5d4", "h7h6").fits).toHaveLength(1);
});
