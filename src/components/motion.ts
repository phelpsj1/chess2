import { type Action, bounceTile, type GameState, type Square, variantOf } from "@/game";
import { boardCode } from "./PieceIcon";

/** What to animate when the board goes from one position to another. Tiles are board squares. */
export interface Motion {
  /** Pieces that travel, with every tile where they land or turn. The last is where they now stand. */
  slides: Square[][];
  /** Pieces of the old position that are gone. */
  vanish: Square[];
  /** Pieces of the new position that came from nowhere. */
  appear: Square[];
  /** Rooks that turned over. */
  flips: Square[];
  blast: { center: Square; radius: number } | null;
}

/** More actions than this at once is a jump through the game, which is not animated. */
const MAX_ACTIONS = 2;

/** The tiles each moving piece goes through. */
function routes(before: GameState, action: Action): Square[][] {
  if (action.type === "swap") return [[action.from, action.to], [action.to, action.from]];
  if (action.type === "swapSacrifice") return [[action.from, action.to]];
  if (action.type !== "move") return [];
  const { from, to } = action;
  const type = before.board[from]?.type;
  if (action.returnHome) return [[from, to, from]];
  if (action.then !== undefined) return [[from, to, action.then]];
  if (type === "k" && Math.abs(to - from) === 2) {
    return [[from, to], to > from ? [from + 3, from + 1] : [from - 4, from - 1]];
  }
  const bounce = type === "b" ? bounceTile(before, from, to) : null;
  return [bounce === null ? [from, to] : [from, bounce, to]];
}

function forwardMotion(before: GameState, after: GameState, action: Action): Motion {
  const code = (state: GameState, square: Square) => {
    const piece = state.board[square];
    return piece && boardCode(state, piece);
  };
  const slides = routes(before, action).filter(
    (path) => before.board[path[0]] && after.board[path.at(-1)!],
  );
  const left = new Set(slides.map((path) => path[0]));
  const reached = new Set(slides.map((path) => path.at(-1)!));
  const motion: Motion = { slides, vanish: [], appear: [], flips: [], blast: null };

  for (let square = 0; square < 64; square++) {
    const [old, now] = [before.board[square], after.board[square]];
    // A Saint can bring back a Saint on its own tile, which leaves the board looking the same
    const replaced = action.type === "revive" && action.bishops.includes(square);
    const changed = code(before, square) !== code(after, square) || replaced;
    if (old && now?.flipped && !old.flipped) {
      motion.flips.push(square);
      continue;
    }
    if (old && !left.has(square) && (changed || reached.has(square))) motion.vanish.push(square);
    if (now && !reached.has(square) && (changed || left.has(square))) motion.appear.push(square);
  }
  if (action.type === "blast") {
    const radius = variantOf(before, before.board[action.from]!).blastRadius;
    if (radius) motion.blast = { center: action.from, radius };
  }
  return motion;
}

/** How many actions led to a position. */
export const actionCount = (state: GameState) => state.log?.length ?? state.history.length;

/** The animation from one position of a game to another, or null to simply show it. */
export function motionBetween(old: GameState, now: GameState): Motion | null {
  const steps = actionCount(now) - actionCount(old);
  if (steps === 0 || Math.abs(steps) > MAX_ACTIONS) return null;
  const [before, after] = steps > 0 ? [old, now] : [now, old];
  let action = after.lastMove;
  // Reviving a queen takes two actions but is shown as one turn
  if (action?.type === "chooseReviveTile" && Math.abs(steps) === 2) action = after.log?.at(-2) ?? action;
  if (!action || (action.type === "blast" && !before.board[action.from])) return null;

  const motion = forwardMotion(before, after, action);
  if (steps > 0) return motion;
  return {
    slides: motion.slides.map((path) => path.toReversed()),
    vanish: motion.appear,
    appear: motion.vanish,
    flips: motion.flips,
    blast: null,
  };
}
