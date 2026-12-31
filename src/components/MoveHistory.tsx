import { type ReactNode, useEffect, useRef, useState } from "react";
import { COLOR_NAME, PIECE_NAME } from "./labels";
import type { Turn } from "./moveRecord";
import { PieceIcon } from "./PieceIcon";

const PLAY_DELAY_MS = 1_000;

interface Props {
  turns: Turn[];
  /** How many turns have been played in the position on the board. 0 is the start. */
  at: number;
  onGo: (at: number) => void;
  /** The last move is still being shown, so playing the moves waits for it. */
  busy: boolean;
  /** Whether presses on the board draw marks instead of moving pieces. */
  drawing: boolean;
  onDraw: () => void;
}

/** The list of moves, with buttons to step through them. Looking back never undoes a move. */
export function MoveHistory({ turns, at, onGo, busy, drawing, onDraw }: Props) {
  const [playing, setPlaying] = useState(false);
  const list = useRef<HTMLOListElement>(null);
  const atStart = at === 0;
  const atEnd = at === turns.length;

  function go(to: number) {
    setPlaying(false);
    onGo(to);
  }

  useEffect(() => {
    if (!playing || busy) return;
    const timer = setTimeout(() => {
      if (at + 1 >= turns.length) setPlaying(false);
      if (at < turns.length) onGo(at + 1);
    }, PLAY_DELAY_MS);
    return () => clearTimeout(timer);
  });

  useEffect(() => {
    function onKey(event: KeyboardEvent) {
      if (event.defaultPrevented || event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
      if (event.target instanceof HTMLElement && event.target.closest("input, textarea, select")) return;
      if (event.key === "ArrowLeft" && !atStart) go(at - 1);
      else if (event.key === "ArrowRight" && !atEnd) go(at + 1);
      else return;
      event.preventDefault();
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });

  // Keep the current move in sight by scrolling the list only, never the page.
  useEffect(() => {
    const box = list.current;
    if (!box) return;
    const row = box.querySelector("[aria-current]")?.closest("li");
    if (!row) {
      box.scrollTop = 0;
      return;
    }
    const top = row.offsetTop - box.offsetTop;
    if (top < box.scrollTop) box.scrollTop = top;
    else if (top + row.offsetHeight > box.scrollTop + box.clientHeight) {
      box.scrollTop = top + row.offsetHeight - box.clientHeight;
    }
  }, [at, turns.length]);

  const cell = (index: number) => {
    const turn = turns[index];
    if (!turn) return <span />;
    const color = index % 2 === 0 ? "w" : "b";
    const current = index + 1 === at;
    return (
      <button
        aria-current={current || undefined}
        aria-label={`${COLOR_NAME[color]}: ${turn.piece ? `${PIECE_NAME[turn.piece]} ` : ""}${turn.text}`}
        onClick={() => go(index + 1)}
        className={`flex min-h-9 min-w-0 cursor-pointer items-center gap-1 justify-self-start rounded px-2 text-left font-medium focus-visible:outline-2 focus-visible:outline-accent ${
          current ? "bg-accent text-white" : "hover:bg-accent/10"
        }`}
      >
        {turn.piece && <PieceIcon color={color} type={turn.piece} className="size-6" />}
        {turn.text}
      </button>
    );
  };

  return (
    <section
      aria-label="Moves"
      className="flex flex-col-reverse overflow-hidden rounded-md border border-line bg-white lg:flex-col"
    >
      <ol ref={list} data-testid="moves" className="max-h-48 overflow-y-auto lg:max-h-72">
        {turns.length === 0 && <li className="px-3 py-2 text-muted">No moves yet</li>}
        {Array.from({ length: Math.ceil(turns.length / 2) }, (_, row) => (
          <li
            key={row}
            className="grid grid-cols-[2.25rem_1fr_1fr] items-center px-2 py-0.5 odd:bg-page"
          >
            <span className="text-sm text-muted">{row + 1}.</span>
            {cell(row * 2)}
            {cell(row * 2 + 1)}
          </li>
        ))}
      </ol>
      <div className="grid grid-cols-6 gap-1.5 border-b border-line p-1.5 lg:border-t lg:border-b-0">
        <Control label="Go to the start" disabled={atStart} onClick={() => go(0)}>
          <path d="M6 5v14M18 5l-7 7 7 7" />
        </Control>
        <Control label="Back one move" disabled={atStart} onClick={() => go(at - 1)}>
          <path d="M15 5l-7 7 7 7" />
        </Control>
        <Control
          label={playing ? "Pause" : "Play the moves"}
          disabled={atEnd && !playing}
          onClick={() => setPlaying(!playing)}
        >
          {playing ? <path d="M8 5v14M16 5v14" /> : <path d="M8 5l11 7-11 7z" fill="currentColor" />}
        </Control>
        <Control label="Forward one move" disabled={atEnd} onClick={() => go(at + 1)}>
          <path d="M9 5l7 7-7 7" />
        </Control>
        <Control label="Go to the latest move" disabled={atEnd} onClick={() => go(turns.length)}>
          <path d="M6 5l7 7-7 7M18 5v14" />
        </Control>
        <Control label="Mark the board" pressed={drawing} onClick={onDraw}>
          <path d="M4 20l1-5L16 4l4 4L9 19z" strokeWidth="2.5" />
        </Control>
      </div>
    </section>
  );
}

function Control({ label, disabled, pressed, onClick, children }: {
  label: string;
  disabled?: boolean;
  pressed?: boolean;
  onClick: () => void;
  children: ReactNode;
}) {
  return (
    <button
      aria-label={label}
      title={label}
      disabled={disabled}
      aria-pressed={pressed}
      onClick={onClick}
      className={`${pressed ? "btn-primary" : "btn"} flex h-11 items-center justify-center px-0! py-0! disabled:cursor-default`}
    >
      <svg
        aria-hidden
        viewBox="0 0 24 24"
        className="size-6"
        fill="none"
        stroke="currentColor"
        strokeWidth="3"
        strokeLinecap="round"
        strokeLinejoin="round"
      >
        {children}
      </svg>
    </button>
  );
}
