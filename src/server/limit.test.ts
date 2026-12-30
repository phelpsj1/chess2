import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { POST } from "@/app/api/rooms/route";
import { GAMES_PER_HOUR, limitNewGames } from "./limit";
import { getStore, memoryStore, type Store } from "./store";

const HOUR = 60 * 60_000;
const from = (address: string, body?: unknown) =>
  new Request("http://localhost/api/rooms", {
    method: "POST",
    headers: { "x-forwarded-for": address },
    body: JSON.stringify(body),
  });

describe("new game limit", () => {
  let store: Store;
  beforeEach(() => {
    store = memoryStore();
  });
  const create = (address: string, now = 0) => limitNewGames(store, from(address), now);
  const useUp = async (address: string) => {
    for (let i = 0; i < GAMES_PER_HOUR; i++) await create(address);
  };

  it("allows the full number, then refuses and says how long to wait", async () => {
    await useUp("203.0.113.1");
    await expect(create("203.0.113.1", 15 * 60_000)).rejects.toMatchObject({
      message: "Too many new games from your network. Try again in 45 minutes",
      status: 429,
    });
    await expect(create("203.0.113.1", HOUR - 1)).rejects.toThrow("in 1 minute");
  });

  it("starts again on the next hour", async () => {
    await useUp("203.0.113.1");
    await expect(create("203.0.113.1", HOUR)).resolves.toBeUndefined();
  });

  it("does not affect other networks", async () => {
    await useUp("203.0.113.1");
    await expect(create("203.0.113.2")).resolves.toBeUndefined();
  });

  it("treats one home's IPv6 addresses as one network", async () => {
    await useUp("2001:db8::1");
    await expect(create("2001:0db8:0:0:ffff:1:2:3")).rejects.toThrow("Too many");
    await expect(create("2001:db8:0:1::1")).resolves.toBeUndefined();
  });
});

describe("POST /api/rooms", () => {
  const shared = globalThis as { chessTwoStore?: Store };
  beforeEach(() => {
    shared.chessTwoStore = memoryStore();
  });
  afterEach(() => {
    delete shared.chessTwoStore;
  });

  it("answers 429 past the limit, without counting invalid requests", async () => {
    expect((await POST(from("203.0.113.1", { color: "x" }))).status).toBe(400);
    for (let i = 0; i < GAMES_PER_HOUR; i++) {
      expect((await POST(from("203.0.113.1", { color: "w" }))).status).toBe(200);
    }
    const save = vi.spyOn(shared.chessTwoStore!, "save");
    const refused = await POST(from("203.0.113.1", { color: "w" }));
    expect(refused.status).toBe(429);
    expect((await refused.json()).error).toContain("Too many new games");
    expect(save).not.toHaveBeenCalled();
  });
});

describe("Redis counter", () => {
  const shared = globalThis as { chessTwoStore?: Store };
  afterEach(() => {
    delete shared.chessTwoStore;
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
  });

  it("sets the expiry once, then costs one command", async () => {
    vi.stubEnv("KV_REST_API_URL", "https://redis.test");
    vi.stubEnv("KV_REST_API_TOKEN", "test");
    const sent: unknown[] = [];
    let count = 0;
    vi.stubGlobal("fetch", async (_url: string, init: RequestInit) => {
      const parts = JSON.parse(init.body as string);
      sent.push(parts);
      return Response.json({ result: parts[0] === "INCR" ? ++count : 1 });
    });
    const store = getStore()!;
    expect(await store.count("k", 60)).toBe(1);
    expect(await store.count("k", 60)).toBe(2);
    expect(sent).toEqual([["INCR", "k"], ["EXPIRE", "k", 60], ["INCR", "k"]]);
  });
});
