import "./cutScene.css";
import { type CSSProperties, type SyntheticEvent, useEffect, useLayoutEffect, useRef } from "react";
import { createPortal } from "react-dom";
import type { Color, GameState } from "@/game";
import type { ReaperScene } from "./ink/reaperScene";
import { COLOR_NAME } from "./labels";
import { actionCount, type Motion } from "./motion";

/** When the blast goes off. The board plays its own blast under the scene, so it is over when that lifts. */
export const IMPACT_MS = 2_300;
/** The whole scene. The times inside it are SHOTS in ink/reaperScene.ts. */
export const SCENE_MS = 3_800;
/**
 * A screen that hears of the blast after the impact shows the whole scene by itself, unless it is this
 * old. Quiet games only ask for news once a minute.
 */
const TOO_OLD_MS = 65_000;

/** What a Reaper's cut scene needs to know. The next cut scene can add its own kind. */
export interface Scene extends ReaperScene {
  color: Color;
  /** How far into the scene to start, because another screen is already there. */
  late: number;
}

const loadStage = () => import("./ink/stage");
/** Set when this device cannot draw ink, so that the blast simply plays on the board. */
let unable = false;

/** Gets the drawing code ready while a game with a Reaper is played, so that its scene starts at once. */
export function usePreparedScenes(state: GameState) {
  const wanted = state.drafts.w.n === "reaper" || state.drafts.b.n === "reaper";
  useEffect(() => {
    if (!wanted || unable || matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const timer = setTimeout(() => {
      loadStage().then(({ warmUp }) => warmUp()).catch(() => {
        unable = true;
      });
    }, 500);
    return () => clearTimeout(timer);
  }, [wanted]);
}

/** The cut scene for the action between two positions, or null if it has none. */
export function sceneBetween(
  old: GameState, now: GameState, motion: Motion, near: Color, playedAgo: number,
): Scene | null {
  if (unable || !motion.blast || playedAgo > TOO_OLD_MS || actionCount(now) - actionCount(old) !== 1) return null;
  const { center } = motion.blast;
  const reaper = old.board[center];
  if (reaper?.type !== "n") return null;
  return {
    old, now, center, near, hit: motion.vanish, color: reaper.color,
    late: playedAgo < IMPACT_MS ? playedAgo : 0,
  };
}

/** The board above this in React must not take presses here as drawing on it. */
const keep = (event: SyntheticEvent) => event.stopPropagation();

/** Covers the screen while the Reaper takes everyone with it. A press or any of the usual keys skips it. */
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

  const { color, late } = scene;
  const stage = useRef<HTMLDivElement>(null);
  const skip = useRef(onSkip);
  skip.current = onSkip;
  useEffect(() => {
    const startedAt = performance.now() - late;
    let stop: (() => void) | null = null;
    let gone = false;
    loadStage().then(({ playReaper }) => {
      if (!gone) stop = playReaper(stage.current!, scene, startedAt);
    }).catch(() => {
      unable = true;
      if (!gone) skip.current();
    });
    return () => {
      gone = true;
      stop?.();
    };
  }, [scene, late]);

  return createPortal(
    <div
      ref={stage}
      className="cut-scene"
      role="dialog"
      aria-modal
      aria-label={`${COLOR_NAME[color]}’s Reaper blasts`}
      data-testid="cut-scene"
      style={{ "--late": `${-late}ms` } as CSSProperties}
      onClick={onSkip}
      onPointerDown={keep}
      onPointerMove={keep}
      onPointerUp={keep}
      onContextMenu={keep}
    >
      <div className="cut-bar cut-bar-top" />
      <div className="cut-bar cut-bar-bottom">
        <span className="font-semibold">{COLOR_NAME[color]}&rsquo;s Reaper</span>
        <button ref={button} className="cursor-pointer underline underline-offset-4">Skip</button>
      </div>
    </div>,
    document.body,
  );
}
