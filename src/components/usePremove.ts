import { useEffect, useMemo, useState } from "react";
import type { Color, GameState } from "@/game";
import { type Lineup, lookAhead, type Premove, stillStands } from "./premove";

/** Just long enough for a plain move of the opponent to slide into place. Films are waited for as well. */
const PAUSE_MS = 220;
const NONE: Premove[] = [];

interface Options {
  state: GameState;
  viewer: Color | "both" | null;
  /** The game is on and its current position is on the board. Premoves are dropped once this is false. */
  open: boolean;
  /** Nothing is being sent or shown that a move should wait for. */
  ready: boolean;
  /** Plays the move if it is legal now, and says whether it did. Called once, when the player's turn has come. */
  onTurn: (premove: Premove) => boolean;
}

/** Keeps the moves a player has lined up for their next turns. */
export function usePremove({ state, viewer, open, ready, onTurn }: Options) {
  const [saved, setSaved] = useState<Lineup | null>(null);
  const lineup = saved && open && stillStands(saved, state, viewer) ? saved : null;
  const { seen, fits } = useMemo(
    () => (lineup ? lookAhead(state, lineup) : { seen: state, fits: NONE }),
    [state, lineup],
  );
  // For good, so that dropped ones cannot come back later
  if (saved && fits.length < saved.moves.length) setSaved(fits.length > 0 ? { ...saved, moves: fits } : null);

  const playing = open && (viewer === "w" || viewer === "b") && state.log !== undefined;
  // The opponent's revive can ask for a tile first
  const choosing = state.turn === viewer && !!state.pending;
  const due = lineup !== null && ready && state.turn === viewer && !choosing;
  useEffect(() => {
    if (!due) return;
    const timer = setTimeout(() => {
      const [first, ...rest] = lineup.moves;
      const played = onTurn(first);
      setSaved(played && rest.length > 0 ? { ...lineup, moves: rest, at: state.log!.length + 1 } : null);
    }, PAUSE_MS);
    return () => clearTimeout(timer);
    // `onTurn` only depends on the position, which starts this again when it changes
  }, [due, lineup, state]);

  return {
    premoves: fits,
    /** The position with every premove carried out. */
    seen,
    /** Whether presses on the board line up moves. Games without a log are too old to follow. */
    premoving: playing && !choosing && (viewer !== state.turn || fits.length > 0),
    addPremove(premove: Premove) {
      setSaved(lineup
        ? { ...lineup, moves: [...fits, premove] }
        : { moves: [premove], color: viewer as Color, at: state.log!.length });
    },
    cancelPremoves: () => setSaved(null),
  };
}
