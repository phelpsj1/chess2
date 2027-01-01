import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { GET as GET_MOVES } from "@/app/api/games/[id]/route";
import { GET, POST } from "@/app/api/games/route";
import { POST as SEND } from "@/app/api/rooms/[id]/route";
import { POST as CREATE } from "@/app/api/rooms/route";
import type { Draft } from "@/game";
import { RULES_VERSION } from "@/game/rulesVersion";
import { move, sq } from "@/game/testing/play";
import { hashToken } from "./http";
import { REPORTS_PER_HOUR } from "./limit";
import type { GameRecord } from "./records";
import { memoryStore, type Store } from "./store";

const DRAFT: Draft = { p: "lancer", r: "bastion", n: "reaper", b: "saint", q: "trickster" };
const WHITE: Draft = { ...DRAFT, n: "ambusher" };
const drafts = { w: WHITE, b: DRAFT };
/** Black's Reaper takes f2, guarded by the bishop, and can then blow up the king. */
const MATE = ["a2a3", "e7e6", "b2b3", "f8c5", "c2c3", "g8f6", "h2h4", "f6g4", "a3a4", "g4f2"]
  .map((tiles) => move(tiles.slice(0, 2), tiles.slice(2)));
const BLAST = { type: "blast", from: sq("f2") };

const shared = globalThis as { chessTwoStore?: Store };
let store: Store;
beforeEach(() => {
  store = shared.chessTwoStore = memoryStore();
  vi.stubEnv("GAMES_KEY", "owner");
});
afterEach(() => {
  delete shared.chessTwoStore;
  vi.unstubAllEnvs();
});

const request = (body?: unknown, token = "owner", headers = {}) =>
  new Request("http://localhost/api/games", {
    method: body === undefined ? "GET" : "POST",
    headers: { authorization: `Bearer ${token}`, ...headers },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
const kept = async (): Promise<GameRecord[]> => (await (await GET(request())).json()).games;
const movesOf = async (id: string) =>
  (await (await GET_MOVES(request(), { params: Promise.resolve({ id }) })).json()).log;

async function online(headers = {}) {
  const { id, token: white } = await (await CREATE(request({ color: "w" }, "", headers))).json();
  const send = async (token: string, body: object) => {
    const response = await SEND(request(body, token), { params: Promise.resolve({ id }) });
    expect(response.status).toBe(200);
    return response.json();
  };
  await send("black", { type: "join" });
  for (const token of [white, "black"]) await send(token, { type: "draft", picks: token === white ? WHITE : DRAFT });
  const act = async (count = MATE.length) => {
    for (const [i, action] of MATE.slice(0, count).entries()) {
      const version = (await store.version(id))!;
      await send(i % 2 ? "black" : white, { type: "action", action, version });
    }
  };
  return { id, white, send, act };
}

describe("online games", () => {
  it("are kept once over, including the final blast, with nothing that names the players or link", async () => {
    const { id, act, send, white } = await online();
    await act(MATE.length - 1);
    expect(await kept()).toEqual([]);
    const version = (await store.version(id))!;
    await send("black", { type: "action", action: MATE.at(-1), version });
    await send("black", { type: "action", action: BLAST, version: version + 1 });
    const [game, ...rest] = await kept();
    expect(rest).toEqual([]);
    expect(game).toMatchObject({
      source: "online", winner: "b", how: "checkmate", turns: MATE.length, rules: String(RULES_VERSION), drafts,
    });
    expect(await movesOf(game.id)).toEqual(MATE);
    for (const secret of [id, white, hashToken(white)]) expect(JSON.stringify(game)).not.toContain(secret);
  });

  it("are kept when resigned or drawn by agreement, and in every rematch", async () => {
    const { send, white, act } = await online();
    await act(1);
    await send(white, { type: "resign" });
    for (const token of [white, "black"]) await send(token, { type: "rematch" });
    for (const token of [white, "black"]) await send(token, { type: "draft", picks: DRAFT });
    await send(white, { type: "offerDraw" });
    await send("black", { type: "answerDraw", accept: true });
    expect((await kept()).map(({ how, winner }) => [how, winner])).toEqual([["resigned", "b"], ["agreed", null]]);
  });

  it("from our own tests are left out", async () => {
    const { act } = await online({ "x-chess2-test": "1" });
    await act();
    expect(await kept()).toEqual([]);
  });

  it("begun under older rules say so", async () => {
    const { id, act, send, white } = await online();
    await act(1);
    const { room, version } = (await store.get(id))!;
    await store.save(id, { ...room, rules: 0 }, version);
    await send(white, { type: "resign" });
    expect((await kept())[0].rules).toBe(`0-${RULES_VERSION}`);
  });
});

describe("games sent by a browser", () => {
  const report = (changes = {}) =>
    POST(request({ source: "computer", drafts, log: MATE, player: "w", ended: null, ...changes }, ""));

  it("are kept apart, once each, even if sent again after the final blast", async () => {
    expect((await report()).status).toBe(204);
    await report({ log: [...MATE, BLAST] });
    const games = await kept();
    expect(games).toHaveLength(1);
    expect(games[0]).toMatchObject({ source: "computer", player: "w", winner: "b", how: "checkmate", turns: MATE.length });
    await report({ source: "device", log: MATE.slice(0, 2), ended: "draw" });
    expect((await kept())[1]).toMatchObject({ source: "device", winner: null, how: "agreed" });
  });

  it("are kept when played with a power retired since", async () => {
    const old = { w: WHITE, b: { ...DRAFT, r: "stonewall" } };
    expect((await report({ drafts: old })).status).toBe(204);
    expect((await kept())[0].drafts).toEqual(old);
  });

  it("are kept when a Trickster sacrificed a piece, from before only pawns died, and say so", async () => {
    const log = [move("a2", "a3"), { type: "swapSacrifice", from: sq("d8"), to: sq("h8") }];
    expect((await report({ log, ended: "w" })).status).toBe(204);
    const [game] = await kept();
    expect(game).toMatchObject({ winner: "b", how: "resigned", turns: 2, rules: `4-${RULES_VERSION}` });
    expect(await movesOf(game.id)).toEqual(log);
  });

  it("are not taken for older ones when a Trickster sacrificed a pawn", async () => {
    const log = [move("a2", "a3"), { type: "swapSacrifice", from: sq("d8"), to: sq("h7") }];
    expect((await report({ log, ended: "w" })).status).toBe(204);
    expect((await kept())[0].rules).toBe(String(RULES_VERSION));
  });

  it.each([
    ["unfinished", { log: MATE.slice(0, 2) }],
    ["illegal", { log: [move("e2", "e7")], ended: "w" }],
    ["claiming to be online", { source: "online" }],
    ["without moves", { log: undefined }],
    ["with made-up powers", { drafts: { w: WHITE, b: { ...DRAFT, p: "x" } } }],
  ])("are refused when %s", async (_name, changes) => {
    expect((await report(changes)).status).toBe(400);
    expect(await kept()).toEqual([]);
  });

  it("are limited for each network", async () => {
    for (let i = 0; i < REPORTS_PER_HOUR; i++) await report();
    expect((await report()).status).toBe(429);
  });
});

it("nobody can look without the key, or if none is set", async () => {
  for (const answer of [GET(request(undefined, "wrong")),
    GET_MOVES(request(undefined, ""), { params: Promise.resolve({ id: "x" }) })]) {
    expect((await answer).status).toBe(403);
  }
  vi.stubEnv("GAMES_KEY", "");
  expect((await GET(request(undefined, ""))).status).toBe(503);
});
