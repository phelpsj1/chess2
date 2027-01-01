import { type CSSProperties, type ReactNode, useEffect, useMemo, useRef, useState } from "react";
import { Chessboard, type PositionDataType } from "react-chessboard";
import {
  type Action, blastArea, type Color, finishingBlasts, fromName,
  type GameState, getResult, legalActions, type MoveAction, type Square, toName, variantOf,
} from "@/game";
import { type Level, LEVELS } from "@/computer/levels";
import { ArmyList } from "./DraftScreen";
import { FeedbackButton } from "./FeedbackButton";
import { GameOverPopup } from "./GameOverPopup";
import { useHoldRefresh } from "./hotRefresh";
import { MoveAnimation } from "./MoveAnimation";
import { COLOR_NAME, type Ended, endText, PIECE_NAME } from "./labels";
import { MoveHistory } from "./MoveHistory";
import { moveRecord } from "./moveRecord";
import type { MarkColor } from "./marks";
import { landing, movesBetween, type Premove, premovesFrom } from "./premove";
import { useMarks } from "./useMarks";
import { usePremove } from "./usePremove";
import { useStartAtTop } from "./useStartAtTop";
import { boardCode, boardPieces, PieceIcon } from "./PieceIcon";
import { PromotionPicker } from "./PromotionPicker";

const isPromotion = (action: Action): action is MoveAction =>
  action.type === "move" && action.promotion !== undefined;

const isSwap = (action: Action) => action.type === "swap" || action.type === "swapSacrifice";

/** Leaves the last move on show for a moment before the result covers it. */
const RESULT_DELAY_MS = 900;

/** Tiles an action touched, for showing the last turn. */
function touched(action: Action | null): Square[] {
  if (!action) return [];
  if (action.type === "move") return [action.from, action.then ?? action.to];
  if (action.type === "swap" || action.type === "swapSacrifice") return [action.from, action.to];
  if (action.type === "revive") return action.bishops;
  if (action.type === "chooseReviveTile") return [action.tile];
  return [action.from];
}

const fill = (color: string): string => `linear-gradient(${color}, ${color})`;
const LAST = fill("rgb(214 178 54 / 0.35)");
const SELECTED = fill("rgb(214 178 54 / 0.7)");
/** A move lined up for a later turn. */
const PREMOVE = fill("rgb(222 66 56 / 0.62)");
const DANGER = fill("rgb(200 48 48 / 0.45)");
const PICKABLE = fill("rgb(20 130 110 / 0.55)");
const MOVE_DOT = "radial-gradient(circle, rgb(16 60 52 / 0.55) 21%, transparent 23%)";
const CAPTURE_RING = "radial-gradient(circle, transparent 60%, rgb(16 60 52 / 0.6) 62%)";

const TILE_MARK: Record<MarkColor, string> = {
  red: fill("rgb(235 97 80 / 0.8)"),
  yellow: fill("rgb(255 170 0 / 0.8)"),
  green: fill("rgb(120 170 60 / 0.8)"),
  blue: fill("rgb(82 160 220 / 0.8)"),
};
const ARROW: Record<MarkColor, string> = {
  red: "#e0402f",
  yellow: "#ff9f00",
  green: "#5f9a1c",
  blue: "#2f8fd8",
};

interface Props {
  state: GameState;
  /** Whose pieces this screen may move. `both` is two people sharing one device. */
  viewer: Color | "both" | null;
  /** The computer's level, when it is the opponent. */
  computer?: Level;
  /** A finished game opened to look through, so nothing announces the result. */
  review?: boolean;
  onAction: (action: Action) => void;
  /** A request is on its way, so an action now would be lost. */
  busy?: boolean;
  /** Called when a film of the last move starts and ends. */
  onFilm?: (playing: boolean) => void;
  /** How the players ended the game themselves, outside the rules engine. */
  ended?: Ended;
  /** Something to answer, shown right under the board on phones. */
  prompt?: ReactNode;
  /** What to do once the game is over. In the result popup, then under the board once that is closed. */
  next?: ReactNode;
  /** Extra controls below the powers. */
  children?: ReactNode;
}

export function GameScreen({ state, viewer, computer, review, onAction, busy, onFilm, ended, prompt, next, children }: Props) {
  useStartAtTop();
  const [chosen, setSelected] = useState<Square | null>(null);
  const [swapping, setSwapping] = useState(false);
  /** Moves that share a landing tile, waiting for the player to pick one. */
  const [choices, setChoices] = useState<Action[]>([]);
  /** A special action waiting for confirmation. */
  const [unconfirmed, setUnconfirmed] = useState<Action | null>(null);

  /** The number of turns played in the earlier position on the board. Null follows the game. */
  const [lookingAt, setLookingAt] = useState<number | null>(null);

  /** The last move made by dropping a piece, which is already where it should be. */
  const dropped = useRef<Action | null>(null);

  const record = useMemo(() => moveRecord(state), [state]);
  const turnCount = record?.turns.length ?? 0;
  const past = record !== null && lookingAt !== null && lookingAt < turnCount;
  /** The position on the board: the game as it stands, or an earlier one. */
  const shown = !past ? state : lookingAt === 0 ? record.start : record.turns[lookingAt - 1].state;

  const actions = useMemo(() => legalActions(state), [state]);
  const result = useMemo(() => getResult(state), [state]);
  const canAct =
    !past && result.status === "playing" && !ended && (viewer === "both" || viewer === state.turn);
  const over = result.status !== "playing" || !!ended;
  /** Blasts the winner may still set off to destroy the king. The result waits for one. */
  const finishers = useMemo(() => (ended || review ? [] : finishingBlasts(state)), [state, ended, review]);
  const finishing = finishers.length > 0;
  const winner: Color = state.turn === "w" ? "b" : "w";
  const canFinish = finishing && !past && (viewer === "both" || viewer === winner);
  const [resultPopup, setResultPopup] = useState<"waiting" | "open" | "closed">("waiting");
  const [feedbackAsked, setFeedbackAsked] = useState(0);
  const [inFilm, setInFilm] = useState(false);
  const { premoves, seen, premoving, addPremove, cancelPremoves } = usePremove({
    state, viewer, open: !past && !over && !review, ready: !busy && !inFilm, onTurn: playPremove,
  });
  /** What the board shows. Pieces already stand where the premoves will take them. */
  const onBoard = past ? shown : seen;
  /** Whose pieces can be picked up now, to move them or to line up a move. */
  const mover: Color | null = canAct && !state.pending ? state.turn : premoving ? (viewer as Color) : null;
  const own = (square: Square) => mover !== null && seen.board[square]?.color === mover;
  // A piece picked up during the opponent's turn stays so in the next one, unless it was taken
  const selected = chosen !== null && own(chosen) ? chosen : null;
  // The server can refuse the last move, or a new game can begin
  useEffect(() => () => setResultPopup("waiting"), [over]);
  useEffect(() => {
    if (!over || review || inFilm || finishing || resultPopup !== "waiting") return;
    const timer = setTimeout(() => setResultPopup("open"), RESULT_DELAY_MS);
    return () => clearTimeout(timer);
  }, [over, review, inFilm, finishing, resultPopup]);
  const [near, far]: Color[] = viewer === "b" ? ["b", "w"] : ["w", "b"];
  const { marks, preview, drawing, setDrawing, clear, handlers } = useMarks(shown, near);
  const drawn = preview !== null || marks.arrows.length > 0 || Object.keys(marks.tiles).length > 0;
  useHoldRefresh(past || drawn || selected !== null || premoves.length > 0 || choices.length > 0 || unconfirmed !== null || inFilm);

  function select(square: Square | null) {
    setSelected(square);
    setSwapping(false);
    setChoices([]);
    setUnconfirmed(null);
  }

  function look(at: number) {
    select(null);
    setLookingAt(at < turnCount ? at : null);
  }

  function play(action: Action) {
    onAction(action);
    select(null);
  }

  /** Plays the move from one tile to another, or asks which one if there are several. */
  function tryMove(from: Square, to: Square, byDrop = false): boolean {
    const matches = movesBetween(actions, from, to);
    if (matches.length === 1) {
      if (byDrop) dropped.current = matches[0];
      play(matches[0]);
      return true;
    }
    if (matches.length > 1) ask(from, matches);
    return false;
  }

  function ask(from: Square, moves: MoveAction[]) {
    select(from);
    setChoices(moves);
    setDrawing(false); // a premove can get here while marking the board
  }

  function playPremove({ from, to, promotion }: Premove): boolean {
    const matches = movesBetween(actions, from, to).filter((move) => move.promotion === promotion);
    if (matches.length > 1) ask(from, matches);
    if (matches.length !== 1) return false;
    dropped.current = matches[0]; // the board already shows it there
    onAction(matches[0]); // not `play`, which would let go of a piece picked up for the next premove
    return true;
  }

  /** Lines up a move from one tile to another, or asks what the pawn becomes. */
  function tryPremove(from: Square, to: Square) {
    const matches = premovesFrom(seen, from).filter((move) => move.to === to);
    if (matches.length > 1) return ask(from, matches.map((move) => ({ type: "move", ...move })));
    select(null);
    if (matches.length === 1) addPremove(matches[0]);
  }

  function pickPromotion(move: MoveAction) {
    if (premoving) {
      addPremove({ from: move.from, to: move.to, promotion: move.promotion });
      return select(null);
    }
    // The player's turn can begin while a premove's choice is open
    const legal = movesBetween(actions, move.from, move.to).find((a) => a.promotion === move.promotion);
    if (legal) play(legal);
    else select(null);
  }

  function clickSquare(square: Square) {
    clear();
    const finisher = canFinish && finishers.find((a) => a.type === "blast" && a.from === square);
    if (finisher) return play(finisher);
    if (canAct && state.pending) {
      const pick = actions.find((a) => a.type === "chooseReviveTile" && a.tile === square);
      if (pick) play(pick);
      else cancelPremoves();
      return;
    }
    if (premoving) {
      if (selected !== null && landingTiles.has(square)) return tryPremove(selected, square);
      if (selected === null && !own(square)) cancelPremoves();
      return select(own(square) && square !== selected ? square : null);
    }
    if (swapping) {
      const swap = actions.find(
        (a) => isSwap(a) && a.from === selected && a.to === square,
      );
      if (swap) return play(swap);
    } else if (selected !== null && landingTiles.has(square)) {
      tryMove(selected, square);
      return;
    }
    select(own(square) && square !== selected ? square : null);
  }

  const landingTiles = new Set(
    selected === null || swapping
      ? []
      : premoving
      ? premovesFrom(seen, selected).map((move) => move.to)
      : actions.flatMap((a) => (a.type === "move" && a.from === selected ? [landing(a)!] : [])),
  );
  const promotions = mover ? choices.filter(isPromotion) : [];
  const specials = actions.filter((a) =>
    a.type === "revive"
      ? selected !== null && a.bishops.includes(selected)
      : (a.type === "flip" || a.type === "blast") && a.from === selected,
  );
  /** The tiles this piece can trade places with, where the other piece lives or where it dies. */
  const swapsBy = (type: "swap" | "swapSacrifice") =>
    actions.flatMap((a) => (a.type === type && a.from === selected ? [a.to] : []));
  const [swaps, deadlySwaps] = [swapsBy("swap"), swapsBy("swapSacrifice")];

  // Highlights, listed with the topmost first on each tile
  const layers: Record<string, string[]> = {};
  const paint = (squares: Iterable<Square>, layer: string) => {
    if (past && layer !== LAST) return; // the other marks belong to the current position
    for (const square of squares) (layers[toName(square)] ??= []).push(layer);
  };
  if (!unconfirmed) {
    for (const square of landingTiles) paint([square], seen.board[square] ? CAPTURE_RING : MOVE_DOT);
  }
  if (state.pending) paint(state.pending.tiles, PICKABLE);
  if (canFinish) paint(finishers.flatMap(touched), PICKABLE);
  if (swapping) {
    paint(swaps, PICKABLE);
    paint(deadlySwaps, DANGER);
  }
  if (unconfirmed?.type === "revive") paint(unconfirmed.bishops, PICKABLE);
  if (selected !== null) paint([selected], SELECTED);
  paint(new Set(premoves.flatMap(({ from, to }) => [from, to])), PREMOVE);
  if (unconfirmed?.type === "blast") {
    paint(blastArea(unconfirmed.from, radiusOf(state, unconfirmed.from)!), DANGER);
  }
  paint(touched(shown.lastMove), LAST);
  for (const [name, color] of Object.entries(marks.tiles)) {
    (layers[name] ??= []).unshift(TILE_MARK[color]);
  }
  const squareStyles: Record<string, CSSProperties> = Object.fromEntries(
    Object.entries(layers).map(([name, images]) => [name, { backgroundImage: images.join(", ") }]),
  );

  // An arrow being drawn over one already there stands in for it
  const arrows = [
    ...marks.arrows.filter((arrow) => arrow.from !== preview?.from || arrow.to !== preview.to),
    ...(preview ? [preview] : []),
  ].map(({ from, to, color }) => ({ startSquare: from, endSquare: to, color: ARROW[color] }));

  const position: PositionDataType = {};
  onBoard.board.forEach((piece, square) => {
    if (piece) position[toName(square)] = { pieceType: boardCode(onBoard, piece) };
  });

  return (
    <main className="mx-auto grid max-w-6xl gap-x-6 gap-y-2 px-4 py-2 wide:grid-cols-[minmax(0,1fr)_minmax(0,22rem)] wide:grid-rows-[auto_1fr] lg:gap-y-5 lg:py-8 short:grid-cols-[auto_minmax(0,1fr)] short:py-1">
      <div className="row-start-2 mx-auto w-full max-w-[calc(100dvh-10rem)] min-w-0 wide:row-span-2 wide:row-start-1 short:w-[calc(100dvh-5rem)] short:max-w-[60vw]">
        <DeadPieces state={shown} color={far} />
        <div
          data-testid="board"
          className="relative mb-4 select-none"
          onContextMenu={(event) => event.preventDefault()}
          {...handlers}
          onPointerDown={(event) => {
            // The right button takes back premoves before it draws anything
            if (event.button === 2 && premoves.length > 0) {
              cancelPremoves();
              select(null);
            } else handlers.onPointerDown(event);
          }}
        >
          <Coordinates near={near} />
          <Chessboard
            options={{
              id: "game",
              boardOrientation: near === "w" ? "white" : "black",
              position,
              pieces: boardPieces,
              squareStyles,
              lightSquareStyle: { backgroundColor: "#e6ebe4" },
              darkSquareStyle: { backgroundColor: "#7f9c8f" },
              showNotation: false,
              showAnimations: false, // MoveAnimation does it, because the board only guesses what moved
              allowDrawingArrows: false, // useMarks does it, so it works by touch and marks tiles too
              arrows,
              canDragPiece: ({ square }) => square !== null && own(fromName(square)),
              onPieceDrag: ({ square }) => {
                clear();
                if (square) select(fromName(square));
              },
              onPieceDrop: ({ sourceSquare, targetSquare }) => {
                if (targetSquare === null) return false;
                const [from, to] = [fromName(sourceSquare), fromName(targetSquare)];
                if (!premoving) return tryMove(from, to, true);
                if (from !== to) tryPremove(from, to);
                return false; // the new position puts it there
              },
              onSquareClick: ({ square }) => clickSquare(fromName(square)),
            }}
          />
          <MoveAnimation
            shown={shown}
            onBoard={onBoard}
            near={near}
            dropped={dropped}
            ended={past ? null : (ended ?? null)}
            onFilm={(playing) => {
              setInFilm(playing);
              // Films of old moves are no reason for the computer to wait
              if (!past || !playing) onFilm?.(playing);
            }}
          />
          {promotions.length > 0 && (
            <PromotionPicker
              moves={promotions}
              at={promotions[0].to}
              near={near}
              color={mover!}
              draft={state.drafts[mover!]}
              onPick={pickPromotion}
              onCancel={() => select(null)}
            />
          )}
          {/* Keeps presses from moving pieces or scrolling the page. */}
          {drawing && <div className="absolute inset-0 z-30 cursor-crosshair touch-none" />}
        </div>
        {/* The premove line stands in for the dead pieces, so that nothing on the page moves. */}
        <div className="relative">
          <div className={premoves.length > 0 ? "invisible" : undefined}><DeadPieces state={shown} color={near} /></div>
          <div role="status" data-testid="premove" className="absolute inset-0 flex items-center gap-3 text-sm">
            {premoves.length > 0 && (
              <>
                <span>
                  {premoves.length === 1
                    ? `Premove set: ${toName(premoves[0].from)} to ${toName(premoves[0].to)}`
                    : `${premoves.length} premoves set`}
                </span>
                <button
                  className="-my-3 cursor-pointer px-2 py-3 font-medium text-accent underline focus-visible:outline-2 focus-visible:outline-accent"
                  onClick={cancelPremoves}
                >
                  Cancel
                </button>
              </>
            )}
          </div>
        </div>
      </div>

      <aside className="contents">
        <div aria-live="polite" className="flex items-baseline justify-between gap-3 wide:col-start-2">
          <h1 data-testid="headline" className="text-xl lg:text-2xl font-semibold tracking-tight">
            {endText(result, ended) ?? headline(state, viewer)}
          </h1>
          {computer && <p className="shrink-0 text-sm text-muted">Computer: {LEVELS[computer].name}</p>}
        </div>

        <div className="space-y-5 wide:col-start-2">
        <div aria-live="polite" className="empty:hidden">{prompt}</div>
        {finishing && !past && (
          <div aria-live="polite">
            {canFinish ? (
              <>
                <p>{viewer === "both" ? `${COLOR_NAME[winner]}, finish` : "Finish"} it: blow up the king.</p>
                <div className="mt-3 flex flex-wrap gap-2">
                  {finishers.map((action) => {
                    const { label } = describe(state, action);
                    return <button key={label} className="btn-primary" onClick={() => play(action)}>{label}</button>;
                  })}
                </div>
              </>
            ) : (
              <p>{COLOR_NAME[winner]} can now blow up the king.</p>
            )}
          </div>
        )}
        {over && (finishing || resultPopup === "closed") && <div className="empty:hidden">{next}</div>}
        {drawing && (
          <div className="flex flex-wrap items-center gap-2">
            <p className="w-full">Tap a tile to mark it, or drag to draw an arrow. Only you see this.</p>
            <button className="btn-primary" onClick={() => setDrawing(false)}>Done</button>
            <button className="btn" onClick={clear}>Clear</button>
          </div>
        )}
        {canAct && !premoving && !drawing && <ActionPanel
          state={state}
          selected={selected}
          swapping={swapping}
          choices={promotions.length > 0 ? [] : choices}
          unconfirmed={unconfirmed}
          specials={specials}
          canSwap={swaps.length + deadlySwaps.length > 0}
          swapKills={deadlySwaps.length > 0}
          onPlay={play}
          onAsk={setUnconfirmed}
          onSwap={() => setSwapping(true)}
          onCancel={() => select(selected)}
        />}

        {record && (
          <MoveHistory
            turns={record.turns}
            at={past ? lookingAt : turnCount}
            onGo={look}
            busy={inFilm}
            drawing={drawing}
            onDraw={() => {
              select(null);
              setDrawing(!drawing);
            }}
          />
        )}
        {past && (
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p>You’re looking at an earlier position.</p>
            <button className="btn-primary" onClick={() => look(turnCount)}>Back to the game</button>
          </div>
        )}

        {(["w", "b"] as const).map((color) => (
          <details key={color} className="border-t border-line pt-3">
            <summary className="cursor-pointer font-medium">{COLOR_NAME[color]}&rsquo;s powers</summary>
            <div className="mt-3"><ArmyList color={color} draft={state.drafts[color]} /></div>
          </details>
        ))}

        <div className="flex flex-wrap items-end justify-between gap-3">
          {children}
          <FeedbackButton
            asked={feedbackAsked}
            game={{
              drafts: state.drafts,
              log: state.log,
              viewer,
              computer: computer !== undefined,
              ended,
              lookingAt: past ? lookingAt : null,
            }}
          />
        </div>
        </div>
      </aside>
      {over && resultPopup === "open" && (
        <GameOverPopup
          result={result}
          ended={ended}
          viewer={viewer}
          onClose={() => setResultPopup("closed")}
          onFeedback={() => {
            setResultPopup("closed");
            setFeedbackAsked((times) => times + 1);
          }}
        >
          {next}
        </GameOverPopup>
      )}
    </main>
  );
}

function radiusOf(state: GameState, square: Square): number | undefined {
  return variantOf(state, state.board[square]!).blastRadius;
}

function headline(state: GameState, viewer: Props["viewer"]): string {
  const mine = viewer === state.turn;
  if (state.pending) {
    if (mine) return "Choose where your opponent’s queen returns";
    if (viewer !== "both") return `${COLOR_NAME[state.turn]} is choosing where the queen returns`;
    return `${COLOR_NAME[state.turn]}, choose where ${COLOR_NAME[state.pending.color]}’s queen returns`;
  }
  return mine ? "Your turn" : `${COLOR_NAME[state.turn]} to move`;
}

function choiceLabel(action: Action): string {
  if (action.type !== "move") return "";
  return action.returnHome
    ? `Capture and return to ${toName(action.from)}`
    : `Capture and stay on ${toName(action.to)}`;
}

/** Button text and warning for a special action. */
function describe(state: GameState, action: Action): { label: string; warning: string } {
  switch (action.type) {
    case "flip":
      return {
        label: "Flip rook",
        warning: "This is permanent. The rook can never move, attack or be taken again.",
      };
    case "blast":
      return {
        label: `Blast ${toName(action.from)}`,
        warning: `Destroys this piece and everything on the marked tiles${state.board.some((p) => p?.flipped) ? ", except flipped rooks" : ""}.`,
      };
    case "revive": {
      const piece = PIECE_NAME[state.lastCapture!.type];
      const tiles = action.bishops.map(toName);
      return tiles.length === 2
        ? {
            label: `Revive ${piece} (${tiles.join(" and ")})`,
            warning: `Sacrifices the bishops on ${tiles.join(" and ")}. Your opponent picks the queen's tile.`,
          }
        : { label: `Revive ${piece}`, warning: `Sacrifices the bishop on ${tiles[0]}.` };
    }
    default:
      return { label: "", warning: "" };
  }
}

function ActionPanel(props: {
  state: GameState;
  selected: Square | null;
  swapping: boolean;
  choices: Action[];
  unconfirmed: Action | null;
  specials: Action[];
  canSwap: boolean;
  /** One of the pieces to trade places with would die. */
  swapKills: boolean;
  onPlay: (action: Action) => void;
  onAsk: (action: Action) => void;
  onSwap: () => void;
  onCancel: () => void;
}) {
  const { state, selected, choices, unconfirmed, specials, onPlay, onCancel } = props;
  if (state.pending) return <p>Choose one of the two marked tiles. Then take your turn.</p>;

  const cancel = <button className="btn" onClick={onCancel}>Cancel</button>;
  if (choices.length > 0) {
    return (
      <div className="flex flex-wrap gap-2">
        {choices.map((action) => (
          <button key={choiceLabel(action)} className="btn-primary" onClick={() => onPlay(action)}>
            {choiceLabel(action)}
          </button>
        ))}
        {cancel}
      </div>
    );
  }
  if (unconfirmed) {
    const { label, warning } = describe(state, unconfirmed);
    return (
      <div>
        <p>{warning}</p>
        <div className="mt-3 flex gap-2">
          <button className="btn-primary" onClick={() => onPlay(unconfirmed)}>{label}</button>
          {cancel}
        </div>
      </div>
    );
  }
  if (props.swapping) {
    return (
      <div>
        <p>
          Choose a marked piece to trade places with the queen.
          {props.swapKills && <strong className="font-semibold"> A pawn, marked red, dies.</strong>}
        </p>
        <div className="mt-3">{cancel}</div>
      </div>
    );
  }

  const piece = selected === null ? null : state.board[selected];
  if (!piece) return null;
  const { name, text } = variantOf(state, piece);
  // On phones the buttons come first, so they stay on screen under the board.
  return (
    <div className="flex flex-col gap-3">
      <div className="flex gap-3">
        <PieceIcon
          color={piece.color}
          type={piece.type}
          power={piece.type === "k" ? undefined : state.drafts[piece.color][piece.type]}
        />
        <div>
          <div className="font-semibold">{name}</div>
          <p className="text-sm text-muted">{text}</p>
        </div>
      </div>
      {(specials.length > 0 || props.canSwap) && (
        <div className="order-first flex flex-wrap gap-2 lg:order-none">
          {specials.map((action) => {
            const { label } = describe(state, action);
            return (
              <button key={label} className="btn" onClick={() => props.onAsk(action)}>{label}</button>
            );
          })}
          {props.canSwap && (
            <button className="btn" onClick={props.onSwap}>Trade places with a piece</button>
          )}
        </div>
      )}
    </div>
  );
}

/** Tile names around the board, where no piece can cover them. */
function Coordinates({ near }: { near: Color }) {
  const files = [..."abcdefgh"];
  const ranks = [..."87654321"];
  if (near === "b") {
    files.reverse();
    ranks.reverse();
  }
  return (
    <div aria-hidden className="text-[0.625rem] leading-none text-muted">
      <div className="absolute inset-y-0 right-full mr-1 flex flex-col">
        {ranks.map((rank) => <span key={rank} className="flex flex-1 items-center">{rank}</span>)}
      </div>
      <div className="absolute inset-x-0 top-full mt-1 flex">
        {files.map((file) => <span key={file} className="flex-1 text-center">{file}</span>)}
      </div>
    </div>
  );
}

function DeadPieces({ state, color }: { state: GameState; color: Color }) {
  const order = "qrbnp";
  const dead = [...state.dead[color]].sort((a, b) => order.indexOf(a) - order.indexOf(b));
  return (
    <div className="flex h-6 items-center text-sm lg:h-8 text-muted">
      <span className="mr-2">{COLOR_NAME[color]}&rsquo;s dead:</span>
      {dead.length === 0 && "none"}
      {dead.map((type, index) => (
        <PieceIcon
          key={index}
          color={color}
          type={type}
          power={type === "k" ? undefined : state.drafts[color][type]}
          className="-mr-1.5 size-6"
        />
      ))}
    </div>
  );
}
