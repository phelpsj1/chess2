import { expect, test } from "vitest";
import { applyAction, type Draft, type GameState, legalActions, newGame } from "@/game";
import { fromFen } from "@/game/setup";
import { move, play, sq } from "@/game/testing/play";
import { movesBetween, type Premove, stillStands } from "./premove";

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

const set = (state: GameState, color: "w" | "b" = "w"): Premove =>
  ({ from: sq("d2"), to: sq("d4"), color, at: state.log!.length });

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
