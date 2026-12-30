import type { Color } from "@/game";

/** Arrows and highlighted tiles a player draws for themselves. They never leave this screen. */
export interface Marks {
  /** Tile name to color. */
  tiles: Record<string, MarkColor>;
  arrows: { from: string; to: string; color: MarkColor }[];
}
export type MarkColor = "red" | "yellow" | "green" | "blue";

export const NO_MARKS: Marks = { tiles: {}, arrows: [] };

interface Keys {
  ctrlKey: boolean;
  altKey: boolean;
  shiftKey: boolean;
}

/** The same keys and colors as chess.com. */
export function markColor(keys: Keys, isArrow: boolean): MarkColor {
  if (keys.shiftKey) return "green";
  if (keys.altKey) return "blue";
  return keys.ctrlKey === isArrow ? "red" : "yellow";
}

/** Adds a mark. The same mark again removes it, and another color replaces it. */
export function addMark(marks: Marks, from: string, to: string, color: MarkColor): Marks {
  if (from === to) {
    const { [from]: old, ...tiles } = marks.tiles;
    return { ...marks, tiles: old === color ? tiles : { ...tiles, [from]: color } };
  }
  const old = marks.arrows.find((arrow) => arrow.from === from && arrow.to === to);
  const arrows = marks.arrows.filter((arrow) => arrow !== old);
  return { ...marks, arrows: old?.color === color ? arrows : [...arrows, { from, to, color }] };
}

/** The tile at a point on the board, or null outside it. */
export function tileAt(
  box: { left: number; top: number; width: number; height: number },
  x: number,
  y: number,
  near: Color,
): string | null {
  const column = Math.floor(((x - box.left) / box.width) * 8);
  const row = Math.floor(((y - box.top) / box.height) * 8);
  if (column < 0 || column > 7 || row < 0 || row > 7) return null;
  return near === "w" ? `${"abcdefgh"[column]}${8 - row}` : `${"hgfedcba"[column]}${row + 1}`;
}
