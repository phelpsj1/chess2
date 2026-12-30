import type { ReactNode } from "react";
import type { Color, Result } from "@/game";
import { COLOR_NAME, type Ended, endReason, winnerOf } from "./labels";
import { PieceIcon } from "./PieceIcon";
import { Popup } from "./Popup";

/** Announces the result. Closing it leaves the final board to look at. */
export function GameOverPopup({ result, ended, viewer, onClose, onFeedback, children }: {
  result: Result;
  ended?: Ended;
  viewer: Color | "both" | null;
  onClose: () => void;
  onFeedback: () => void;
  /** What to do next, such as a rematch. */
  children?: ReactNode;
}) {
  const winner = winnerOf(result, ended);
  const playing = viewer === "w" || viewer === "b";
  const title = !winner ? "Draw"
    : !playing ? `${COLOR_NAME[winner]} wins`
    : winner === viewer ? "You won!" : "You lost";
  const sides: Color[] = viewer === "b" ? ["b", "w"] : ["w", "b"];

  return (
    <Popup title={title} onClose={onClose}>
      <button
        aria-label="Close"
        onClick={onClose}
        className="absolute top-2 right-2 grid size-11 cursor-pointer place-items-center rounded-md text-muted hover:text-ink focus-visible:outline-2 focus-visible:outline-accent"
      >
        <svg aria-hidden viewBox="0 0 24 24" className="size-5" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round">
          <path d="M5 5l14 14M19 5L5 19" />
        </svg>
      </button>
      <div className="text-center">
        <h2 className="px-10 text-2xl font-semibold tracking-tight">{title}</h2>
        <p className="mt-1 text-muted">{endReason(result, ended)}</p>
        <div className="my-5 flex justify-center gap-4 short:my-3">
          {sides.map((color) => (
            <div key={color} className={`w-24 short:w-16 ${winner && winner !== color ? "opacity-50" : ""}`}>
              <div
                className={`rounded-md border-3 bg-[#7f9c8f] p-2 ${winner === color ? "border-accent" : "border-transparent"}`}
              >
                <PieceIcon color={color} type="k" className="size-full align-top" />
              </div>
              <div className="mt-1 text-sm font-medium">
                {playing ? (color === viewer ? "You" : "Opponent") : COLOR_NAME[color]}
              </div>
            </div>
          ))}
        </div>
        <div className="flex flex-col gap-2 *:w-full">
          {children}
          <button className="btn" onClick={onClose}>See the board</button>
          <button
            className="min-h-11 cursor-pointer rounded-md text-accent underline underline-offset-4 focus-visible:outline-2 focus-visible:outline-accent"
            onClick={onFeedback}
          >
            What did you think? Send feedback
          </button>
        </div>
      </div>
    </Popup>
  );
}
