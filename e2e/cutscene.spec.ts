import { type Browser, expect, type Page, test } from "@playwright/test";
import { applyAction, fromName, newGame } from "../src/game";
import { army, Board, draft, startLocal } from "./helpers";

const REAPERS = army({ n: "Reaper" });
/** Takes a White Reaper to b6, next to three pieces, with Black making waiting moves. */
const TO_B6 = ["b1c3", "a7a6", "c3d5", "a6a5", "d5b6", "a5a4"];

const scene = (page: Page) => page.getByTestId("cut-scene");
const blast = async (board: Board) => {
  await board.tap("b6");
  await board.press("Blast b6");
  await board.press("Blast b6");
};

/** Notes when cut scenes start and end on this page. */
const recordScenes = (page: Page) =>
  page.evaluate(() => {
    const times: { started: number[]; ended: number[] } = { started: [], ended: [] };
    Object.assign(window, { scenes: times });
    let showing = false;
    new MutationObserver(() => {
      const now = document.querySelector("[data-testid=cut-scene]") !== null;
      if (now !== showing) times[now ? "started" : "ended"].push(Date.now());
      showing = now;
    }).observe(document.body, { childList: true });
  });
const scenes = (page: Page) =>
  page.evaluate(() => (window as unknown as { scenes: { started: number[]; ended: number[] } }).scenes);

test("a Reaper's blast plays a cut scene, then shows the board @phone", async ({ page }) => {
  const board = await startLocal(page, REAPERS);
  await board.play(...TO_B6);
  await blast(board);
  await expect(scene(page)).toBeVisible();
  await expect(scene(page)).toContainText("White’s Reaper");
  await expect(scene(page).locator(".cut-victim")).toHaveCount(2);
  await expect(scene(page)).toHaveCount(0);
  await board.expectEmpty("b6", "b7", "c7");
  await board.play("h7h6");
  // Looking back at it does not play it again
  await board.press("Back one move");
  await board.press("Back one move");
  await board.press("Forward one move");
  await page.waitForTimeout(200);
  await expect(scene(page)).toHaveCount(0);
});

for (const [how, skip] of [
  ["a press", (page: Page) => scene(page).click({ position: { x: 5, y: 5 } })],
  ["the Escape key", (page: Page) => page.keyboard.press("Escape")],
] as const) {
  test(`${how} skips the cut scene`, async ({ page }) => {
    const board = await startLocal(page, REAPERS);
    await board.play(...TO_B6);
    await blast(board);
    await recordScenes(page);
    await expect(scene(page)).toBeVisible();
    await skip(page);
    await expect(scene(page)).toHaveCount(0, { timeout: 700 });
    // What was left to play on the board goes ahead now, not at the usual time
    await expect(page.getByTestId("motion").locator("> *")).toHaveCount(0, { timeout: 1_200 });
    await board.play("h7h6");
  });
}

test("the cut scene keeps the keyboard, then gives it back", async ({ page }) => {
  const board = await startLocal(page, REAPERS);
  await board.play(...TO_B6);
  await blast(board);
  const skip = page.getByRole("button", { name: "Skip" });
  await expect(skip).toBeFocused();
  await page.keyboard.press("Tab");
  await expect(skip).toBeFocused();
});

test("there is no cut scene when the device asks for reduced motion", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  const board = await startLocal(page, REAPERS);
  await board.play(...TO_B6);
  await blast(board);
  await board.expectEmpty("b6", "b7");
  await expect(scene(page)).toHaveCount(0);
});

test("the computer waits for the cut scene before it answers", async ({ page }) => {
  // Picks up a game against the computer in the middle, the way a refresh does
  const drafts = { p: "lancer", r: "bastion", n: "reaper", b: "pastor", q: "trickster" } as const;
  const state = TO_B6.reduce(
    (now, move) => applyAction(now, { type: "move", from: fromName(move.slice(0, 2)), to: fromName(move.slice(2)) }),
    newGame({ w: drafts, b: drafts }),
  );
  const game = { you: "w", drafts: state.drafts, state, resigned: false };
  await page.addInitScript((saved) => sessionStorage.setItem("chess2:computer", saved), JSON.stringify(game));
  await page.goto("./computer/white");
  const board = new Board(page);
  await expect(board.headline()).toHaveText("Your turn");
  const turns = page.getByTestId("moves").getByRole("button");
  await blast(board);
  await expect(scene(page)).toBeVisible();
  await page.waitForTimeout(1_600); // longer than it usually takes to answer
  await expect(scene(page)).toBeVisible();
  await expect(turns).toHaveCount(TO_B6.length + 1);
  await expect(turns).toHaveCount(TO_B6.length + 2);
  await expect(board.headline()).toHaveText("Your turn");
});

async function startOnline(browser: Browser) {
  const open = async () => (await browser.newContext()).newPage();
  const [white, black, watcher] = await Promise.all([open(), open(), open()]);
  await white.goto("./");
  await white.getByText("White", { exact: true }).click();
  await white.getByRole("button", { name: "Play a friend by link" }).click();
  const link = await white.getByLabel("Send this link to your opponent").inputValue();
  await black.goto(link);
  await black.getByRole("button", { name: "Join game" }).click();
  await Promise.all([white, black].map((page) => draft(page, REAPERS)));
  await Promise.all([white, black].map((page) => page.getByRole("button", { name: "Start game" }).click()));
  await watcher.goto(link);
  const boards = { white: new Board(white), black: new Board(black), watcher: new Board(watcher) };
  for (let i = 0; i < TO_B6.length; i++) {
    const [mover, other] = i % 2 ? [boards.black, boards.white] : [boards.white, boards.black];
    await mover.play(TO_B6[i]);
    await other.expectEmpty(TO_B6[i].slice(0, 2));
  }
  await boards.watcher.expectEmpty("a5");
  return boards;
}

test("both players and a watcher see the cut scene end together", async ({ browser }) => {
  const { white, black, watcher } = await startOnline(browser);
  const pages = [white.page, black.page, watcher.page];
  await Promise.all(pages.map(recordScenes));
  await blast(white);
  await Promise.all(pages.map((page) => expect.poll(async () => (await scenes(page)).ended.length).toBe(1)));
  const ends = (await Promise.all(pages.map(scenes))).map(({ ended }) => ended[0]);
  expect(Math.max(...ends) - Math.min(...ends)).toBeLessThan(400);
});

test("a screen that hears of the blast late joins the cut scene partway", async ({ browser }) => {
  const { white, black } = await startOnline(browser);
  const pages = [white.page, black.page];
  await Promise.all(pages.map(recordScenes));
  await black.page.context().setOffline(true);
  await blast(white);
  await black.page.waitForTimeout(700);
  await black.page.context().setOffline(false);
  await Promise.all(pages.map((page) => expect.poll(async () => (await scenes(page)).ended.length).toBe(1)));
  const [first, late] = await Promise.all(pages.map(scenes));
  expect(late.started[0] - first.started[0]).toBeGreaterThan(500);
  expect(Math.abs(late.ended[0] - first.ended[0])).toBeLessThan(400);
});

test("a newer move ends the cut scene, so it never holds up the game", async ({ browser }) => {
  const { white, black } = await startOnline(browser);
  await blast(white);
  await scene(black.page).click({ position: { x: 5, y: 5 } });
  await black.play("h7h6");
  await white.expectPiece("h6", "bP");
  await expect(scene(white.page)).toHaveCount(0, { timeout: 300 });
});

test("a screen that hears of the blast too late to join plays all of it", async ({ browser }) => {
  const { white, black } = await startOnline(browser);
  await recordScenes(black.page);
  await black.page.context().setOffline(true);
  await blast(white);
  await black.page.waitForTimeout(3_000);
  await black.page.context().setOffline(false);
  await expect.poll(async () => (await scenes(black.page)).ended.length, { timeout: 10_000 }).toBe(1);
  const { started, ended } = await scenes(black.page);
  expect(ended[0] - started[0]).toBeGreaterThan(2_300);
});

test("a press skips the cut scene while drawing, and draws nothing", async ({ browser }) => {
  const { white, black } = await startOnline(browser);
  await black.press("Mark the board");
  await blast(white);
  await expect(scene(black.page)).toBeVisible();
  const box = (await black.tile("d5").boundingBox())!;
  await black.page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
  await expect(scene(black.page)).toHaveCount(0, { timeout: 700 });
  const marked = await black.tile("d5").evaluate((el) => /0\.8\)/.test(el.outerHTML));
  expect(marked).toBe(false);
});
