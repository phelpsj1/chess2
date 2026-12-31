import type { Color, Square } from "@/game";
import { type Layer, layer, rattle, TAU } from "./draw";

/** One piece in one frame. Measures are in tiles, angles in radians. */
export interface Actor {
  /** Which picture to use, as `boardCode` names it. */
  code: string;
  x: number;
  y: number;
  /** How high it is off the board. Its shadow stays below. */
  z: number;
  /** Tips over its foot. */
  lean: number;
  /** Turns around its middle. */
  turn: number;
  wide: number;
  tall: number;
  size: number;
  alpha: number;
  /** Higher ones are drawn on top. */
  order: number;
  /** Only its shape, in black. */
  black: boolean;
  /** How far its two halves have come apart after a cut, or null while it is whole. */
  cut: number | null;
}

/** Everything there is to draw in one frame. */
export interface Stage {
  /** The middle of a tile on the screen. */
  spot: (square: Square) => Spot;
  /** The piece that stood on a tile when the act began. */
  on: (square: Square) => Actor;
  all: () => Actor[];
  add: (code: string, at: Spot, looks?: Partial<Actor>) => Actor;
  /** Ink under the pieces, and over them. */
  under: Layer;
  over: Layer;
  /** Moves the whole board. */
  shake: { x: number; y: number };
}
export interface Spot { x: number; y: number }

/** The pieces on the 64 tiles when an act begins. */
export type Cast = (string | null)[];

export interface Act {
  cast: Cast;
  seconds: number;
  /** When a piece that was dropped by hand has arrived, so that is where the act begins for it. */
  landsAt?: number;
  pose: (t: number, stage: Stage) => void;
}

export function spotOf(square: Square, near: Color): Spot {
  const [file, rank] = [square % 8, Math.floor(square / 8)];
  return near === "w" ? { x: file + 0.5, y: 7.5 - rank } : { x: 7.5 - file, y: rank + 0.5 };
}

const actor = (code: string, at: Spot): Actor => ({
  code, x: at.x, y: at.y, z: 0, lean: 0, turn: 0, wide: 1, tall: 1, size: 1, alpha: 1, order: 0, black: false, cut: null,
});

/** Lets a piece shake with the loose tile it stands on. */
export function shakeWith(piece: Actor, center: Spot, u: number, t: number) {
  const [dx, dy, turn] = rattle(piece.x - center.x, piece.y - center.y, u, t);
  piece.x += dx;
  piece.y += dy;
  piece.lean += turn;
}

export interface Picture { normal: CanvasImageSource; black: CanvasImageSource }

const FOOT = 0.37;
/** The slope of every cut. */
const CUT = Math.atan2(-1.1, 1.5);

function drawActor(c: CanvasRenderingContext2D, piece: Actor, picture: Picture | undefined) {
  if (!picture || piece.alpha <= 0) return;
  const image = piece.black ? picture.black : picture.normal;
  const size = piece.size * 0.98;
  if (piece.cut !== null) {
    for (const side of [1, -1]) {
      c.save();
      c.translate(piece.x, piece.y);
      c.rotate(CUT);
      c.translate(side * 0.28 * piece.cut, side * (-0.05 - 0.3 * piece.cut ** 2));
      c.beginPath();
      c.rect(-1, side > 0 ? -1 : 0, 2, 1);
      c.clip();
      c.rotate(-CUT);
      c.globalAlpha = 1 - Math.max(0, (piece.cut - 0.6) / 0.4);
      c.drawImage(image, -size / 2, -size / 2, size, size);
      c.restore();
    }
    return;
  }
  c.save();
  if (piece.z > 0) {
    const far = Math.max(0.35, 1 - piece.z * 0.35);
    c.globalAlpha = 0.28 * piece.alpha;
    c.beginPath();
    c.ellipse(piece.x, piece.y + 0.36, 0.3 * far, 0.09 * far, 0, 0, TAU);
    c.fill();
  }
  c.globalAlpha = Math.min(1, piece.alpha);
  c.translate(piece.x, piece.y - piece.z + FOOT);
  c.rotate(piece.lean);
  c.scale(piece.wide, piece.tall);
  c.translate(0, -FOOT);
  c.rotate(piece.turn);
  c.drawImage(image, -size / 2, -size / 2, size, size);
  c.restore();
}

/**
 * Draws one moment of an act. The canvas is `above` tiles taller than the board, for pieces that rise
 * from the far row. Returns how far the board is shaken off its place.
 */
export function drawAct(
  canvas: HTMLCanvasElement, act: Act, t: number, near: Color, above: number, pictures: Map<string, Picture>,
): { x: number; y: number } {
  const [under, over] = [layer(), layer()];
  const actors = new Map<Square | string, Actor>();
  act.cast.forEach((code, square) => code && actors.set(square, actor(code, spotOf(square, near))));
  const shake = { x: 0, y: 0 };
  act.pose(t, {
    spot: (square) => spotOf(square, near),
    on: (square) => actors.get(square) ?? actor("", spotOf(square, near)),
    all: () => [...actors.values()],
    add: (code, at, looks) => {
      const added = Object.assign(actor(code, at), looks);
      actors.set(`added ${actors.size}`, added);
      return added;
    },
    under: under.ink, over: over.ink, shake,
  });

  const c = canvas.getContext("2d")!;
  const scale = canvas.width / 8;
  c.setTransform(1, 0, 0, 1, 0, 0);
  c.clearRect(0, 0, canvas.width, canvas.height);
  c.setTransform(scale, 0, 0, scale, 0, above * scale);
  const ink = (draw: (c: CanvasRenderingContext2D) => void) => {
    c.save();
    c.beginPath();
    c.rect(0, 0, 8, 8);
    c.clip();
    draw(c);
    c.restore();
  };
  ink(under.draw);
  for (const piece of [...actors.values()].sort((a, b) => a.order - b.order || a.y - b.y)) {
    drawActor(c, piece, pictures.get(piece.code));
  }
  ink(over.draw);
  return shake;
}
