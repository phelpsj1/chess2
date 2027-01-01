import {
  type Action, applyAction, type Draft, draftOptions, type DraftType, type GameState, getResult, isInCheck,
  legalActions,
} from "@/game";
import { candidates, transitionIfLegal } from "@/game/legal";
import { type Level, LEVELS } from "./levels";

/** In hundredths of a pawn. */
const WORTH = { p: 100, n: 320, b: 330, r: 500, q: 950, k: 0 };
/** A flipped rook is only a wall. */
const WALL_WORTH = 150;
const MATE = 100_000;
/** How far a line of captures is followed past the normal depth. */
const CAPTURES_DEEP = 4;
/** Moves this close to the best one may be played instead, so that games differ. */
const NEARLY = 12;

class OutOfTime extends Error {}

/** How good the position is for the player to move, from the pieces and where they stand. */
function evaluate({ board, turn }: GameState): number {
  let score = 0;
  board.forEach((piece, square) => {
    if (!piece) return;
    const rank = piece.color === "w" ? square >> 3 : 7 - (square >> 3);
    const file = square & 7;
    const fromMiddle = Math.max(Math.abs(file - 3.5), Math.abs(rank - 3.5));
    let worth = piece.flipped ? WALL_WORTH : WORTH[piece.type];
    if (piece.type === "p") worth += rank * rank * 2 + (file > 1 && file < 6 ? rank * 4 : 0);
    else if (piece.type === "n" || piece.type === "b") worth += 24 - fromMiddle * 8 - (rank === 0 ? 10 : 0);
    else if (piece.type === "k") worth += rank === 0 ? (file === 6 || file === 2 ? 30 : 0) : -20 * rank;
    score += piece.color === turn ? worth : -worth;
  });
  return score;
}

/** What an action wins at once, for trying the most forcing ones first. */
function gain({ board }: GameState, action: Action): number {
  if (action.type === "blast") return 200;
  if (action.type !== "move") return -50;
  const taken = action.then === undefined ? board[action.to] : null;
  const promoted = action.promotion ? WORTH[action.promotion] : 0;
  return promoted + (taken ? WORTH[taken.type] * 10 - WORTH[board[action.from]!.type] : 0);
}
const forcingFirst = (state: GameState, actions: Action[]) =>
  actions
    .map((action) => ({ action, gain: gain(state, action) }))
    .sort((a, b) => b.gain - a.gain);

/**
 * The score for the player to move, looking `depth` turns ahead and then at captures only.
 * Only scores between `low` and `high` need to be exact.
 */
function search(state: GameState, depth: number, low: number, high: number, stop: () => boolean): number {
  if (stop()) throw new OutOfTime();
  const quiet = depth <= 0 && !state.pending;
  if (quiet) {
    const standing = evaluate(state);
    if (standing >= high || depth <= -CAPTURES_DEEP) return standing;
    low = Math.max(low, standing);
  }
  // Proving a move legal is slow, so it waits until the move is tried.
  let anyLegal = false;
  let skipped = false;
  for (const { action, gain } of forcingFirst(state, candidates(state))) {
    if (quiet && gain <= 0) {
      skipped = true;
      break;
    }
    const next = transitionIfLegal(state, action);
    if (!next) continue;
    anyLegal = true;
    // After choosing a revived queen's tile, the same player moves.
    const score = next.turn === state.turn
      ? search(next, depth, low, high, stop)
      : -search(next, depth - 1, -high, -low, stop);
    if (score >= high) return score;
    low = Math.max(low, score);
  }
  if (!anyLegal) {
    const inCheck = isInCheck(state, state.turn);
    // A quiet position with moves left untried is only worth proving lost when in check.
    const stuck = !skipped || (inCheck && !candidates(state).some((action) => transitionIfLegal(state, action)));
    // Sooner mates score higher, because more depth is left.
    if (stuck) return inCheck ? -MATE - depth : 0;
  }
  return low;
}

/**
 * Picks a legal action for the player to move, thinking further ahead until `stop` says so or the
 * level's depth is reached. Returns null if the game is over.
 */
export function chooseAction(
  state: GameState, random: () => number, stop: () => boolean, level: Level = "hard",
): Action | null {
  const actions = legalActions(state);
  if (actions.length <= 1) return actions[0] ?? null;

  const { depth: deepest, slip } = LEVELS[level];
  // Cubed, so that most turns are careful and a few are not.
  const margin = slip ? Math.max(NEARLY, slip * random() ** 3) : NEARLY;

  let options = forcingFirst(state, actions).map(({ action }) => {
    const next = applyAction(state, action);
    return { action, next, drawn: ["stalemate", "threefold", "fiftyMove"].includes(getResult(next).status), score: 0 };
  });
  for (let depth = 0; depth < deepest; depth++) {
    try {
      let best = -Infinity;
      const scored = options.map((option) => {
        // Anything clearly worse than the best only needs to be known as worse.
        const low = best - margin - 1;
        const score = option.drawn ? 0
          : option.next.turn === state.turn ? search(option.next, depth, low, Infinity, stop)
          : -search(option.next, depth, -Infinity, -low, stop);
        best = Math.max(best, score);
        return { ...option, score };
      });
      options = scored.sort((a, b) => b.score - a.score);
    } catch (error) {
      if (!(error instanceof OutOfTime)) throw error;
      break;
    }
    if (Math.abs(options[0].score) >= MATE / 2) break;
  }
  const good = options.filter(({ score }) => score >= options[0].score - margin);
  return good[Math.floor(random() * good.length)].action;
}

export function chooseDraft(random: () => number): Draft {
  const types: DraftType[] = ["p", "r", "n", "b", "q"];
  return Object.fromEntries(types.map((type) => {
    const options = draftOptions(type);
    return [type, options[Math.floor(random() * options.length)]];
  })) as unknown as Draft;
}
