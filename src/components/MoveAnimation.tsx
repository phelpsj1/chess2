import { type RefObject, useEffect, useLayoutEffect, useRef, useState } from "react";
import { type Action, type Color, type GameState, type Square, toName } from "@/game";
import { CutScene, IMPACT_MS, type Scene, SCENE_MS, sceneBetween, usePreparedScenes } from "./CutScene";
import { type Motion, motionBetween } from "./motion";
import { boardCode } from "./PieceIcon";

/** Kept short so that the next move never has to wait to be seen. */
const SLIDE_MS = 200;
/** For each extra leg of a double jump, a return or a bounce. */
const EXTRA_LEG_MS = 140;
const FADE_MS = 200;
const BLAST_MS = 420;
const TILE = 12.5; // percent of the board

interface Props {
  /** The position on the board. */
  shown: GameState;
  near: Color;
  /** The last move made by dropping a piece, which is already where it should be. */
  dropped: RefObject<Action | null>;
  /** The board follows the game, rather than showing an earlier position. Only then are there cut scenes. */
  live: boolean;
  /** How long ago the last move was played, for joining a cut scene where the other screens are. */
  playedAgo: number;
  /** Called when a cut scene starts and ends. */
  onScene: (playing: boolean) => void;
}

/**
 * Plays each change of the board as copies of the pieces on a layer above it. The board underneath
 * already has the new position, so moves can be made while this runs.
 */
export function MoveAnimation({ shown, near, dropped, live, playedAgo, onScene }: Props) {
  const layer = useRef<HTMLDivElement>(null);
  const last = useRef({ shown, live });
  const playing = useRef<Playing>(undefined);
  const [scene, setScene] = useState<Scene | null>(null);
  usePreparedScenes(shown);
  const showScene = (next: Scene | null) => {
    setScene(next);
    onScene(next !== null);
  };

  useLayoutEffect(() => {
    const { shown: old, live: wasLive } = last.current;
    last.current = { shown, live };
    // The server's answer repeats the player's own move, which must not cut its animation short
    const motion = motionBetween(old, shown);
    if (!motion && sameBoard(old, shown)) return;
    // Something newer has happened, so it takes over at once. A cut scene never holds up the game.
    playing.current?.stop();
    playing.current = undefined;
    if (scene) showScene(null);
    if (!motion || matchMedia("(prefers-reduced-motion: reduce)").matches) return;

    if (dropped.current && dropped.current === shown.lastMove) {
      // Only what comes after the drop is left to show, such as an Ambusher's return
      const [path, ...others] = motion.slides;
      motion.slides = path && path[0] === path.at(-1) ? [path.slice(1), ...others] : others;
    }
    const next = live && wasLive ? sceneBetween(old, shown, motion, near, playedAgo) : null;
    if (next) showScene(next);
    // The blast on the board waits under the cut scene until it lifts
    playing.current = play(layer.current!, motion, old, shown, near, next ? IMPACT_MS - next.late : 0);
    // Only a new position on the board starts anything
  }, [shown, near]);

  useLayoutEffect(() => () => {
    playing.current?.stop();
    onScene(false); // or the computer would wait for a scene that is gone
  }, []);

  useEffect(() => {
    if (!scene) return;
    const timer = setTimeout(() => showScene(null), SCENE_MS - scene.late);
    return () => clearTimeout(timer);
  }, [scene]);

  return (
    <>
      <div
        ref={layer}
        aria-hidden
        data-testid="motion"
        className="pointer-events-none absolute inset-0 z-10 overflow-hidden"
      />
      {scene && (
        <CutScene
          scene={scene}
          onSkip={() => {
            showScene(null);
            playing.current?.skipWait();
          }}
        />
      )}
    </>
  );
}

const codes = (state: GameState) => state.board.map((piece) => piece && boardCode(state, piece));
const sameBoard = (a: GameState, b: GameState) => {
  const other = codes(b);
  return codes(a).every((code, square) => code === other[square]);
};

interface Playing {
  /** Ends the animation at once. */
  stop: () => void;
  /** Starts it now if it is still waiting. */
  skipWait: () => void;
}

/** Starts an animation after `wait` milliseconds. Until then the old pieces stay in view. */
function play(
  layer: HTMLElement, motion: Motion, old: GameState, now: GameState, near: Color, wait: number,
): Playing {
  const board = layer.parentElement!;
  const running: Animation[] = [];
  const pieceOn = (square: Square) =>
    board.querySelector<HTMLElement>(`[data-square="${toName(square)}"] [data-piece]`);
  const spot = (square: Square) => {
    const [file, rank] = [square % 8, Math.floor(square / 8)];
    return near === "w" ? { x: file, y: 7 - rank } : { x: 7 - file, y: rank };
  };
  const place = (element: HTMLElement, square: Square, reach = 0) => {
    const { x, y } = spot(square);
    Object.assign(element.style, {
      position: "absolute",
      left: `${(x - reach) * TILE}%`,
      top: `${(y - reach) * TILE}%`,
      width: `${(2 * reach + 1) * TILE}%`,
      height: `${(2 * reach + 1) * TILE}%`,
    });
    layer.append(element);
    return element;
  };
  const copy = (piece: HTMLElement) => {
    const element = document.createElement("div");
    element.append(...[...piece.childNodes].map((node) => node.cloneNode(true)));
    return element;
  };
  const animate = (element: Element, frames: Keyframe[], options: KeyframeAnimationOptions) =>
    running.push(element.animate(frames, {
      ...options,
      delay: wait + Number(options.delay ?? 0),
      fill: wait > 0 ? "both" : options.fill,
    }));

  // The old pieces are still on the board now, so this is the time to copy the ones that go away
  const oldCodes = codes(old);
  const ghosts = motion.vanish.flatMap((square) => {
    const piece = pieceOn(square);
    return piece && piece.dataset.piece === oldCodes[square] ? [{ square, element: copy(piece) }] : [];
  });

  const slideTime = (path: Square[]) => SLIDE_MS + (path.length - 2) * EXTRA_LEG_MS;
  /** When a sliding piece gets to a tile, or the end of the slides if none stops there. */
  const reachedAt = (square: Square) => {
    for (const path of motion.slides) {
      const stopAt = path.indexOf(square, 1);
      if (stopAt > 0) return (slideTime(path) * stopAt) / (path.length - 1);
    }
    return Math.max(0, ...motion.slides.map(slideTime));
  };

  function start() {
    for (const { square, element } of ghosts) {
      place(element, square);
      const at = reachedAt(square);
      const end = { opacity: 0, transform: motion.blast ? "scale(1.35)" : "scale(0.7)" };
      animate(element, [{ opacity: 1, transform: "none" }, end], {
        // Starts to go just before it is hit
        delay: motion.blast ? 60 : Math.max(0, at - FADE_MS / 4),
        duration: motion.blast ? BLAST_MS - 60 : at > 0 ? FADE_MS / 2 : FADE_MS,
        fill: "both",
        easing: "ease-out",
      });
    }
    for (const square of motion.appear) {
      const piece = pieceOn(square);
      if (piece) {
        animate(piece, [{ opacity: 0, transform: "scale(0.6)" }, { opacity: 1, transform: "none" }], {
          duration: FADE_MS,
          easing: "ease-out",
        });
      }
    }
    for (const square of motion.flips) {
      const piece = pieceOn(square);
      if (piece) {
        animate(piece, [{ transform: "rotate(-180deg)" }, { transform: "none" }], {
          duration: SLIDE_MS + EXTRA_LEG_MS,
          easing: "ease-in-out",
        });
      }
    }
    for (const path of motion.slides) {
      const target = path.at(-1)!;
      const piece = pieceOn(target);
      if (!piece) continue;
      const end = spot(target);
      const frames = path.map((square) => {
        const { x, y } = spot(square);
        return { transform: `translate(${(x - end.x) * 100}%, ${(y - end.y) * 100}%)`, easing: "ease-in-out" };
      });
      const duration = slideTime(path);
      animate(place(copy(piece), target), frames, { duration, fill: "both" });
      // The real piece waits unseen on its tile, where it can already be pressed
      animate(piece, [{ opacity: 0 }, { opacity: 0 }], { duration });
    }
    if (motion.blast) {
      const flash = document.createElement("div");
      flash.style.background =
        "radial-gradient(closest-side, rgb(255 244 200 / 0.95), rgb(255 170 50 / 0.8) 45%, rgb(214 80 30 / 0.5) 75%, transparent)";
      place(flash, motion.blast.center, motion.blast.radius);
      animate(flash, [
        { transform: "scale(0.15)", opacity: 1 },
        { transform: "scale(1.1)", opacity: 0.9, offset: 0.45 },
        { transform: "scale(1.25)", opacity: 0 },
      ], { duration: BLAST_MS, fill: "both", easing: "ease-out" });
    }
    // Rejects when stopped early, which has already cleared the layer
    Promise.all(running.map((animation) => animation.finished)).then(() => layer.replaceChildren(), () => {});
  }

  // The board puts the pieces in place slightly later. Watching for it starts this before they are painted.
  const nowCodes = codes(now);
  const ready = () =>
    nowCodes.every((code, square) => (pieceOn(square)?.dataset.piece ?? null) === code);
  const watcher = new MutationObserver(() => {
    if (!ready()) return;
    watcher.disconnect();
    start();
  });
  if (ready()) start();
  else {
    watcher.observe(board, {
      subtree: true, childList: true, attributes: true, attributeFilter: ["data-piece"],
    });
  }

  return {
    stop() {
      watcher.disconnect();
      for (const animation of running) animation.cancel();
      layer.replaceChildren();
    },
    skipWait() {
      for (const animation of running) {
        if (Number(animation.currentTime) < wait) animation.currentTime = wait;
      }
    },
  };
}
