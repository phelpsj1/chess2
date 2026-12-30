import type { Action, GameState } from "@/game";
import { chooseAction } from "./search";

const THINK_MS = 700;

/** The computer's action, taking about as long as `THINK_MS`. */
export function think(state: GameState): Action | null {
  const until = performance.now() + THINK_MS;
  return chooseAction(state, Math.random, () => performance.now() >= until);
}

// Runs on its own thread, so the board never freezes. Elsewhere this file is only imported.
if (typeof document === "undefined" && typeof self !== "undefined") {
  self.onmessage = ({ data }: MessageEvent<GameState>) => self.postMessage(think(data));
}
