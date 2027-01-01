import { useState, useSyncExternalStore } from "react";
import { DEFAULT_LEVEL, isLevel, type Level } from "@/computer/levels";

const KEY = "chess2:level";

/** The level picked last time in this browser. */
function rememberedLevel(): Level {
  try {
    const saved = localStorage.getItem(KEY);
    return isLevel(saved) ? saved : DEFAULT_LEVEL;
  } catch {
    return DEFAULT_LEVEL; // the browser can refuse storage
  }
}

/** The level in a link's query, or the remembered one if it has none that exists. */
export function levelFromLink(query: string): Level {
  const asked = new URLSearchParams(query).get("level");
  return isLevel(asked) ? asked : rememberedLevel();
}

const noChanges = () => () => {};

/** The level to play at, remembered for next time. */
export function useLevel(): [Level, (level: Level) => void] {
  const [picked, setPicked] = useState<Level | null>(null);
  // The server cannot know it, so the page starts from the default there
  const remembered = useSyncExternalStore(noChanges, rememberedLevel, () => DEFAULT_LEVEL);
  return [picked ?? remembered, (level) => {
    setPicked(level);
    try {
      localStorage.setItem(KEY, level);
    } catch {
      // It still counts for this visit
    }
  }];
}
