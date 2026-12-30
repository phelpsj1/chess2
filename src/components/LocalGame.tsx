"use client";

import { useState } from "react";
import { applyAction, type Color, type Draft, type GameState, getResult, newGame } from "@/game";
import { DraftPicker, PassDevice, Reveal } from "./DraftScreen";
import { DrawPrompt } from "./DrawPrompt";
import { GameScreen } from "./GameScreen";
import { useKeepOverRefresh } from "./hotRefresh";
import { COLOR_NAME } from "./labels";

type Phase =
  | { name: "draft"; color: "w" }
  | { name: "pass"; white: Draft }
  | { name: "draft"; color: "b"; white: Draft }
  | { name: "reveal"; drafts: Record<Color, Draft> }
  | { name: "game"; state: GameState; draw?: "offered" | "agreed" };

export function LocalGame() {
  const [phase, setPhase] = useState<Phase>({ name: "draft", color: "w" });
  useKeepOverRefresh("chess2:local", phase, setPhase);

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
    case "game": {
      const { state, draw } = phase;
      const over = draw === "agreed" || getResult(state).status !== "playing";
      return (
        <GameScreen
          state={state}
          viewer="both"
          onAction={(action) =>
            setPhase({ name: "game", state: applyAction(state, action) })
          }
          outcome={draw === "agreed" ? "Draw by agreement" : undefined}
          prompt={
            draw === "offered" && (
              <DrawPrompt
                text={`${COLOR_NAME[state.turn]} offers a draw. ${COLOR_NAME[state.turn === "w" ? "b" : "w"]}, do you accept?`}
                onAnswer={(accept) => setPhase({ ...phase, draw: accept ? "agreed" : undefined })}
              />
            )
          }
        >
          <div className="flex flex-wrap gap-2">
            {!over && (
              <button
                className="btn"
                disabled={draw === "offered"}
                onClick={() => setPhase({ ...phase, draw: "offered" })}
              >
                {draw === "offered" ? "Draw offered" : "Offer draw"}
              </button>
            )}
            <button
              className="btn"
              onClick={() => {
                if (over || confirm("Leave this game and draft again?")) {
                  setPhase({ name: "draft", color: "w" });
                }
              }}
            >
              New game
            </button>
          </div>
        </GameScreen>
      );
    }
  }
}
