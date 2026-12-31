import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { GET } from "@/app/api/rooms/[id]/route";
import { POST } from "@/app/api/rooms/route";
import { readCode } from "@/gameCode";
import { newId } from "./http";
import { newRoom } from "./room";
import { memoryStore, type Store } from "./store";

describe("game codes", () => {
  it("are six characters with no vowels or look-alikes", () => {
    for (let i = 0; i < 500; i++) expect(newId()).toMatch(/^[2-9b-df-hjkmnp-tv-z]{6}$/);
  });

  it("can be typed in capitals, while older ids keep their case", () => {
    expect(readCode("K7M4XQ")).toBe("k7m4xq");
    expect(readCode("aB3_xYz-90Qr")).toBe("aB3_xYz-90Qr");
  });
});

describe("rooms", () => {
  const shared = globalThis as { chessTwoStore?: Store };
  let store: Store;
  beforeEach(() => {
    store = shared.chessTwoStore = memoryStore();
  });
  afterEach(() => {
    delete shared.chessTwoStore;
  });
  const create = () =>
    POST(new Request("http://localhost/api/rooms", { method: "POST", body: '{"color":"w"}' }));

  it("never replaces a game whose code comes up again", async () => {
    const save = vi.spyOn(store, "save").mockResolvedValueOnce(false);
    const { id } = await (await create()).json();
    expect(save).toHaveBeenCalledTimes(2);
    expect(save.mock.calls[0][0]).not.toBe(id);
    expect(save.mock.calls.every(([, , expected]) => expected === 0)).toBe(true);
    expect(await store.version(id)).toBe(1);
  });

  it("still opens a game with an older, longer id", async () => {
    const id = "aB3_xYz-90Qr";
    await store.save(id, newRoom("w", "seat"), 0);
    const found = await GET(new Request(`http://localhost/api/rooms/${id}?page=2`), {
      params: Promise.resolve({ id }),
    });
    expect(found.status).toBe(200);
  });
});
