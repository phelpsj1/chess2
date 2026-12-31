import type { Square } from "@/game";
import {
  between, faster, hop, INK, mix, PAPER, type Point, RED, slower, smooth, spring, TAU,
} from "./draw";
import { type Act, type Actor, type Cast, shakeWith, type Spot, type Stage } from "./stage";

const jitter = (t: number, amount = 1) => Math.sin(t * 95) * 0.035 * amount;
const RING: Point[] = [[0, -1], [1, -1], [1, 0], [1, 1], [0, 1], [-1, 1], [-1, 0], [-1, -1]];

/** Everything a blast hits: the middle first, then what stood around it. */
interface Blast {
  cast: Cast;
  center: Square;
  victims: Square[];
}
/** A king that is blown up: where it runs to first, and where its crown comes down. */
export interface LastKing { from: Square; step: Square | null; crown: Square }

/** The edge of a blast, as far as it is on the board. */
const box = ({ x, y }: Spot, half: number): Point[] => {
  const on = (v: number) => Math.max(0.045, Math.min(7.955, v));
  return ([[-1, 1], [1, 1], [1, -1], [-1, -1], [-1, 1]] as Point[]).map(([i, j]) => [on(x + i * half), on(y + j * half)]);
};

function throwCrown({ over }: Stage, from: Spot, to: Spot, t: number, start: number) {
  const g = between(t, start, start + 0.4);
  if (g <= 0) return;
  const rock = g >= 1 ? 0.2 * Math.sin(t * 22) * (1 - smooth(t, start + 0.5, start + 0.9)) : 0;
  over.crown(mix(from.x, to.x, g), mix(from.y - 0.2, to.y + 0.15, g) - 3.1 * g * (1 - g), 1.1, g * TAU + rock, 1);
}

/** The pieces are only shadows now, and are gone a moment later. */
const shadow = (piece: Actor, { x, y }: Spot, f: number, alpha: number, size: number) => {
  piece.black = true;
  piece.alpha = alpha;
  piece.size = size;
  piece.x += (piece.x - x) * 0.3 * f;
  piece.y += (piece.y - y) * 0.3 * f;
};

/** A Reaper: the tiles around it turn black, and its scythe goes round once. */
export const scythe = ({ cast, center, victims }: Blast, king?: LastKing): Act => ({
  cast, seconds: king ? 2.2 : 2,
  pose(t, stage) {
    const { on, spot, under, over, shake } = stage;
    const at = spot(center);
    const { x, y } = at;
    const reaper = on(center);
    const others = victims.map(on);
    if (t < 0.8) {
      RING.forEach(([i, j], n) => {
        if (x + i > 0 && x + i < 8 && y + j > 0 && y + j < 8) {
          under.flip(x + i, y + j, smooth(t, 0.42 * n * 0.09, 0.42 * (n * 0.09 + 0.36)));
        }
      });
      reaper.tall = 1 - 0.2 * smooth(t, 0.1, 0.35) + 0.25 * smooth(t, 0.36, 0.46);
      reaper.wide = 1 + 0.12 * smooth(t, 0.1, 0.35) - 0.12 * smooth(t, 0.36, 0.46);
      if (t < 0.4) reaper.x += jitter(t, smooth(t, 0.15, 0.38));
      const pull = smooth(t, 0, 0.35);
      for (const piece of others) {
        piece.lean = (x - piece.x) * 0.22 * pull;
        piece.x = mix(piece.x, x, 0.14 * pull);
        piece.y = mix(piece.y, y, 0.14 * pull);
      }
      if (t > 0.4) {
        const sweep = slower(t, 0.4, 0.78) * TAU;
        const arc = (r: number) => Array.from({ length: 41 }, (_, i): Point => {
          const g = -2.2 + (sweep * i) / 40;
          return [x + Math.cos(g) * r, y + Math.sin(g) * r];
        });
        reaper.turn = sweep;
        over.brush(arc(1.32), 0.42, RED, between(t, 0.5, 0.95) * 0.8, 1, 4);
        over.brush(arc(1.49), 0.07, INK, 0.1, 1, 9);
      }
      return;
    }
    const left = 1 - smooth(t, 1.1, 1.9);
    under.torn(x, y, 1.5, left, 6);
    under.crack(x, y, 1.5, 0.8 * left, 3, 9);
    if (t < 1.06) over.focus(x, y, 2.5, 1 - smooth(t, 0.94, 1.08), 5, 80);
    const f = between(t, 0.8, 1.08);
    for (const piece of [...others, reaper]) shadow(piece, at, f, 1 - smooth(t, 0.9, 1.08), 1 + 0.35 * f);
    over.bits(x, y, 2.6, between(t, 0.82, 1.7), 26, 3);
    shake.x = jitter(t, 1 - smooth(t, 0.82, 1.1));
    shake.y = jitter(t + 0.3, 1 - smooth(t, 0.82, 1.1));
    if (king) throwCrown(stage, spot(king.from), spot(king.crown), t, 0.85);
  },
});

/** A Reaper that takes a single enemy piece: one straight cut, and both come apart. */
export const duel = ({ cast, center, victims: [victim] }: Blast): Act => ({
  cast, seconds: 1.5,
  pose(t, { on, spot, under, over }) {
    const [a, b, reaper] = [spot(center), spot(victim), on(center)];
    const along = (u: number): Point => [mix(a.x, b.x, u), mix(a.y, b.y, u)];
    under.flip(b.x, b.y, Math.min(smooth(t, 0, 0.25), 1 - smooth(t, 1.2, 1.45)));
    reaper.tall = 1 - 0.18 * smooth(t, 0.05, 0.3) + 0.18 * smooth(t, 0.34, 0.42);
    reaper.turn = TAU * slower(t, 0.34, 0.6);
    if (t > 0.36) over.brush([along(-0.9), along(1.9)], 0.34, RED, between(t, 0.5, 0.72), slower(t, 0.36, 0.48), 4);
    if (t > 0.4 && t < 0.9) over.line([along(0.55), along(1.45)], 0.05, PAPER);
    if (t > 0.9) reaper.cut = on(victim).cut = between(t, 0.9, 1.4);
  },
});

/** A Regent goes off in the air over torn paper, with everyone in the box. */
function burst({ under, over, shake }: Stage, { x, y }: Spot, t: number, from: number, height: number) {
  const s = t - from;
  const left = 1 - smooth(s, 0.55, 1);
  under.torn(x, y, 2.5 * (0.35 + 0.65 * slower(s, 0.02, 0.14)), left, Math.floor(Math.min(s, 0.3) * 10) + 14);
  under.crack(x, y, 2.4, 0.8 * left, 5, 12);
  if (s < 0.22) over.star(x, y - height, 1.5 * (1 - between(s, 0, 0.22)), 13, 4);
  if (s < 0.25) over.focus(x, y, 3.7, 1 - smooth(s, 0.1, 0.25), Math.floor(t * 12), 90);
  over.bits(x, y - 0.7 * height, 3.4, between(s, 0.02, 0.9), 30, 8);
  shake.x = jitter(t, 2 * (1 - smooth(s, 0, 0.45)));
  shake.y = jitter(t + 0.1, 2 * (1 - smooth(s, 0, 0.45)));
}

/** A Regent: she rises, shakes, and blows up. When it is mate, the king first tries one last step. */
export const rise = ({ cast, center, victims }: Blast, king?: LastKing): Act => {
  // The king needs time for its step before she goes
  const wait = king ? 0.35 : 0;
  const boom = 1.4 + wait;
  return {
    cast, seconds: boom + (king ? 1.25 : 1.1),
    pose(t, stage) {
      const { on, spot, all, under, over } = stage;
      const at = spot(center);
      const queen = on(center);
      const last = king && on(king.from);
      if (king && last) {
        const [a, b] = [spot(king.from), spot(king.step ?? king.from)];
        const u = smooth(t, 0.6, 0.85);
        last.x = mix(a.x, b.x, u);
        last.y = mix(a.y, b.y, u);
        last.z = 0.22 * hop(t, 0.6, 0.85);
        last.lean = t < 0.6 ? 0.12 * Math.sin(t * 26) : 0.2 * smooth(t, 1, 1.2);
        over.thud(b.x, b.y, between(t, 0.84, 1.1), 0.4);
      }
      const others = victims.map(on);
      queen.order = 9;
      if (t < boom) {
        const [up, shaking] = [smooth(t, 0.1 + 2 * wait, 0.65 + 2 * wait), between(t, 0.55 + wait, boom)];
        under.loose(at.x, at.y, 2.5, shaking, t);
        for (const piece of others) shakeWith(piece, at, shaking, t);
        under.line(box(at, 2.5), 0.09, RED, smooth(t, 0.1, 0.35));
        queen.z = 1.15 * up;
        queen.wide = queen.tall = 1 + 0.25 * up;
        if (shaking > 0) {
          queen.x += jitter(t, 0.4 + 3 * shaking);
          queen.z += jitter(t + 0.2, 2 * shaking);
          queen.lean = 0.12 * shaking * Math.sin(t * 71);
        }
        return;
      }
      const f = between(t, boom, boom + 0.3);
      const alpha = 1 - smooth(t, boom + 0.15, boom + 0.32);
      queen.z = 1.15;
      for (const piece of [...others, queen]) shadow(piece, at, f, alpha, (piece === queen ? 1.25 : 1) + 0.5 * f);
      if (king && last) {
        last.turn = 0.9 * f;
        const gone = new Set<Actor>([...others, queen]);
        for (const piece of all()) if (!gone.has(piece)) piece.z = 0.2 * hop(t, boom + 0.05, boom + 0.35);
        throwCrown(stage, spot(king.step ?? king.from), spot(king.crown), t, boom + 0.05);
      }
      burst(stage, at, t, boom, 1.15);
    },
  };
};

/** A Regent that takes many: a line is cut round her, and the whole square drops out of the board. */
export const drop = ({ cast, center, victims }: Blast): Act => ({
  cast, seconds: 2.5,
  pose(t, { on, spot, all, under, over, shake }) {
    const at = spot(center);
    const { x, y } = at;
    const falling = [...victims.map(on), on(center)];
    if (t < 1.05) {
      const [cut, loose] = [between(t, 0.05, 0.78), smooth(t, 0.45, 1.05)];
      under.loose(x, y, 2.5, loose, t);
      for (const piece of falling) shakeWith(piece, at, loose, t);
      const corners = box(at, 2.5);
      const line = [corners[0]];
      for (let i = 1, left = cut * 4; i < 5 && left > 0; i++, left--) {
        const [p, q, v] = [corners[i - 1], corners[i], Math.min(1, left)];
        line.push([mix(p[0], q[0], v), mix(p[1], q[1], v)]);
      }
      if (cut > 0) over.line(line, 0.09, RED);
      if (cut > 0 && cut < 1) over.star(...line.at(-1)!, 0.2, 6, t * 20);
      return;
    }
    const [size, alpha] = [1 - 0.62 * faster(t, 1.05, 1.6), 1 - smooth(t, 1.3, 1.62)];
    under.pit(x, y, 2.5, size, alpha);
    for (const piece of falling) {
      const dx = piece.x - x;
      piece.x = x + dx * size;
      piece.y = y + (piece.y - y) * size;
      piece.size = size;
      piece.alpha = alpha;
      piece.turn = dx * size * 0.25 * between(t, 1.05, 1.6);
    }
    if (t < 1.7) under.torn(x, y, 2.5, 1, 8, false);
    const back = between(t, 1.7, 2.15);
    for (let i = -2; i <= 2; i++) {
      for (let j = -2; j <= 2; j++) {
        const late = (2 - Math.max(Math.abs(i), Math.abs(j))) * 0.22;
        if (back > 0) under.tile(x + i, y + j, Math.max(0, spring(back, late, late + 0.5)));
      }
    }
    // The ones just outside have a look
    for (const piece of all()) {
      const [dx, dy] = [piece.x - x, piece.y - y];
      if (!falling.includes(piece) && Math.max(Math.abs(dx), Math.abs(dy)) < 3.6) {
        piece.lean = -Math.sign(dx) * 0.16 * hop(t, 1.25, 2.45);
      }
    }
    shake.y = 0.05 * Math.sin(t * 70) * (1 - smooth(t, 1.05, 1.3));
  },
});

