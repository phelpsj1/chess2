import { type PointerEvent, useState } from "react";
import type { Color, GameState } from "@/game";
import { addMark, type MarkColor, markColor, type Marks, NO_MARKS, tileAt } from "./marks";

interface Stroke {
  from: string;
  /** Null while the pointer is off the board. */
  to: string | null;
  color: MarkColor;
}

/**
 * Lets a player draw on the board with the right mouse button, or with any press while `drawing`.
 * Marks belong to the position they were drawn on, so they go away when a move is made.
 */
export function useMarks(shown: GameState, near: Color) {
  const at = shown.log?.length ?? shown.history.length;
  const [saved, setSaved] = useState<{ at: number; marks: Marks }>({ at, marks: NO_MARKS });
  const [stroke, setStroke] = useState<Stroke | null>(null);
  const [drawing, setDrawing] = useState(false);
  const marks = saved.at === at ? saved.marks : NO_MARKS;

  function read(event: PointerEvent, from?: string): Stroke | null {
    const to = tileAt(event.currentTarget.getBoundingClientRect(), event.clientX, event.clientY, near);
    const start = from ?? to;
    return start ? { from: start, to, color: markColor(event, start !== to) } : null;
  }

  return {
    marks,
    /** The arrow being drawn right now. */
    preview: stroke?.to && stroke.to !== stroke.from ? { ...stroke, to: stroke.to } : null,
    drawing,
    setDrawing,
    clear: () => setSaved({ at, marks: NO_MARKS }),
    /** For the element that exactly covers the board. */
    handlers: {
      onPointerDown(event: PointerEvent) {
        if (!event.isPrimary || !(event.button === 2 || (drawing && event.button === 0))) return;
        event.currentTarget.setPointerCapture(event.pointerId);
        setStroke(read(event));
      },
      onPointerMove(event: PointerEvent) {
        if (stroke && event.isPrimary) setStroke(read(event, stroke.from));
      },
      onPointerUp(event: PointerEvent) {
        if (!stroke || !event.isPrimary) return;
        const { from, to, color } = read(event, stroke.from)!;
        if (to) setSaved({ at, marks: addMark(marks, from, to, color) });
        setStroke(null);
      },
      onPointerCancel: () => setStroke(null),
    },
  };
}
