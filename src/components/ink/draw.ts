// The ink that is drawn on the board while a move plays. Units are tiles, measured from the top left of
// the board on the screen. The same numbers always draw the same picture, so nothing flickers by chance.

export const INK = "#0b0b0d";
export const PAPER = "#fbf9f3";
/** Only for what is about to be destroyed, or just was. */
export const RED = "#d3202a";
const LIGHT = "#e6ebe4";
const DARK = "#7f9c8f";
export const TAU = Math.PI * 2;

export type Point = readonly [x: number, y: number];

// How far along something is, from 0 to 1, between two times
export const between = (t: number, a: number, b: number) => Math.max(0, Math.min(1, (t - a) / (b - a)));
export const smooth = (t: number, a: number, b: number) => {
  const u = between(t, a, b);
  return u * u * (3 - 2 * u);
};
export const faster = (t: number, a: number, b: number) => between(t, a, b) ** 3;
export const slower = (t: number, a: number, b: number) => 1 - (1 - between(t, a, b)) ** 3;
/** Goes a little too far, then settles. */
export const spring = (t: number, a: number, b: number) => {
  const u = between(t, a, b) - 1;
  return 1 + 2.7 * u * u * u + 1.7 * u * u;
};
/** Up to 1 and back to 0. */
export const hop = (t: number, a: number, b: number) => {
  const u = between(t, a, b);
  return 4 * u * (1 - u);
};
export const during = (t: number, a: number, b: number) => t >= a && t < b;
export const mix = (a: number, b: number, u: number) => a + (b - a) * u;

/** Always the same number from 0 to 1 for the same seed. */
export const scatter = (seed: number) => {
  const v = Math.sin(seed * 127.1 + 311.7) * 43758.5453;
  return v - Math.floor(v);
};

const tileColor = (x: number, y: number) => ((Math.floor(x) + Math.floor(y)) % 2 ? DARK : LIGHT);
const onBoard = (x: number, y: number) => x >= 0 && x < 8 && y >= 0 && y < 8;

/** How loose a tile is, `i` and `j` tiles away from where the shaking starts. The nearest go first. */
const looseness = (i: number, j: number, u: number) =>
  Math.max(0, Math.min(1, u * 1.9 - Math.max(Math.abs(i), Math.abs(j)) * 0.38));
/** How far a loose tile, and a piece on it, is off its place: across, down and turned. */
export function rattle(i: number, j: number, u: number, t: number): [x: number, y: number, turn: number] {
  const v = looseness(i, j, u);
  const n = (i + 9) * 13 + j * 7;
  return [
    0.035 * v * Math.sin(t * 61 + n),
    0.05 * v * Math.sin(t * 53 + n * 2),
    0.18 * v * (scatter(n) - 0.5) + 0.05 * v * Math.sin(t * 47 + n * 3),
  ];
}

type Pen = CanvasRenderingContext2D;

const TOOLS = {
  spot(c: Pen, x: number, y: number, rx: number, ry: number, color = INK, alpha = 1) {
    if (rx <= 0 || ry <= 0 || alpha <= 0) return;
    c.globalAlpha = alpha;
    c.fillStyle = color;
    c.beginPath();
    c.ellipse(x, y, rx, ry, 0, 0, TAU);
    c.fill();
  },

  /** A dry brush stroke: many hairs that run out at different lengths. `from` and `to` are the part in view. */
  brush(c: Pen, points: Point[], width: number, color = INK, from = 0, to = 1, seed = 1, alpha = 1) {
    if (to <= from || alpha <= 0) return;
    const lengths = points.slice(1).map((p, i) => Math.hypot(p[0] - points[i][0], p[1] - points[i][1]));
    const total = lengths.reduce((a, b) => a + b, 0);
    if (total === 0) return;
    const along = (u: number) => {
      let d = u * total;
      let i = 0;
      while (i < lengths.length - 1 && d > lengths[i]) d -= lengths[i++];
      const [p, q, l] = [points[i], points[i + 1], lengths[i] || 1];
      return {
        x: p[0] + ((q[0] - p[0]) * d) / l, y: p[1] + ((q[1] - p[1]) * d) / l,
        nx: -(q[1] - p[1]) / l, ny: (q[0] - p[0]) / l,
      };
    };
    c.globalAlpha = alpha;
    c.strokeStyle = color;
    c.lineCap = c.lineJoin = "round";
    const hairs = 11;
    for (let h = 0; h < hairs; h++) {
      const v = h / (hairs - 1) - 0.5;
      const end = to - (to - from) * scatter(seed + h * 3.7) * 0.22;
      const start = from + (to - from) * scatter(seed + h * 9.1) * (0.15 + Math.abs(v) * 0.7);
      if (end <= start) continue;
      c.lineWidth = (width / hairs) * (1.2 + 0.9 * scatter(seed + h));
      c.beginPath();
      for (let i = 0; i <= 26; i++) {
        const u = start + ((end - start) * i) / 26;
        const { x, y, nx, ny } = along(u);
        const spread = width * (0.55 + 0.45 * Math.sin(Math.PI * Math.min(1, 0.15 + ((u - from) / (to - from)) * 0.85)));
        c.lineTo(x + nx * v * spread, y + ny * v * spread);
      }
      c.stroke();
    }
  },

  /** Lines trailing behind something moving along `dx`, `dy`. */
  speed(c: Pen, x: number, y: number, dx: number, dy: number, length: number, count: number, seed = 1, alpha = 1, width = 0.7) {
    if (alpha <= 0 || length <= 0) return;
    const m = Math.hypot(dx, dy) || 1;
    dx /= m;
    dy /= m;
    c.globalAlpha = alpha;
    c.fillStyle = INK;
    for (let i = 0; i < count; i++) {
      const side = (i / (count - 1) - 0.5) * width;
      const l = length * (0.45 + 0.55 * scatter(seed + i));
      const back = 0.1 * scatter(seed + i * 5);
      const w = 0.012 + 0.022 * scatter(seed + i * 2);
      const [X, Y] = [x - dy * side - dx * back, y + dx * side - dy * back];
      c.beginPath();
      c.moveTo(X - dy * w, Y + dx * w);
      c.lineTo(X + dy * w, Y - dx * w);
      c.lineTo(X - dx * l, Y - dy * l);
      c.fill();
    }
  },

  /** Lines pointing at one place from all around. */
  focus(c: Pen, x: number, y: number, radius: number, alpha: number, seed = 1, count = 70, color = INK) {
    if (alpha <= 0) return;
    c.globalAlpha = alpha;
    c.fillStyle = color;
    for (let i = 0; i < count; i++) {
      const g = ((i + scatter(seed + i) * 0.8) * TAU) / count;
      const w = 0.006 + 0.02 * scatter(seed + i * 3) ** 2;
      const r = radius * (1 + 0.7 * scatter(seed + i * 7) ** 2);
      c.beginPath();
      c.moveTo(x + Math.cos(g) * r, y + Math.sin(g) * r);
      c.lineTo(x + Math.cos(g - w) * 13, y + Math.sin(g - w) * 13);
      c.lineTo(x + Math.cos(g + w) * 13, y + Math.sin(g + w) * 13);
      c.fill();
    }
  },

  star(c: Pen, x: number, y: number, radius: number, points = 10, seed = 1) {
    if (radius <= 0) return;
    c.beginPath();
    for (let i = 0; i < points * 2; i++) {
      const g = (i * Math.PI) / points + scatter(seed) * 3;
      const r = i % 2 ? radius * 0.55 : radius * (0.75 + 0.5 * scatter(seed + i));
      c.lineTo(x + Math.cos(g) * r, y + Math.sin(g) * r);
    }
    c.closePath();
    c.fillStyle = PAPER;
    c.fill();
    c.strokeStyle = INK;
    c.lineWidth = 0.045;
    c.lineJoin = "round";
    c.stroke();
  },

  /** A square of torn paper, `half` tiles to each side. Without paper it is only the torn edge. */
  torn(c: Pen, x: number, y: number, half: number, alpha: number, seed = 1, paper = true) {
    if (half <= 0 || alpha <= 0) return;
    c.globalAlpha = alpha;
    c.beginPath();
    const count = Math.max(4, Math.round(half * 9));
    for (let side = 0; side < 4; side++) {
      for (let i = 0; i < count; i++) {
        const u = (i / count) * 2 * half - half;
        const o = half + (scatter(seed + side * 31 + i) - 0.5) * 0.2;
        const [px, py] = [[u, -o], [o, u], [-u, o], [-o, -u]][side];
        c.lineTo(x + px, y + py);
      }
    }
    c.closePath();
    if (paper) {
      c.fillStyle = PAPER;
      c.fill();
    }
    c.strokeStyle = INK;
    c.lineWidth = 0.08;
    c.lineJoin = "round";
    c.stroke();
  },

  /** Bits flying out, `u` of the way. */
  bits(c: Pen, x: number, y: number, reach: number, u: number, count: number, seed = 1) {
    if (u <= 0 || u >= 1) return;
    c.lineWidth = 0.025;
    c.strokeStyle = INK;
    c.lineJoin = "round";
    for (let i = 0; i < count; i++) {
      const g = scatter(seed + i) * TAU;
      const d = reach * (0.35 + 0.75 * scatter(seed + i * 3)) * (1 - (1 - u) ** 2.4);
      const s = 0.1 * (0.4 + scatter(seed + i * 7)) * (1 - u * u);
      const [X, Y] = [x + Math.cos(g) * d, y + Math.sin(g) * d + u * u * 0.35];
      c.fillStyle = i % 3 ? INK : PAPER;
      c.beginPath();
      for (let q = 0; q < 4; q++) {
        c.lineTo(X + Math.cos(q * 1.6 + i + u * 5) * s * (q % 2 ? 1 : 0.7), Y + Math.sin(q * 1.6 + i + u * 5) * s);
      }
      c.closePath();
      c.fill();
      c.stroke();
    }
  },

  /** Dust kicked up to both sides by a landing on this tile, `u` of the way. */
  thud(c: Pen, x: number, y: number, u: number, size = 0.5) {
    if (u <= 0 || u >= 1) return;
    c.globalAlpha = 1 - u * u;
    c.strokeStyle = INK;
    c.lineCap = "round";
    c.lineWidth = 0.05 * (1 - u);
    for (const side of [-1, 1]) {
      for (let i = 0; i < 3; i++) {
        const X = x + side * (size * 0.6 + size * u * (0.5 + 0.35 * i));
        const Y = y + 0.4 - i * 0.09 * (1 + u);
        c.beginPath();
        c.moveTo(X, Y);
        c.lineTo(X + side * 0.2 * (1 - u * 0.4), Y - 0.035 - i * 0.05);
        c.stroke();
      }
    }
  },

  crack(c: Pen, x: number, y: number, reach: number, alpha: number, seed = 1, count = 7) {
    if (alpha <= 0) return;
    c.globalAlpha = alpha;
    c.strokeStyle = INK;
    c.lineCap = "round";
    for (let i = 0; i < count; i++) {
      const g = ((i + scatter(seed + i) * 0.7) * TAU) / count;
      const l = reach * (0.6 + 0.5 * scatter(seed + i * 3));
      let [X, Y] = [x, y];
      for (let q = 1; q < 4; q++) {
        const turn = g + (scatter(seed + i * 11 + q) - 0.5) * 0.9;
        c.beginPath();
        c.moveTo(X, Y);
        X += (Math.cos(turn) * l) / 3;
        Y += (Math.sin(turn) * l) / 3;
        c.lineWidth = 0.05 * (1 - q / 4.5);
        c.lineTo(X, Y);
        c.stroke();
      }
    }
  },

  line(c: Pen, points: Point[], width: number, color = INK, alpha = 1) {
    if (alpha <= 0) return;
    c.globalAlpha = alpha;
    c.strokeStyle = color;
    c.lineWidth = width;
    c.lineCap = c.lineJoin = "round";
    c.beginPath();
    for (const [x, y] of points) c.lineTo(x, y);
    c.stroke();
  },

  rect(c: Pen, x: number, y: number, width: number, height: number, color: string, alpha = 1) {
    if (alpha <= 0) return;
    c.globalAlpha = alpha;
    c.fillStyle = color;
    c.fillRect(x, y, width, height);
  },

  crown(c: Pen, x: number, y: number, size: number, turn: number, alpha: number) {
    if (alpha <= 0) return;
    c.globalAlpha = alpha;
    c.translate(x, y);
    c.rotate(turn);
    c.scale(size, size);
    c.beginPath();
    for (const [px, py] of [[-0.24, 0.12], [-0.28, -0.14], [-0.13, -0.01], [0, -0.2], [0.13, -0.01], [0.28, -0.14], [0.24, 0.12]]) {
      c.lineTo(px, py);
    }
    c.closePath();
    c.fillStyle = RED;
    c.fill();
    c.strokeStyle = INK;
    c.lineWidth = 0.04;
    c.lineJoin = "round";
    c.stroke();
  },

  /** A black hole with the floor that was there falling into it, now `scale` of its size. */
  pit(c: Pen, x: number, y: number, half: number, scale: number, alpha: number) {
    c.beginPath();
    c.rect(x - half, y - half, 2 * half, 2 * half);
    c.clip();
    c.fillStyle = INK;
    c.fillRect(x - half, y - half, 2 * half, 2 * half);
    if (scale <= 0 || alpha <= 0) return;
    c.translate(x, y);
    c.scale(scale, scale);
    c.globalAlpha = alpha;
    for (let i = -half; i < half; i++) {
      for (let j = -half; j < half; j++) {
        if (!onBoard(x + i + 0.5, y + j + 0.5)) continue;
        c.fillStyle = tileColor(x + i + 0.5, y + j + 0.5);
        c.fillRect(i, j, 1.01, 1.01);
      }
    }
  },

  /** A tile at some part of its size. */
  tile(c: Pen, x: number, y: number, size: number) {
    if (size <= 0 || !onBoard(x, y)) return;
    c.fillStyle = tileColor(x, y);
    c.fillRect(x - size / 2, y - size / 2, size * 1.004, size * 1.004);
  },

  /** A tile turning over like a card, from its color to black. */
  flip(c: Pen, x: number, y: number, u: number) {
    if (u <= 0) return;
    const width = Math.abs(Math.cos(Math.PI * u));
    const height = 1 + 0.12 * Math.sin(Math.PI * u);
    c.fillStyle = INK;
    c.fillRect(x - 0.5, y - 0.5, 1.004, 1.004);
    c.fillStyle = u < 0.5 ? tileColor(x, y) : "#26302c";
    c.fillRect(x - width * 0.5 + 0.02, y - height * 0.5 + 0.02, Math.max(0.03, width) - 0.04, height - 0.04);
    if (u >= 1) {
      c.strokeStyle = "#46544e";
      c.lineWidth = 0.025;
      c.strokeRect(x - 0.45, y - 0.45, 0.9, 0.9);
    }
  },

  /** The floor working loose around a place: tiles shrink, tilt and rattle over a black gap. */
  loose(c: Pen, x: number, y: number, half: number, u: number, t: number) {
    if (u <= 0) return;
    for (let i = -half + 0.5; i < half; i++) {
      for (let j = -half + 0.5; j < half; j++) {
        const [X, Y] = [x + i, y + j];
        if (!onBoard(X, Y)) continue;
        const [dx, dy, turn] = rattle(i, j, u, t);
        const size = 1.004 - 0.13 * looseness(i, j, u);
        c.fillStyle = INK;
        c.fillRect(X - 0.5, Y - 0.5, 1.004, 1.004);
        c.save();
        c.translate(X + dx, Y + dy);
        c.rotate(turn);
        c.fillStyle = tileColor(X, Y);
        c.fillRect(-size / 2, -size / 2, size, size);
        c.restore();
      }
    }
  },
};

type Tools = typeof TOOLS;
/** The same tools, holding what they draw until the layer's turn comes. */
export type Layer = {
  [K in keyof Tools]: Tools[K] extends (c: Pen, ...rest: infer Rest) => void ? (...rest: Rest) => void : never;
};

export function layer(): { ink: Layer; draw: (c: Pen) => void } {
  const strokes: ((c: Pen) => void)[] = [];
  const ink = Object.fromEntries(
    Object.entries(TOOLS).map(([name, tool]) => [
      name,
      (...rest: unknown[]) => strokes.push((c) => (tool as (c: Pen, ...rest: unknown[]) => void)(c, ...rest)),
    ]),
  ) as unknown as Layer;
  return {
    ink,
    draw(c) {
      for (const stroke of strokes) {
        c.save();
        stroke(c);
        c.restore();
      }
    },
  };
}
