import { type Browser, expect, type Page, test } from "@playwright/test";
import { applyAction, type Draft, fromName, newGame } from "../src/game";
import { army, type Army, Board, draft, PLAIN, startLocal } from "./helpers";

const REAPERS = army({ n: "Reaper" });
/** Takes a White Reaper to b6, next to three pieces, with Black making waiting moves. */
const TO_B6 = ["b1c3", "a7a6", "c3d5", "a6a5", "d5b6", "a5a4"];
/** White's Reaper mates from f7, guarded by the bishop. */
const TO_MATE = ["e2e4", "a7a6", "f1c4", "a6a5", "g1f3", "a5a4", "f3e5", "h7h6", "e5f7"];

const blast = async (board: Board, tile = "b6") => {
  await board.tap(tile);
  await board.press(`Blast ${tile}`);
  await board.press(`Blast ${tile}`);
};

/** Notes which films start on this page, and when each ends. */
const recordFilms = (page: Page) =>
  page.evaluate(() => {
    const films: { name: string; ended?: number }[] = [];
    Object.assign(window, { films });
    new MutationObserver(() => {
      const name = document.querySelector<HTMLElement>("[data-film]")?.dataset.film;
      const last = films.at(-1);
      if (last && !last.ended) last.ended = Date.now();
      if (name) films.push({ name });
    }).observe(document, { subtree: true, attributeFilter: ["data-film"] });
  });
const films = (page: Page) =>
  page.evaluate(() => (window as unknown as { films: { name: string; ended?: number }[] }).films);
const filmNames = async (page: Page) => (await films(page)).map(({ name }) => name);
const film = (page: Page) => page.locator("[data-film]");

/** Makes every film last until something ends it, by stopping the clock that it goes by. */
const holdFilms = (page: Page) =>
  page.evaluate(() => {
    const ask = window.requestAnimationFrame.bind(window);
    window.requestAnimationFrame = (run) => ask(() => run(0));
  });

test("a blast is drawn on the board, then the pieces are back @phone", async ({ page }) => {
  const board = await startLocal(page, REAPERS);
  await recordFilms(page);
  await board.play(...TO_B6);
  await blast(board);
  await expect(film(page)).toHaveAttribute("data-film", "reaper");
  // The canvas draws the pieces, so the real ones are hidden
  await expect(board.tile("e1").locator("[data-piece]")).toHaveCSS("opacity", "0");
  const drawn = await page.getByTestId("motion").locator("canvas").evaluate((canvas: HTMLCanvasElement) => {
    const { data } = canvas.getContext("2d")!.getImageData(0, 0, canvas.width, canvas.height);
    return data.some((v, i) => i % 4 === 3 && v > 200);
  });
  expect(drawn).toBe(true);
  // No sideways scrolling while it plays
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  await expect(film(page)).toHaveCount(0);
  await expect(page.getByTestId("motion").locator("> *")).toHaveCount(0);
  await expect(board.tile("e1").locator("[data-piece]")).toHaveCSS("opacity", "1");
  await board.expectEmpty("b6", "b7", "c7");
  await board.play("h7h6");
});

test("stepping forward through old moves plays them again, and stepping back does not", async ({ page }) => {
  const board = await startLocal(page, REAPERS);
  await board.play(...TO_B6);
  await blast(board);
  await board.play("h7h6");
  await recordFilms(page);
  await board.press("Back one move");
  await board.press("Back one move");
  await board.expectPiece("b6", "wN");
  expect(await filmNames(page)).toEqual([]);
  await board.press("Forward one move");
  await expect.poll(() => filmNames(page)).toEqual(["reaper"]);
  // The next step does not wait for it
  await board.press("Forward one move");
  await expect(film(page)).toHaveCount(0, { timeout: 1_000 });
  await board.expectPiece("h6", "bP");
});

test("pressing the board ends a film, so the next move never waits", async ({ page }) => {
  const board = await startLocal(page, REAPERS);
  await board.play(...TO_B6);
  await holdFilms(page);
  await blast(board);
  await expect(film(page)).toHaveCount(1);
  await board.play("h7h6");
  await expect(film(page)).toHaveCount(0);
  await board.expectPiece("h6", "bP");
});

test("a captured piece is knocked away, also after a drop", async ({ page }) => {
  const board = await startLocal(page);
  await recordFilms(page);
  await board.play("e2e4", "d7d5");
  await board.tile("e4").hover();
  await page.mouse.down();
  await board.tile("e5").hover();
  await board.tile("d5").hover();
  await page.mouse.up();
  await board.expectPiece("d5", "wP");
  await expect.poll(() => filmNames(page)).toEqual(["capture"]);
});

test("there are no films when the device asks for reduced motion", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  const board = await startLocal(page, REAPERS);
  await recordFilms(page);
  await board.play(...TO_B6);
  await blast(board);
  await board.expectEmpty("b6", "b7");
  expect(await filmNames(page)).toEqual([]);
});

/** Picks up a game against the computer in the middle, the way a refresh does. */
async function resume(page: Page, moves: string[], you: "w" | "b") {
  const plain: Draft = { p: "lancer", r: "bastion", n: "ambusher", b: "pastor", q: "trickster" };
  const state = moves.reduce(
    (now, move) => applyAction(now, { type: "move", from: fromName(move.slice(0, 2)), to: fromName(move.slice(2)) }),
    newGame({ w: { ...plain, n: "reaper" }, b: plain }),
  );
  await page.addInitScript(
    (saved) => sessionStorage.setItem("chess2:computer", saved),
    JSON.stringify({ you, drafts: state.drafts, state, resigned: false }),
  );
  await page.goto(`./computer/${you === "w" ? "white" : "black"}`);
  await recordFilms(page); // a slow computer may only look once a film is over
  return new Board(page);
}

test("the computer waits for a blast to end before it answers", async ({ page }) => {
  const board = await resume(page, TO_B6, "w");
  await expect(board.headline()).toHaveText("Your turn");
  await holdFilms(page);
  const turns = page.getByTestId("moves").getByRole("button");
  await blast(board);
  await expect(film(page)).toHaveCount(1);
  await page.waitForTimeout(2_000); // longer than it usually takes to answer
  await expect(turns).toHaveCount(TO_B6.length + 1);
  await board.tap("e4"); // ends the film
  await expect(turns).toHaveCount(TO_B6.length + 2);
  await expect(board.headline()).toHaveText("Your turn");
});

for (const [who, you] of [["the computer", "b"], ["the player", "w"]] as const) {
  test(`against the computer, ${who} can finish with the blast`, async ({ page }) => {
    const board = await resume(page, TO_MATE, you);
    await expect(board.headline()).toHaveText("Checkmate. White wins");
    if (you === "w") await board.press("Blast f7");
    await expect.poll(() => filmNames(page), { timeout: 15_000 }).toEqual(["reaper mate"]);
    await expect(board.popup(you === "w" ? "You won!" : "You lost")).toBeVisible();
    await board.expectEmpty("e8");
  });
}

test("after checkmate the winner blows up the king, then the result shows @phone", async ({ page }) => {
  const board = await startLocal(page, REAPERS, PLAIN);
  await board.play(...TO_MATE);
  await expect(board.headline()).toHaveText("Checkmate. White wins");
  await expect(page.getByText("White, finish it: blow up the king.")).toBeVisible();
  await page.waitForTimeout(1_200); // longer than the result usually takes to show
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await recordFilms(page);
  await board.tap("f7"); // the same as the button
  await expect.poll(() => filmNames(page)).toEqual(["reaper mate"]);
  await board.expectEmpty("e8", "f7");
  await board.closeResult("White wins", "checkmate");
  await expect(board.headline()).toHaveText("Checkmate. White wins");
  await expect(page.getByTestId("moves").getByRole("button")).toHaveCount(TO_MATE.length);
});

test("a mated king falls over and stays down until something else is shown", async ({ page }) => {
  const board = await startLocal(page, army({ b: "Zealot", q: "Regent" })); // cannot block the check
  await board.play("f2f3", "e7e5", "g2g4", "d8h4");
  await expect(film(page)).toHaveAttribute("data-film", "slide, mate");
  await board.closeResult("Black wins", "checkmate");
  await expect(film(page)).toHaveCount(1);
  await board.press("Back one move");
  await expect(film(page)).toHaveCount(0);
  await board.press("Forward one move");
  await expect(film(page)).toHaveAttribute("data-film", "slide, mate");
  // The result was closed, so it does not come back
  await page.waitForTimeout(3_000);
  await expect(page.getByRole("dialog")).toHaveCount(0);
});

test("playing the moves lets each film finish", async ({ page }) => {
  const board = await startLocal(page, REAPERS);
  await board.play(...TO_B6);
  await blast(board);
  await board.play("h7h6");
  await recordFilms(page);
  for (let i = 0; i < 3; i++) await board.press("Back one move");
  await board.press("Play the moves");
  await expect.poll(async () => (await films(page))[0]?.ended).toBeTruthy();
  await board.expectEmpty("b6");
  await expect(board.tile("h7").locator("[data-piece]")).toHaveCount(1); // the next move has not been played
  await board.expectPiece("h6", "bP");
});

async function startOnline(browser: Browser, moves: string[], blackArmy: Army) {
  const open = async () => (await browser.newContext()).newPage();
  const [white, black, watcher] = await Promise.all([open(), open(), open()]);
  await white.goto("./");
  await white.getByText("White", { exact: true }).click();
  await white.getByRole("button", { name: "Play a friend by link" }).click();
  const link = await white.getByLabel("Send this link to your opponent").inputValue();
  await black.goto(link);
  await black.getByRole("button", { name: "Join game" }).click();
  await Promise.all([draft(white, REAPERS), draft(black, blackArmy)]);
  await Promise.all([white, black].map((page) => page.getByRole("button", { name: "Start game" }).click()));
  await watcher.goto(link);
  const boards = { white: new Board(white), black: new Board(black), watcher: new Board(watcher) };
  for (let i = 0; i < moves.length; i++) {
    const [mover, other] = i % 2 ? [boards.black, boards.white] : [boards.white, boards.black];
    await mover.play(moves[i]);
    await other.expectEmpty(moves[i].slice(0, 2));
  }
  await boards.watcher.expectEmpty(moves.at(-1)!.slice(0, 2));
  return boards;
}

test("online, both players and a watcher see the king blown up, each once", async ({ browser }) => {
  const { white, black, watcher } = await startOnline(browser, TO_MATE, PLAIN);
  await expect(black.page.getByText("White can now blow up the king.")).toBeVisible();
  await expect(black.page.getByRole("button", { name: "Blast f7" })).toHaveCount(0);
  await expect(black.page.getByRole("button", { name: "Rematch with colors swapped" })).toBeVisible();
  const pages = [white.page, black.page, watcher.page];
  await Promise.all(pages.map(recordFilms));
  await white.press("Blast f7");
  await Promise.all(pages.map((page) => expect.poll(() => filmNames(page)).toEqual(["reaper mate"])));
  await expect(white.popup("You won!")).toBeVisible();
  await expect(black.popup("You lost")).toBeVisible();
  await black.expectEmpty("e8");
  for (const page of pages) expect(await filmNames(page)).toEqual(["reaper mate"]);
});

test("online, everyone sees a king that resigns fall over", async ({ browser }) => {
  const { white, black } = await startOnline(browser, ["e2e4", "e7e5"], PLAIN);
  await Promise.all([white, black].map(({ page }) => recordFilms(page)));
  await black.press("Resign");
  await black.press("Yes, resign");
  await Promise.all([white, black].map(({ page }) => expect.poll(() => filmNames(page)).toEqual(["resign"])));
  await expect(white.popup("You won!")).toBeVisible();
});

test("a page from before the update is asked to reload", async ({ page, request }) => {
  await page.goto("./");
  await page.getByRole("button", { name: "Play a friend by link" }).click();
  await page.waitForURL(/\/chess2\/[^/]+(\/[^/]+)?$/);
  const id = page.url().split("/").at(-1)!;
  const old = await request.get(`./api/rooms/${id}`);
  expect(old.status()).toBe(503);
  expect((await old.json()).error).toContain("Reload this page");
  expect((await request.get(`./api/rooms/${id}?page=2`)).status()).toBe(200);
});
