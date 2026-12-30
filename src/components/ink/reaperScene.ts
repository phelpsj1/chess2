/**
 * The Reaper's cut scene, "It wanted company", as a function of time. The pieces stand where they do in
 * the game. Four shots: everyone leans in, it shuts its eyes, the scythe swings, and a hole is left.
 */
import * as T from "three";
import type { Color, GameState, Square } from "@/game";
import { type Ink, chunk, M, PIECES, reaper, scarf, scythe, wrapScarf } from "./models";
import type { InkRenderer } from "./renderer";

export interface ReaperScene {
  old: GameState;
  now: GameState;
  center: Square;
  /** Every tile the blast empties, the Reaper's own included. */
  hit: Square[];
  near: Color;
}

/** When each shot starts, in seconds. The blast comes between the last two. */
export const SHOTS = { eyes: 1, swing: 1.8, blast: 2.3, hole: 2.7, end: 3.8 };
const TILE = 1.2;

const ink = (color: Color): Ink => (color === "w" ? "white" : "black");
const mix = (a: number, b: number, u: number) => a + (b - a) * u;
const ease = (u: number) => {
  const v = Math.max(0, Math.min(1, u));
  return v * v * (3 - 2 * v);
};

/** Each shape is built once and shared, because the Reaper alone takes a tenth of a second. */
const built = new Map<string, T.Group>();
const get = (name: string, build: () => T.Group) => {
  if (!built.has(name)) built.set(name, build());
  return built.get(name)!.clone();
};
const pieceShape = (type: keyof typeof PIECES, color: Color) => get(type + color, () => PIECES[type](ink(color)));
const reaperShape = (color: Color) => get(`reaper${color}`, () => reaper(ink(color)));

/** Builds the shapes ahead of time, one per call. False once there are none left. */
export function prepare(): boolean {
  for (const color of ["w", "b"] as const) {
    if (!built.has(`reaper${color}`)) return !!reaperShape(color);
    for (const type of Object.keys(PIECES) as (keyof typeof PIECES)[]) {
      if (!built.has(type + color)) return !!pieceShape(type, color);
    }
  }
  if (built.has("scythe")) return false;
  return !!get("scythe", scythe);
}

function star(points: number, inner: number, seed: number) {
  const shape = new T.Shape();
  for (let i = 0; i < points * 2; i++) {
    const angle = (i / points) * Math.PI;
    const noise = Math.abs(Math.sin(i * 91.7 + seed) * 43758.5) % 1;
    const radius = i % 2 ? inner * (0.85 + noise * 0.2) : inner * (1.15 + noise * 0.9);
    shape[i ? "lineTo" : "moveTo"](Math.cos(angle) * radius, Math.sin(angle) * radius);
  }
  return M(new T.ShapeGeometry(shape), "burst");
}

export function reaperScene({ old, now, center, hit, near }: ReaperScene) {
  const side = near === "w" ? 1 : -1;
  const [cx, cy] = [center % 8, Math.floor(center / 8)];
  /** A tile as seen from the near side, with the Reaper in the middle: x to the right, z towards us. */
  const spot = (square: number) => ({
    x: ((square % 8) - cx) * side * TILE, z: (cy - Math.floor(square / 8)) * side * TILE,
  });
  const scene = new T.Scene();

  // The board, with one plain slab in place of the blasted tiles for the last shot
  const [tiles, broken] = [new T.Group(), new T.Group()];
  const flat = new T.BoxGeometry(TILE, 0.5, TILE);
  const blasted = (square: number) =>
    Math.max(Math.abs((square % 8) - cx), Math.abs(Math.floor(square / 8) - cy)) <= 1;
  for (let square = 0; square < 64; square++) {
    const { x, z } = spot(square);
    const tile = M(flat, (Math.floor(square / 8) + square) % 2 ? "tileA" : "tileB");
    tile.position.set(x, -0.25, z);
    (blasted(square) ? broken : tiles).add(tile);
  }
  const middle = { x: (3.5 - cx) * side * TILE, z: (cy - 3.5) * side * TILE };
  const rim = M(new T.BoxGeometry(8 * TILE + 0.5, 0.6, 8 * TILE + 0.5), "rim");
  rim.position.set(middle.x, -0.42, middle.z);
  tiles.add(rim);

  const hole = new T.Group();
  const [left, right] = [Math.max(0, cx - 1), Math.min(7, cx + 1)];
  const [low, high] = [Math.max(0, cy - 1), Math.min(7, cy + 1)];
  const [a, b] = [spot(low * 8 + left), spot(high * 8 + right)];
  const slab = M(new T.BoxGeometry(Math.abs(a.x - b.x) + TILE, 0.5, Math.abs(a.z - b.z) + TILE), "tileA");
  slab.position.set((a.x + b.x) / 2, -0.27, (a.z + b.z) / 2);
  hole.add(slab);
  for (let i = 0; i < 16; i++) {
    const rock = chunk(0.06 + 0.13 * Math.abs(Math.sin(i * 7.3)), i * 1.7);
    rock.position.set(
      slab.position.x + Math.sin(i * 2.4) * Math.sqrt(i / 16) * 1.4, 0.05,
      slab.position.z + Math.cos(i * 2.4) * Math.sqrt(i / 16) * 1.4,
    );
    hole.add(rock);
  }
  scene.add(tiles, broken, hole);

  // The other pieces, all facing the Reaper
  const others = old.board.flatMap((piece, square) => {
    if (!piece || square === center) return [];
    const { x, z } = spot(square);
    const away = Math.hypot(x, z);
    const [body, lean] = [pieceShape(piece.type, piece.color), new T.Group()];
    body.scale.setScalar(1.05);
    if (piece.flipped) {
      body.rotation.x = Math.PI;
      body.position.y = 1.9 * 1.05;
    }
    const turn = new T.Group();
    turn.rotation.y = Math.atan2(-x, -z);
    turn.add(body);
    lean.add(turn);
    lean.position.set(x, 0, z);
    scene.add(lean);
    return [{
      lean, x, z, away, dies: hit.includes(square), stays: now.board[square] !== null,
      axis: new T.Vector3(-z / away, 0, x / away),
    }];
  });

  // The view goes around the Reaper to the widest gap, but stays on our side if it can
  const gap = (angle: number) => Math.min(Math.PI, ...others.filter(({ away }) => away < 3.5).map(({ x, z, away }) => {
    const off = Math.abs(Math.atan2(x, z) - angle) % (2 * Math.PI);
    return Math.min(off, 2 * Math.PI - off) * (0.6 + away * 0.25);
  }));
  const angles = Array.from({ length: 48 }, (_, i) => ((i - 24) / 24) * Math.PI);
  const worth = (angle: number) => Math.min(gap(angle), 0.8) - Math.abs(angle - 0.25) * 0.12;
  const view = angles.reduce((best, angle) => (worth(angle) > worth(best) ? angle : best));

  /** Looks over the heads of the others when they stand all around it. */
  const crowded = gap(view) < 0.45 ? 1 : 0;

  const hero = new T.Group();
  const [body, blade] = [reaperShape(old.board[center]!.color), get("scythe", scythe)];
  hero.add(body, wrapScarf(), blade);
  hero.scale.setScalar(1.12);
  scene.add(hero);
  let tail: T.Mesh | null = null;

  const bursts = [star(34, 1.7, 1), star(30, 1.9, 5)];
  scene.add(...bursts);

  const camera = new T.PerspectiveCamera(56, 1, 0.05, 100);
  const up = new T.Vector3(0, 1, 0);
  const from = (x: number, y: number, z: number) => new T.Vector3(x, y, z).applyAxisAngle(up, view);
  const light = from(-6, 6, 3);

  /** `tall` is how much taller than wide the picture is: phones step back so that the sides fit. */
  function draw(renderer: InkRenderer, time: number, tall: number) {
    const wide = Math.max(1, 0.55 + 0.45 * tall);
    const { eyes, swing, blast, hole: after, end } = SHOTS;
    const shot = time < eyes ? 0 : time < swing ? 1 : time < blast ? 2 : time < after ? 3 : 4;
    const windUp = shot === 0 ? ease(time / eyes) * 0.5 : shot === 1 ? 0.5 : 1;
    const cut = shot === 2 ? ease((time - swing - 0.16) / 0.2) : 0;
    const boom = shot === 3 ? (time - blast) / (after - blast) : 0;

    tiles.visible = true;
    broken.visible = shot < 4;
    hole.visible = shot === 4;
    hero.visible = shot < 3;
    hero.rotation.y = view + (shot === 1 ? -0.45 : -0.25);
    const shut = shot > 1 || (shot === 1 && time > eyes + 0.42);
    body.traverse((part) => {
      if (part.name === "open") part.visible = !shut;
    });

    camera.fov = 56;
    let roll = 0;
    if (shot === 0) {
      camera.position.copy(from(0.9, 1.0 + crowded * 2, mix(5.4, 4.7, ease(time / eyes)) * wide));
      camera.lookAt(0, 1.45, 0);
      roll = -0.05;
    } else if (shot === 1) {
      camera.fov = 44;
      camera.position.copy(from(1.0, 2.05, mix(3.3, 2.9, (time - eyes) / (swing - eyes)) * wide));
      camera.lookAt(from(0.15, 1.75, 0));
      roll = 0.06;
    } else if (shot === 2) {
      camera.position.copy(from(1.55, 0.35 + cut * 0.4 + crowded * 2.2, 4.2 * wide));
      camera.lookAt(from(0, 2.05, 0));
      roll = -0.13 + cut * 0.25;
    } else if (shot === 3) {
      camera.position.copy(from(0.4, 1.3, 6.2 * wide));
      camera.lookAt(0, 1.2, 0);
      roll = Math.sin(time * 90) * 0.02;
    } else {
      camera.position.copy(from(-2.2, 6.4, 5.6).multiplyScalar(wide * mix(1, 1.05, (time - after) / (end - after))));
      camera.lookAt(0, 0, 0);
      roll = -0.12;
    }
    camera.rotateZ(roll);

    for (const { lean, x, z, away, dies, stays, axis } of others) {
      // Whoever stands between the view and the Reaper steps out of the picture
      const toCamera = Math.hypot(camera.position.x - x, camera.position.z - z);
      const inFront = x * camera.position.x + z * camera.position.z > 0;
      const across = Math.abs(x * Math.cos(view) - z * Math.sin(view));
      lean.visible = shot === 4 ? stays : (!inFront || across > (shot === 1 ? 1.1 : dies ? 0 : 1.5)) && toCamera > 1.1;
      const close = away < 3 ? 1 : 0.3;
      const tilt = shot === 4 ? 0 : shot === 3 ? (dies ? -0.35 - boom * 0.9 : -0.2) : ease(time / 0.7) * 0.2 * close;
      lean.quaternion.setFromAxisAngle(axis, tilt);
      const thrown = shot === 3 && dies ? boom * 1.5 : 0;
      lean.position.set(x * (1 + thrown / away), thrown * 0.7, z * (1 + thrown / away));
    }

    const rise = windUp;
    blade.visible = shot !== 1;
    blade.position.set(mix(-0.3, -0.55, rise) + cut * 0.9, mix(1.35, 2.75, rise) - cut * 1.4, mix(-0.6, -0.35, rise) + cut * 1.35);
    blade.rotation.set(mix(0, 0.1, rise) - cut * 0.4, mix(0.2, -0.25, rise) + cut * 0.55, mix(0.3, 0.5, rise) - cut * 1.8);
    blade.scale.setScalar(1.35);
    if (tail) {
      hero.remove(tail);
      tail.geometry.dispose();
    }
    tail = scarf([0, 1, 2, 3, 4].map((i) => [
      -0.3 - i * 0.78, 1.02 + i * 0.28 + Math.sin(time * 5 - i) * 0.07 * i, 0.1 + Math.cos(time * 4 - i * 0.9) * 0.1 * i,
    ]));
    hero.add(tail);

    bursts.forEach((burst, i) => {
      burst.visible = shot === 3 && Math.floor(boom * 5) % 2 === i;
      burst.position.set(0, 1.1, 0);
      burst.quaternion.copy(camera.quaternion);
      burst.scale.setScalar(0.7 + boom * 1.1);
    });

    renderer.draw(scene, camera, {
      time, light: [light.x, light.y, light.z],
      lines: shot === 2 || shot === 3 ? 190 : 0,
      aim: shot === 3 ? [800, 640] : [760, 520],
      night: shot === 1 || shot === 3,
      flash: shot === 2 && cut > 0.35 && cut < 0.95,
    });
  }
  return { draw };
}
