import type { Action, GameState } from "@/game";
import type { Level } from "./levels";
import { chooseAction } from "./search";

const THINK_MS = 700;

/** The computer's action. Hard takes about as long as `THINK_MS`, and the others are nearly always done sooner. */
export function think(state: GameState, level: Level): Action | null {
  const until = performance.now() + THINK_MS;
  return chooseAction(state, Math.random, () => performance.now() >= until, level);
}

// Runs on its own thread, so the board never freezes. Elsewhere this file is only imported.
if (typeof document === "undefined" && typeof self !== "undefined") {
  self.onmessage = ({ data }: MessageEvent<{ state: GameState; level: Level }>) =>
    self.postMessage(think(data.state, data.level));
}
