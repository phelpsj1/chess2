import { afterEach, beforeEach, expect, test, vi } from "vitest";
import worker from "./worker.js";

const sent = vi.fn(async (_request: Request, _init?: RequestInit) => new Response("ok"));

/** Counts like Cloudflare's limiter, without ever resetting. */
function limiter(limit: number) {
  const counts = new Map<string, number>();
  return {
    counts,
    async limit({ key }: { key: string }) {
      counts.set(key, (counts.get(key) ?? 0) + 1);
      return { success: counts.get(key)! <= limit };
    },
  };
}
const newEnv = () => ({ READS: limiter(3), WRITES: limiter(2), FEEDBACK: limiter(1), PROXY_SECRET: "s3cret" });
let env = newEnv();

const ask = (path: string, init: RequestInit = {}, address = "203.0.113.7") =>
  worker.fetch(
    new Request(`https://joeis.here${path}`, {
      ...init,
      headers: { "cf-connecting-ip": address, ...(init.headers as Record<string, string>) },
    }),
    env,
  );
const post = (path: string, length: string | null = "2", address?: string) =>
  ask(path, { method: "POST", body: "{}", headers: length === null ? {} : { "content-length": length } }, address);

beforeEach(() => {
  env = newEnv();
  vi.stubGlobal("fetch", sent);
});
afterEach(() => {
  vi.unstubAllGlobals();
  sent.mockClear();
});

test("passes requests to Vercel with the player's address and the secret", async () => {
  expect((await ask("/chess2/play/abc?x=1", { headers: { "x-player-address": "1.1.1.1" } })).status).toBe(200);
  const request = sent.mock.calls[0][0];
  expect(request.url).toBe("https://chess2-sooty.vercel.app/chess2/play/abc?x=1");
  expect(request.headers.get("x-player-address")).toBe("203.0.113.7");
  expect(request.headers.get("x-proxy-secret")).toBe("s3cret");
});

test("limits checks for moves by network, with an error the game can show", async () => {
  for (let i = 0; i < 3; i++) expect((await ask("/chess2/api/rooms/abc?version=1")).status).toBe(200);
  const refused = await ask("/chess2/api/rooms/abc?version=1");
  expect(refused.status).toBe(429);
  expect(await refused.json()).toEqual({ error: expect.stringContaining("Too many requests") });
  expect(sent).toHaveBeenCalledTimes(3);
  expect((await ask("/chess2/api/rooms/abc", {}, "203.0.113.8")).status).toBe(200);
});

test("other spellings of an address share its limit", async () => {
  await ask("/chess2/api/rooms/abc");
  await ask("/chess2/%61pi/rooms/abc");
  await ask("/chess2//api/rooms/abc");
  expect((await ask("/chess2/API/rooms/abc")).status).toBe(429);
});

test("pages are not counted, and moves have their own limit", async () => {
  for (let i = 0; i < 5; i++) expect((await ask("/chess2/_next/static/a.js")).status).toBe(200);
  for (let i = 0; i < 2; i++) expect((await post("/chess2/api/rooms/abc")).status).toBe(200);
  expect((await post("/chess2/api/rooms/abc")).status).toBe(429);
  expect((await ask("/chess2/api/rooms/abc")).status).toBe(200);
});

test("feedback has a tighter limit", async () => {
  expect((await post("/chess2/api/feedback")).status).toBe(200);
  expect((await post("/chess2/api/feedback")).status).toBe(429);
});

test("one home's IPv6 addresses count together", async () => {
  await post("/chess2/api/rooms", "2", "2001:db8:1:2:aaaa::1");
  await post("/chess2/api/rooms", "2", "2001:db8:1:2::9");
  expect((await post("/chess2/api/rooms", "2", "2001:db8:1:2:3:4:5:6")).status).toBe(429);
  expect((await post("/chess2/api/rooms", "2", "2001:db8:1:3::1")).status).toBe(200);
});

test("refuses large bodies, missing lengths and unused methods", async () => {
  expect((await post("/chess2/api/rooms", "65537")).status).toBe(413);
  expect((await post("/chess2/api/rooms", null)).status).toBe(411);
  expect((await ask("/chess2/api/rooms", { method: "DELETE" })).status).toBe(405);
  expect(sent).not.toHaveBeenCalled();
});
