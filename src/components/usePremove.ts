import { useEffect, useState } from "react";
import type { Color, GameState, Square } from "@/game";
import { type Premove, stillStands } from "./premove";

/** How long the opponent's move is on show, after any film of it, before the premove answers it. */
const PAUSE_MS = 400;

interface Options {
  state: GameState;
  viewer: Color | "both" | null;
  /** The game is on and its current position is on the board. A premove is dropped once this is false. */
  open: boolean;
  /** Nothing is being sent or shown that a move should wait for. */
  ready: boolean;
  /** Plays the move if it is legal now. Called once, when the player's turn has come. */
  onTurn: (from: Square, to: Square) => void;
}

/** Keeps the one move a player has lined up for their next turn. */
export function usePremove({ state, viewer, open, ready, onTurn }: Options) {
  const [saved, setSaved] = useState<Premove | null>(null);
  const premove = saved && open && stillStands(saved, state, viewer) ? saved : null;
  if (saved && !premove) setSaved(null); // for good, so that it cannot come back later

  // The opponent's revive can ask for a tile first
  const due = premove !== null && ready && state.turn === viewer && !state.pending;
  useEffect(() => {
    if (!due) return;
    const timer = setTimeout(() => {
      setSaved(null);
      onTurn(premove.from, premove.to);
    }, PAUSE_MS);
    return () => clearTimeout(timer);
    // `onTurn` only depends on the position, which starts this again when it changes
  }, [due, premove, state]);

  return {
    premove,
    /** Whether presses on the board line up a move. Games without a log are too old to follow. */
    premoving: open && (viewer === "w" || viewer === "b") && viewer !== state.turn && state.log !== undefined,
    setPremove(from: Square, to: Square) {
      if (from !== to) setSaved({ from, to, color: viewer as Color, at: state.log!.length });
    },
    cancelPremove: () => setSaved(null),
  };
}
