import type { Square } from "@/game";
import { between, during, faster, hop, INK, mix, PAPER, type Point, smooth } from "./draw";
import type { Act, Cast, Spot } from "./stage";

/** Which way there is room for a king to fall. */
const room = (cast: Cast, { x }: Spot, king: Square, turned: boolean) => {
  const free = (side: number) => {
    const next = king + (turned ? -side : side);
    return x + side > 0 && x + side < 8 && !cast[next];
  };
  return free(1) || (x < 7 && !free(-1)) ? 1 : -1;
};

/** Checkmate. The king jumps, rocks one way and the other, and goes over. */
export const topple = (cast: Cast, king: Square): Act => ({
  cast, seconds: 1.3,
  pose(t, { on, spot, over, shake }) {
    const [at, piece] = [spot(king), on(king)];
    const side = room(cast, at, king, king % 8 !== Math.floor(at.x));
    const fall = faster(t, 0.48, 0.74);
    piece.order = 4;
    piece.z = 0.16 * hop(t, 0, 0.14);
    const rock = t > 0.14 && t < 0.48 ? 0.24 * Math.sin((t - 0.14) * 18.5) * between(t, 0.14, 0.4) : 0;
    piece.lean = side * (rock + 1.45 * fall - 0.14 * hop(t, 0.74, 0.88));
    piece.x -= 0.3 * side * fall;
    over.thud(at.x + 0.25 * side, at.y, between(t, 0.72, 1.05), 0.8);
    if (t > 0.72) shake.y = 0.05 * Math.sin(t * 85) * (1 - smooth(t, 0.72, 0.88));
  },
});

/** Resigning. The king bows and lets itself fall, and the rest of its side bows its head. */
export const bow = (cast: Cast, king: Square): Act => ({
  cast, seconds: 1.4,
  pose(t, { on, spot, all, over }) {
    const [at, piece] = [spot(king), on(king)];
    const side = room(cast, at, king, king % 8 !== Math.floor(at.x));
    const fall = between(t, 0.38, 0.85) ** 2;
    for (const other of all()) if (other.code[0] === piece.code[0]) other.tall = 1 - 0.18 * smooth(t, 0.95, 1.2);
    piece.order = 4;
    piece.tall = 1 - 0.16 * hop(t, 0, 0.35);
    piece.lean = 1.45 * side * fall;
    piece.x -= 0.3 * side * fall;
    over.thud(at.x + 0.25 * side, at.y, between(t, 0.83, 1.1), 0.5);
  },
});

/** Stalemate. A cage drops onto the king's tile. It tries both sides, then sits down. */
export const cage = (cast: Cast, king: Square): Act => ({
  cast, seconds: 1.8,
  pose(t, { on, spot, under, over, shake }) {
    const [at, piece] = [spot(king), on(king)];
    const z = (1 - faster(t, 0, 0.3)) * 1.3 + 0.1 * hop(t, 0.3, 0.44);
    const push = 0.17 * (hop(t, 0.6, 0.78) - hop(t, 0.82, 1));
    piece.order = 9;
    piece.x += push;
    piece.lean = 0.8 * push;
    piece.tall = 1 - 0.16 * hop(t, 0.28, 0.42) - 0.17 * smooth(t, 1.15, 1.4);
    piece.wide = 1 + 0.09 * smooth(t, 1.15, 1.4);
    const [right, left] = [during(t, 0.68, 0.76), during(t, 0.9, 0.98)];
    const x = at.x + 0.03 * (Number(right) - Number(left));
    const [top, floor] = [at.y - 0.37 - z, at.y + 0.4 - z];
    under.spot(at.x, at.y + 0.4, 0.46, 0.09, INK, 0.35 * faster(t, 0, 0.3));
    under.line([[x - 0.44, floor - 0.04], [x + 0.44, floor - 0.04]], 0.07);
    for (let i = 0; i < 5; i++) {
      const X = x - 0.44 + i * 0.22;
      over.line([[X, floor], [X, top + 0.03]], 0.075);
      over.line([[X, floor - 0.02], [X, top + 0.05]], 0.03, PAPER);
    }
    for (const Y of [floor, top]) {
      over.line([[x - 0.46, Y], [x + 0.46, Y]], 0.11);
      over.line([[x - 0.45, Y], [x + 0.45, Y]], 0.045, PAPER);
    }
    over.thud(at.x, at.y, between(t, 0.29, 0.6), 0.5);
    if (right) over.star(at.x + 0.45, at.y, 0.13, 6, 2);
    if (left) over.star(at.x - 0.45, at.y, 0.13, 6, 4);
    if (during(t, 0.3, 0.42)) shake.y = 0.04 * Math.sin(t * 85);
  },
});

/** A draw. The kings meet in the middle of the board, shake hands and walk back. */
export const handshake = (cast: Cast, white: Square, black: Square): Act => ({
  cast, seconds: 2.4,
  pose(t, { on, over }) {
    const [w, b] = [on(white), on(black)];
    const there = smooth(t, 0.05, 0.6) - smooth(t, 1.65, 2.2);
    const reach = smooth(t, 0.6, 0.8) - smooth(t, 1.45, 1.6);
    const up = during(t, 0.8, 1.4) ? 0.13 * Math.sin((t - 0.8) * 21) : 0;
    for (const [king, x] of [[w, 2.8], [b, 5.2]] as const) {
      king.order = 8;
      king.x = mix(king.x, x, there);
      king.y = mix(king.y, 4, there);
      king.size = 1 + there;
      if (there > 0.02 && there < 0.98) king.z = 0.1 * Math.abs(Math.sin(t * 15));
    }
    w.lean = 0.1 * reach;
    b.lean = -0.1 * reach;
    if (reach <= 0.02) return;
    const y = 4.25 + up;
    for (const [from, side, color] of [[3.35, -1, PAPER], [4.65, 1, INK]] as const) {
      const to = mix(from, 4, reach);
      const arm: Point[] = [[from + side * 0.12, 4.3], [mix(from, to, 0.5), 4.36 + up * 0.5], [to, y]];
      if (color === INK) over.line(arm, 0.27, PAPER);
      over.line(arm, 0.21);
      if (color === PAPER) over.line(arm, 0.12, PAPER);
    }
    over.spot(3.95, y, 0.17 * reach, 0.15 * reach);
    over.spot(3.95, y, 0.125 * reach, 0.105 * reach, PAPER);
    over.spot(4.09, y + 0.01, 0.115 * reach, 0.125 * reach, PAPER);
    over.spot(4.09, y + 0.01, 0.09 * reach, 0.1 * reach);
  },
});
