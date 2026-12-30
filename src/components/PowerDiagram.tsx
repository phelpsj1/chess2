import { type CSSProperties, useEffect, useId, useMemo, useRef, useState } from "react";
import type { Color, DraftType, GameState } from "@/game";
import { type Diagram, diagramFor } from "./examples";
import { PieceIcon } from "./PieceIcon";

/** A small piece of a board. `color` is the player's own, drawn in place of the example's White. */
function MiniBoard({ diagram, state, color, power }: {
  diagram: Diagram;
  state: GameState;
  color: Color;
  power: string;
}) {
  const { tiles, size, piece, usual, added, hit, before } = diagram;
  const marked = state === before;
  const type = before.board[piece]!.type;
  return (
    <div
      className="grid w-full overflow-hidden rounded-sm border border-line"
      style={{ gridTemplateColumns: `repeat(${size}, 1fr)` } as CSSProperties}
    >
      {tiles.map((tile) => {
        const on = state.board[tile];
        const light = (Math.floor(tile / 8) + tile) % 2 === 1;
        const goes = marked && (added.has(tile) ? "added" : usual.has(tile) ? "usual" : null);
        const own = on?.color === "w";
        return (
          <div
            key={tile}
            className={`relative aspect-square ${light ? "bg-[#e6ebe4]" : "bg-[#7f9c8f]"}`}
          >
            {marked && hit.has(tile) && <div className="absolute inset-0 bg-danger/45" />}
            {marked && tile === piece && !hit.has(tile) && <div className="absolute inset-0 bg-[#d6b236]/70" />}
            {goes === "added" && <div className="absolute inset-0 bg-[#0f9d80]/65" />}
            {goes === "usual" && !on && <div className="absolute inset-[36%] rounded-full bg-ink/45" />}
            {on && (
              <div className={`absolute inset-0 ${on.flipped ? "rotate-180" : ""}`}>
                <PieceIcon
                  className="size-full"
                  color={own ? color : color === "w" ? "b" : "w"}
                  type={on.type}
                  power={own && on.type === type ? power : undefined}
                />
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
}

/** Shows a power at work: before and after it is used, or the tiles it adds to the piece's moves. */
export function PowerDiagram({ color, type, power }: { color: Color; type: DraftType; power: string }) {
  const diagram = useMemo(() => diagramFor(type, power), [type, power]);
  const { before, after, caption } = diagram;
  const board = { diagram, color, power };
  return (
    <figure data-testid={`diagram-${power}`} className="text-sm">
      {after ? (
        <div aria-hidden className="grid grid-cols-[1fr_auto_1fr] items-center gap-2">
          <MiniBoard {...board} state={before} />
          <span className="text-lg text-muted">→</span>
          <MiniBoard {...board} state={after} />
        </div>
      ) : (
        <div aria-hidden className="flex items-center gap-3">
          <div className="w-1/2 shrink-0"><MiniBoard {...board} state={before} /></div>
          <ul className="space-y-2 text-muted">
            <li className="flex items-center gap-2"><span className="size-3 shrink-0 bg-[#0f9d80]" />Added by this power</li>
            <li className="flex items-center gap-2">
              <span className="m-0.5 size-2 shrink-0 rounded-full bg-ink/45" />Usual moves
            </li>
          </ul>
        </div>
      )}
      <figcaption className="mt-2">{caption}</figcaption>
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
