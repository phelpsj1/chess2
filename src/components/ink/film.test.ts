import { describe, expect, it } from "vitest";
import {
  type Action, applyAction, type Draft, draftOptions, finishingBlasts, fromName, type GameState, getResult,
  legalActions, newGame,
} from "@/game";
import { fromFen } from "@/game/setup";
import { pick, seeded } from "@/game/testing/random";
import { boardCode } from "../PieceIcon";
import { filmBetween } from "./film";
import { type Actor, spotOf, type Stage } from "./stage";
import { type Scene, SCENES } from "./testing/scenes";

function playScene({ fen, white, black, actions = [], ended, lost, deadPawns = 0 }: Scene) {
  const state: GameState = { ...fromFen(fen, { w: white, b: black }), log: [] };
  state.dead.w = [...Array(deadPawns).fill("p"), ...(lost ? [lost] : [])];
  state.lastCapture = lost ? { color: "w", type: lost } : null;
  let now = state;
  for (const action of actions) {
    const allowed: Action[] = [...legalActions(now), ...finishingBlasts(now)];
    expect(allowed).toContainEqual(action);
    now = applyAction(now, action);
  }
  return { old: { state }, now: { state: now, ended } };
}

/** The pieces in view at one moment of a film, by tile, and how often something was drawn off the numbers. */
function pose(film: NonNullable<ReturnType<typeof filmBetween>>, i: number, t: number) {
  const actors = new Map<unknown, Actor>();
  const make = (code: string, at: { x: number; y: number }): Actor => ({
    code, ...at, z: 0, lean: 0, turn: 0, wide: 1, tall: 1, size: 1, alpha: 1, order: 0, black: false, cut: null,
  });
  const numbers: number[] = [];
  const ink = new Proxy({}, { get: () => (...args: unknown[]) => {
    numbers.push(...args.flat(3).filter((a) => typeof a === "number"));
  } }) as Stage["under"];
  film.acts[i].cast.forEach((code, square) => code && actors.set(square, make(code, spotOf(square, "w"))));
  film.acts[i].pose(t, {
    spot: (square) => spotOf(square, "w"),
    on: (square) => {
      const actor = actors.get(square);
      if (!actor) throw new Error(`Nothing stands on ${square}`);
      return actor;
    },
    all: () => [...actors.values()],
    add: (code, at, looks) => {
      const actor = Object.assign(make(code, at), looks);
      actors.set({}, actor);
      return actor;
    },
    under: ink, over: ink, shake: { x: 0, y: 0 },
  });
  for (const actor of actors.values()) numbers.push(...Object.values(actor).filter((v) => typeof v === "number"));
  expect(numbers.every(Number.isFinite)).toBe(true);
  return [...actors.values()];
}

/** Where the pieces stand once a film is over, in the words of the board. */
const standing = (actors: Actor[]) =>
  actors
    .filter((a) => a.alpha > 0.5 && !a.black && (a.cut ?? 0) < 1)
    .map((a) => `${a.code} ${Math.floor(a.x)} ${Math.floor(a.y)}`)
    .sort();
const expected = (state: GameState) =>
  state.board
    .flatMap((piece, square) => {
      const { x, y } = spotOf(square, "w");
      return piece ? [`${boardCode(state, piece)} ${Math.floor(x)} ${Math.floor(y)}`] : [];
    })
    .sort();

describe("which film plays", () => {
  for (const scene of SCENES) {
    it(`${scene.shows.join(", ") || "nothing for a plain move"}: ${scene.fen}`, () => {
      const { old, now } = playScene(scene);
      expect(filmBetween(old, now)?.names ?? []).toEqual(scene.shows);
    });
  }

  it("has none for going back, for a jump through the game or for the same position", () => {
    const { old, now } = playScene(SCENES.find(({ shows }) => shows[0] === "capture")!);
    expect(filmBetween(now, old)).toBeNull();
    expect(filmBetween(now, now)).toBeNull();
    const start = newGame({ w: fromFen(SCENES[0].fen).drafts.w, b: fromFen(SCENES[0].fen).drafts.b });
    let later = start;
    for (const [from, to] of [["e2", "e4"], ["d7", "d5"], ["e4", "d5"]]) {
      later = applyAction(later, { type: "move", from: fromName(from), to: fromName(to) });
    }
    expect(filmBetween({ state: start }, { state: later })).toBeNull();
  });

  it("also shows a Trickster sacrificing a piece other than a pawn, from an older game", () => {
    const state = fromFen("6k1/8/8/8/4N3/8/8/3Q2K1 w - - 0 1", { w: { q: "trickster" } });
    const next = applyAction(state, { type: "swapSacrifice", from: fromName("d1"), to: fromName("e4") });
    const film = filmBetween({ state }, { state: next })!;
    expect(film.names).toEqual(["trickster sacrifice"]);
    expect(standing(pose(film, 0, film.acts[0].seconds))).toEqual(expected(next));
  });

  it("leaves out what a player who dropped the piece has already seen", () => {
    const { old, now } = playScene(SCENES.find(({ shows }) => shows[0] === "vaulter")!);
    expect(filmBetween(old, now, true)!.skips).toBeGreaterThan(0.4);
    expect(filmBetween(old, now)!.skips).toBe(0);
  });

  it("only leaves the last picture up when the game is over", () => {
    const stays = (name: string) => {
      const { old, now } = playScene(SCENES.find(({ shows }) => shows.at(-1) === name)!);
      return filmBetween(old, now)!.stays;
    };
    expect([stays("mate"), stays("resign"), stays("stalemate")]).toEqual([true, true, true]);
    expect([stays("capture"), stays("reaper")]).toEqual([false, false]);
  });
});

it("keeps a king that is blown up inside the blast, one step from where it was", () => {
  const { old, now } = playScene(SCENES.find(({ shows }) => shows.includes("regent mate"))!);
  const film = filmBetween(old, now)!;
  const king = pose(film, 1, 1.7).find((actor) => actor.code === "bK")!;
  const start = spotOf(fromName("e6"), "w");
  const center = spotOf(fromName("d4"), "w");
  expect(Math.max(Math.abs(king.x - start.x), Math.abs(king.y - start.y))).toBeLessThan(1.2);
  expect(Math.max(Math.abs(king.x - center.x), Math.abs(king.y - center.y))).toBeLessThan(2.5);
});

it("ends every film on the new position, in random games", () => {
  const random = seeded(11);
  const draft = (): Draft => ({
    p: pick(random, draftOptions("p")), r: pick(random, draftOptions("r")),
    n: pick(random, draftOptions("n")), b: pick(random, draftOptions("b")),
    q: pick(random, draftOptions("q")),
  });
  const seen = new Set<string>();
  for (let i = 0; i < 40; i++) {
    let state = newGame({ w: draft(), b: draft() });
    for (let turn = 0; turn < 90 && getResult(state).status === "playing"; turn++) {
      const actions = legalActions(state);
      // Captures and powers come up more often than in random play
      const special = actions.filter((a) => a.type !== "move" || state.board[a.to] || a.then || a.promotion);
      const next = applyAction(state, pick(random, special.length > 0 && random() < 0.6 ? special : actions));
      const film = filmBetween({ state }, { state: next });
      film?.acts.forEach((act, n) => {
        for (const part of [0, 0.3, 0.55, 0.8]) pose(film, n, act.seconds * part);
        const last = pose(film, n, act.seconds);
        const ending = ["mate", "stalemate", "draw"].includes(film.names[n]);
        const follows = film.names[n + 1] === "promotion";
        if (!ending && !follows && film.names[n] !== "saint queen") expect(standing(last), film.names[n]).toEqual(expected(next));
      });
      film?.names.forEach((name) => seen.add(name));
      state = next;
    }
  }
  expect([...seen].sort()).toEqual(expect.arrayContaining([
    "ambusher", "bastion", "capture", "garrison", "lancer", "outrider", "pastor", "reaper", "regent", "rogue",
    "saint", "scion", "slide", "trickster", "trickster sacrifice", "valkyrie", "vaulter", "zealot",
  ]));
});
