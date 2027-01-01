import { expect, type Page, test } from "@playwright/test";
import { type Action, type Draft, type GameState, newGame } from "../src/game";
import { fromFen } from "../src/game/setup";
import { move, sq } from "../src/game/testing/play";
import { Board, startLocal, startOnline } from "./helpers";

const PLAIN: Draft = { p: "lancer", r: "bastion", n: "ambusher", b: "pastor", q: "trickster" };
const PREMOVE_COLOR = "rgba(222, 66, 56, 0.62)";

const line = (board: Board) => board.page.getByTestId("premove");
const turns = (board: Board) => board.page.getByTestId("moves").getByRole("button");
const isMarked = (board: Board, tile: string) =>
  board.tile(tile).evaluate((el, color) => el.outerHTML.includes(color), PREMOVE_COLOR);

async function setPremove(board: Board, from: string, to: string) {
  await board.tap(from);
  await board.tap(to);
  await expect(line(board)).toContainText(`Premove set: ${from} to ${to}`);
  for (const tile of [from, to]) expect(await isMarked(board, tile)).toBe(true);
}
async function expectNoPremove(board: Board) {
  await expect(line(board)).toBeEmpty();
  await expect.poll(() => board.page.getByTestId("board").innerHTML()).not.toContain(PREMOVE_COLOR);
}

/** The tiles marked as ones the picked up piece could go to. */
const offered = (board: Board) => board.page.locator("[data-square]").evaluateAll((tiles) =>
  tiles.filter((el) => el.outerHTML.includes("radial-gradient")).map((el) => el.getAttribute("data-square")!).sort());

/** Everything a page sends to the room from now on. */
function sent(page: Page): string[] {
  const actions: string[] = [];
  page.on("request", (request) => {
    if (request.url().includes("/api/rooms/") && request.method() === "POST") actions.push(request.postData()!);
  });
  return actions;
}

test.describe("online", () => {
  test("a premove plays by itself once, and is a secret until then", async ({ browser }) => {
    const { white, black } = await startOnline(browser);
    const seen: string[] = [];
    white.page.on("response", async (response) => {
      if (response.url().includes("/api/rooms/")) seen.push(await response.text().catch(() => ""));
    });
    const posts = sent(black.page);
    const asked: string[] = [];
    black.page.on("request", (request) => asked.push(request.url() + (request.postData() ?? "")));
    await setPremove(black, "e7", "e5");
    await black.expectPiece("e5", "bP"); // shown there already
    await black.expectEmpty("e7");
    await black.page.waitForTimeout(1_000);
    expect(posts).toEqual([]);
    expect(asked.join()).not.toMatch(/premove|e7|"from":52/i);
    await expect(line(white)).toBeEmpty();
    await white.expectPiece("e7", "bP");

    await white.play("e2e4");
    await expect(turns(white)).toHaveText(["e4", "e5"]);
    await white.expectPiece("e5", "bP");
    await expect(black.headline()).toHaveText("White to move");
    await expectNoPremove(black);
    expect(seen.join()).not.toMatch(/premove/i);

    // It was for one turn only
    await white.play("d2d3");
    await expect(black.headline()).toHaveText("Your turn");
    await black.page.waitForTimeout(1_000);
    expect(posts).toHaveLength(1);
    await expect(turns(black)).toHaveText(["e4", "e5", "d3"]);
  });

  test("a premove that is no longer legal is dropped", async ({ browser }) => {
    const { white, black } = await startOnline(browser);
    const posts = sent(black.page);
    await setPremove(black, "e7", "d6"); // only if something can be taken there
    await white.play("e2e4");
    await expect(black.headline()).toHaveText("Your turn");
    await expectNoPremove(black);
    await black.page.waitForTimeout(600);
    expect(posts).toEqual([]);
    await black.expectPiece("e7", "bP");
    await expect(black.page.getByRole("button", { name: "Cancel" })).toHaveCount(0);
    await black.play("e7e5");
    await expect(white.headline()).toHaveText("Your turn");
  });

  test("a recapture can be lined up onto the player's own piece", async ({ browser }) => {
    const { white, black } = await startOnline(browser);
    await white.play("e2e4");
    await expect(black.headline()).toHaveText("Your turn");
    await black.play("d7d5");
    await expect(white.headline()).toHaveText("Your turn");
    await setPremove(black, "d8", "d5");
    await black.expectPiece("d5", "bQ");
    await white.play("e4d5");
    await white.expectPiece("d5", "bQ");
    await expect(turns(black)).toHaveText(["e4", "d5", "exd5", "xd5"]);
  });

  test("cancelling, replacing and looking back", async ({ browser }) => {
    const { white, black } = await startOnline(browser);
    await setPremove(black, "e7", "e5");
    await black.tap("e7"); // the piece again
    await expectNoPremove(black);
    await setPremove(black, "e7", "e5");
    await black.tap("e4"); // elsewhere
    await expectNoPremove(black);
    await setPremove(black, "e7", "e5");
    await black.press("Cancel");
    await expectNoPremove(black);
    await setPremove(black, "e7", "e5");
    await black.press("Cancel");
    await black.expectPiece("e7", "bP");
    await setPremove(black, "a7", "a6");
    expect(await isMarked(black, "e7")).toBe(false);
    await white.play("e2e4");
    await black.expectPiece("a6", "bP");
    await black.expectPiece("e7", "bP");

    await expect(white.headline()).toHaveText("Your turn");
    await setPremove(black, "b7", "b6");
    await black.press("Back one move");
    await expectNoPremove(black);
    await black.tap("c7");
    await black.tap("c6");
    await expectNoPremove(black);
    await black.press("Back to the game");
    await expectNoPremove(black);
  });

  test("several premoves play one after another, and a right click takes them back", async ({ browser }) => {
    const { white, black } = await startOnline(browser);
    const posts = sent(black.page);
    await black.tap("g8");
    await expect.poll(() => offered(black)).toEqual(["e7", "f6", "h6"]);
    await black.tap("f6");
    await black.tap("f6"); // from where it will be
    await black.tap("g4");
    await black.tap("e7");
    await expect.poll(() => offered(black)).toEqual(["d6", "e4", "e5", "e6", "f6"]);
    await black.tap("e5");
    await expect(line(black)).toContainText("3 premoves set");
    for (const [tile, piece] of [["g4", "bN"], ["e5", "bP"]]) await black.expectPiece(tile, piece);
    await white.play("a2a3");
    await expect(turns(white)).toHaveText(["a3", "f6"]);
    await expect(line(black)).toContainText("2 premoves set");
    await black.expectPiece("g4", "bN");
    await white.play("b2b3");
    await expect(turns(white)).toHaveText(["a3", "f6", "b3", "g4"]);
    await expect(line(black)).toContainText("Premove set: e7 to e5");

    await black.tile("c4").click({ button: "right" });
    await expectNoPremove(black);
    await black.expectPiece("e7", "bP");
    await white.play("c2c3");
    await expect(black.headline()).toHaveText("Your turn");
    await black.page.waitForTimeout(600);
    expect(posts).toHaveLength(2);
  });

  test("one that turns out illegal takes the later ones with it", async ({ browser }) => {
    const { white, black } = await startOnline(browser);
    await setPremove(black, "e7", "d6");
    await black.tap("a7");
    await black.tap("a6");
    await expect(line(black)).toContainText("2 premoves set");
    await white.play("e2e4");
    await expect(black.headline()).toHaveText("Your turn");
    await expectNoPremove(black);
    for (const tile of ["a7", "e7"]) await black.expectPiece(tile, "bP");
    await black.play("a7a5"); // and the player moves as usual
  });

  test("a tile the piece can never reach only lets go of it", async ({ browser }) => {
    const { black } = await startOnline(browser);
    await setPremove(black, "a7", "a6");
    await black.tap("g8");
    await black.tap("g5");
    await expect.poll(() => offered(black)).toEqual([]);
    await expect(line(black)).toContainText("Premove set: a7 to a6");
  });

  test("a premove survives a lost connection, but not the player's own move being refused", async ({ browser }) => {
    const { white, black } = await startOnline(browser);
    await setPremove(black, "e7", "e5");
    await black.page.context().setOffline(true);
    await expect(black.page.getByText("Connection lost")).toBeVisible();
    await white.play("e2e4");
    await black.page.context().setOffline(false);
    await white.expectPiece("e5", "bP");
    await expect(white.headline()).toHaveText("Your turn");

    await white.page.route("**/api/rooms/**", async (route) => {
      if (route.request().method() !== "POST") return route.continue();
      await new Promise((done) => setTimeout(done, 1_500));
      await route.fulfill({ status: 409, json: { error: "That move was refused" } });
    });
    const posts = sent(white.page);
    await white.play("d2d4");
    await setPremove(white, "g1", "f3");
    await expect(white.page.getByText("That move was refused")).toBeVisible();
    await white.expectPiece("d2", "wP");
    await expectNoPremove(white);
    await white.page.waitForTimeout(800);
    await white.expectPiece("g1", "wN");
    expect(posts).toHaveLength(1);
  });

  test("the end of the game drops it, and a watcher cannot set one", async ({ browser }) => {
    const { white, black, link } = await startOnline(browser);
    const watcher = new Board(await (await browser.newContext()).newPage());
    await watcher.page.goto(link);
    await expect(watcher.page.getByText("You’re watching this game.")).toBeVisible();
    await watcher.tap("e7");
    await watcher.tap("e5");
    await expectNoPremove(watcher);

    await setPremove(black, "e7", "e5");
    await white.press("Resign");
    await white.press("Yes, resign");
    await expect(black.popup("You won!")).toBeVisible();
    await expectNoPremove(black);
  });
});

test("two players on one device have no premoves", async ({ page }) => {
  const board = await startLocal(page);
  await board.tap("e7");
  await board.tap("e5");
  await expectNoPremove(board);
});

/** A game against a computer that answers only when told to. */
async function againstComputer(page: Page, state: GameState, you: "w" | "b") {
  await page.addInitScript((saved) => {
    sessionStorage.setItem("chess2:computer", saved);
    window.Worker = class {
      postMessage() { Object.assign(window, { computer: this }); }
      terminate() { Object.assign(window, { computer: null }); }
    } as unknown as typeof Worker;
  }, JSON.stringify({ you, level: "easy", drafts: state.drafts, state, resigned: false }));
  await page.goto(`./computer/${you === "w" ? "white" : "black"}`);
  const board = new Board(page);
  await expect(board.headline()).toBeVisible();
  return {
    board,
    answer: async (action: Action) => {
      await page.waitForFunction(() => !!(window as unknown as { computer: unknown }).computer);
      await page.evaluate((data) => {
        (window as unknown as { computer: { onmessage(event: object): void } }).computer.onmessage({ data });
      }, action);
    },
  };
}
const newPlain = (changes: Partial<Draft> = {}) => newGame({ w: { ...PLAIN, ...changes }, b: { ...PLAIN, ...changes } });
const position = (fen: string) => fromFen(fen, { w: PLAIN, b: PLAIN });

test.describe("against the computer", () => {
  test("dragging sets a premove, and it waits for the film of the computer's move @phone", async ({ page }) => {
    const { board, answer } = await againstComputer(page, position("7k/8/8/8/8/2b5/3P4/K6N b - - 0 1"), "w");
    await board.tile("h1").hover();
    await page.mouse.down();
    for (const tile of ["h2", "g3"]) await board.tile(tile).hover();
    await page.mouse.up();
    await expect(line(board)).toContainText("Premove set: h1 to g3");
    await answer(move("c3", "d2"));
    await expect(page.getByTestId("board")).toHaveAttribute("data-film", "capture");
    await expect(line(board)).toContainText("Premove set");
    await expect(board.headline()).toHaveText("Your turn");
    await board.expectPiece("g3", "wN");
    await expect(board.headline()).toHaveText("Black to move");
    await expectNoPremove(board);
  });

  test("pressing the board before it plays still cancels it", async ({ page }) => {
    const { board, answer } = await againstComputer(page, position("7k/8/8/8/8/2b5/3P4/K6N b - - 0 1"), "w");
    await setPremove(board, "h1", "g3");
    await answer(move("c3", "d2"));
    await expect(page.getByTestId("board")).toHaveAttribute("data-film", "capture");
    await board.tap("h1");
    await expectNoPremove(board);
    await page.waitForTimeout(600);
    await board.expectPiece("h1", "wN");
    await board.play("h1f2");
  });

  test("a promotion is chosen when it is set @phone", async ({ page }) => {
    const { board, answer } = await againstComputer(page, position("7k/P7/8/8/5b2/8/8/KN6 b - - 0 1"), "w");
    await board.tap("a7");
    await board.tap("a8");
    await board.press(/queen/i);
    await expect(line(board)).toContainText("Premove set: a7 to a8");
    await board.expectPiece("a8", "wQ");
    await answer(move("f4", "e3"));
    await expect(board.headline()).toHaveText("Black to move");
    await board.expectPiece("a8", "wQ");
    await expectNoPremove(board);
  });

  test("a promotion can still be chosen once the turn has come", async ({ page }) => {
    const { board, answer } = await againstComputer(page, position("7k/P7/8/8/5b2/8/8/KN6 b - - 0 1"), "w");
    await board.tap("a7");
    await board.tap("a8");
    await answer(move("f4", "e3"));
    await expect(board.headline()).toHaveText("Your turn");
    await board.press(/queen/i);
    await board.expectPiece("a8", "wQ");
    await expect(board.headline()).toHaveText("Black to move");
  });

  test("a capture that may return home asks which", async ({ page }) => {
    const { board, answer } = await againstComputer(page, position("7k/8/8/8/3b4/8/8/KN6 b - - 0 1"), "w");
    await setPremove(board, "b1", "c3");
    await answer(move("d4", "c3"));
    await board.press("Capture and return to b1");
    await board.expectPiece("b1", "wN");
    await board.expectEmpty("c3");
  });

  test("choosing the tile of the computer's queen comes before the premove", async ({ page }) => {
    const state = position("2b2b1k/8/8/8/8/8/P7/K7 b - - 0 1");
    state.drafts = { w: PLAIN, b: { ...PLAIN, b: "saint" } };
    state.lastCapture = { color: "b", type: "q" };
    state.dead.b = ["q"];
    const { board, answer } = await againstComputer(page, state, "w");
    await setPremove(board, "a2", "a4");
    await answer({ type: "revive", bishops: [sq("c8"), sq("f8")] });
    await expect(board.headline()).toHaveText("Choose where your opponent’s queen returns");
    await page.waitForTimeout(2_500);
    await board.expectPiece("a4", "wP");
    await expect(line(board)).toContainText("Premove set");
    await board.tap("c8");
    await board.expectPiece("c8", "bQ");
    await board.expectPiece("a4", "wP");
    await expect(board.headline()).toHaveText("Black to move");
  });

  test("a piece picked up during the computer's turn can be played in the next", async ({ page }) => {
    const { board, answer } = await againstComputer(page, newPlain(), "b");
    await board.tap("e7");
    await answer(move("e2", "e4"));
    await expect(board.headline()).toHaveText("Your turn");
    await board.tap("e5");
    await board.expectPiece("e5", "bP");
  });

  test("a piece dropped just after the computer moved is played too", async ({ page }) => {
    const { board, answer } = await againstComputer(page, newPlain(), "b");
    await board.tile("e7").hover();
    await page.mouse.down();
    await board.tile("e6").hover();
    await answer(move("e2", "e4"));
    await expect(board.headline()).toHaveText("Your turn");
    await board.tile("e5").hover();
    await page.mouse.up();
    await board.expectPiece("e5", "bP");
    await expectNoPremove(board);
    await expect(turns(board)).toHaveText(["e4", "e5"]);
  });

  test("drawing on the board leaves it alone", async ({ page }) => {
    const { board, answer } = await againstComputer(page, newPlain(), "b");
    await setPremove(board, "e7", "e5");
    await board.press("Mark the board");
    await board.tile("d4").dragTo(board.tile("d6"), { force: true });
    await expect(page.getByTestId("board").locator("svg path[marker-end]")).toHaveCount(1);
    await expect(line(board)).toContainText("Premove set");
    await board.press("Done");
    await answer(move("e2", "e4"));
    await board.expectPiece("e5", "bP");
  });

  test("the real computer is answered too", async ({ page }) => {
    await page.addInitScript((saved) => sessionStorage.setItem("chess2:computer", saved), JSON.stringify({
      you: "b", level: "easy", drafts: newPlain().drafts, state: newPlain(), resigned: false,
    }));
    // Time to line up a move before it answers
    await page.addInitScript(() => {
      const post = Worker.prototype.postMessage;
      Worker.prototype.postMessage = function (message: unknown) {
        setTimeout(() => post.call(this, message), 2_000);
      };
    });
    await page.goto("./computer/black");
    const board = new Board(page);
    await setPremove(board, "a7", "a6");
    await board.expectPiece("a6", "bP");
    await expect(turns(board)).toHaveCount(2);
    await expect(turns(board)).toHaveCount(3);
    await expect(board.headline()).toHaveText("Your turn");
  });
});

for (const [width, height] of [[320, 568], [734, 343]] as const) {
  test(`setting one moves nothing on a ${width}x${height} screen @phone`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    const { board, answer } = await againstComputer(page, newPlain(), "b");
    const places = async () => Promise.all(
      [board.headline(), page.getByTestId("board"), page.getByTestId("moves")].map((part) => part.boundingBox()),
    );
    const before = await places();
    await board.tap("e7");
    await board.tap("e5");
    await expect(line(board)).toContainText("Premove set: e7 to e5");
    expect(await places()).toEqual(before);
    for (const part of [line(board).getByText("Premove"), line(board).getByRole("button")]) {
      await expect(part).toBeInViewport({ ratio: 1 });
    }
    await answer(move("e2", "e4"));
    await board.expectPiece("e5", "bP");
  });
}

test("a premove is dragged by finger @phone", async ({ page, isMobile }) => {
  test.skip(!isMobile, "needs a touch screen");
  const { board, answer } = await againstComputer(page, newPlain(), "b");
  const middle = async (tile: string) => {
    const box = (await board.tile(tile).boundingBox())!;
    return { x: box.x + box.width / 2, y: box.y + box.height / 2 };
  };
  const [from, to] = [await middle("e7"), await middle("e5")];
  const finger = await page.context().newCDPSession(page);
  const touch = (type: "touchStart" | "touchMove" | "touchEnd", touchPoints: { x: number; y: number }[]) =>
    finger.send("Input.dispatchTouchEvent", { type, touchPoints });
  await touch("touchStart", [from]);
  for (let step = 1; step <= 10; step++) {
    await touch("touchMove", [{ x: from.x, y: from.y + ((to.y - from.y) * step) / 10 }]);
  }
  await touch("touchEnd", []);
  await expect(line(board)).toContainText("Premove set: e7 to e5");
  await board.expectPiece("e5", "bP");
  await answer(move("e2", "e4"));
  await expect(turns(board)).toHaveText(["e4", "e5"]);
});
