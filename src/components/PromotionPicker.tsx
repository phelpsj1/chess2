import type { Color, Draft, MoveAction, PromotionType, Square } from "@/game";
import { PIECE_NAME } from "./labels";
import { PieceIcon } from "./PieceIcon";

const ORDER: PromotionType[] = ["q", "n", "r", "b"];

/** The pieces a pawn can become, stacked on the board from the tile it lands on. */
export function PromotionPicker({ moves, at, near, color, draft, onPick, onCancel }: {
  moves: MoveAction[];
  at: Square;
  /** The side at the bottom of the board. */
  near: Color;
  color: Color;
  draft: Draft;
  onPick: (move: MoveAction) => void;
  onCancel: () => void;
}) {
  const [file, rank] = [at % 8, Math.floor(at / 8)];
  const left = near === "w" ? file : 7 - file;
  const top = near === "w" ? 7 - rank : rank;
  const down = top < 4;
  const sorted = [...moves].sort((a, b) => ORDER.indexOf(a.promotion!) - ORDER.indexOf(b.promotion!));
  return (
    <div
      className="absolute inset-0 z-20 bg-ink/40"
      onClick={onCancel}
      onKeyDown={(event) => event.key === "Escape" && onCancel()}
    >
      <div
        role="dialog"
        aria-label="Choose a piece"
        className={`pop-in absolute flex w-1/8 bg-white shadow-xl ${down ? "flex-col" : "flex-col-reverse"}`}
        style={{ left: `${left * 12.5}%`, [down ? "top" : "bottom"]: `${(down ? top : 7 - top) * 12.5}%` }}
        onClick={(event) => event.stopPropagation()}
      >
        {sorted.map((move, index) => {
          const type = move.promotion!;
          return (
            <button
              key={type}
              autoFocus={index === 0}
              aria-label={`Promote to ${PIECE_NAME[type]}`}
              title={`Promote to ${PIECE_NAME[type]}`}
              onClick={() => onPick(move)}
              className="aspect-square w-full cursor-pointer hover:bg-accent/25 focus-visible:bg-accent/25 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-accent"
            >
              <PieceIcon color={color} type={type} power={draft[type]} className="size-full align-top" />
            </button>
          );
        })}
      </div>
    </div>
  );
}
