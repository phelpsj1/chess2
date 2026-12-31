"use client";

import { useState } from "react";
import { applyAction, type Color, type Draft, type GameState, getResult, newGame } from "@/game";
import { DraftPicker, PassDevice, Reveal } from "./DraftScreen";
import { DrawPrompt } from "./DrawPrompt";
import { GameScreen } from "./GameScreen";
import { useKeepOverRefresh } from "./hotRefresh";
import { COLOR_NAME } from "./labels";
import { ConfirmPopup } from "./Popup";
import { useReport } from "./useReport";

type Phase =
  | { name: "draft"; color: "w" }
  | { name: "pass"; white: Draft }
  | { name: "draft"; color: "b"; white: Draft }
  | { name: "reveal"; drafts: Record<Color, Draft> }
  | { name: "game"; state: GameState; draw?: "offered" | "agreed" };

export function LocalGame() {
  const [phase, setPhase] = useState<Phase>({ name: "draft", color: "w" });
  useKeepOverRefresh("chess2:local", phase, setPhase);
  const [leaving, setLeaving] = useState(false);

  const drawn = phase.name === "game" && phase.draw === "agreed";
  const done = phase.name === "game" && (drawn || getResult(phase.state).status !== "playing") ? phase.state : null;
  useReport(done && { source: "device", drafts: done.drafts, log: done.log, ended: drawn ? "draw" : null });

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
      const restart = () => setPhase({ name: "draft", color: "w" });
      return (
        <GameScreen
          state={state}
          viewer="both"
          onAction={(action) =>
            setPhase({ name: "game", state: applyAction(state, action) })
          }
          ended={draw === "agreed" ? "draw" : null}
          prompt={
            draw === "offered" && (
              <DrawPrompt
                text={`${COLOR_NAME[state.turn]} offers a draw. ${COLOR_NAME[state.turn === "w" ? "b" : "w"]}, do you accept?`}
                onAnswer={(accept) => setPhase({ ...phase, draw: accept ? "agreed" : undefined })}
              />
            )
          }
          next={<button className="btn-primary" onClick={restart}>New game</button>}
        >
          {!over && (
            <div className="flex flex-wrap gap-2">
              <button
                className="btn"
                disabled={draw === "offered"}
                onClick={() => setPhase({ ...phase, draw: "offered" })}
              >
                {draw === "offered" ? "Draw offered" : "Offer draw"}
              </button>
              <button className="btn" onClick={() => setLeaving(true)}>New game</button>
            </div>
          )}
          {leaving && !over && (
            <ConfirmPopup
              title="Leave this game?"
              text="It can’t be continued. You’ll both draft again."
              action="New game"
              danger
              onConfirm={restart}
              onClose={() => setLeaving(false)}
            />
          )}
        </GameScreen>
      );
    }
  }
}
