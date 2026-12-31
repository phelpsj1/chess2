import { expect, it } from "vitest";
import type { GameRecord } from "@/server/records";
import { powerStats } from "./gameStats";

const draft = (n: string) => ({ p: "lancer", r: "bastion", n, b: "pastor", q: "regent" });
const game = (w: string, b: string, winner: "w" | "b" | null) =>
  ({ drafts: { w: draft(w), b: draft(b) }, winner, player: "w" }) as unknown as GameRecord;
const games = [game("ambusher", "reaper", "w"), game("reaper", "ambusher", null), game("reaper", "reaper", "b")];

it("counts each power's results, leaving out games where both sides had it", () => {
  expect(powerStats(games, "n")).toEqual({
    ambusher: { games: 2, wins: 1, losses: 0, draws: 1 },
    reaper: { games: 2, wins: 0, losses: 1, draws: 1 },
  });
  expect(powerStats(games, "p")).toEqual({});
});

it("can count only the person's side or only the computer's", () => {
  expect(powerStats(games.slice(0, 1), "n", "player")).toEqual({ ambusher: { games: 1, wins: 1, losses: 0, draws: 0 } });
  expect(powerStats(games.slice(0, 1), "n", "computer")).toEqual({ reaper: { games: 1, wins: 0, losses: 1, draws: 0 } });
});
