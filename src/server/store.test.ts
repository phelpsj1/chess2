import { createServer, type Server, type ServerResponse } from "node:http";
import type { AddressInfo } from "node:net";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { newRoom } from "./room";
import { memoryStore, redisStore, type Store } from "./store";

const room = newRoom("w", "seat");
const never = new AbortController().signal;

/** True if the promise is still waiting after a moment. */
const waiting = (promise: Promise<void>) =>
  Promise.race([promise.then(() => false), new Promise((r) => setTimeout(() => r(true), 50))]);

describe("waitForChange in memory", () => {
  let store: Store;
  beforeEach(async () => {
    store = memoryStore();
    await store.save("a", room, 0);
  });

  it("holds until the room is saved", async () => {
    const wait = store.waitForChange("a", 1, never);
    expect(await waiting(wait)).toBe(true);
    await store.save("a", room, 1);
    await wait;
  });

  it("ignores other rooms and refused saves", async () => {
    const wait = store.waitForChange("a", 1, never);
    await store.save("b", room, 0);
    await store.save("a", room, 7);
    expect(await waiting(wait)).toBe(true);
  });

  it("returns at once for an old version or a missing room", async () => {
    await store.waitForChange("a", 0, never);
    await store.waitForChange("missing", 1, never);
  });

  it("stops when told to", async () => {
    const stop = new AbortController();
    const wait = store.waitForChange("a", 1, stop.signal);
    stop.abort();
    await wait;
  });
});

describe("waitForChange over Upstash's REST API", () => {
  let server: Server;
  let store: Store;
  let version: string;
  let subscribed: Promise<ServerResponse>;
  let status: number;

  beforeEach(async () => {
    [version, status] = ["1", 200];
    let opened: (response: ServerResponse) => void;
    subscribed = new Promise((resolve) => (opened = resolve));
    server = createServer((request, response) => {
      if (request.url === "/subscribe/room%3Aa") {
        response.writeHead(status, { "content-type": "text/event-stream" });
        if (status !== 200) return response.end();
        response.write("data: subscribe,room:a,1\n\n");
        opened(response);
      } else response.end(JSON.stringify({ result: version }));
    });
    await new Promise<void>((resolve) => server.listen(0, resolve));
    store = redisStore(`http://localhost:${(server.address() as AddressInfo).port}`, "token");
  });
  afterEach(() => {
    server.closeAllConnections();
    server.close();
  });

  it("holds until a message arrives, even in pieces", async () => {
    const wait = store.waitForChange("a", 1, never);
    const stream = await subscribed;
    expect(await waiting(wait)).toBe(true);
    stream.write("data: mess");
    expect(await waiting(wait)).toBe(true);
    stream.write("age,room:a,changed\n\n");
    await wait;
  });

  it("notices a save made just before it started listening", async () => {
    version = "2";
    await store.waitForChange("a", 1, never);
  });

  it("closes the stream when told to stop", async () => {
    const stop = new AbortController();
    const wait = store.waitForChange("a", 1, stop.signal);
    const stream = await subscribed;
    const closed = new Promise((resolve) => stream.on("close", resolve));
    stop.abort();
    await Promise.all([wait, closed]);
  });

  it("gives up quietly if subscribing fails", async () => {
    status = 500;
    await store.waitForChange("a", 1, never);
  });
});
