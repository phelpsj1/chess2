import { describe, expect, it } from "vitest";
import type { Color, Draft } from "@/game";
import { move } from "@/game/testing/play";
import { handle, newRoom, type Room, type RoomRequest, viewFor } from "./room";
import { memoryStore } from "./store";

const WHITE: Draft = { p: "lancer", r: "bastion", n: "ambusher", b: "zealot", q: "regent" };
const BLACK: Draft = { p: "lancer", r: "vaulter", n: "reaper", b: "saint", q: "trickster" };

const joined = () => handle(newRoom("w", "white"), 1, "black", { type: "join" });
const started = () => {
  const half = handle(joined(), 2, "white", { type: "draft", picks: WHITE });
  return handle(half, 3, "black", { type: "draft", picks: BLACK });
};
const act = (room: Room, seat: string, from: string, to: string) =>
  handle(room, 1, seat, { type: "action", action: move(from, to), version: 1 });
const mated = () =>
  [["white", "f2", "f3"], ["black", "e7", "e6"], ["white", "g2", "g4"], ["black", "d8", "h4"]].reduce(
    (room, [seat, from, to]) => act(room, seat, from, to),
    started(),
  );

describe("a finishing blast", () => {
  const REAPER: Draft = { ...WHITE, n: "reaper" };
  const PLAIN: Draft = { ...BLACK, n: "ambusher" };
  const won = () => {
    const half = handle(joined(), 2, "white", { type: "draft", picks: REAPER });
    return [
      ["white", "e2", "e4"], ["black", "a7", "a6"], ["white", "f1", "c4"], ["black", "a6", "a5"],
      ["white", "g1", "f3"], ["black", "a5", "a4"], ["white", "f3", "e5"], ["black", "h7", "h6"],
      ["white", "e5", "f7"],
    ].reduce(
      (room, [seat, from, to]) => act(room, seat, from, to),
      handle(half, 3, "black", { type: "draft", picks: PLAIN }),
    );
  };
  const blast: RoomRequest = { type: "action", action: { type: "blast", from: 53 }, version: 1 };

  it("is allowed once, for the winner only", () => {
    expect(() => handle(won(), 1, "black", blast)).toThrow("not your turn");
    const done = handle(won(), 1, "white", blast);
    expect(done.state!.board[60]).toBeNull();
    expect(() => handle(done, 1, "white", blast)).toThrow("no game in progress");
    expect(() => act(won(), "white", "a2", "a3")).toThrow("not a legal action");
  });

  it("does not get in the way of a rematch", () => {
    const asked = handle(won(), 1, "black", { type: "rematch" });
    expect(handle(asked, 1, "white", blast).rematch.b).toBe(true);
    expect(handle(asked, 1, "white", { type: "rematch" }).state).toBeNull();
  });
});

describe("seats", () => {
  it("gives the free color to the second player and refuses a third", () => {
    const room = handle(newRoom("b", "one"), 1, "two", { type: "join" });
    expect(room.seats).toEqual({ w: "two", b: "one" });
    expect(() => handle(room, 2, "three", { type: "join" })).toThrow("already has two players");
  });

  it("changes nothing when a player joins again", () => {
    const room = joined();
    expect(handle(room, 2, "white", { type: "join" })).toBe(room);
  });

  it("refuses everything from strangers", () => {
    const requests: RoomRequest[] = [
      { type: "draft", picks: WHITE }, { type: "resign" }, { type: "rematch" },
      { type: "offerDraw" }, { type: "answerDraw", accept: true },
      { type: "action", action: move("e2", "e4"), version: 1 },
    ];
    for (const request of requests) {
      expect(() => handle(started(), 1, "stranger", request)).toThrow("not a player");
    }
  });
});

describe("draft", () => {
  it("never shows one player's picks before both are locked in", () => {
    const room = handle(joined(), 2, "white", { type: "draft", picks: WHITE });
    for (const seat of ["black", "white", "stranger", null]) {
      const view = viewFor(room, 3, seat);
      expect(view.locked).toEqual({ w: true, b: false });
      for (const id of Object.values(WHITE)) expect(JSON.stringify(view)).not.toContain(id);
    }
  });

  it("never shows seat hashes", () => {
    const text = JSON.stringify(viewFor(started(), 4, "white"));
    expect(text).not.toContain("black");
    expect(text).not.toContain("white");
  });

  it("starts the game once both are in, with each side's own picks", () => {
    expect(started().state?.drafts).toEqual({ w: WHITE, b: BLACK });
  });

  it("cannot be changed after locking in", () => {
    const room = handle(joined(), 2, "white", { type: "draft", picks: WHITE });
    expect(() => handle(room, 3, "white", { type: "draft", picks: BLACK })).toThrow("already locked");
  });

  it.each([
    ["the test-only basic variant", { ...WHITE, p: "basic" }],
    ["a retired power", { ...WHITE, r: "stonewall" }],
    ["an inherited property name", { ...WHITE, p: "constructor" }],
    ["a missing pick", { p: "lancer" }],
    ["nothing", null],
  ])("refuses %s", (_name, picks) => {
    const request = { type: "draft", picks } as RoomRequest;
    expect(() => handle(joined(), 2, "white", request)).toThrow("Invalid draft");
  });
});

describe("actions", () => {
  it("plays legal actions in turn", () => {
    const room = act(act(started(), "white", "e2", "e5"), "black", "a7", "a6");
    expect(room.state?.turn).toBe("w");
  });

  it("refuses the wrong player, illegal actions and stale versions", () => {
    expect(() => act(started(), "black", "e7", "e6")).toThrow("not your turn");
    expect(() => act(started(), "white", "e2", "e6")).toThrow("not a legal action");
    const stale: RoomRequest = { type: "action", action: move("e2", "e4"), version: 4 };
    expect(() => handle(started(), 5, "white", stale)).toThrow("moved on");
  });

  it("takes a Trickster's swap, and her sacrifice only of a pawn", () => {
    const room = act(started(), "white", "e2", "e4");
    const use = (type: "swap" | "swapSacrifice", to: number) =>
      handle(room, 1, "black", { type: "action", action: { type, from: 59, to }, version: 1 });
    expect(use("swap", 63).state!.board[63]?.type).toBe("q");
    expect(use("swapSacrifice", 55).state!.dead.b).toEqual(["p"]);
    expect(() => use("swapSacrifice", 63)).toThrow("not a legal action");
    expect(() => use("swap", 55)).toThrow("not a legal action");
  });

  it("refuses actions with made-up fields", () => {
    const action = { ...move("e2", "e4"), promotion: "q" } as never;
    const request: RoomRequest = { type: "action", action, version: 1 };
    expect(() => handle(started(), 1, "white", request)).toThrow("not a legal action");
  });

  it("refuses actions before the draft is done", () => {
    expect(() => act(joined(), "white", "e2", "e4")).toThrow("no game");
  });
});

describe("ending", () => {
  it("lets either player resign at any time, which stops play", () => {
    const room = handle(started(), 1, "black", { type: "resign" });
    expect(room.resigned).toBe("b");
    expect(() => act(room, "white", "e2", "e4")).toThrow("no game");
  });

  it("needs both players for a rematch, then swaps colors and drafts again", () => {
    expect(() => handle(started(), 1, "white", { type: "rematch" })).toThrow("not over");
    const asked = handle(mated(), 1, "white", { type: "rematch" });
    expect(asked.state).not.toBeNull();
    const again = handle(asked, 2, "black", { type: "rematch" });
    expect(again.seats).toEqual({ w: "black", b: "white" });
    expect(again.state).toBeNull();
    expect(again.picks).toEqual({ w: null, b: null });
  });
});

describe("draw offers", () => {
  const offer = (room: Room, seat: string, version = 1) => handle(room, version, seat, { type: "offerDraw" });
  const answer = (room: Room, seat: string, accept: boolean) =>
    handle(room, 2, seat, { type: "answerDraw", accept });
  const play = (room: Room, seat: string, from: string, to: string, version: number, seen = version) =>
    handle(room, version, seat, { type: "action", action: move(from, to), version: seen });
  const drawIn = (room: Room) => viewFor(room, 1, "white").draw;

  it("ends the game when accepted, and allows a rematch", () => {
    const room = answer(offer(started(), "black"), "white", true);
    expect(drawIn(room)).toMatchObject({ agreed: true, offeredBy: null });
    expect(() => act(room, "white", "e2", "e4")).toThrow("no game");
    expect(() => handle(room, 1, "white", { type: "resign" })).toThrow("no game");
    expect(handle(room, 1, "white", { type: "rematch" }).rematch.w).toBe(true);
  });

  it("cannot be accepted by the player who offered, or without an offer", () => {
    expect(() => answer(offer(started(), "white"), "white", true)).toThrow("no draw offer");
    expect(() => answer(started(), "white", true)).toThrow("no draw offer");
    expect(() => offer(joined(), "white")).toThrow("no game");
  });

  it("agrees a draw when both players offer", () => {
    expect(drawIn(offer(offer(started(), "white"), "black", 2)).agreed).toBe(true);
  });

  it("goes on after a decline, with no new offer until the player has moved", () => {
    const declined = answer(offer(started(), "white"), "black", false);
    expect(drawIn(declined)).toEqual({ offeredBy: null, asked: { w: true, b: false }, agreed: false });
    expect(() => offer(declined, "white", 3)).toThrow("after your next move");
    const moved = play(declined, "white", "e2", "e4", 3);
    expect(drawIn(offer(moved, "white", 4)).offeredBy).toBe("w");
  });

  it("stands when the player who offered moves, and lapses when the opponent does", () => {
    const moved = play(offer(started(), "white"), "white", "e2", "e4", 2);
    expect(drawIn(moved).offeredBy).toBe("w");
    expect(drawIn(play(moved, "black", "e7", "e6", 3)).offeredBy).toBeNull();
  });

  it("does not refuse a move sent before the offer was seen, and keeps the offer", () => {
    const room = play(offer(started(), "black", 4), "white", "e2", "e4", 5, 4);
    expect(room.state?.turn).toBe("b");
    expect(drawIn(room).offeredBy).toBe("b");
    // A version from before the last move is still too old.
    expect(() => play(offer(room, "white", 6), "black", "e7", "e6", 7, 5)).toThrow();
  });

  it("works in games saved before draws could be offered", () => {
    const { draw: _, ...old } = started();
    expect(drawIn(old).agreed).toBe(false);
    expect(drawIn(offer(old, "white")).offeredBy).toBe("w");
  });
});

describe("memory store", () => {
  it("only saves over the version the caller read", async () => {
    const store = memoryStore();
    const room = newRoom("w" as Color, "one");
    expect(await store.save("a", room, 0)).toBe(true);
    expect(await store.save("a", room, 0)).toBe(false);
    expect(await store.save("a", room, 1)).toBe(true);
    expect((await store.get("a"))?.version).toBe(2);
  });
});
