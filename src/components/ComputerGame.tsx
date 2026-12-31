"use client";

import { useEffect, useState } from "react";
import { chooseDraft } from "@/computer/search";
import { useComputer } from "@/computer/useComputer";
import { type Action, applyAction, type Color, type Draft, finishingBlasts, type GameState, getResult, newGame } from "@/game";
import { DraftPicker, Reveal } from "./DraftScreen";
import { GameScreen } from "./GameScreen";
import { useKeepOverRefresh } from "./hotRefresh";
import { ConfirmPopup } from "./Popup";
import { useReport } from "./useReport";

interface Game {
  /** The player's color. The computer has the other. */
  you: Color;
  drafts: Record<Color, Draft> | null;
  /** Null until the player has seen both armies. */
  state: GameState | null;
  resigned: boolean;
}

const start = (you: Color): Game => ({ you, drafts: null, state: null, resigned: false });

/** Leaves the checkmate on show before the computer blows up the king. */
const FINISH_AFTER_MS = 1_500;

/** A game against the computer, which runs in this browser. The server only hears of it once it is over. */
export function ComputerGame({ color }: { color: Color }) {
  const [game, setGame] = useState(() => start(color));
  useKeepOverRefresh("chess2:computer", game, setGame);
  const [resigning, setResigning] = useState(false);
  const [inFilm, setInFilm] = useState(false);
  const { you, drafts, state, resigned } = game;
  const over = state !== null && (resigned || getResult(state).status !== "playing");

  useReport(over ? {
    source: "computer", drafts: state.drafts, log: state.log, player: you, ended: resigned ? you : null,
  } : null);

  const play = (action: Action) =>
    setGame((current) => ({ ...current, state: applyAction(current.state!, action) }));
  // The computer lets the film of a move finish before it answers
  useComputer(state && !over && !inFilm && state.turn !== you ? state : null, play);

  useEffect(() => {
    if (!state || resigned || state.turn !== you) return;
    const [blast] = finishingBlasts(state);
    if (!blast) return;
    const timer = setTimeout(() => setGame((now) => ({ ...now, state: applyAction(state, blast) })), FINISH_AFTER_MS);
    return () => clearTimeout(timer);
  }, [state, resigned, you]);

  if (!drafts) {
    return (
      <DraftPicker
        key={you}
        color={you}
        onDone={(mine) => {
          const its = chooseDraft(Math.random);
          setGame({ ...game, drafts: you === "w" ? { w: mine, b: its } : { w: its, b: mine } });
        }}
      />
    );
  }
  if (!state) return <Reveal drafts={drafts} onStart={() => setGame({ ...game, state: newGame(drafts) })} />;

  return (
    <GameScreen
      state={state}
      viewer={you}
      computer
      onFilm={setInFilm}
      ended={resigned ? you : null}
      onAction={play}
      next={
        <button className="btn-primary" onClick={() => setGame(start(you === "w" ? "b" : "w"))}>
          Play again with colors swapped
        </button>
      }
    >
      {!over && <button className="btn" onClick={() => setResigning(true)}>Resign</button>}
      {resigning && !over && (
        <ConfirmPopup
          title="Resign this game?"
          text="The computer wins."
          action="Yes, resign"
          danger
          onConfirm={() => setGame({ ...game, resigned: true })}
          onClose={() => setResigning(false)}
        />
      )}
    </GameScreen>
  );
}
