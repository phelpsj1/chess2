import "./cutScene.css";
import { type CSSProperties, type SyntheticEvent, useEffect, useLayoutEffect, useRef } from "react";
import { createPortal } from "react-dom";
import { type Color, type GameState, type Piece } from "@/game";
import { COLOR_NAME } from "./labels";
import { actionCount, type Motion } from "./motion";
import { PieceIcon } from "./PieceIcon";

/** When the scythe has passed and the scene lifts, so the blast plays on the board. */
export const IMPACT_MS = 2_200;
/** The whole scene. The times inside it are in cutScene.css. */
export const SCENE_MS = 2_600;
/**
 * A screen that hears of the blast after the impact shows the whole scene by itself, unless it is this
 * old. Quiet games only ask for news once a minute.
 */
const TOO_OLD_MS = 65_000;

interface Shown {
  color: Color;
  type: Piece["type"];
  power?: string;
}

/** What a Reaper's cut scene needs to know. The next cut scene can add its own kind. */
export interface Scene {
  reaper: Shown;
  /** Everything it destroys, by tiles right and down from it as this screen sees the board. */
  victims: (Shown & { x: number; y: number })[];
  /** How far into the scene to start, because another screen is already there. */
  late: number;
}

/** The cut scene for the action between two positions, or null if it has none. */
export function sceneBetween(
  old: GameState, now: GameState, motion: Motion, near: Color, playedAgo: number,
): Scene | null {
  if (!motion.blast || playedAgo > TOO_OLD_MS || actionCount(now) - actionCount(old) !== 1) return null;
  const { center } = motion.blast;
  const look = ({ color, type }: Piece): Shown => ({
    color, type, power: type === "k" ? undefined : old.drafts[color][type],
  });
  const reaper = old.board[center];
  if (reaper?.type !== "n") return null;

  const side = near === "w" ? 1 : -1;
  const victims = motion.vanish.filter((square) => square !== center).map((square) => ({
    ...look(old.board[square]!),
    x: ((square % 8) - (center % 8)) * side,
    y: (Math.floor(center / 8) - Math.floor(square / 8)) * side,
  }));
  return { reaper: look(reaper), victims, late: playedAgo < IMPACT_MS ? playedAgo : 0 };
}

/** The board above this in React must not take presses here as drawing on it. */
const keep = (event: SyntheticEvent) => event.stopPropagation();

/** Covers the screen while the Reaper swings its scythe. A press or any of the usual keys skips it. */
export function CutScene({ scene, onSkip }: { scene: Scene; onSkip: () => void }) {
  const button = useRef<HTMLButtonElement>(null);
  useLayoutEffect(() => {
    const before = document.activeElement;
    button.current!.focus();
    return () => {
      if (before instanceof HTMLElement && before.isConnected) before.focus({ preventScroll: true });
    };
  }, []);
  useEffect(() => {
    const skip = (event: KeyboardEvent) => {
      if (event.key === "Tab") event.preventDefault(); // everything else is covered
      if (!["Escape", "Enter", " "].includes(event.key)) return;
      event.preventDefault();
      onSkip();
    };
    window.addEventListener("keydown", skip);
    return () => window.removeEventListener("keydown", skip);
  });

  const { reaper, victims, late } = scene;
  return createPortal(
    <div
      className="cut-scene"
      role="dialog"
      aria-modal
      aria-label={`${COLOR_NAME[scene.reaper.color]}’s Reaper blasts`}
      data-testid="cut-scene"
      style={{ "--late": `${-late}ms` } as CSSProperties}
      onClick={onSkip}
      onPointerDown={keep}
      onPointerMove={keep}
      onPointerUp={keep}
      onContextMenu={keep}
    >
      <div className="cut-stage">
        <div className="cut-glow" />
        {victims.map(({ x, y, ...piece }) => {
          // The scythe starts at the top and goes around clockwise, so each one falls as it passes
          const turn = (Math.atan2(x, -y) / (2 * Math.PI) + 1) % 1;
          return (
            <div
              key={`${x} ${y}`}
              className="cut-victim"
              style={{ "--x": x, "--y": y, "--turn": turn } as CSSProperties}
            >
              <div className="cut-half cut-top"><PieceIcon {...piece} className="size-full" /></div>
              <div className="cut-half cut-bottom"><PieceIcon {...piece} className="size-full" /></div>
            </div>
          );
        })}
        <div className="cut-reaper"><PieceIcon {...reaper} className="size-full" /></div>
        <div className="cut-trail" />
        <svg className="cut-scythe" viewBox="-100 -100 200 200" aria-hidden>
          <path d="M-1.5,0L-1.5,-88L1.5,-88L1.5,0Z" fill="#c9b48a" />
          <path d="M-2,-92C28,-96 58,-84 74,-52C54,-72 28,-80 -2,-79Z" fill="#f4fffb" />
        </svg>
      </div>
      <div className="cut-flash" />
      <div className="cut-bar cut-bar-top" />
      <div className="cut-bar cut-bar-bottom">
        <span className="font-semibold">{COLOR_NAME[reaper.color]}&rsquo;s Reaper</span>
        <button ref={button} className="cursor-pointer underline underline-offset-4">Skip</button>
      </div>
    </div>,
    document.body,
  );
}
