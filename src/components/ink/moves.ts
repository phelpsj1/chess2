import type { Square } from "@/game";
import { between, during, faster, hop, INK, mix, PAPER, type Point, RED, slower, smooth, spring, TAU } from "./draw";
import type { Act, Actor, Cast, Spot } from "./stage";

// How each kind of move looks, as a function of the time in seconds. Tiles are given as board squares and
// turned into places on the screen, so everything works from both sides of the board.

const sign = Math.sign;
const point = ({ x, y }: Spot): Point => [x, y];
const go = (piece: Actor, a: Spot, b: Spot, u: number) => {
  piece.x = mix(a.x, b.x, u);
  piece.y = mix(a.y, b.y, u);
};
/** The direction from one place to another, one tile long. */
const toward = (a: Spot, b: Spot): Spot => {
  const length = Math.hypot(b.x - a.x, b.y - a.y) || 1;
  return { x: (b.x - a.x) / length, y: (b.y - a.y) / length };
};
/** Sends a taken piece flying off, spinning. */
const knock = (piece: Actor, way: Spot, f: number, far = 1.4, spin = 3.6) => {
  piece.x += way.x * far * f;
  piece.y += way.y * far * f - 0.4 * hop(f, 0, 1);
  piece.turn = (way.x < 0 ? -spin : spin) * f;
};

/** A plain slide, for a move that something else follows. */
export const slide = (cast: Cast, path: Square[], victim?: Square): Act => ({
  cast, seconds: 0.2, landsAt: 0.2,
  pose(t, { on, spot }) {
    const piece = on(path[0]);
    piece.order = 4;
    go(piece, spot(path[0]), spot(path.at(-1)!), smooth(t, 0, 0.2));
    if (victim !== undefined) on(victim).alpha = 1 - between(t, 0.12, 0.2);
  },
});

export const capture = (cast: Cast, from: Square, to: Square): Act => ({
  cast, seconds: 0.38, landsAt: 0.16,
  pose(t, { on, spot, over }) {
    const [a, b] = [spot(from), spot(to)];
    const [piece, victim, way] = [on(from), on(to), toward(a, b)];
    piece.order = 4;
    go(piece, a, b, faster(t, 0, 0.17));
    if (t <= 0.16) return;
    knock(victim, way, between(t, 0.16, 0.38));
    victim.alpha = 1 - smooth(t, 0.28, 0.38);
    over.star(b.x + way.x * 0.28, b.y + way.y * 0.28, 0.6 * (1 - between(t, 0.16, 0.28)), 8, 3);
  },
});

/** A pawn takes a queen. She leans over to look at it, and falls. */
export const upset = (cast: Cast, from: Square, to: Square): Act => ({
  cast, seconds: 0.9, landsAt: 0.42,
  pose(t, { on, spot, over }) {
    const [a, b] = [spot(from), spot(to)];
    const [dx, dy] = [sign(b.x - a.x), sign(b.y - a.y)];
    const [pawn, queen] = [on(from), on(to)];
    queen.order = 4;
    const bump = smooth(t, 0, 0.1);
    pawn.x += 0.45 * dx * bump - 0.12 * dx * hop(t, 0.1, 0.26);
    pawn.y += 0.45 * dy * bump;
    if (during(t, 0.09, 0.2)) over.star((a.x + b.x) / 2, (a.y + b.y) / 2 + 0.05, 0.3, 7, 3);
    queen.lean = -dx * (0.35 * smooth(t, 0.18, 0.38) + 1.4 * faster(t, 0.42, 0.62));
    queen.x -= 0.35 * dx * faster(t, 0.42, 0.62);
    queen.alpha = 1 - smooth(t, 0.68, 0.82);
    over.thud(b.x - 0.9 * dx, b.y + 0.1, between(t, 0.6, 0.8), 0.7);
    if (t > 0.42) {
      pawn.order = 5;
      go(pawn, { x: a.x + 0.45 * dx, y: a.y + 0.45 * dy }, b, smooth(t, 0.6, 0.8));
      pawn.z = 0.9 * hop(t, 0.42, 0.82);
    }
  },
});

/** The pawn brushes past. The other one spins until it is dizzy and falls. */
export const passant = (cast: Cast, from: Square, to: Square, taken: Square): Act => ({
  cast, seconds: 0.95, landsAt: 0.24,
  pose(t, { on, spot, over }) {
    const [a, b, v] = [spot(from), spot(to), spot(taken)];
    const [pawn, victim] = [on(from), on(taken)];
    const dx = sign(b.x - a.x);
    pawn.order = 2;
    go(pawn, a, b, smooth(t, 0.02, 0.24));
    pawn.x -= 0.1 * dx * hop(t, 0.02, 0.24);
    pawn.lean = 0.22 * dx * hop(t, 0, 0.26);
    over.thud(b.x, b.y, between(t, 0.22, 0.42), 0.4);
    victim.order = 4;
    if (t <= 0.12) return;
    const spin = (1 - (1 - between(t, 0.12, 0.66)) ** 2) * TAU * 3;
    victim.wide = Math.abs(Math.cos(spin)) < 0.1 ? 0.1 : Math.cos(spin);
    victim.lean = 0.16 * Math.sin(t * 22) * smooth(t, 0.45, 0.6);
    for (let i = 0; i < 2; i++) {
      const trail: Point[] = [];
      for (let q = 0; q <= 14; q++) {
        const g = spin + i * Math.PI - q * 0.15;
        trail.push([v.x + Math.cos(g) * 0.56, v.y + 0.12 - i * 0.28 + Math.sin(g) * 0.17]);
      }
      over.brush(trail, 0.09, INK, 0, 1, 3 + i, 1 - between(t, 0.4, 0.64));
    }
    const fall = faster(t, 0.68, 0.84);
    const side = v.x < 1 ? 1 : v.x > 7 ? -1 : dx;
    victim.lean += 1.5 * side * fall;
    victim.x += 0.25 * side * fall;
    victim.alpha = 1 - smooth(t, 0.86, 0.95);
    over.thud(v.x + 0.3 * side, v.y, between(t, 0.82, 0.95), 0.6);
  },
});

/** The rook hops over the king, who ducks. */
export const castle = (cast: Cast, king: Square[], rook: Square[]): Act => ({
  cast, seconds: 0.6, landsAt: 0.2,
  pose(t, { on, spot, over }) {
    const [k, r] = [on(king[0]), on(rook[0])];
    const [a, b] = [spot(rook[0]), spot(rook[1])];
    go(k, spot(king[0]), spot(king[1]), smooth(t, 0, 0.22));
    go(r, a, b, between(t, 0.16, 0.46));
    r.z = 1.15 * hop(t, 0.16, 0.46);
    r.turn = 0.5 * sign(b.x - a.x) * hop(t, 0.16, 0.46);
    r.order = 5;
    k.tall = 1 - 0.25 * hop(t, 0.2, 0.46);
    over.thud(b.x, b.y, between(t, 0.45, 0.6), 0.45);
    if (during(t, 0.44, 0.6)) k.lean = 0.1 * Math.sin(t * 40) * (1 - between(t, 0.44, 0.6));
  },
});

/** The pawn's shadow already has a crown. It stands up and takes the pawn's place. */
export const promote = (cast: Cast, tile: Square, becomes: string): Act => ({
  cast, seconds: 0.95,
  pose(t, { on, spot, add, over }) {
    const at = spot(tile);
    on(tile).alpha = 1 - smooth(t, 0.3, 0.4);
    const [grow, stand] = [smooth(t, 0, 0.26), smooth(t, 0.26, 0.46)];
    const side = at.x > 7 ? -1 : 1;
    if (t < 0.46) {
      add(becomes, at, {
        lean: mix(1.35 * side, 0, stand), tall: grow * mix(1.25, 1, stand), wide: grow, order: -1, black: true,
      });
    } else add(becomes, at, { tall: 1 + 0.12 * hop(t, 0.46, 0.69), black: t < 0.52 });
    over.focus(at.x, at.y, 1.2, hop(t, 0.34, 0.69), 4, 54);
  },
});

/** One heavy step onto a neighboring tile. Bastion and Pastor share it. */
export const heavy = (cast: Cast, from: Square, to: Square): Act => ({
  cast, seconds: 0.55, landsAt: 0.33,
  pose(t, { on, spot, under, over, shake }) {
    const [a, b, piece] = [spot(from), spot(to), on(from)];
    const [u, way] = [smooth(t, 0.06, 0.34), toward(a, b)];
    piece.order = 4;
    go(piece, a, b, u);
    piece.lean = (b.x < a.x ? -1 : 1) * 0.32 * hop(t, 0, 0.36);
    piece.z = 0.1 * hop(t, 0, 0.34);
    for (const side of [-1, 1]) {
      const [x, y] = [-way.y * 0.25 * side, way.x * 0.25 * side + 0.35];
      under.brush([[a.x + x, a.y + y], [b.x + x, b.y + y]], 0.09, INK, 0, u, 3 + side, 1 - smooth(t, 0.4, 0.55));
    }
    over.thud(b.x, b.y, between(t, 0.33, 0.54), 0.6);
    if (during(t, 0.34, 0.42)) shake.y = 0.03 * Math.sin(t * 90);
  },
});

/** Straight over its own piece, on a spring. */
export const vault = (cast: Cast, from: Square, to: Square, over_: Square): Act => ({
  cast, seconds: 0.95, landsAt: 0.49,
  pose(t, { on, spot, over }) {
    const [a, b, rook] = [spot(from), spot(to), on(from)];
    rook.order = 5;
    go(rook, a, b, between(t, 0.2, 0.5));
    rook.z = 1.1 * hop(t, 0.2, 0.5) + 0.14 * hop(t, 0.64, 0.8);
    const squash = 0.38 * hop(t, 0, 0.24) + 0.36 * hop(t, 0.49, 0.66) + 0.1 * hop(t, 0.79, 0.92);
    const stretch = 0.2 * hop(t, 0.2, 0.5);
    rook.tall = 1 - squash + stretch;
    rook.wide = 1 + 0.45 * squash - 0.5 * stretch;
    on(over_).tall = 1 - 0.3 * hop(t, 0.22, 0.5);
    const way = toward(a, b);
    if (during(t, 0.22, 0.46)) {
      over.speed(rook.x, rook.y - rook.z + 0.45, way.x, way.y, 1.1 * (1 - between(t, 0.38, 0.46)), 6, 3, 1, 0.5);
    }
    over.thud(a.x, a.y, between(t, 0.2, 0.45), 0.5);
    over.thud(b.x, b.y, between(t, 0.5, 0.78), 0.6);
  },
});

/** The rook takes a piece, and a dead pawn climbs out of a hatch in its old tile. */
export const hatch = (cast: Cast, from: Square, to: Square, pawn: string): Act => ({
  cast, seconds: 1.1, landsAt: 0.22,
  pose(t, { on, spot, add, under, over }) {
    const [a, b, rook, victim] = [spot(from), spot(to), on(from), on(to)];
    const way = toward(a, b);
    rook.order = 4;
    go(rook, a, b, faster(t, 0.02, 0.24));
    if (t < 0.34) over.speed(rook.x - way.x * 0.45, rook.y - way.y * 0.45, way.x, way.y, 2.4 * (1 - between(t, 0.2, 0.34)), 7, 2);
    if (t > 0.21) {
      knock(victim, way, between(t, 0.21, 0.45));
      victim.alpha = 1 - smooth(t, 0.33, 0.45);
      over.star(b.x, b.y, 0.75 * (1 - between(t, 0.22, 0.42)), 10, 3);
    }
    const open = slower(t, 0.28, 0.42) * (1 - smooth(t, 0.85, 1.02));
    under.spot(a.x, a.y + 0.32, 0.42 * open, 0.15 * open);
    if (t > 0.42) {
      const u = spring(t, 0.42, 0.78);
      add(pawn, a, { tall: Math.max(0.02, u), wide: 0.8 + 0.2 * u });
    }
    over.thud(a.x, a.y, between(t, 0.74, 1), 0.4);
  },
});

/** A streak leaves the knight and comes back. Only then does the piece it cut fall apart. */
export const ambush = (cast: Cast, from: Square, to: Square): Act => ({
  cast, seconds: 0.75, landsAt: 0.16,
  pose(t, { on, spot, over }) {
    const [a, b, knight] = [spot(from), spot(to), on(from)];
    if (during(t, 0.04, 0.46)) knight.alpha = 0.45;
    if (during(t, 0.02, 0.28)) over.brush([point(a), point(b)], 0.2, INK, between(t, 0.14, 0.26), between(t, 0.02, 0.16), 3);
    if (during(t, 0.16, 0.3)) over.line([[b.x - 0.75, b.y + 0.55], [b.x + 0.75, b.y - 0.55]], 0.09, RED);
    if (during(t, 0.16, 0.24)) over.star(b.x, b.y, 0.5, 8, 2);
    if (during(t, 0.28, 0.5)) over.brush([point(b), point(a)], 0.2, INK, between(t, 0.36, 0.48), between(t, 0.28, 0.42), 7);
    knight.wide = 1 + 0.12 * hop(t, 0.44, 0.6);
    if (t > 0.46) {
      knight.lean = 0.1 * Math.sin(t * 40) * (1 - smooth(t, 0.44, 0.62));
      on(to).cut = between(t, 0.46, 0.75);
    }
  },
});

/** Two jumps, like a stone over water. */
export const skip = (cast: Cast, from: Square, middle: Square, to: Square): Act => ({
  cast, seconds: 0.75, landsAt: 0.54,
  pose(t, { on, spot, over }) {
    const [a, m, b, knight] = [spot(from), spot(middle), spot(to), on(from)];
    const side = sign(b.x - a.x);
    knight.order = 5;
    if (t < 0.27) {
      go(knight, a, m, between(t, 0, 0.26));
      knight.z = 0.8 * hop(t, 0, 0.26);
      knight.lean = 0.15 * side;
    } else {
      go(knight, m, b, between(t, 0.28, 0.56));
      knight.z = hop(t, 0.28, 0.56);
      knight.lean = 0.2 * side * (1 - smooth(t, 0.5, 0.6));
    }
    over.thud(m.x, m.y, between(t, 0.24, 0.5), 0.5);
    over.thud(b.x, b.y, between(t, 0.54, 0.75), 0.6);
    if (knight.z > 0.1) {
      over.speed(knight.x - 0.1 * side, knight.y - knight.z + 0.3, b.x - a.x, b.y - a.y, 0.9, 5, Math.floor(t * 14), 0.8, 0.5);
    }
  },
});

/** The bishop sinks into its shadow, and another piece rises out of it. */
export const revive = (cast: Cast, tile: Square, piece: string): Act => ({
  cast, seconds: 1.2,
  pose(t, { on, spot, add, under, over }) {
    const [at, bishop] = [spot(tile), on(tile)];
    bishop.tall = 1 - 0.95 * faster(t, 0.05, 0.45);
    bishop.wide = 1 + 0.25 * smooth(t, 0.1, 0.45);
    if (t >= 0.46) bishop.alpha = 0;
    const spread = smooth(t, 0.1, 0.5);
    under.spot(at.x, at.y + 0.34, 0.48 * spread, 0.16 * spread, INK, 1 - smooth(t, 0.7, 1));
    over.focus(at.x, at.y, 1.7, 0.55 * hop(t, 0.4, 0.9), 4, 46, PAPER);
    if (t > 0.5) add(piece, at, { tall: Math.max(0.02, spring(t, 0.5, 0.95)), black: t < 0.8 });
    over.thud(at.x, at.y, between(t, 0.9, 1.15));
  },
});

const flicker = (t: number, i: number) => 0.38 + 0.14 * Math.sin(t * 26 + i * 3.1);

/** Both Saints bow, and a faint queen shows on each tile while the opponent decides. */
export const reviveQueen = (cast: Cast, tiles: Square[], queen: string): Act => ({
  cast, seconds: 1.1,
  pose(t, { on, spot, add }) {
    tiles.forEach((tile, i) => {
      on(tile).tall = 1 - 0.95 * faster(t, 0.02, 0.4);
      if (t < 0.4) return;
      on(tile).alpha = 0;
      add(queen, spot(tile), { alpha: flicker(t, i) * smooth(t, 0.4, 0.5) * (1 - smooth(t, 0.95, 1.1)) });
    });
  },
});

/** The queen fills in on the tile that was chosen and runs out like water on the other. */
export const chooseQueen = (cast: Cast, tiles: Square[], chosen: Square, queen: string): Act => ({
  cast, seconds: 0.7,
  pose(t, { spot, add, under, over }) {
    tiles.forEach((tile, i) => {
      const at = spot(tile);
      if (tile === chosen) {
        add(queen, at, { alpha: mix(flicker(t, i), 1, smooth(t, 0.25, 0.45)) });
        over.thud(at.x, at.y, between(t, 0.42, 0.7));
      } else {
        const spread = smooth(t, 0.05, 0.25);
        under.spot(at.x, at.y + 0.35, 0.55 * spread, 0.12 * spread, INK, 1 - smooth(t, 0.3, 0.6));
        if (t < 0.3) add(queen, at, { tall: 1 - 0.95 * faster(t, 0.02, 0.3), alpha: flicker(t, i) });
      }
    });
  },
});

/** Off the side of the board, which jolts, and back across it on a trail of ink. */
export const bounce = (cast: Cast, from: Square, edge: Square, to: Square, takes: boolean): Act => ({
  cast, seconds: 0.85, landsAt: 0.52,
  pose(t, { on, spot, under, over, shake }) {
    const [a, tile, b, bishop] = [spot(from), spot(edge), spot(to), on(from)];
    const [into, away] = [toward(a, tile), toward(tile, b)];
    // Straight out of the side that it hits
    const wall = {
      x: sign(into.x) !== sign(away.x) ? sign(into.x) : 0,
      y: sign(into.y) !== sign(away.y) ? sign(into.y) : 0,
    };
    const e = { x: tile.x + 0.15 * wall.x, y: tile.y + 0.15 * wall.y };
    const [first, second] = [Math.hypot(e.x - a.x, e.y - a.y), Math.hypot(b.x - e.x, b.y - e.y)];
    const turn = first / (first + second);
    bishop.order = 5;
    const hit = t > 0.24;
    if (!hit) {
      const u = faster(t, 0, 0.24);
      go(bishop, a, e, u);
      bishop.lean = 0.4 * sign(into.x) * u;
    } else {
      go(bishop, e, b, faster(t, 0.28, 0.54));
      bishop.lean = 0.45 * sign(away.x) * (1 - smooth(t, 0.52, 0.62));
      bishop.wide = 1 - 0.35 * hop(t, 0.22, 0.34);
    }
    under.brush(
      [point(a), point(e), point(b)], 0.3, INK, between(t, 0.4, 0.8),
      hit ? mix(turn, 1, faster(t, 0.28, 0.54)) : turn * faster(t, 0, 0.24), 4,
    );
    if (hit) {
      const jolt = 0.14 * Math.exp(-(t - 0.24) * 14) * Math.cos((t - 0.24) * 60);
      shake.x = wall.x * jolt;
      shake.y = wall.y * jolt;
      const w = { x: tile.x + 0.45 * wall.x, y: tile.y + 0.45 * wall.y };
      over.star(w.x, w.y, 0.7 * (1 - between(t, 0.24, 0.42)), 9, 2);
      over.crack(w.x, w.y, 0.7, 1 - smooth(t, 0.5, 0.8), 4, 6);
    }
    if (takes && t > 0.52) {
      const victim = on(to);
      knock(victim, away, between(t, 0.52, 0.85), 1.9, 5);
      victim.alpha = 1 - smooth(t, 0.7, 0.85);
      victim.order = 6;
      over.star(b.x + 0.2 * away.x, b.y + 0.2 * away.y, 0.85 * (1 - between(t, 0.54, 0.7)), 10, 6);
    }
  },
});

/** The queen jumps like a knight, on wings of ink. */
export const leap = (cast: Cast, from: Square, to: Square, takes: boolean): Act => ({
  cast, seconds: 0.75, landsAt: 0.42,
  pose(t, { on, spot, over }) {
    const [a, b, queen] = [spot(from), spot(to), on(from)];
    if (takes && t > 0.42) on(to).alpha = 0;
    queen.order = 6;
    queen.tall = 1 - 0.22 * hop(t, 0, 0.18);
    go(queen, a, b, between(t, 0.14, 0.42));
    queen.z = 1.3 * hop(t, 0.14, 0.42);
    if (queen.z > 0.05) {
      const [spread, y] = [queen.z * 0.385, queen.y - queen.z];
      for (const side of [-1, 1]) {
        for (let i = 0; i < 4; i++) {
          over.brush(
            [[queen.x + side * 0.25, y], [queen.x + side * (0.6 + spread - i * 0.1), y - 0.45 + i * 0.24]],
            0.13, INK, 0, 1, i + side + 4,
          );
        }
      }
    }
    if (t <= 0.42) return;
    if (takes) over.star(b.x, b.y + 0.1, 0.95 * (1 - between(t, 0.42, 0.6)), 11, 3);
    else over.thud(b.x, b.y, between(t, 0.42, 0.7), 0.6);
  },
});

/** The queen and another piece curve past each other, and each turns over once, like a card. */
export const swap = (cast: Cast, from: Square, to: Square): Act => ({
  cast, seconds: 0.8, landsAt: 0.52,
  pose(t, { on, spot, under, over }) {
    const way = toward(spot(from), spot(to));
    const u = smooth(t, 0.06, 0.54);
    for (const [start, end, side] of [[from, to, 1], [to, from, -1]]) {
      const [a, b, piece] = [spot(start), spot(end), on(start)];
      const along = (v: number): Point => {
        const bow = 0.42 * side * Math.sin(v * Math.PI);
        return [mix(a.x, b.x, v) + way.y * bow, mix(a.y, b.y, v) - way.x * bow];
      };
      [piece.x, piece.y] = along(u);
      piece.order = 4 + side;
      piece.wide = Math.max(0.08, Math.abs(Math.cos(u * Math.PI)));
      piece.tall = 1 - 0.14 * hop(t, 0, 0.12) - 0.14 * hop(t, 0.52, 0.66);
      const trail = Array.from({ length: 13 }, (_, n) => along(n / 12));
      under.brush(trail, 0.13, INK, between(t, 0.24, 0.7), u, 4 + side, 0.8);
      over.thud(b.x, b.y, between(t, 0.53, 0.8), 0.5);
    }
  },
});

/**
 * Both tiles turn over like cards, and only the queen is left. For games from before Trickster traded
 * places.
 */
export const sacrifice = (cast: Cast, from: Square, to: Square): Act => ({
  cast, seconds: 0.8, landsAt: 0.33,
  pose(t, { on, spot, add, over }) {
    const [a, b, queen, given] = [spot(from), spot(to), on(from), on(to)];
    queen.wide = given.wide = Math.max(0.03, Math.cos((between(t, 0.02, 0.3) * Math.PI) / 2));
    if (t > 0.33) queen.alpha = given.alpha = 0;
    if (during(t, 0.26, 0.38)) for (const { x, y } of [a, b]) over.line([[x, y - 0.45], [x, y + 0.42]], 0.06);
    if (t <= 0.36) return;
    const u = Math.sin((between(t, 0.36, 0.6) * Math.PI) / 2);
    add(queen.code, b, { wide: Math.max(0.03, u), lean: 0.12 * Math.sin(t * 38) * (1 - smooth(t, 0.58, 0.8)) });
    const card = 0.9 * (1 - smooth(t, 0.6, 0.8));
    over.rect(a.x - 0.42 * u, a.y - 0.42, 0.84 * u, 0.84, INK, card);
    over.rect(a.x - 0.36 * u, a.y - 0.36, 0.72 * u, 0.72, PAPER, card);
    if (t < 0.46) over.star(b.x, b.y, 0.9 * (1 - between(t, 0.36, 0.52)), 10, 5);
  },
});

/** The pawn takes a piece and leaves its shadow behind, which fills in. */
export const afterimage = (cast: Cast, from: Square, to: Square): Act => ({
  cast, seconds: 0.8, landsAt: 0.18,
  pose(t, { on, spot, add, over }) {
    const [a, b, pawn, victim] = [spot(from), spot(to), on(from), on(to)];
    const way = toward(a, b);
    pawn.order = 4;
    go(pawn, a, b, faster(t, 0.02, 0.2));
    pawn.lean = 0.35 * sign(way.x) * hop(t, 0, 0.28);
    if (t < 0.3) over.speed(pawn.x - way.x * 0.4, pawn.y - way.y * 0.4, way.x, way.y, 0.9 * (1 - between(t, 0.18, 0.3)), 6, 3);
    if (t > 0.18) {
      knock(victim, way, between(t, 0.18, 0.45), 1.4, 4);
      victim.alpha = 1 - smooth(t, 0.3, 0.45);
      over.star(b.x + 0.1 * way.x, b.y + 0.1 * way.y, 0.7 * (1 - between(t, 0.18, 0.34)), 9, 4);
    }
    if (t > 0.06) {
      add(pawn.code, a, {
        alpha: mix(0.4, 1, smooth(t, 0.36, 0.62)), black: t < 0.42, tall: 1 + 0.12 * hop(t, 0.55, 0.75),
      });
    }
    over.thud(a.x, a.y, between(t, 0.62, 0.8), 0.35);
  },
});

/** For a moment the pawn is on every tile of its long step at once. */
export const thrust = (cast: Cast, from: Square, to: Square): Act => ({
  cast, seconds: 0.42, landsAt: 0.24,
  pose(t, { on, spot, under, over }) {
    const [a, b, pawn] = [spot(from), spot(to), on(from)];
    const [tip, base] = [slower(t, 0.02, 0.14), faster(t, 0.08, 0.24)];
    const [front, back] = [mix(a.y, b.y, tip), mix(a.y, b.y, base)];
    const long = Math.abs(front - back);
    pawn.order = 4;
    pawn.y = Math.max(front, back);
    pawn.tall = (1 + long * 0.98) * (1 - 0.14 * hop(t, 0.24, 0.36));
    pawn.wide = 1 - 0.3 * Math.min(1, long);
    if (long > 0.1) under.brush([point(a), [b.x, front]], 0.7, INK, base * 0.9, 1, 3, 0.9);
    over.thud(b.x, b.y, between(t, 0.23, 0.42), 0.5);
  },
});

/** The pawn takes what is behind it without turning round, so the speed lines run the wrong way. */
export const backstab = (cast: Cast, from: Square, to: Square): Act => ({
  cast, seconds: 0.55, landsAt: 0.2,
  pose(t, { on, spot, over }) {
    const [a, b, pawn, victim] = [spot(from), spot(to), on(from), on(to)];
    const way = toward(a, b);
    pawn.order = 4;
    go(pawn, a, b, faster(t, 0.04, 0.22));
    pawn.lean = 0.3 * sign(way.x) * hop(t, 0.02, 0.3);
    if (during(t, 0.06, 0.34)) {
      over.speed(pawn.x - way.x * 0.35, pawn.y - way.y * 0.35, way.x, way.y, 1.1 * (1 - between(t, 0.24, 0.34)), 7, 5);
    }
    if (t <= 0.2) return;
    knock(victim, way, between(t, 0.2, 0.55), 2.1, 4.5);
    victim.alpha = 1 - smooth(t, 0.42, 0.55);
    victim.order = 5;
    over.star(b.x + 0.2 * way.x, b.y + 0.1 * way.y, 0.75 * (1 - between(t, 0.2, 0.34)), 9, 8);
  },
});

