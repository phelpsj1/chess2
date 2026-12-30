"use client";

import { useState } from "react";
import { applyAction, type Color, type Draft, type GameState, getResult, newGame } from "@/game";
import { DraftPicker, PassDevice, Reveal } from "./DraftScreen";
import { GameScreen } from "./GameScreen";

type Phase =
  | { name: "draft"; color: "w" }
  | { name: "pass"; white: Draft }
  | { name: "draft"; color: "b"; white: Draft }
  | { name: "reveal"; drafts: Record<Color, Draft> }
  | { name: "game"; state: GameState };

export function LocalGame() {
  const [phase, setPhase] = useState<Phase>({ name: "draft", color: "w" });

  switch (phase.name) {
    case "draft":
      return (
        <DraftPicker
          key={phase.color}
          color={phase.color}
          onDone={(draft) =>
            setPhase(
              phase.color === "w"
                ? { name: "pass", white: draft }
                : { name: "reveal", drafts: { w: phase.white, b: draft } },
            )
          }
        />
      );
    case "pass":
      return (
        <PassDevice onReady={() => setPhase({ name: "draft", color: "b", white: phase.white })} />
      );
    case "reveal":
      return (
        <Reveal
          drafts={phase.drafts}
          onStart={() => setPhase({ name: "game", state: newGame(phase.drafts) })}
        />
      );
    case "game":
      return (
        <GameScreen
          state={phase.state}
          viewer="both"
          onAction={(action) =>
            setPhase({ name: "game", state: applyAction(phase.state, action) })
          }
        >
          <button
            className="btn"
            onClick={() => {
              const over = getResult(phase.state).status !== "playing";
              if (over || confirm("Leave this game and draft again?")) {
                setPhase({ name: "draft", color: "w" });
              }
            }}
          >
            New game
          </button>
        </GameScreen>
      );
  }
}
