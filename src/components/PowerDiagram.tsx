import { type ReactNode, useEffect, useId, useMemo, useRef, useState, useSyncExternalStore } from "react";
import type { Color, DraftType, GameState, Square } from "@/game";
import { type Diagram, diagramFor } from "./examples";
import { PieceIcon } from "./PieceIcon";

/** One turn of the loop: the position rests, the power plays, and the result rests. */
const REST_MS = 900;
const LEG_MS = 420;
const CHANGE_MS = 300;
const RESULT_MS = 1_300;

const REDUCED = "(prefers-reduced-motion: reduce)";
const useReducedMotion = () =>
  useSyncExternalStore(
    (changed) => {
      const query = matchMedia(REDUCED);
      query.addEventListener("change", changed);
      return () => query.removeEventListener("change", changed);
    },
    () => matchMedia(REDUCED).matches,
    () => false,
  );

interface BoardProps {
  diagram: Diagram;
  /** The player's own, drawn in place of the example's White. */
  color: Color;
  power: string;
}

/** The tiles of a small piece of a board, and what the power does to them. */
function Tiles({ diagram, marked, children }: { diagram: Diagram; marked: boolean; children: ReactNode }) {
  const { tiles, size, piece, usual, added, hit, before } = diagram;
  return (
    <div
      className="relative grid w-full overflow-hidden rounded-sm border border-line"
      style={{ gridTemplateColumns: `repeat(${size}, 1fr)` }}
    >
      {tiles.map((tile) => {
        const light = (Math.floor(tile / 8) + tile) % 2 === 1;
        return (
          <div key={tile} className={`relative aspect-square ${light ? "bg-[#e6ebe4]" : "bg-[#7f9c8f]"}`}>
            {marked && hit.has(tile) && <div className="absolute inset-0 bg-danger/45" />}
            {marked && tile === piece && !hit.has(tile) && <div className="absolute inset-0 bg-[#d6b236]/70" />}
            {marked && added.has(tile) && <div className="absolute inset-0 bg-[#0f9d80]/65" />}
            {marked && usual.has(tile) && !before.board[tile] && (
              <div className="absolute inset-[36%] rounded-full bg-ink/45" />
            )}
          </div>
        );
      })}
      {children}
    </div>
  );
}

/** The pieces of a position, each in a box that can be moved by whole tiles. */
function Pieces({ diagram, state, only, color, power, part }: BoardProps & {
  state: GameState;
  only?: Square[];
  part: string;
}) {
  const { tiles, size, before, piece } = diagram;
  const type = before.board[piece]!.type;
  return tiles.map((tile, i) => {
    const on = state.board[tile];
    if (!on || (only && !only.includes(tile))) return null;
    const own = on.color === "w";
    return (
      <div
        key={`${part}${tile}`}
        data-part={`${part}${tile}`}
        className="absolute"
        style={{
          width: `${100 / size}%`, height: `${100 / size}%`,
          left: `${((i % size) * 100) / size}%`, top: `${(Math.floor(i / size) * 100) / size}%`,
          opacity: part === "new" ? 0 : undefined,
        }}
      >
        <div className={`size-full ${on.flipped ? "rotate-180" : ""}`}>
          <PieceIcon
            className="size-full align-top"
            color={own ? color : color === "w" ? "b" : "w"}
            type={on.type}
            power={own && on.type === type ? power : undefined}
          />
        </div>
      </div>
    );
  });
}

/** Plays the power over and over, but only while it is in view. */
function LoopingBoard({ diagram, color, power }: BoardProps) {
  const { plays, before, tiles, size } = diagram;
  const box = useRef<HTMLDivElement>(null);
  const [inView, setInView] = useState(false);
  const [turn, setTurn] = useState(0);
  const { after, motion } = plays[turn % plays.length];
  useEffect(() => {
    const watcher = new IntersectionObserver(([entry]) => setInView(entry.isIntersecting));
    watcher.observe(box.current!);
    return () => watcher.disconnect();
  }, []);

  useEffect(() => {
    if (!inView) return;
    const running: Animation[] = [];
    const run = (part: string, frames: Keyframe[], delay: number, duration: number) => {
      const element = box.current!.querySelector(`[data-part="${part}"]`);
      if (element) running.push(element.animate(frames, { delay, duration, fill: "forwards", easing: "ease-in-out" }));
    };
    const spot = (tile: Square) => {
      const i = tiles.indexOf(tile);
      return { x: i % size, y: Math.floor(i / size) };
    };
    let end = REST_MS;
    const reached = new Map<Square, number>();
    for (const path of motion.slides) {
      const [start, time] = [spot(path[0]), LEG_MS * (path.length - 1)];
      run(`old${path[0]}`, path.map((tile) => ({
        transform: `translate(${(spot(tile).x - start.x) * 100}%, ${(spot(tile).y - start.y) * 100}%)`,
      })), REST_MS, time);
      path.forEach((tile, i) => i && !reached.has(tile) && reached.set(tile, REST_MS + i * LEG_MS));
      end = Math.max(end, REST_MS + time);
    }
    for (const tile of motion.vanish) {
      const at = (reached.get(tile) ?? REST_MS + CHANGE_MS) - CHANGE_MS / 2;
      const gone = { opacity: 0, transform: motion.blast ? "scale(1.4)" : "scale(0.6)" };
      run(`old${tile}`, [{ opacity: 1, transform: "none" }, gone], at, CHANGE_MS);
      end = Math.max(end, at + CHANGE_MS);
    }
    for (const tile of motion.flips) {
      run(`old${tile}`, [{ transform: "none" }, { transform: "rotate(180deg)" }], REST_MS, LEG_MS);
      end = Math.max(end, REST_MS + LEG_MS);
    }
    if (motion.blast) {
      run("blast", [
        { opacity: 1, transform: "scale(0.15)" },
        { opacity: 0.9, transform: "scale(1.05)", offset: 0.5 },
        { opacity: 0, transform: "scale(1.2)" },
      ], REST_MS, 600);
    }
    for (const tile of motion.appear) {
      run(`new${tile}`, [{ opacity: 0, transform: "scale(0.6)" }, { opacity: 1, transform: "none" }], end, CHANGE_MS);
    }
    const timer = setTimeout(() => setTurn((now) => now + 1), end + CHANGE_MS + RESULT_MS);
    return () => {
      clearTimeout(timer);
      for (const animation of running) animation.cancel();
    };
  }, [inView, turn, diagram, motion, tiles, size]);

  const center = motion.blast && tiles.indexOf(motion.blast.center);
  const reach = motion.blast?.radius ?? 0;
  const board = { diagram, color, power };
  return (
    <div ref={box} data-testid="loop" data-turn={turn}>
      <Tiles diagram={diagram} marked>
        <Pieces {...board} state={after} only={motion.appear} part="new" />
        <Pieces {...board} state={before} part="old" />
        {center !== null && (
          <div
            data-part="blast"
            className="absolute opacity-0"
            style={{
              background: "radial-gradient(closest-side, #fff4c8f2, #ffaa32cc 45%, #d6501e80 75%, transparent)",
              width: `${((2 * reach + 1) * 100) / size}%`, height: `${((2 * reach + 1) * 100) / size}%`,
              left: `${((center % size - reach) * 100) / size}%`,
              top: `${((Math.floor(center / size) - reach) * 100) / size}%`,
            }}
          />
        )}
      </Tiles>
    </div>
  );
}

/**
 * Shows a power at work, as a board that plays it in a loop. With reduced motion it shows the board
 * before and after instead, or the tiles the power adds to the piece's moves.
 */
export function PowerDiagram({ color, type, power }: { color: Color; type: DraftType; power: string }) {
  const diagram = useMemo(() => diagramFor(type, power), [type, power]);
  const { before, after, caption } = diagram;
  const still = useReducedMotion();
  const board = { diagram, color, power };
  return (
    <figure data-testid={`diagram-${power}`} className="text-sm">
      {still && after ? (
        <div aria-hidden className="grid grid-cols-[1fr_auto_1fr] items-center gap-2">
          <Tiles diagram={diagram} marked><Pieces {...board} state={before} part="old" /></Tiles>
          <span className="text-lg text-muted">→</span>
          <Tiles diagram={diagram} marked={false}><Pieces {...board} state={after} part="after" /></Tiles>
        </div>
      ) : (
        <div aria-hidden className="flex items-center gap-3">
          <div className="w-3/5 shrink-0">
            {still
              ? <Tiles diagram={diagram} marked><Pieces {...board} state={before} part="old" /></Tiles>
              : <LoopingBoard {...board} />}
          </div>
          {!after && (
            <ul className="space-y-2 text-muted">
              <li className="flex items-center gap-2"><span className="size-3 shrink-0 bg-[#0f9d80]" />Added by this power</li>
              <li className="flex items-center gap-2">
                <span className="m-0.5 size-2 shrink-0 rounded-full bg-ink/45" />Usual moves
              </li>
            </ul>
          )}
          {after && <p>{caption}</p>}
        </div>
      )}
      {(still || !after) && <figcaption className="mt-2">{caption}</figcaption>}
    </figure>
  );
}

/** Time to move the mouse from the button to the diagram, across the card. */
const LEAVE_MS = 350;

/**
 * A button in the corner of a power's card that shows its diagram. Hovering shows it with a mouse, and
 * pressing keeps it open, which is how it works by touch and keyboard.
 * The card has to be `relative` and to hold this beside its label, so that pressing it picks nothing.
 */
export function ExampleButton({ color, type, power, name }: {
  color: Color;
  type: DraftType;
  power: string;
  name: string;
}) {
  const [open, setOpen] = useState<"hover" | "pressed" | null>(null);
  /** On wide screens it floats over the cards, on the side with more room. Phones open it in between the cards. */
  const [above, setAbove] = useState(false);
  const show = (how: "hover" | "pressed") => {
    const { top, bottom } = box.current!.parentElement!.getBoundingClientRect();
    setAbove(top > innerHeight - bottom);
    setOpen(how);
  };
  const leaving = useRef<ReturnType<typeof setTimeout>>(undefined);
  useEffect(() => () => clearTimeout(leaving.current), []);
  const id = useId();
  const panel = useRef<HTMLDivElement>(null);
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    // Not while hovering, because the page would move under the mouse
    if (open === "pressed") panel.current!.scrollIntoView({ block: "nearest" });
  }, [open]);
  useEffect(() => {
    if (!open) return;
    // Losing the focus is not enough, because Safari does not focus buttons that are pressed
    const press = (event: PointerEvent) => !box.current?.contains(event.target as Node) && setOpen(null);
    document.addEventListener("pointerdown", press);
    return () => document.removeEventListener("pointerdown", press);
  }, [open]);
  return (
    <div
      ref={box}
      onPointerEnter={(event) => {
        clearTimeout(leaving.current);
        if (event.pointerType === "mouse" && !open) show("hover");
      }}
      onPointerLeave={() => {
        leaving.current = setTimeout(() => setOpen((now) => (now === "hover" ? null : now)), LEAVE_MS);
      }}
      onKeyDown={(event) => event.key === "Escape" && setOpen(null)}
      // Pressing the diagram's own text moves the focus to nothing, which must not close it
      onBlur={(event) => event.relatedTarget && !event.currentTarget.contains(event.relatedTarget) && setOpen(null)}
    >
      <button
        type="button"
        aria-label={`See how ${name} works`}
        aria-expanded={open !== null}
        aria-controls={open ? id : undefined}
        onClick={() => (open === "pressed" ? setOpen(null) : show("pressed"))}
        className="group absolute top-0 right-0 grid size-11 cursor-pointer place-items-center focus-visible:outline-2 focus-visible:outline-accent"
      >
        <span className="grid size-6 place-items-center rounded-full border border-line bg-white text-sm font-semibold text-accent group-hover:border-accent group-aria-expanded:bg-accent group-aria-expanded:text-white">
          ?
        </span>
      </button>
      {open && (
        <div
          ref={panel}
          id={id}
          className={`pop-in mt-1 scroll-mt-2 scroll-mb-24 rounded-md border border-accent bg-page p-3 md:absolute md:inset-x-0 md:z-20 md:mt-0 md:shadow-xl ${above ? "md:bottom-full md:mb-1" : "md:top-full md:mt-1"}`}
        >
          <PowerDiagram color={color} type={type} power={power} />
        </div>
      )}
    </div>
  );
}
