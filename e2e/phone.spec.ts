import { expect, test } from "@playwright/test";
import { draft, PLAIN, startLocal } from "./helpers";

// The space a small and a common phone leave for the page, upright, and one held sideways.
const SIZES = [[320, 568], [375, 667], [734, 343]] as const;

for (const [width, height] of SIZES) {
  test.describe(`${width}x${height} @phone`, () => {
    test.use({ viewport: { width, height } });

    test("every screen opens at its top with its main button in view", async ({ page }) => {
      const atTop = () => expect.poll(() => page.evaluate(() => window.scrollY)).toBe(0);
      await page.goto("./local");
      await draft(page, PLAIN);
      await page.getByRole("button", { name: /Black, start/ }).click();
      await atTop();
      await draft(page, PLAIN);
      await expect(page.getByRole("button", { name: "Start game" })).toBeInViewport({ ratio: 1 });
      await atTop();
    });

    test("the turn, the whole board and a power's button fit on one screen", async ({ page }) => {
      const board = await startLocal(page);
      await board.tap("d1");
      for (const part of [
        board.headline(),
        page.getByTestId("board"),
        page.getByRole("button", { name: "Sacrifice a piece to move there" }),
      ]) {
        await expect(part).toBeInViewport({ ratio: 1 });
      }
      expect(await page.evaluate(() => window.scrollY)).toBe(0);
      await board.press("Offer draw");
      await page.evaluate(() => window.scrollTo(0, 0));
      for (const part of [page.getByTestId("board"), board.popup("Draw offer")]) {
        await expect(part).toBeInViewport({ ratio: 1 });
      }
      await board.press("Accept draw");
      await expect(page.getByRole("button", { name: "See the board" })).toBeInViewport({ ratio: 1 });
      await board.closeResult("Draw", "by agreement");
      expect(
        await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth),
      ).toBeLessThanOrEqual(0);
    });
  });
}

test("a piece can be dragged by finger without scrolling the page @phone", async ({ page, isMobile }) => {
  test.skip(!isMobile, "needs a touch screen");
  const board = await startLocal(page);
  const middle = async (tile: string) => {
    const box = (await board.tile(tile).boundingBox())!;
    return { x: box.x + box.width / 2, y: box.y + box.height / 2 };
  };
  const [from, to] = [await middle("e2"), await middle("e4")];
  const finger = await page.context().newCDPSession(page);
  const touch = (type: "touchStart" | "touchMove" | "touchEnd", touchPoints: { x: number; y: number }[]) =>
    finger.send("Input.dispatchTouchEvent", { type, touchPoints });
  await touch("touchStart", [from]);
  for (let step = 1; step <= 10; step++) {
    await touch("touchMove", [{ x: from.x, y: from.y + ((to.y - from.y) * step) / 10 }]);
  }
  await touch("touchEnd", []);
  await board.expectPiece("e4", "wP");
  expect(await page.evaluate(() => window.scrollY)).toBe(0);
});
