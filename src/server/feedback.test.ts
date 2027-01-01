import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { POST } from "@/app/api/feedback/route";
import { applyAction, type Draft, type GameState, newGame } from "@/game";
import { act, move, play, sq } from "@/game/testing/play";
import { type FeedbackRequest, MAX_MESSAGE, readFeedback, toIssue } from "./feedback";
import { FEEDBACK_PER_DAY, FEEDBACK_PER_HOUR } from "./limit";
import { memoryStore, type Store } from "./store";

const WHITE: Draft = { p: "lancer", r: "stonewall", n: "ambusher", b: "zealot", q: "regent" };
const BLACK: Draft = { p: "lancer", r: "bastion", n: "reaper", b: "saint", q: "trickster" };
const played = () => play(newGame({ w: WHITE, b: BLACK }), "e2e4", "d7d5", "e4d5");

const report = (state: GameState, changes: object = {}): FeedbackRequest => ({
  kind: "idea",
  message: "Make the board bigger",
  game: { drafts: state.drafts, log: state.log, viewer: "w", lookingAt: null },
  screen: { width: 390, height: 844, touch: true },
  ...changes,
});
const issueFor = (request: object, browser = "Test Browser") =>
  toIssue(readFeedback({ ...request })(), { browser, commit: "abc123" });

describe("ticket", () => {
  it("holds the player's words, powers, moves, position and device", () => {
    const { title, body, labels } = issueFor(report(played()));
    expect(title).toBe("Idea from a player: Make the board bigger");
    expect(labels).toEqual(["player feedback", "enhancement"]);
    for (const text of [
      "Make the board bigger", "Playing White online", "Black to move", "**Turns played:** 3",
      "| knight | Ambusher | Reaper |", "| pieces left | 16 | 15 |", "| dead | none | pawn |",
      "1. e4 / d5\n2. exd5", "5  . . . P . . . .", "Test Browser", "390 × 844, touch", "abc123",
    ]) expect(body).toContain(text);
  });

  it("holds enough to replay the game", () => {
    const state = played();
    const json = issueFor(report(state)).body.match(/```json\n(.*)\n```/)![1];
    expect(JSON.parse(json)).toEqual({ drafts: state.drafts, log: state.log });
  });

  it("replays a Trickster's sacrifice from before only pawns died", () => {
    const state = applyAction(played(), { type: "swapSacrifice", from: sq("d8"), to: sq("h8") });
    expect(issueFor(report(state)).body).toContain("queen sacrifices h8");
  });

  it("describes special actions, flipped rooks and resigning", () => {
    const state = act(newGame({ w: WHITE, b: BLACK }), { type: "flip", from: sq("a1") });
    const { body } = issueFor(report(state, {
      game: { drafts: state.drafts, log: state.log, viewer: "both", ended: "b", lookingAt: 0 },
    }));
    expect(body).toContain("rook a1 flips");
    expect(body).toContain("**Flipped rooks:** a1");
    expect(body).toContain("Black resigned. White wins");
    expect(body).toContain("one shared device");
    expect(body).toContain("after 0 turns");
  });

  it("says when the opponent was the computer", () => {
    const state = played();
    const game = { drafts: state.drafts, log: state.log, viewer: "b", computer: true, lookingAt: null };
    expect(issueFor(report(state, { game })).body).toContain("Playing Black against the computer");
  });

  it("works before the first move", () => {
    expect(issueFor(report(newGame({ w: WHITE, b: BLACK }))).body).toContain("No moves yet.");
  });

  it("keeps the player's text inside its box", () => {
    const message = "```\n@someone fixes #1 ![x](https://example.com/x.png)\n````";
    const { body, title } = issueFor(report(played(), { message }));
    expect(body).toContain(`\`\`\`\`\`text\n${message}\n\`\`\`\`\``);
    expect(title).not.toContain("@");
  });

  it("removes characters that do not show, and shortens the title", () => {
    const { body } = issueFor(report(played(), { message: "a\u200bb\u202ec\u{e0041}d\u0000e 😀\r\nf" }));
    expect(body).toContain("abcde 😀\nf");
    expect(issueFor(report(played(), { message: "x".repeat(200) })).title).toMatch(/: x{70}…$/);
  });

  it("does not let the browser name break out", () => {
    expect(issueFor(report(played()), "a`b\n## c").body).toContain("`ab## c`");
  });

  it.each([
    ["an illegal move", { drafts: { w: WHITE, b: BLACK }, log: [move("e2", "e7")] }],
    ["made-up text", { drafts: { w: WHITE, b: BLACK }, log: ["@someone"] }],
    ["made-up powers", { drafts: { w: { ...WHITE, p: "@someone" }, b: BLACK }, log: [] }],
    ["no moves kept", { drafts: { w: WHITE, b: BLACK } }],
    ["nothing", undefined],
  ])("still files the message when the game is %s", (_name, game) => {
    const { body } = issueFor(report(played(), { game }));
    expect(body).toContain("Make the board bigger");
    expect(body).toContain("could not be read");
    expect(body).not.toContain("@someone");
  });

  it("can be sent from outside a game", () => {
    const { body } = issueFor(report(played(), { game: null }));
    expect(body).toContain("not from a game");
    expect(body).not.toContain("could not be read");
  });

  it.each([
    ["no message", { message: "  " }],
    ["only hidden characters", { message: "\u200b" }],
    ["too long a message", { message: "x".repeat(MAX_MESSAGE + 1) }],
    ["an unknown type", { kind: "constructor" }],
  ])("refuses %s", (_name, changes) => {
    expect(() => issueFor(report(played(), changes))).toThrow();
  });
});

describe("POST /api/feedback", () => {
  const shared = globalThis as { chessTwoStore?: Store };
  const github = vi.fn(async (_url: string, _init: RequestInit) =>
    Response.json({ html_url: "https://github.com/phelpsj1/chess2/issues/1" }, { status: 201 }));
  const send = (address = "203.0.113.1", changes = {}) =>
    POST(new Request("http://localhost/api/feedback", {
      method: "POST",
      headers: { "x-forwarded-for": address, "user-agent": "Test Browser" },
      body: JSON.stringify(report(played(), changes)),
    }));

  beforeEach(() => {
    shared.chessTwoStore = memoryStore();
    vi.stubEnv("GITHUB_ISSUES_TOKEN", "secret-key");
    vi.stubGlobal("fetch", github);
    github.mockClear();
  });
  afterEach(() => {
    delete shared.chessTwoStore;
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it("files an issue and answers with its address only", async () => {
    const response = await send();
    expect(await response.json()).toEqual({ url: "https://github.com/phelpsj1/chess2/issues/1" });
    const [url, init] = github.mock.calls[0];
    expect(url).toBe("https://api.github.com/repos/phelpsj1/chess2/issues");
    expect(init.headers).toMatchObject({ authorization: "Bearer secret-key" });
    expect(init.body).not.toContain("203.0.113.1");
  });

  it("limits each network, without counting refused messages", async () => {
    expect((await send(undefined, { message: "" })).status).toBe(400);
    for (let i = 0; i < FEEDBACK_PER_HOUR; i++) expect((await send()).status).toBe(200);
    expect((await send()).status).toBe(429);
    expect((await send("203.0.113.2")).status).toBe(200);
    expect(github).toHaveBeenCalledTimes(FEEDBACK_PER_HOUR + 1);
  });

  it("limits everyone together each day", async () => {
    for (let i = 0; i < FEEDBACK_PER_DAY; i++) await send(`203.0.113.${i}`);
    expect((await send("198.51.100.1")).status).toBe(429);
    expect(github).toHaveBeenCalledTimes(FEEDBACK_PER_DAY);
  });

  it("explains itself when there is no key or GitHub refuses", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    github.mockResolvedValueOnce(new Response("Bad credentials", { status: 401 }));
    const refused = await send();
    expect(refused.status).toBe(502);
    expect(await refused.text()).not.toContain("credentials");
    vi.stubEnv("GITHUB_ISSUES_TOKEN", "");
    expect((await send()).status).toBe(503);
  });
});
