import { type RefObject, useEffect, useLayoutEffect, useRef } from "react";
import { defaultPieces } from "react-chessboard";
import { type Action, type Color, type GameState, type Square, toName } from "@/game";
import { type Film, filmBetween } from "./ink/film";
import { loadPictures, picturesFor } from "./ink/pictures";
import { drawAct, type Picture } from "./ink/stage";
import type { Ended } from "./labels";
import { type Motion, motionBetween } from "./motion";
import { boardCode } from "./PieceIcon";

/** Kept short so that the next move never has to wait to be seen. */
const SLIDE_MS = 200;
/** For each extra leg of a double jump, a return or a bounce. */
const EXTRA_LEG_MS = 140;
const FADE_MS = 200;
const TILE = 12.5; // percent of the board
/** Room over the board for pieces that rise from the far row, in tiles. */
const ABOVE = 1.3;

interface Props {
  /** The position on the board. */
  shown: GameState;
  /** What the board shows for it, which has premoves carried out. */
  onBoard: GameState;
  /** How the players ended the game themselves, while the board shows its last position. */
  ended: Ended;
  near: Color;
  /** The last move made by dropping a piece, which is already where it should be. */
  dropped: RefObject<Action | null>;
  /** Called when a film starts and ends, for what should wait until it is over. */
  onFilm: (playing: boolean) => void;
}

/**
 * Plays each change of the board on a layer above it. The board underneath already has the new
 * position, so moves can be made while this runs. Plain moves, and all moves back, are a slide. The
 * rest is a film drawn in ink.
 */
export function MoveAnimation({ shown, onBoard, ended, near, dropped, onFilm }: Props) {
  const layer = useRef<HTMLDivElement>(null);
  const kings = useRef<HTMLDivElement>(null);
  const last = useRef({ state: shown, ended });
  const stop = useRef<() => void>(undefined);
  const { drafts } = shown;

  useEffect(() => {
    const [w, b] = kings.current!.querySelectorAll("svg");
    loadPictures(drafts, { w, b });
  }, [drafts]);

  useLayoutEffect(() => {
    const old = last.current;
    const now = { state: shown, ended };
    last.current = now;
    // The server's answer repeats the player's own move, which must not cut its animation short
    const motion = motionBetween(old.state, shown);
    const same = sameBoard(old.state, shown);
    if (!motion && same && old.ended === ended) return;
    // Something newer has happened, so it takes over at once. An animation never holds up the game.
    stop.current?.();
    stop.current = undefined;
    if ((!motion && !same) || matchMedia("(prefers-reduced-motion: reduce)").matches) return;

    const isDropped = dropped.current !== null && dropped.current === shown.lastMove;
    const film = filmBetween(old, now, isDropped);
    const pictures = film && picturesFor([...film.acts.flatMap((act) => act.cast), ...codes(shown)]);
    if (film && pictures) {
      onFilm(true);
      stop.current = playFilm(layer.current!, film, near, pictures, () => onFilm(false));
      return;
    }
    if (!motion) return;
    if (isDropped) {
      // Only what comes after the drop is left to show, such as an Ambusher's return
      const [path, ...others] = motion.slides;
      motion.slides = path && path[0] === path.at(-1) ? [path.slice(1), ...others] : others;
    }
    stop.current = play(layer.current!, motion, old.state, shown, onBoard, near);
    // Only a new position on the board, or the end of the game, starts anything
  }, [shown, ended, near]);

  useLayoutEffect(() => () => {
    stop.current?.();
    onFilm(false); // or the computer would wait for a film that is gone
  }, []);

  return (
    <>
      <div ref={kings} hidden>{defaultPieces.wK()}{defaultPieces.bK()}</div>
      <div ref={layer} aria-hidden data-testid="motion" className="pointer-events-none absolute inset-0 z-10" />
    </>
  );
}

/**
 * Plays a film on a canvas that stands in for the pieces, which are hidden by `data-film` on the board
 * (globals.css). Pressing the board ends it, since that is how a move begins. `onEnd` is called once,
 * also when it is cut short.
 */
function playFilm(
  layer: HTMLElement, film: Film, near: Color, pictures: Map<string, Picture>, onEnd: () => void,
): () => void {
  const board = layer.parentElement!;
  const canvas = document.createElement("canvas");
  const width = Math.round(board.clientWidth * Math.min(2, devicePixelRatio));
  Object.assign(canvas, { width, height: Math.round(width * (1 + ABOVE / 8)) });
  Object.assign(canvas.style, {
    position: "absolute", left: "0", top: `${-ABOVE * TILE}%`, width: "100%", height: `${100 + ABOVE * TILE}%`,
  });
  layer.replaceChildren(canvas);
  board.dataset.film = film.names.join(", ");

  let frame = 0;
  let ended = false;
  const end = () => {
    if (ended) return;
    ended = true;
    board.style.translate = "";
    onEnd();
  };
  const stop = () => {
    cancelAnimationFrame(frame);
    board.removeEventListener("pointerdown", stop, true);
    canvas.remove();
    delete board.dataset.film;
    end();
  };
  board.addEventListener("pointerdown", stop, true);

  const total = film.acts.reduce((sum, act) => sum + act.seconds, 0);
  const show = (seconds: number) => {
    let t = Math.min(seconds, total);
    let i = 0;
    while (i < film.acts.length - 1 && t >= film.acts[i].seconds) t -= film.acts[i++].seconds;
    const shake = drawAct(canvas, film.acts[i], t, near, ABOVE, pictures);
    board.style.translate = shake.x || shake.y ? `${shake.x * TILE}% ${shake.y * TILE}%` : "";
  };
  // The first picture is there before the board can show the new position
  show(film.skips);
  let startedAt: number | null = null;
  const next = (now: number) => {
    startedAt ??= now;
    const seconds = film.skips + (now - startedAt) / 1000;
    if (seconds < total) {
      show(seconds);
      frame = requestAnimationFrame(next);
    } else if (film.stays) {
      show(total);
      end();
    } else stop();
  };
  frame = requestAnimationFrame(next);
  return stop;
}

const codes = (state: GameState) => state.board.map((piece) => piece && boardCode(state, piece));
const sameBoard = (a: GameState, b: GameState) => {
  const other = codes(b);
  return codes(a).every((code, square) => code === other[square]);
};

/** Slides copies of the pieces, and fades the ones that come and go. Returns what ends it at once. */
function play(layer: HTMLElement, motion: Motion, old: GameState, now: GameState, onBoard: GameState, near: Color): () => void {
  const board = layer.parentElement!;
  const running: Animation[] = [];
  const pieceOn = (square: Square) =>
    board.querySelector<HTMLElement>(`[data-square="${toName(square)}"] [data-piece]`);
  const spot = (square: Square) => {
    const [file, rank] = [square % 8, Math.floor(square / 8)];
    return near === "w" ? { x: file, y: 7 - rank } : { x: 7 - file, y: rank };
  };
  const place = (element: HTMLElement, square: Square) => {
    const { x, y } = spot(square);
    Object.assign(element.style, {
      position: "absolute",
      left: `${x * TILE}%`,
      top: `${y * TILE}%`,
      width: `${TILE}%`,
      height: `${TILE}%`,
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
    running.push(element.animate(frames, options));

  // The old pieces are still on the board now, so this is the time to copy the ones that go away
  const oldCodes = codes(old);
  const ghosts = motion.vanish.flatMap((square) => {
    const piece = pieceOn(square);
    return piece && piece.dataset.piece === oldCodes[square] ? [{ square, element: copy(piece) }] : [];
  });

  /** A piece of the new position. Null if a premove has put another one there, or taken it away. */
  const nowCodes = codes(now);
  const newPieceOn = (square: Square) => {
    const piece = pieceOn(square);
    return piece?.dataset.piece === nowCodes[square] ? piece : null;
  };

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
      animate(element, [{ opacity: 1, transform: "none" }, { opacity: 0, transform: "scale(0.7)" }], {
        // Starts to go just before it is hit
        delay: Math.max(0, at - FADE_MS / 4),
        duration: at > 0 ? FADE_MS / 2 : FADE_MS,
        fill: "both",
        easing: "ease-out",
      });
    }
    for (const square of motion.appear) {
      const piece = newPieceOn(square);
      if (piece) {
        animate(piece, [{ opacity: 0, transform: "scale(0.6)" }, { opacity: 1, transform: "none" }], {
          duration: FADE_MS,
          easing: "ease-out",
        });
      }
    }
    for (const square of motion.flips) {
      const piece = newPieceOn(square);
      if (piece) {
        animate(piece, [{ transform: "rotate(-180deg)" }, { transform: "none" }], {
          duration: SLIDE_MS + EXTRA_LEG_MS,
          easing: "ease-in-out",
        });
      }
    }
    for (const path of motion.slides) {
      const target = path.at(-1)!;
      const piece = newPieceOn(target);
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
    // Rejects when stopped early, which has already cleared the layer
    Promise.all(running.map((animation) => animation.finished)).then(() => layer.replaceChildren(), () => {});
  }

  // The board puts the pieces in place slightly later. Watching for it starts this before they are painted.
  const boardCodes = codes(onBoard);
  const ready = () =>
    boardCodes.every((code, square) => (pieceOn(square)?.dataset.piece ?? null) === code);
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

  return () => {
    watcher.disconnect();
    for (const animation of running) animation.cancel();
    layer.replaceChildren();
  };
}
