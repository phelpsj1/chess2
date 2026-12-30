import { expect, type Page, test } from "@playwright/test";
import { type Board, startLocal } from "./helpers";

const arrows = (page: Page) => page.getByTestId("board").locator("svg path[marker-end]");
const marked = (board: Board, tile: string) =>
  board.tile(tile).evaluate((el) => /0\.8\)/.test(el.outerHTML));

async function middle(board: Board, tile: string) {
  const box = (await board.tile(tile).boundingBox())!;
  return { x: box.x + box.width / 2, y: box.y + box.height / 2 };
}

async function rightDrag(board: Board, from: string, to: string) {
  const [a, b] = [await middle(board, from), await middle(board, to)];
  await board.page.mouse.move(a.x, a.y);
  await board.page.mouse.down({ button: "right" });
  await board.page.mouse.move(b.x, b.y, { steps: 5 });
  await board.page.mouse.up({ button: "right" });
}

test.describe("right mouse button", () => {
  test("draws arrows and marks tiles, and a left click clears them", async ({ page }) => {
    const board = await startLocal(page);
    await rightDrag(board, "e2", "e4");
    await rightDrag(board, "g1", "f3");
    await expect(arrows(page)).toHaveCount(2);
    await rightDrag(board, "e2", "e4");
    await expect(arrows(page)).toHaveCount(1);
    await board.tile("d5").click({ button: "right" });
    await expect.poll(() => marked(board, "d5")).toBe(true);
    await expect(arrows(page)).toHaveCount(1);
    await board.expectPiece("e2", "wP");
    await board.tap("a5");
    await expect(arrows(page)).toHaveCount(0);
    await expect.poll(() => marked(board, "d5")).toBe(false);
  });

  test("an arrow let go off the board is dropped", async ({ page }) => {
    const board = await startLocal(page);
    const from = await middle(board, "a4");
    await page.mouse.move(from.x, from.y);
    await page.mouse.down({ button: "right" });
    await page.mouse.move(from.x + 60, from.y, { steps: 3 });
    await expect(arrows(page)).toHaveCount(1);
    await page.mouse.move(1, from.y, { steps: 3 });
    await page.mouse.up({ button: "right" });
    await expect(arrows(page)).toHaveCount(0);
  });

  test("marks stay with their position when looking back", async ({ page }) => {
    const board = await startLocal(page);
    await board.play("e2e4");
    await rightDrag(board, "e7", "e5");
    await board.press("Back one move");
    await expect(arrows(page)).toHaveCount(0);
    await board.press("Forward one move");
    await expect(arrows(page)).toHaveCount(1);
  });
});

test("the pencil button draws without moving pieces @phone", async ({ page }) => {
  const board = await startLocal(page);
  const pencil = page.getByRole("button", { name: "Draw on the board" });
  await pencil.click();
  await expect(pencil).toHaveAttribute("aria-pressed", "true");
  const [e2, e4, d5] = [await middle(board, "e2"), await middle(board, "e4"), await middle(board, "d5")];
  await page.mouse.move(e2.x, e2.y);
  await page.mouse.down();
  await page.mouse.move(e4.x, e4.y, { steps: 5 });
  await page.mouse.up();
  await expect(arrows(page)).toHaveCount(1);
  await page.mouse.click(d5.x, d5.y);
  await expect.poll(() => marked(board, "d5")).toBe(true);
  await board.expectPiece("e2", "wP");
  await board.press("Clear");
  await expect(arrows(page)).toHaveCount(0);
  await expect.poll(() => marked(board, "d5")).toBe(false);
  await board.press("Done");
  await board.play("e2e4");
});

test("a finger draws an arrow without scrolling the page @phone", async ({ page, isMobile }) => {
  test.skip(!isMobile, "needs a touch screen");
  await page.setViewportSize({ width: 320, height: 568 });
  const board = await startLocal(page);
  await board.press("Draw on the board");
  const scroll = await page.evaluate(() => window.scrollY);
  const [from, to] = [await middle(board, "d7"), await middle(board, "d3")];
  const finger = await page.context().newCDPSession(page);
  const touch = (type: "touchStart" | "touchMove" | "touchEnd", touchPoints: { x: number; y: number }[]) =>
    finger.send("Input.dispatchTouchEvent", { type, touchPoints });
  await touch("touchStart", [from]);
  for (let step = 1; step <= 10; step++) {
    await touch("touchMove", [{ x: from.x, y: from.y + ((to.y - from.y) * step) / 10 }]);
  }
  await touch("touchEnd", []);
  await expect(arrows(page)).toHaveCount(1);
  await board.expectPiece("d7", "bP");
  expect(await page.evaluate(() => window.scrollY)).toBe(scroll);
});
