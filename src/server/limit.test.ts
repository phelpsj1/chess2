import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { POST } from "@/app/api/rooms/route";
import { GAMES_PER_DAY_FOR_ALL, GAMES_PER_HOUR, isLimitOff, limitNewGames } from "./limit";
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

describe("while the limit is off", () => {
  const OPEN = Date.UTC(2026, 11, 31, 1);

  it("lets one network make more games than usual", async () => {
    const store = memoryStore();
    for (let i = 0; i <= GAMES_PER_HOUR; i++) await limitNewGames(store, from("203.0.113.1"), OPEN);
  });

  it("still stops at the most the free plans can host in a day", async () => {
    const store = memoryStore();
    for (let i = 0; i < GAMES_PER_DAY_FOR_ALL; i++) await limitNewGames(store, from(`203.0.113.${i}`), OPEN);
    await expect(limitNewGames(store, from("198.51.100.1"), OPEN)).rejects.toMatchObject({ status: 429 });
    await expect(limitNewGames(store, from("198.51.100.1"), OPEN + 24 * HOUR)).resolves.toBeUndefined();
  });

  it("comes back at midnight US Central at the end of 2026-12-31", () => {
    expect(isLimitOff(Date.parse("2026-12-31T23:59:59-06:00"))).toBe(true);
    expect(isLimitOff(Date.parse("2027-01-01T00:00:00-06:00"))).toBe(false);
  });
});

describe("players coming through the Cloudflare Worker", () => {
  const CLOUDFLARE = "172.70.0.1";
  const through = (player: string, secret: string) => {
    const request = from(CLOUDFLARE);
    request.headers.set("x-player-address", player);
    request.headers.set("x-proxy-secret", secret);
    return request;
  };
  const useUp = async (store: Store, request: () => Request) => {
    for (let i = 0; i < GAMES_PER_HOUR; i++) await limitNewGames(store, request(), 0);
  };
  afterEach(() => vi.unstubAllEnvs());

  it("are counted by their own address", async () => {
    vi.stubEnv("PROXY_SECRET", "right");
    const store = memoryStore();
    await useUp(store, () => through("203.0.113.1", "right"));
    await expect(limitNewGames(store, through("203.0.113.1", "right"), 0)).rejects.toThrow("Too many");
    await expect(limitNewGames(store, through("203.0.113.2", "right"), 0)).resolves.toBeUndefined();
  });

  it.each([["the wrong secret", "right"], ["no secret set on the server", ""]])(
    "cannot claim another address with %s",
    async (_name, secret) => {
      vi.stubEnv("PROXY_SECRET", secret);
      const store = memoryStore();
      let i = 0;
      await useUp(store, () => through(`203.0.113.${i++}`, "wrong"));
      await expect(limitNewGames(store, through("198.51.100.1", "wrong"), 0)).rejects.toThrow("Too many");
    },
  );
});

describe("POST /api/rooms", () => {
  const shared = globalThis as { chessTwoStore?: Store };
  beforeEach(() => {
    vi.useFakeTimers({ now: Date.UTC(2027, 5, 1), toFake: ["Date"] });
    shared.chessTwoStore = memoryStore();
  });
  afterEach(() => {
    vi.useRealTimers();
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
