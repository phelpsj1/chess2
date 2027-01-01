import { useEffect, useRef } from "react";
import type { Action, GameState } from "@/game";
import type { Level } from "./levels";
import { think } from "./worker";

/** Gives the player's own move time to be seen before the answer. */
const PAUSE_MS = 300;

/** Asks the computer for an action whenever `state` is given, which means it is its turn. */
export function useComputer(state: GameState | null, level: Level, onAction: (action: Action) => void) {
  const answer = useRef(onAction);
  useEffect(() => {
    answer.current = onAction;
  });

  useEffect(() => {
    if (!state) return;
    let worker: Worker | undefined;
    const finish = (action: Action | null) => {
      if (action) answer.current(action);
    };
    const timer = setTimeout(() => {
      const here = () => finish(think(state, level));
      try {
        worker = new Worker(new URL("./worker.ts", import.meta.url), { type: "module" });
        worker.onmessage = ({ data }) => finish(data);
        // If the browser will not run it, think on the page instead.
        worker.onerror = here;
        worker.postMessage({ state, level });
      } catch {
        here();
      }
    }, PAUSE_MS);
    return () => {
      clearTimeout(timer);
      worker?.terminate();
    };
  }, [state, level]);
}
